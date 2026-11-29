import * as THREE from 'three';
import { direccionGuiada, PERIGEO_OBJETIVO } from './guiado.js';

export const RADIO_TIERRA = 6371000;
export const ALTITUD_ESPACIO = 100000; // línea de Kármán
export const CENTRO_TIERRA = new THREE.Vector3(0, -RADIO_TIERRA, 0);

export const MU_TIERRA = 3.986e14; // constante gravitatoria · masa de la Tierra
const G0 = 9.81;
// La cabina del orbitador está a 38 m sobre la base de los aceleradores, y estos sobre la plataforma móvil de 7,6 m.
export const ALTURA_CABINA = 45.6;

// Lanzadera de unas 2.100 t, en tres fases. Los motores principales funcionan desde el despegue: en la
// primera fase se suma su empuje al de los aceleradores, y al soltarlos al tanque externo le quedan unas 500 t.
export const ETAPAS = [
  { nombre: 'ACELERADORES', masaVacia: 180000, combustible: 1100000, empuje: 30e6, impulso: 280 },
  { nombre: 'TANQUE EXTERNO', masaVacia: 27000, combustible: 680000, empuje: 6.8e6, impulso: 452 },
  { nombre: 'MANIOBRA ORBITAL', masaVacia: 0, combustible: 10000, empuje: 53000, impulso: 316 },
];
const MASA_ORBITADOR = 95000;
const PAUSA_SEPARACION = 3;
const ALTITUD_MECO = 80000;
const G_MAXIMAS = 3; // el ordenador de vuelo limita la aceleración, como en la lanzadera real
// Coeficiente de arrastre · área (m²): de morro la nave corta el aire; de panza, frena con toda su superficie inferior.
const ARRASTRE_DE_MORRO = 15;
const ARRASTRE_DE_PANZA = 200;
const ANGULO_DE_REENTRADA = 40 * (Math.PI / 180);

// Mandos fly-by-wire: la palanca pide una velocidad de giro y, al soltarla, la nave mantiene la actitud.
const GIRO_MAXIMO = 0.15; // rad/s en cabeceo y guiñada
const ALABEO_MAXIMO = 0.3;
const AUTORIDAD_TOBERAS = 0.25; // aceleración angular con el motor encendido (rad/s²)
const AUTORIDAD_PROPULSORES = 0.12; // propulsores de maniobra, siempre disponibles

export const CARGA_AVISO = 150; // presión dinámica (kPa) · ángulo de ataque (grados)
const CARGA_ROTURA = 350;
// Calentamiento por compresión del aire delante de la nave: crece con √densidad · velocidad³. Se expresa
// en «unidades de reentrada»: 1 es el calor típico de la lanzadera volviendo de órbita a unos 70 km.
const CALOR_DE_REENTRADA = 4e9;
const CALOR_DESTRUCTIVO = 4;
const VELOCIDAD_CHOQUE = 10;
const CUENTA_ATRAS = 10;
const ENCENDIDO_MOTORES = 3;
const GRADOS = 180 / Math.PI;

export class Nave {
  constructor() {
    this.posicion = new THREE.Vector3();
    this.velocidad = new THREE.Vector3();
    this.orientacion = new THREE.Quaternion();
    this.actitudObjetivo = new THREE.Quaternion();
    this.giro = new THREE.Vector3();
    this.reiniciar();
  }

  reiniciar() {
    this.posicion.set(0, ALTURA_CABINA, 0);
    this.velocidad.set(0, 0, 0);
    // Morro hacia el cielo y espalda hacia el oeste: al bajar el morro, la nave se inclina hacia el este.
    this.orientacion.setFromEuler(new THREE.Euler(Math.PI / 2, -Math.PI / 2, 0, 'YXZ'));
    this.actitudObjetivo.copy(this.orientacion);
    this.giro.set(0, 0, 0);
    this.etapa = 0;
    this.combustible = ETAPAS[0].combustible;
    this.separacion = 0;
    this.potencia = 0;
    this.empuje = 0;
    this.fuerzaG = 1;
    this.cargaAerodinamica = 0;
    this.modo = 'mantener';
    this.estado = 'plataforma';
    this.motivo = '';
    this.cuentaAtras = 0;
    this.tiempoVuelo = 0;
  }

