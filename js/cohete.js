import * as THREE from 'three';
import { CENTRO_TIERRA } from './nave.js';
import { cargarModeloNasa, colocar } from './modelos.js';
import { Explosion } from './explosion.js';

// La lanzadera se monta con las medidas reales, en metros, en un sistema propio: el eje X sube por la
// pila desde la base de los aceleradores, el eje Y va del tanque externo hacia el lomo del orbitador y
// el eje Z une los dos aceleradores.
const RADIO_TANQUE = 4.2;
const SEPARACION_ACELERADORES = 6.6;
const BASE_TANQUE = 9.2;
const MORRO_ORBITADOR = 43;
const PANZA_ORBITADOR = RADIO_TANQUE + 0.6;
const CABINA = new THREE.Vector3(MORRO_ORBITADOR - 5, PANZA_ORBITADOR + 4.3, 0);
const COLA_ORBITADOR = MORRO_ORBITADOR - 37.2;
const VIDA_PIEZA_SUELTA = 120;

const brillo = (() => {
  const lienzo = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
  const ctx = lienzo.getContext('2d');
  const degradado = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  degradado.addColorStop(0, '#ffffff');
  degradado.addColorStop(0.3, 'rgba(255,255,255,0.5)');
  degradado.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = degradado;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(lienzo);
})();

// La llama se desvanece de la tobera a la punta.
const desvanecido = (() => {
  const lienzo = Object.assign(document.createElement('canvas'), { width: 4, height: 128 });
  const ctx = lienzo.getContext('2d');
  const degradado = ctx.createLinearGradient(0, 128, 0, 0);
  degradado.addColorStop(0, '#ffffff');
  degradado.addColorStop(0.25, '#aaaaaa');
  degradado.addColorStop(1, '#000000');
  ctx.fillStyle = degradado;
  ctx.fillRect(0, 0, 4, 128);
  return new THREE.CanvasTexture(lienzo);
})();

function materialLuminoso(color, intensidad, mapa = desvanecido) {
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(intensidad),
    map: mapa, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
}

