import { Nave, ALTITUD_ESPACIO, CARGA_AVISO } from './nave.js';
import { Escena } from './escena.js';
import { Interfaz } from './interfaz.js';
import { Plasma } from './plasma.js';
import { iniciarSonido, actualizarSonido, hablar, sonarExplosion } from './sonido.js';
import { interpretar } from './entrada/interprete.js';
import { Asistente } from './entrada/asistente.js';
import { ReconocedorVoz } from './entrada/voz.js';
import { ControlGestos } from './entrada/gestos.js';
import { Teclado } from './entrada/teclado.js';
import { MiradaRaton } from './entrada/raton.js';

const nave = new Nave();
const escena = new Escena(document.querySelector('#mundo'));
const mirada = new MiradaRaton(document.querySelector('#mundo'));
const interfaz = new Interfaz();
const teclado = new Teclado();
const gestos = new ControlGestos(document.querySelector('#video'), document.querySelector('#lienzo-camara'));
const asistente = new Asistente(ejecutar, (estado, mensaje) => interfaz.mostrarAsistente(estado, mensaje));
const voz = new ReconocedorVoz({
  alEscuchar: () => asistente.escuchando(),
  alOir: (texto) => asistente.oyendo(texto),
  alEntender: (texto, confianza) => {
    interfaz.mostrarTranscripcion(texto, confianza);
    asistente.recibir(interpretar(texto), confianza);
  },
  alFallar: (mensaje) => asistente.cambiar('ERROR', mensaje),
});

let presionMaxima = 0;
const HITOS = [
  { texto: 'Ignición', cumple: () => nave.motorEncendido },
  { texto: 'Despegue', cumple: () => nave.estado === 'vuelo' },
  { texto: 'Atravesando las nubes', cumple: () => nave.altitud > 3000 },
  { texto: 'Max Q · máxima presión aerodinámica', cumple: () => presionMaxima > 15000 && nave.presionDinamica < presionMaxima * 0.97 },
  { texto: 'Carga estructural alta · sigue el vector de velocidad', cumple: () => nave.cargaAerodinamica > CARGA_AVISO },
  { texto: 'Separación de los aceleradores sólidos', cumple: () => nave.etapa === 1 },
  { texto: 'Apagado de los motores principales', cumple: () => nave.etapa === 1 && nave.empuje === 0 },
  { texto: 'Separación del tanque externo', cumple: () => nave.etapa === 2 },
  { texto: 'Línea de Kármán superada · estás en el espacio', cumple: () => nave.altitud > ALTITUD_ESPACIO },
  { texto: 'Combustible de maniobra agotado', cumple: () => nave.etapa === 2 && nave.combustible === 0 },
  { texto: 'Reentrada · el plasma envuelve la nave y corta las comunicaciones', cumple: () => nave.velocidadVertical < 0 && Plasma.intensidad(nave) > 0.3 },
  { texto: 'Bajando hacia la atmósfera · pon la nave de panza: pulsa I o di «reentrada»',
    cumple: () => nave.velocidadVertical < -30 && nave.altitud < 110000 && nave.velocidad.length() > 5000 && nave.modo !== 'reentrada' },
  { texto: 'Temperatura crítica · pon la nave de panza: pulsa I o di «reentrada»', cumple: () => nave.calentamiento > 2 },
  { texto: '¡Órbita alcanzada!', cumple: () => nave.orbita().perigeo > ALTITUD_ESPACIO },
  { get texto() { return `${satelitesCercanos()[0]?.nombre} a la vista`; }, cumple: () => nave.altitud > 60000 && satelitesCercanos().length > 0 },
  { texto: 'Estación espacial a la vista', cumple: () => nave.altitud > 60000 && nave.posicion.distanceTo(escena.espacio.estacion.position) < 30000 },
  { get texto() { return `${nave.motivo} · di «reinicia» o pulsa N`; }, cumple: () => nave.estado === 'destruida' },
];
let hitosCumplidos = new Set();

function satelitesCercanos() {
  return escena.espacio.satelitesReales.filter((satelite) => satelite.modelo.position.distanceTo(nave.posicion) < 20000);
}
const vista = { exterior: false, mirada };
let segundoAnunciado = null;
let instanteAnterior = performance.now();