  get masa() {
    const etapasRestantes = ETAPAS.slice(this.etapa + 1).reduce((suma, etapa) => suma + etapa.masaVacia + etapa.combustible, 0);
    return MASA_ORBITADOR + ETAPAS[this.etapa].masaVacia + this.combustible + etapasRestantes;
  }

  get combustibleRestante() {
    return this.combustible / ETAPAS[this.etapa].combustible;
  }

  get altitud() {
    return this.posicion.distanceTo(CENTRO_TIERRA) - RADIO_TIERRA - ALTURA_CABINA;
  }

  get densidadAire() {
    return 1.225 * Math.exp(-Math.max(0, this.altitud) / 8500);
  }

  get calentamiento() {
    return (Math.sqrt(this.densidadAire) * this.velocidad.length() ** 3) / CALOR_DE_REENTRADA;
  }

  get presionDinamica() {
    return 0.5 * this.densidadAire * this.velocidad.lengthSq();
  }

  get gravedad() {
    return MU_TIERRA / this.posicion.distanceToSquared(CENTRO_TIERRA);
  }

  get velocidadVertical() {
    return this.velocidad.dot(this.vertical());
  }

  get motorEncendido() {
    return this.empuje > 0 || (this.estado === 'cuentaAtras' && this.cuentaAtras <= ENCENDIDO_MOTORES);
  }

  vertical() {
    return this.posicion.clone().sub(CENTRO_TIERRA).normalize();
  }

  eje(x, y, z) {
    return new THREE.Vector3(x, y, z).applyQuaternion(this.orientacion);
  }

  actitud() {
    const arriba = this.vertical();
    return {
      cabeceo: Math.asin(THREE.MathUtils.clamp(this.eje(0, 0, -1).dot(arriba), -1, 1)) * GRADOS,
      alabeo: Math.atan2(-this.eje(1, 0, 0).dot(arriba), this.eje(0, 1, 0).dot(arriba)) * GRADOS,
    };
  }

  // Puntos más alto y más bajo de la trayectoria si se apagara el motor ahora,
  // y ángulo de la nave medido desde el perigeo (anomalía verdadera).
  orbita() {
    const radio = this.posicion.clone().sub(CENTRO_TIERRA);
    const distancia = radio.length();
    const energia = this.velocidad.lengthSq() / 2 - MU_TIERRA / distancia;
    if (energia >= 0) return { apogeo: Infinity, perigeo: Infinity, anomalia: 0 };

    const haciaPerigeo = radio.clone().multiplyScalar(this.velocidad.lengthSq() - MU_TIERRA / distancia)
      .addScaledVector(this.velocidad, -radio.dot(this.velocidad))
      .divideScalar(MU_TIERRA);
    const excentricidad = haciaPerigeo.length();
    const semieje = -MU_TIERRA / (2 * energia);
    let anomalia = excentricidad > 1e-6 ? radio.angleTo(haciaPerigeo) : 0;
    if (radio.dot(this.velocidad) < 0) anomalia = 2 * Math.PI - anomalia;
    return {
      apogeo: semieje * (1 + excentricidad) - RADIO_TIERRA,
      perigeo: semieje * (1 - excentricidad) - RADIO_TIERRA,
      anomalia,
    };
  }

  despegar() {
    if (this.estado !== 'plataforma') return;
    this.estado = 'cuentaAtras';
    this.cuentaAtras = CUENTA_ATRAS;
  }

  ajustarPotencia(valor) {
    this.potencia = THREE.MathUtils.clamp(valor, 0, 1);
  }

  cambiarModo(modo) {
    this.modo = modo;
    this.actitudObjetivo.copy(this.orientacion);
  }

