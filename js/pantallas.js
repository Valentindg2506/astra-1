import { CARGA_AVISO, RADIO_TIERRA, ETAPAS } from './nave.js';
import { cabeceoGuiado } from './guiado.js';

// Dibujo de las cinco pantallas del salpicadero. Cada función recibe un lienzo de 512×384.

const VERDE = '#7dffb0';
const TENUE = '#3f9a66';
const AMBAR = '#ffb347';
const ROJO = '#ff5d5d';
const ANCHO = 512;
const ALTO = 384;
const MODOS = { mantener: 'MANTENER', progrado: 'PRÓGRADO', retrogrado: 'RETRÓGRADO', reentrada: 'REENTRADA', automatico: 'AUTOMÁTICO' };

function fondo(ctx, titulo, extra = '') {
  ctx.fillStyle = '#050a07';
  ctx.fillRect(0, 0, ANCHO, ALTO);
  ctx.font = '30px "Share Tech Mono", monospace';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = TENUE;
  ctx.textAlign = 'left';
  ctx.fillText(titulo, 20, 30);
  ctx.fillStyle = VERDE;
  ctx.textAlign = 'right';
  ctx.fillText(extra, ANCHO - 20, 30);
  ctx.fillStyle = TENUE;
  ctx.fillRect(20, 52, ANCHO - 40, 2);
}

function filas(ctx, datos, y = 95) {
  ctx.font = '34px "Share Tech Mono", monospace';
  for (const [etiqueta, valor, color = VERDE] of datos) {
    ctx.textAlign = 'left';
    ctx.fillStyle = TENUE;
    ctx.fillText(etiqueta, 20, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = color;
    ctx.fillText(valor, ANCHO - 20, y);
    y += 52;
  }
}

function barra(ctx, x, y, ancho, valor, color = VERDE) {
  ctx.strokeStyle = TENUE;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, ancho, 22);
  ctx.fillStyle = color;
  ctx.fillRect(x + 3, y + 3, (ancho - 6) * Math.min(1, Math.max(0, valor)), 16);
}

export function dibujarVuelo(ctx, nave) {
  const reloj = nave.estado === 'cuentaAtras'
    ? `T-${String(Math.ceil(nave.cuentaAtras)).padStart(2, '0')}`
    : `T+${tiempo(nave.tiempoVuelo)}`;
  fondo(ctx, 'VUELO', reloj);
  filas(ctx, [
    ['ALTITUD', distancia(nave.altitud)],
    ['VELOCIDAD', `${Math.round(nave.velocidad.length())} m/s`],
    ['V.VERTICAL', `${Math.round(nave.velocidadVertical)} m/s`],
    ['ACELERACIÓN', `${nave.fuerzaG.toFixed(1)} G`],
    ['PRESIÓN', `${(nave.presionDinamica / 1000).toFixed(1)} kPa`],
  ]);
}