// Chorro de gases que sale de una tobera hacia -X. Los colores pasan de 1 para que el posprocesado los haga brillar.
function crearLlama({ radio, longitud, color, intensidad, diamantes = 0 }) {
  const cono = new THREE.ConeGeometry(radio, longitud, 32, 1, true).translate(0, longitud / 2, 0).rotateZ(Math.PI / 2);
  const llama = new THREE.Group().add(new THREE.Mesh(cono, materialLuminoso(color, intensidad)));
  const nucleo = new THREE.Mesh(cono, materialLuminoso(0xffffff, intensidad * 1.5));
  nucleo.scale.set(0.6, 0.45, 0.45);
  const resplandor = new THREE.Sprite(new THREE.SpriteMaterial({
    map: brillo, color: new THREE.Color(color).multiplyScalar(intensidad), blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  resplandor.scale.setScalar(radio * 3);
  llama.add(nucleo, resplandor);

  // Discos de Mach: zonas brillantes que se repiten en el chorro de los motores de hidrógeno.
  for (let i = 1; i <= diamantes; i++) {
    const disco = new THREE.Sprite(new THREE.SpriteMaterial({ map: brillo, color: new THREE.Color(0xffb070).multiplyScalar(6), blending: THREE.AdditiveBlending, depthWrite: false }));
    disco.position.x = -i * radio * 2.2;
    disco.scale.setScalar(radio * 1.4);
    llama.add(disco);
  }
  return llama;
}

export class Cohete {
  constructor(escena) {
    this.escena = escena;
    this.grupo = new THREE.Group();
    this.pila = new THREE.Group();
    // La pila se gira para que su eje X apunte al morro de la nave (-Z) y la cabina quede en el origen.
    this.pila.rotation.y = Math.PI / 2;
    this.pila.position.copy(CABINA).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2).negate();
    this.grupo.add(this.pila);
    escena.add(this.grupo);

    this.aceleradores = new THREE.Group();
    this.tanque = new THREE.Group();
    this.orbitador = new THREE.Group();
    this.pila.add(this.aceleradores, this.tanque, this.orbitador);
    this.piezasSueltas = [];
    this.fragmentos = [];
    this.explosion = new Explosion();
    this.grupo.add(this.explosion.grupo);
    this.siguienteTobera = 0;
    this.crearLlamas();
    this.listo = this.cargar();
  }

  async cargar() {
    const [orbitador, puertaBabor, puertaEstribor, tanque, acelerador] = await Promise.all([
      cargarModeloNasa('orbitador.glb'),
      cargarModeloNasa('puerta-babor.glb'),
      cargarModeloNasa('puerta-estribor.glb'),
      cargarModeloNasa('tanque-externo.glb'),
      cargarModeloNasa('acelerador-solido.glb'),
    ]);
    // Las puertas de la bahía de carga (el techo del orbitador) vienen en archivos aparte, en las mismas coordenadas.
    orbitador.add(puertaBabor, puertaEstribor);
    orbitador.rotation.x = -Math.PI / 2; // el modelo trae la deriva hacia +Z: se endereza hacia +Y
    colocar(orbitador, [1, 0, 0.5], new THREE.Vector3(MORRO_ORBITADOR, PANZA_ORBITADOR, 0));
    colocar(tanque, [0, 0.5, 0.5], new THREE.Vector3(BASE_TANQUE, 0, 0));
    colocar(acelerador, [0, 0.5, 0.5], new THREE.Vector3(0, 0, -SEPARACION_ACELERADORES));
    const otroAcelerador = acelerador.clone();
    otroAcelerador.position.z += 2 * SEPARACION_ACELERADORES;

    this.orbitador.add(orbitador);
    this.tanque.add(tanque);
    this.aceleradores.add(acelerador, otroAcelerador);

    // Algunas piezas del modelo, como las puertas de la bahía de carga, traen las caras del revés:
    // se dibujan por los dos lados para que no desaparezcan.
    for (const modelo of [orbitador, tanque, acelerador, otroAcelerador]) {
      modelo.traverse((pieza) => {
        if (!pieza.isMesh) return;
        pieza.material.side = THREE.DoubleSide;
        pieza.castShadow = pieza.receiveShadow = true;
      });
    }
  }

  crearLlamas() {
    this.llamasAceleradores = [-SEPARACION_ACELERADORES, SEPARACION_ACELERADORES].map((z) => {
      const llama = crearLlama({ radio: 2.4, longitud: 70, color: 0xffb060, intensidad: 5 });
      llama.position.set(0, 0, z);
      this.aceleradores.add(llama);
      return llama;
    });
    // Los tres motores principales: uno arriba y dos abajo, en la cola del orbitador.
    this.llamasPrincipales = [[PANZA_ORBITADOR + 4, 0], [PANZA_ORBITADOR + 2.1, -1.35], [PANZA_ORBITADOR + 2.1, 1.35]].map(([y, z]) => {
      const llama = crearLlama({ radio: 1.15, longitud: 22, color: 0x9fb8ff, intensidad: 2, diamantes: 4 });
      llama.position.set(COLA_ORBITADOR, y, z);
      this.orbitador.add(llama);
      return llama;
    });
  }

  actualizar(nave, dt, visible) {
    this.grupo.visible = visible;
    this.grupo.position.copy(nave.posicion);
    this.grupo.quaternion.copy(nave.orientacion);
    this.grupo.updateMatrixWorld(true);

    const destruida = nave.estado === 'destruida';
    if (destruida && !this.fragmentos.length) this.explotar(nave);
    if (!destruida && this.fragmentos.length) this.recomponer();
    for (const fragmento of this.fragmentos) this.moverFragmento(fragmento, dt);
    this.explosion.actualizar(dt);

    if (nave.etapa === 0 && !destruida && this.piezasSueltas.length) this.reensamblar();
    if (nave.etapa >= 1 && this.aceleradores.parent === this.pila) this.soltar(this.aceleradores, nave);
    if (nave.etapa === 2 && this.tanque.parent === this.pila) this.soltar(this.tanque, nave);
    for (const pieza of this.piezasSueltas) this.moverPiezaSuelta(pieza, dt);

    // En el vacío los gases se expanden: el chorro se ensancha y se alarga.
    const vacio = 1 - Math.min(1, nave.densidadAire / 1.225);
    const parpadeo = () => 0.92 + Math.random() * 0.16;
    // Los motores de hidrógeno y oxígeno dan una llama casi transparente, que en el vacío apenas se ve.
    for (const llama of this.llamasPrincipales) {
      llama.visible = nave.motorEncendido && nave.etapa < 2;
      llama.scale.set((0.5 + nave.potencia * 0.5) * (1 + vacio * 0.5) * parpadeo(), 1 + vacio * 0.6, 1 + vacio * 0.6);
      llama.traverse((parte) => parte.material && (parte.material.opacity = 1 - vacio * 0.7));
    }
    for (const llama of this.llamasAceleradores) {
      llama.visible = nave.motorEncendido && nave.etapa === 0 && nave.combustible > 0;
      llama.scale.set((1 + vacio) * parpadeo(), 1 + vacio, 1 + vacio);
    }
  }

  soltar(pieza, nave) {
    this.escena.attach(pieza);
    this.piezasSueltas.push({
      pieza,
      velocidad: nave.velocidad.clone().addScaledVector(nave.eje(0, -1, 0), 4),
      giro: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, 0).multiplyScalar(0.1),
      edad: 0,
    });
    for (const llama of pieza === this.aceleradores ? this.llamasAceleradores : []) llama.visible = false;
  }

  // La lanzadera se parte: cada pieza que aún sigue unida sale despedida girando desde el centro de la explosión.
  explotar(nave) {
    this.explosion.detonar(nave.densidadAire);
    const piezas = [this.orbitador, this.tanque, ...this.aceleradores.children.filter((hijo) => !this.llamasAceleradores.includes(hijo))];
    for (const pieza of piezas) {
      if (!this.estaUnida(pieza)) continue;
      this.fragmentos.push({
        pieza,
        posicion: pieza.position.clone(),
        orientacion: pieza.quaternion.clone(),
        velocidad: new THREE.Vector3().randomDirection().multiplyScalar(25 + Math.random() * 35),
        giro: new THREE.Vector3().randomDirection().multiplyScalar(0.4 + Math.random() * 0.8),
      });
    }
  }

  estaUnida(pieza) {
    for (let padre = pieza.parent; padre; padre = padre.parent) if (padre === this.pila) return true;
    return false;
  }

  moverFragmento(fragmento, dt) {
    fragmento.velocidad.multiplyScalar(Math.exp(-0.15 * dt));
    fragmento.pieza.position.addScaledVector(fragmento.velocidad, dt);
    fragmento.pieza.rotateOnAxis(fragmento.giro.clone().normalize(), fragmento.giro.length() * dt);
  }

  recomponer() {
    for (const { pieza, posicion, orientacion } of this.fragmentos) {
      pieza.position.copy(posicion);
      pieza.quaternion.copy(orientacion);
    }
    this.fragmentos = [];
  }

  reensamblar() {
    for (const { pieza } of this.piezasSueltas) {
      this.pila.add(pieza);
      pieza.position.set(0, 0, 0);
      pieza.quaternion.identity();
      pieza.visible = true;
    }
    this.piezasSueltas = [];
  }

  moverPiezaSuelta(suelta, dt) {
    const { pieza, velocidad, giro } = suelta;
    const haciaTierra = CENTRO_TIERRA.clone().sub(pieza.position).normalize();
    velocidad.addScaledVector(haciaTierra, 9.8 * dt);
    pieza.position.addScaledVector(velocidad, dt);
    pieza.rotateX(giro.x * dt).rotateY(giro.y * dt);
    suelta.edad += dt;
    pieza.visible = suelta.edad < VIDA_PIEZA_SUELTA;
  }

  // Punto del que sale el humo: los aceleradores (uno cada vez) mientras arden; si no, los motores principales.
  posicionTobera(nave) {
    if (nave.etapa > 0) return this.llamasPrincipales[0].getWorldPosition(new THREE.Vector3());
    this.siguienteTobera = 1 - this.siguienteTobera;
    return this.llamasAceleradores[this.siguienteTobera].getWorldPosition(new THREE.Vector3());
  }
}