  actualizar(dt, mando) {
    if (this.estado === 'cuentaAtras') {
      const antes = this.cuentaAtras;
      this.cuentaAtras -= dt;
      if (antes > ENCENDIDO_MOTORES && this.cuentaAtras <= ENCENDIDO_MOTORES) this.potencia = 1;
      if (this.cuentaAtras <= 0) this.estado = 'vuelo';
    }
    if (this.estado === 'destruida') this.caerRestos(dt);
    if (this.estado !== 'vuelo') return;

    this.tiempoVuelo += dt;
    if (this.modo === 'automatico' && this.orbita().perigeo > PERIGEO_OBJETIVO) {
      this.potencia = 0;
      this.cambiarModo('progrado');
    }
    this.quemarCombustible(dt);
    this.orientar(dt, mando);
    this.mover(dt);
    this.comprobarEstructura();
  }

  quemarCombustible(dt) {
    // Los aceleradores se sueltan al agotarse. El tanque externo, al apagar los motores principales fuera de la
    // atmósfera (el MECO): a partir de ahí el orbitador sigue solo, que es lo que está preparado para volver.
    const agotada = this.combustible === 0 || (this.etapa === 1 && this.potencia === 0 && this.altitud > ALTITUD_MECO);
    this.separacion = agotada && this.etapa < ETAPAS.length - 1 ? this.separacion + dt : 0;
    if (this.separacion >= PAUSA_SEPARACION) {
      this.etapa++;
      this.combustible = ETAPAS[this.etapa].combustible;
      this.separacion = 0;
    }
    const etapa = ETAPAS[this.etapa];
    this.empuje = this.combustible > 0 ? Math.min(etapa.empuje * this.potencia, G_MAXIMAS * G0 * this.masa) : 0;
    this.combustible = Math.max(0, this.combustible - (this.empuje / (etapa.impulso * G0)) * dt);
  }

  orientar(dt, mando) {
    const pilotando = Math.abs(mando.cabeceo) + Math.abs(mando.guinada) + Math.abs(mando.alabeo) > 0.02;
    let giroDeseado;
    if (pilotando) {
      // Tocar los mandos desconecta cualquier automatismo, como en un avión.
      if (this.modo !== 'mantener') this.modo = 'mantener';
      giroDeseado = new THREE.Vector3(mando.cabeceo * GIRO_MAXIMO, -mando.guinada * GIRO_MAXIMO, -mando.alabeo * ALABEO_MAXIMO);
      this.actitudObjetivo.copy(this.orientacion);
    } else {
      if (this.modo === 'progrado' && this.velocidad.length() > 10) this.apuntarA(this.velocidad.clone().normalize());
      if (this.modo === 'retrogrado' && this.velocidad.length() > 10) this.apuntarA(this.velocidad.clone().normalize().negate());
      if (this.modo === 'reentrada' && this.velocidad.length() > 10) this.apuntarA(this.direccionDeReentrada());
      if (this.modo === 'automatico') this.apuntarA(direccionGuiada(this));
      giroDeseado = this.giroHaciaObjetivo();
    }

    const cambio = giroDeseado.sub(this.giro).clampLength(0, this.autoridad * dt);
    this.giro.add(cambio);
    const angulo = this.giro.length() * dt;
    if (angulo > 0) {
      this.orientacion.multiply(new THREE.Quaternion().setFromAxisAngle(this.giro.clone().normalize(), angulo));
    }
  }

  get autoridad() {
    return (this.empuje > 0 ? AUTORIDAD_TOBERAS : 0) + AUTORIDAD_PROPULSORES;
  }

  // Morro 40° por encima de la trayectoria, como entraba la lanzadera: la panza recibe el calor y frena la nave.
  direccionDeReentrada() {
    const avance = this.velocidad.clone().normalize();
    const eje = new THREE.Vector3().crossVectors(avance, this.vertical()).normalize();
    return avance.applyAxisAngle(eje, ANGULO_DE_REENTRADA);
  }

  apuntarA(direccion) {
    const giro = new THREE.Quaternion().setFromUnitVectors(this.eje(0, 0, -1), direccion);
    this.actitudObjetivo.copy(giro.multiply(this.orientacion));
  }