export function dibujarActitud(ctx, nave) {
  const { cabeceo, alabeo } = nave.actitud();
  const guia = cabeceoGuiado(nave);
  fondo(ctx, 'ACTITUD', `${Math.round(cabeceo)}°`);

  const PIXELES_POR_GRADO = 4;
  ctx.save();
  ctx.beginPath();
  ctx.arc(ANCHO / 2, 220, 150, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(ANCHO / 2, 220);
  ctx.rotate((-alabeo * Math.PI) / 180);
  ctx.translate(0, cabeceo * PIXELES_POR_GRADO);
  ctx.fillStyle = '#1f5f9e';
  ctx.fillRect(-400, -1000, 800, 1000);
  ctx.fillStyle = '#6b4523';
  ctx.fillRect(-400, 0, 800, 1000);
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px "Share Tech Mono", monospace';
  ctx.textAlign = 'left';
  for (let grados = -90; grados <= 90; grados += 10) {
    const y = -grados * PIXELES_POR_GRADO;
    const largo = grados === 0 ? 300 : 60;
    ctx.fillRect(-largo / 2, y - 1, largo, 2);
    if (grados !== 0) ctx.fillText(String(grados), largo / 2 + 6, y);
  }
  ctx.fillStyle = AMBAR;
  ctx.fillRect(-90, -guia * PIXELES_POR_GRADO - 2, 180, 4); // cabeceo que pide la guía
  ctx.restore();

  ctx.fillStyle = AMBAR;
  ctx.fillRect(ANCHO / 2 - 70, 218, 50, 5);
  ctx.fillRect(ANCHO / 2 + 20, 218, 50, 5);
  ctx.fillRect(ANCHO / 2 - 4, 216, 8, 8);
  ctx.font = '26px "Share Tech Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`GUÍA ${Math.round(guia)}°`, 20, 355);
}

export function dibujarMando(ctx, nave, mando) {
  fondo(ctx, 'MANDO', MODOS[nave.modo]);
  ctx.strokeStyle = TENUE;
  ctx.lineWidth = 2;
  ctx.strokeRect(156, 75, 200, 200);
  ctx.fillStyle = TENUE;
  ctx.fillRect(255, 75, 2, 200);
  ctx.fillRect(156, 174, 200, 2);
  ctx.save();
  ctx.translate(256 + mando.guinada * 95, 175 - mando.cabeceo * 95);
  ctx.rotate((mando.alabeo * Math.PI) / 4);
  ctx.fillStyle = AMBAR;
  ctx.fillRect(-22, -5, 44, 10);
  ctx.restore();

  const alerta = nave.cargaAerodinamica > CARGA_AVISO;
  ctx.font = '28px "Share Tech Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = alerta ? ROJO : TENUE;
  ctx.fillText(`CARGA ${Math.round(nave.cargaAerodinamica)} kPa·°`, 20, 310);
  barra(ctx, 20, 335, ANCHO - 40, nave.cargaAerodinamica / 350, alerta ? ROJO : VERDE);
}

export function dibujarMotor(ctx, nave) {
  fondo(ctx, 'MOTOR', ETAPAS[nave.etapa].nombre);
  ctx.font = '30px "Share Tech Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = TENUE;
  ctx.fillText('POTENCIA', 20, 95);
  barra(ctx, 20, 118, ANCHO - 40, nave.potencia);
  ctx.fillStyle = TENUE;
  ctx.fillText('COMBUSTIBLE', 20, 180);
  barra(ctx, 20, 203, ANCHO - 40, nave.combustibleRestante, nave.combustibleRestante < 0.1 ? AMBAR : VERDE);
  filas(ctx, [
    ['EMPUJE', `${Math.round(nave.empuje / 1000)} kN`],
    ['MASA', `${Math.round(nave.masa / 1000)} t`],
  ], 280);
}

export function dibujarOrbita(ctx, nave) {
  const { apogeo, perigeo, anomalia } = nave.orbita();
  fondo(ctx, 'ÓRBITA', perigeo > 100000 ? 'ESTABLE' : 'SUBORBITAL');

  const escala = 70 / RADIO_TIERRA;
  const centro = { x: 170, y: 215 };
  if (apogeo < 3 * RADIO_TIERRA && perigeo > -0.9 * RADIO_TIERRA) {
    const cerca = RADIO_TIERRA + perigeo;
    const lejos = RADIO_TIERRA + apogeo;
    const semieje = (cerca + lejos) / 2;
    const excentricidad = (lejos - cerca) / (lejos + cerca);
    ctx.strokeStyle = VERDE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(centro.x - (semieje - cerca) * escala, centro.y, semieje * escala, Math.sqrt(cerca * lejos) * escala, 0, 0, Math.PI * 2);
    ctx.stroke();

    const radio = (semieje * (1 - excentricidad ** 2)) / (1 + excentricidad * Math.cos(anomalia));
    ctx.fillStyle = AMBAR;
    ctx.beginPath();
    ctx.arc(centro.x + Math.cos(anomalia) * radio * escala, centro.y - Math.sin(anomalia) * radio * escala, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#1f5f9e';
  ctx.beginPath();
  ctx.arc(centro.x, centro.y, 70, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '26px "Share Tech Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = TENUE;
  ctx.fillText('APOGEO', 300, 120);
  ctx.fillText('PERIGEO', 300, 220);
  ctx.fillStyle = VERDE;
  ctx.fillText(apogeo === Infinity ? 'escape' : distancia(apogeo), 300, 155);
  ctx.fillText(perigeo < 0 ? 'bajo tierra' : distancia(perigeo), 300, 255);
}

function distancia(metros) {
  if (Math.abs(metros) < 1000) return `${Math.round(Math.max(0, metros))} m`;
  return `${(metros / 1000).toFixed(1)} km`;
}

function tiempo(segundos) {
  return `${String(Math.floor(segundos / 60)).padStart(2, '0')}:${String(Math.floor(segundos % 60)).padStart(2, '0')}`;
}
