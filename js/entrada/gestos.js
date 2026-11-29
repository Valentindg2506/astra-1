const VISION = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODELO = 'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task';
const CONFIANZA_MINIMA = 0.7;
const FOTOGRAMAS_ESTABLES = 4;
const ZONA_MUERTA = 0.12;
const RECORRIDO = 0.15; // cuánto hay que mover la mano para mandar al máximo
const SUAVIZADO = 0.3; // filtra el temblor de la mano entre fotogramas

// Mano derecha (mitad derecha de la imagen): palanca de mando. Se centra donde aparece la mano.
// Mano izquierda (mitad izquierda): acelerador, según su altura.
export class ControlGestos {
  constructor(video, lienzo) {
    this.video = video;
    this.ctx = lienzo.getContext('2d');
    this.mando = { cabeceo: 0, guinada: 0, alabeo: 0 };
    this.centro = null;
    this.potencia = null;
    this.gesto = 'None';
    this.candidato = 'None';
    this.repeticiones = 0;
    this.alCambiarGesto = () => {};
  }

  async activar() {
    this.video.srcObject = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
    await this.video.play();
    const { FilesetResolver, GestureRecognizer } = await import(`${VISION}/vision_bundle.mjs`);
    const archivos = await FilesetResolver.forVisionTasks(`${VISION}/wasm`);
    const opciones = (delegate) => ({ baseOptions: { modelAssetPath: MODELO, delegate }, runningMode: 'VIDEO', numHands: 2 });
    this.reconocedor = await GestureRecognizer.createFromOptions(archivos, opciones('GPU'))
      .catch(() => GestureRecognizer.createFromOptions(archivos, opciones('CPU')));
  }

  procesar() {
    if (!this.reconocedor || this.video.currentTime === this.ultimoFotograma) return;
    this.ultimoFotograma = this.video.currentTime;

    const resultado = this.reconocedor.recognizeForVideo(this.video, performance.now());
    const manos = resultado.landmarks.map((puntos, i) => ({
      puntos: puntos.map(({ x, y }) => ({ x: 1 - x, y })), // en espejo, como un selfie
      gesto: resultado.gestures[i][0],
    }));
    const palanca = manos.find((mano) => mano.puntos[9].x > 0.5);
    const acelerador = manos.find((mano) => mano.puntos[9].x <= 0.5);

    this.estabilizarGesto(manos);
    this.leerPalanca(palanca);
    this.potencia = acelerador ? Math.min(1, Math.max(0, (0.8 - acelerador.puntos[9].y) / 0.6)) : null;
    this.dibujar(manos);
  }

  // Un gesto solo cambia tras verse varios fotogramas seguidos, para no reaccionar a parpadeos del modelo.
  estabilizarGesto(manos) {
    const fiable = manos.map((mano) => mano.gesto).find((gesto) => gesto.score >= CONFIANZA_MINIMA && gesto.categoryName !== 'None');
    const actual = fiable ? fiable.categoryName : 'None';

    this.repeticiones = actual === this.candidato ? this.repeticiones + 1 : 1;
    this.candidato = actual;
    if (this.repeticiones === FOTOGRAMAS_ESTABLES && actual !== this.gesto) {
      this.gesto = actual;
      this.alCambiarGesto(actual);
    }
  }

  leerPalanca(mano) {
    if (!mano) this.centro = null;
    if (!mano || this.gesto === 'Closed_Fist') {
      this.suavizar({ cabeceo: 0, guinada: 0, alabeo: 0 });
      return;
    }
    const [muneca, palma] = [mano.puntos[0], mano.puntos[9]];
    this.centro ??= { ...palma };
    this.suavizar({
      guinada: respuesta((palma.x - this.centro.x) / RECORRIDO),
      cabeceo: respuesta((this.centro.y - palma.y) / RECORRIDO),
      alabeo: respuesta(Math.atan2(palma.x - muneca.x, muneca.y - palma.y) / 0.6),
    });
  }

  suavizar(objetivo) {
    for (const eje of Object.keys(objetivo)) {
      const valor = this.mando[eje] + (objetivo[eje] - this.mando[eje]) * SUAVIZADO;
      this.mando[eje] = Math.abs(valor) < 0.01 ? 0 : valor;
    }
  }

  dibujar(manos) {
    const { ctx } = this;
    const { width: ancho, height: alto } = ctx.canvas;
    ctx.save();
    ctx.scale(-1, 1);
    ctx.drawImage(this.video, -ancho, 0, ancho, alto);
    ctx.restore();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.beginPath();
    ctx.moveTo(ancho / 2, 0);
    ctx.lineTo(ancho / 2, alto);
    ctx.stroke();
    if (this.centro) {
      ctx.strokeRect((this.centro.x - RECORRIDO) * ancho, (this.centro.y - RECORRIDO) * alto, RECORRIDO * 2 * ancho, RECORRIDO * 2 * alto);
    }

    for (const mano of manos) {
      ctx.fillStyle = mano.puntos[9].x > 0.5 ? '#5ee7ff' : '#ffb347';
      for (const { x, y } of mano.puntos) ctx.fillRect(x * ancho - 2, y * alto - 2, 4, 4);
    }
  }
}

// Zona muerta para que la mano quieta no mueva la nave, y curva suave para afinar cerca del centro.
function respuesta(valor) {
  const magnitud = Math.min(Math.abs(valor), 1);
  if (magnitud < ZONA_MUERTA) return 0;
  const recorrido = (magnitud - ZONA_MUERTA) / (1 - ZONA_MUERTA);
  return Math.sign(valor) * (0.3 * recorrido + 0.7 * recorrido ** 3);
}