  // Velocidad de giro (en ejes de la nave) que lleva a la actitud objetivo sin pasarse.
  giroHaciaObjetivo() {
    const error = this.orientacion.clone().invert().multiply(this.actitudObjetivo);
    if (error.w < 0) error.set(-error.x, -error.y, -error.z, -error.w);
    const angulo = 2 * Math.acos(Math.min(1, error.w));
    const eje = new THREE.Vector3(error.x, error.y, error.z);
    if (eje.lengthSq() < 1e-12) return eje;

    const frenada = Math.sqrt(2 * this.autoridad * angulo) * 0.7;
    return eje.normalize().multiplyScalar(Math.min(GIRO_MAXIMO, frenada, 2 * angulo));
  }

  mover(dt) {
    const ataque = this.velocidad.length() > 1 ? this.eje(0, 0, -1).angleTo(this.velocidad) : 0;
    const area = ARRASTRE_DE_MORRO + (ARRASTRE_DE_PANZA - ARRASTRE_DE_MORRO) * Math.sin(ataque);
    const arrastre = this.velocidad.clone().multiplyScalar(-0.5 * this.densidadAire * this.velocidad.length() * area);
    // El orbitador, con sus alas, planea: de panza la sustentación es parecida al arrastre y lo mantiene en aire fino.
    if (this.etapa === ETAPAS.length - 1 && this.velocidad.length() > 1) {
      const arriba = this.eje(0, 1, 0).projectOnVector(this.velocidad).negate().add(this.eje(0, 1, 0)).normalize();
      arrastre.addScaledVector(arriba, arrastre.length() * Math.sin(2 * ataque));
    }
    const fuerzas = this.eje(0, 0, -1).multiplyScalar(this.empuje).add(arrastre);

    const aceleracion = fuerzas.divideScalar(this.masa);
    this.fuerzaG = aceleracion.length() / G0;
    aceleracion.addScaledVector(this.vertical(), -this.gravedad);

    this.velocidad.addScaledVector(aceleracion, dt);
    this.posicion.addScaledVector(this.velocidad, dt);
    if (this.altitud <= 0) this.tocarSuelo();
  }

  // Volar de lado a mucha presión dinámica parte el cohete. El orbitador solo, sin el tanque, está hecho
  // para entrar en la atmósfera de panza, así que en esa fase solo cuenta el calor.
  comprobarEstructura() {
    const velocidad = this.velocidad.length();
    const ataque = velocidad > 30 ? this.eje(0, 0, -1).angleTo(this.velocidad) * GRADOS : 0;
    this.cargaAerodinamica = this.etapa === ETAPAS.length - 1 ? 0 : (this.presionDinamica / 1000) * ataque;
    if (this.cargaAerodinamica > CARGA_ROTURA) this.destruir('Rotura estructural: ángulo de ataque excesivo');
    if (this.calentamiento > CALOR_DESTRUCTIVO) this.destruir('Desintegración por el calor: la reentrada era demasiado empinada');
  }

  tocarSuelo() {
    if (this.velocidad.length() > VELOCIDAD_CHOQUE) {
      this.destruir('Impacto contra el suelo');
      return;
    }
    this.posicion.copy(CENTRO_TIERRA).addScaledVector(this.vertical(), RADIO_TIERRA + ALTURA_CABINA);
    this.velocidad.set(0, 0, 0);
    this.fuerzaG = 1;
  }

  // Tras la explosión los restos siguen su trayectoria, frenados por el aire, hasta llegar al suelo.
  caerRestos(dt) {
    if (this.altitud <= 0) {
      this.velocidad.set(0, 0, 0);
      return;
    }
    const arrastre = Math.exp(-this.densidadAire * this.velocidad.length() * 0.002 * dt);
    this.velocidad.multiplyScalar(arrastre).addScaledVector(this.vertical(), -this.gravedad * dt);
    this.posicion.addScaledVector(this.velocidad, dt);
  }

  destruir(motivo) {
    this.estado = 'destruida';
    this.motivo = motivo;
    this.empuje = 0;
  }
}