function ejecutar(intencion) {
  const acciones = {
    DESPEGAR: () => nave.despegar(),
    POTENCIA_MAXIMA: () => nave.ajustarPotencia(1),
    MAS_POTENCIA: () => nave.ajustarPotencia(nave.potencia + 0.25),
    MENOS_POTENCIA: () => nave.ajustarPotencia(nave.potencia - 0.25),
    CORTAR_MOTOR: () => nave.ajustarPotencia(0),
    PILOTO_AUTOMATICO: () => nave.cambiarModo('automatico'),
    PROGRADO: () => nave.cambiarModo('progrado'),
    RETROGRADO: () => nave.cambiarModo('retrogrado'),
    REENTRADA: () => nave.cambiarModo('reentrada'),
    MANTENER: () => nave.cambiarModo('mantener'),
    CAMBIAR_VISTA: () => {
      vista.exterior = !vista.exterior;
      mirada.centrar();
    },
    REINICIAR: () => {
      nave.reiniciar();
      hitosCumplidos = new Set();
      presionMaxima = 0;
    },
  };
  acciones[intencion]();
}

async function empezar({ camara, microfono }) {
  iniciarSonido();
  if (microfono && voz.disponible) voz.activar();
  if (microfono && !voz.disponible) asistente.cambiar('ERROR', 'Este navegador no reconoce voz: usa Chrome');
  if (!camara) return;

  interfaz.mostrarCamara(true, 'Cargando el modelo de gestos…');
  try {
    await gestos.activar();
    interfaz.mostrarGesto('None');
  } catch (error) {
    interfaz.mostrarCamara(true, `Cámara no disponible: ${error.message}`);
  }
}

function leerMandos(dt) {
  const teclas = teclado.ejes();
  nave.ajustarPotencia(nave.potencia + teclas.potencia * dt * 0.5);
  if (gestos.potencia !== null) nave.ajustarPotencia(gestos.potencia);

  const usaTeclado = teclas.cabeceo || teclas.guinada || teclas.alabeo;
  return usaTeclado ? teclas : gestos.mando;
}

function anunciar() {
  presionMaxima = Math.max(presionMaxima, nave.presionDinamica);

  const segundo = Math.ceil(nave.cuentaAtras);
  if (nave.estado === 'cuentaAtras' && segundo !== segundoAnunciado && segundo > 3) {
    hablar(String(segundo));
    segundoAnunciado = segundo;
  }

  for (const hito of HITOS) {
    if (hitosCumplidos.has(hito) || !hito.cumple()) continue;
    hitosCumplidos.add(hito);
    hablar(hito.texto);
    interfaz.avisar(hito.texto);
  }
}

// Al romperse la nave, la cámara sale fuera para ver la explosión desde cierta distancia.
function verExplosion() {
  sonarExplosion(nave.densidadAire);
  vista.exterior = true;
  mirada.centrar();
  mirada.distancia = 300;
}

function bucle(instante) {
  const dt = Math.min(Math.max(instante - instanteAnterior, 0) / 1000, 0.05);
  instanteAnterior = instante;

  gestos.procesar();
  const mando = leerMandos(dt);
  const estabaEntera = nave.estado !== 'destruida';
  nave.actualizar(dt, mando);
  if (estabaEntera && nave.estado === 'destruida') verExplosion();
  anunciar();
  escena.dibujar(nave, mando, vista, dt);
  interfaz.mostrarVuelo(nave, escena.camara, escena.espacio.estacion.position, escena.espacio.satelitesReales, vista.exterior);
  // En la reentrada no hay motor, pero el aire choca contra la nave con un rugido continuo.
  const plasma = Plasma.intensidad(nave);
  actualizarSonido(Math.max(nave.motorEncendido ? Math.max(nave.potencia, 0.3) : 0, plasma * 0.9), Math.max(nave.densidadAire, plasma));

  requestAnimationFrame(bucle);
}

interfaz.esperarCarga(escena.cohete.listo);
// Si la tarjeta gráfica se queda sin memoria, el navegador apaga el 3D: se explica en vez de dejar la pantalla en negro.
document.querySelector('#mundo').addEventListener('webglcontextlost', () => {
  interfaz.mostrarError('La tarjeta gráfica no ha podido con la escena. Recarga la página (F5).');
});
interfaz.alEmpezar = empezar;
interfaz.alConfirmar = () => asistente.recibir('CONFIRMAR');
interfaz.alCancelar = () => asistente.recibir('CANCELAR');
teclado.alPulsar = (intencion) => asistente.recibir(intencion);
gestos.alCambiarGesto = (gesto) => {
  interfaz.mostrarGesto(gesto);
  if (gesto === 'Thumb_Up') asistente.recibir('DESPEGAR');
  if (gesto === 'Victory') asistente.recibir('PILOTO_AUTOMATICO');
};

requestAnimationFrame(bucle);
