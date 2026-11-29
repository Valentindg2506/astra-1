import { direccionGuiada } from './guiado.js';
import { ETAPAS } from './nave.js';

const ESTADOS_ASISTENTE = {
  IDLE: 'En espera',
  LISTENING: 'Escuchando',
  PROCESSING: 'Procesando',
  CONFIRMATION_REQUIRED: 'Esperando confirmación',
  EXECUTED: 'Orden ejecutada',
  ERROR: 'Error',
};

const GESTOS = {
  None: '—',
  Open_Palm: '✋ Mano abierta',
  Closed_Fist: '✊ Puño · palanca suelta',
  Thumb_Up: '👍 Pulgar arriba · despegar',
  Thumb_Down: '👎 Pulgar abajo',
  Victory: '✌️ Victoria · piloto automático',
  Pointing_Up: '☝️ Índice arriba',
  ILoveYou: '🤟',
};

const ALTITUD_ESCALA = 150000;

const $ = (selector) => document.querySelector(selector);

export class Interfaz {
  constructor() {
    this.alEmpezar = () => {};
    this.alConfirmar = () => {};
    this.alCancelar = () => {};

    $('#empezar').addEventListener('click', () => {
      $('#inicio').hidden = true;
      this.alEmpezar({ camara: $('#usar-camara').checked, microfono: $('#usar-microfono').checked });
    });
    $('#confirmar').addEventListener('click', () => this.alConfirmar());
    $('#cancelar').addEventListener('click', () => this.alCancelar());
  }

  // El botón de inicio espera a que se hayan descargado los modelos 3D.
  esperarCarga(carga) {
    carga
      .then(() => Object.assign($('#empezar'), { disabled: false, textContent: 'Entrar en la cabina' }))
      .catch(() => Object.assign($('#empezar'), { disabled: false, textContent: 'Entrar (sin conexión con los modelos de la NASA)' }));
  }

  mostrarVuelo(nave, camara, estacion, satelites, exterior) {
    $('#marcador-nave').style.bottom = `${Math.min(100, Math.sqrt(Math.max(0, nave.altitud) / ALTITUD_ESCALA) * 100)}%`;
    $('#hud').hidden = exterior;
    $('#telemetria').hidden = !exterior;
    if (exterior) this.mostrarTelemetria(nave);
    else this.mostrarHud(nave, camara, estacion, satelites);
  }

  // Marcas proyectadas en el cristal: hacia dónde va la nave, hacia dónde debería apuntar y dónde está la estación.
  mostrarHud(nave, camara, estacion, satelites) {
    const enVuelo = nave.estado === 'vuelo';
    colocar($('#hud-velocidad'), enVuelo && nave.velocidad.length() > 20 && nave.velocidad.clone().normalize(), camara);
    colocar($('#hud-guia'), enVuelo && (nave.modo === 'automatico' || nave.modo === 'mantener') && nave.etapa < 2 && direccionGuiada(nave), camara);

    const haciaEstacion = estacion.clone().sub(camara.position);
    const distancia = haciaEstacion.length();
    colocar($('#hud-estacion'), nave.altitud > 60000 && distancia < 2e6 && haciaEstacion.normalize(), camara);
    $('#distancia-estacion').textContent = formatearDistancia(distancia);

    // El satélite más cercano, con su nombre.
    const cercano = satelites.reduce((mejor, satelite) =>
      (!mejor || satelite.modelo.position.distanceTo(camara.position) < mejor.modelo.position.distanceTo(camara.position) ? satelite : mejor), null);
    const haciaSatelite = cercano.modelo.position.clone().sub(camara.position);
    const distanciaSatelite = haciaSatelite.length();
    colocar($('#hud-satelite'), nave.altitud > 60000 && distanciaSatelite < 500000 && haciaSatelite.normalize(), camara);
    $('#nombre-satelite').textContent = cercano.nombre;
    $('#distancia-satelite').textContent = formatearDistancia(distanciaSatelite);
  }

  // Rótulo como el de las retransmisiones de lanzamientos.
  mostrarTelemetria(nave) {
    const segundos = nave.estado === 'cuentaAtras' ? Math.ceil(nave.cuentaAtras) : Math.floor(nave.tiempoVuelo);
    const signo = nave.estado === 'cuentaAtras' ? '-' : '+';
    $('#tel-reloj').textContent = `T${signo} ${String(Math.floor(segundos / 60)).padStart(2, '0')}:${String(segundos % 60).padStart(2, '0')}`;
    $('#tel-etapa').textContent = ETAPAS[nave.etapa].nombre;
    $('#tel-velocidad').textContent = `${Math.round(nave.velocidad.length() * 3.6).toLocaleString('es-ES')} km/h`;
    $('#tel-altitud').textContent = `${(Math.max(0, nave.altitud) / 1000).toFixed(1)} km`;
  }

  mostrarAsistente(estado, mensaje) {
    $('#asistente').dataset.estado = estado;
    $('#estado-codigo').textContent = estado;
    $('#estado-texto').textContent = ESTADOS_ASISTENTE[estado];
    $('#asistente-mensaje').textContent = mensaje;
    $('#confirmacion').hidden = estado !== 'CONFIRMATION_REQUIRED';
  }

  mostrarTranscripcion(texto, confianza) {
    $('#transcripcion').textContent = `Has dicho: «${texto}» · confianza ${confianza.toFixed(2)}`;
  }

  mostrarCamara(activa, texto) {
    $('#camara').hidden = !activa;
    $('#gesto').textContent = texto;
  }

  mostrarGesto(gesto) {
    $('#gesto').textContent = `Gesto: ${GESTOS[gesto] ?? gesto}`;
  }

  // Aviso que se queda en pantalla, para fallos que el jugador debe ver.
  mostrarError(texto) {
    const aviso = $('#aviso');
    aviso.textContent = texto;
    aviso.classList.add('fijo');
  }

  avisar(texto) {
    const aviso = $('#aviso');
    aviso.textContent = texto;
    aviso.classList.remove('visible');
    void aviso.offsetWidth; // reinicia la animación
    aviso.classList.add('visible');
  }
}

function colocar(elemento, direccion, camara) {
  const punto = direccion && camara.position.clone().addScaledVector(direccion, 1000).project(camara);
  elemento.hidden = !punto || punto.z > 1 || Math.abs(punto.x) > 0.95 || Math.abs(punto.y) > 0.95;
  if (elemento.hidden) return;
  elemento.style.left = `${(punto.x + 1) * 50}%`;
  elemento.style.top = `${(1 - punto.y) * 50}%`;
}

function formatearDistancia(metros) {
  return metros < 10000 ? `${Math.round(metros)} m` : `${Math.round(metros / 1000)} km`;
}
