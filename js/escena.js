import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RADIO_TIERRA } from './nave.js';
import { crearCielo } from './atmosfera.js';
import { Tierra } from './tierra.js';
import { crearTerreno } from './terreno.js';
import { crearEdificios } from './edificios.js';
import { plantarVegetacion } from './vegetacion.js';
import { crearPlataforma } from './plataforma.js';
import { Humo } from './humo.js';
import { Cohete } from './cohete.js';
import { Espacio } from './espacio.js';
import { Cabina } from './cabina.js';
import { Plasma } from './plasma.js';

const DIRECCION_SOL = new THREE.Vector3(-0.6, 0.55, 0.35).normalize(); // sol de tarde, desde el oeste
const ALTURA_SOMBRAS = 3000; // más arriba las sombras de la plataforma ya no se distinguen

export class Escena {
  constructor(lienzo) {
    this.renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, logarithmicDepthBuffer: true });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.autoClear = false;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.escena = new THREE.Scene();
    this.escena.fog = new THREE.FogExp2(0xffffff, 0);
    this.camara = new THREE.PerspectiveCamera(60, 1, 0.5, 1e9);

    // El posprocesado hace que lo muy brillante (el sol, las llamas) deslumbre como en una cámara real.
    this.composicion = new EffectComposer(this.renderer);
    this.composicion.addPass(new RenderPass(this.escena, this.camara));
    this.composicion.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.35, 0.4, 3));
    this.composicion.addPass(new OutputPass());

    this.cielo = crearCielo(DIRECCION_SOL);
    this.tierra = new Tierra(this.escena, DIRECCION_SOL);
    this.terreno = crearTerreno(this.renderer.capabilities.getMaxAnisotropy());
    this.plataforma = crearPlataforma();
    this.edificios = crearEdificios();
    this.humo = new Humo();
    this.cohete = new Cohete(this.escena);
    this.espacio = new Espacio(this.escena, DIRECCION_SOL);
    this.cabina = new Cabina(DIRECCION_SOL);
    this.plasma = new Plasma();
    this.escena.add(this.cielo, this.terreno, this.plataforma, this.edificios, this.humo.grupo, this.plasma.grupo);
    this.reflejos = this.crearReflejos();
    this.vegetacion = new THREE.Group();
    this.escena.add(this.vegetacion);
    // Los árboles se plantan sobre la capa de satélite de 8 km en cuanto terminan de llegar sus imágenes.
    const capaDetallada = this.terreno.children.find((capa) => capa.userData.zoom === 15);
    plantarVegetacion(capaDetallada).then((arboles) => this.vegetacion.add(arboles))
      .catch((error) => console.warn('No se ha podido plantar la vegetación', error));

    this.crearLuces();
    this.crearNubes();
    this.ajustarTamano();
    addEventListener('resize', () => this.ajustarTamano());
  }

  ajustarTamano() {
    this.renderer.setSize(innerWidth, innerHeight);
    this.composicion.setSize(innerWidth, innerHeight);
    this.camara.aspect = innerWidth / innerHeight;
    this.camara.updateProjectionMatrix();
    this.cabina.ajustarTamano(this.camara.aspect);
    this.humo.ajustarEscala(innerHeight, this.camara);
  }

  // El sol proyecta sombras en una zona de 200 m alrededor de la lanzadera (la torre sobre la nave, la nave
  // sobre la plataforma).
  crearLuces() {
    this.sol = new THREE.DirectionalLight(0xfff2e0, 2.8);
    this.sol.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sol.shadow.camera, { left: -100, right: 100, top: 100, bottom: -100, near: 10, far: 2000 });
    this.sol.shadow.bias = -0.0005;
    this.ambiente = new THREE.HemisphereLight(0xa8c8ff, 0x4a4030, 0.6);
    this.escena.add(this.sol, this.sol.target, this.ambiente);
  }

  // Los materiales metálicos y pintados reflejan el cielo, como en la realidad.
  crearReflejos() {
    const generador = new THREE.PMREMGenerator(this.renderer);
    const domo = crearCielo(DIRECCION_SOL);
    domo.material.uniforms.uColorHorizonte.value.setRGB(0.6, 0.75, 0.95);
    const reflejos = generador.fromScene(new THREE.Scene().add(domo), 0, 0.1, 5000).texture;
    generador.dispose();
    return reflejos;
  }

  // Cúmulos sueltos a baja altura, alrededor de la plataforma.
  crearNubes() {
    const material = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(dibujarNube()), depthWrite: false, fog: true });
    this.nubes = new THREE.Group();
    for (let i = 0; i < 90; i++) {
      const nube = new THREE.Sprite(material);
      const distancia = 3000 + Math.random() * 45000;
      const angulo = Math.random() * Math.PI * 2;
      const x = Math.cos(angulo) * distancia;
      const z = Math.sin(angulo) * distancia;
      const tamano = 600 + Math.random() * 1400;
      nube.position.set(x, 1200 + Math.random() * 800 - (x * x + z * z) / (2 * RADIO_TIERRA), z);
      nube.scale.set(tamano * 1.8, tamano, 1);
      this.nubes.add(nube);
    }
    this.escena.add(this.nubes);
  }

  dibujar(nave, mando, vista, dt) {
    const altitud = Math.max(0, nave.altitud);
    const neblina = this.cielo.material.uniforms.uColorHorizonte.value;

    this.colocarCamara(nave, vista);
    this.cielo.position.copy(this.camara.position);
    this.cielo.material.uniforms.uArriba.value.copy(nave.vertical());
    this.cielo.material.uniforms.uAltitud.value = altitud;
    neblina.setRGB(0.6, 0.75, 0.95).multiplyScalar(Math.exp(-altitud / 25000));
    this.escena.fog.color.copy(neblina);
    this.escena.fog.density = Math.exp(-altitud / 8500) / 40000;

    this.tierra.actualizar(altitud);
    this.plataforma.visible = altitud < 20000;
    this.vegetacion.visible = altitud < 8000;
    // Las imágenes de satélite solo sirven cerca del suelo: al subir se desvanecen y queda el globo en 3D.
    const terreno = 1 - THREE.MathUtils.smoothstep(altitud, 30000, 90000);
    this.terreno.visible = terreno > 0.01;
    for (const capa of this.terreno.children) capa.material.opacity = terreno;
    this.escena.environment = altitud < 40000 ? this.reflejos : null;
    this.sol.castShadow = altitud < ALTURA_SOMBRAS;
    this.sol.target.position.copy(nave.posicion);
    this.sol.position.copy(nave.posicion).addScaledVector(DIRECCION_SOL, 1000);
    this.nubes.children[0].material.opacity = 1 - THREE.MathUtils.smoothstep(altitud, 3000, 8000);
    // En el suelo ilumina el cielo; en órbita, la luz que refleja la Tierra.
    this.ambiente.intensity = 0.6 - 0.25 * THREE.MathUtils.smoothstep(altitud, 0, 60000);

    this.cohete.actualizar(nave, dt, vista.exterior);
    this.humo.actualizar(dt, nave, this.cohete.posicionTobera(nave));
    this.plasma.actualizar(nave, dt);
    this.espacio.actualizar(this.camara, altitud, nave.tiempoVuelo);

    this.renderer.clear();
    this.composicion.render(dt);
    if (vista.exterior) return;
    this.cabina.actualizar(dt, nave, mando, this.camara.quaternion.clone().premultiply(nave.orientacion.clone().invert()));
    this.cabina.dibujar(this.renderer);
  }

  colocarCamara(nave, { exterior, mirada }) {
    const vibracion = (nave.motorEncendido ? 0.0008 + nave.presionDinamica / 3e7 : 0) + Plasma.intensidad(nave) * 0.004;
    if (exterior) {
      this.colocarCamaraExterior(nave, mirada);
    } else {
      this.camara.position.copy(nave.posicion);
      this.camara.quaternion.copy(nave.orientacion).multiply(mirada.orientacion);
    }
    this.camara.rotateX((Math.random() - 0.5) * vibracion);
    this.camara.rotateY((Math.random() - 0.5) * vibracion);
  }

  // Cámara que mira la lanzadera desde el oeste, con el lomo del orbitador de frente como en las fotos.
  // El ratón la hace girar alrededor y la rueda la acerca.
  colocarCamaraExterior(nave, mirada) {
    const arriba = nave.vertical();
    const este = new THREE.Vector3(arriba.y, -arriba.x, 0).normalize();
    const sur = new THREE.Vector3().crossVectors(este, arriba);
    const horizontal = Math.cos(mirada.inclinacion);
    const giro = mirada.giro - Math.PI / 2;
    const direccion = sur.multiplyScalar(Math.cos(giro) * horizontal)
      .addScaledVector(este, Math.sin(giro) * horizontal)
      .addScaledVector(arriba, Math.sin(mirada.inclinacion));
    const centro = nave.posicion.clone().addScaledVector(nave.eje(0, 0, 1), 15).addScaledVector(nave.eje(0, -1, 0), 6);

    this.camara.position.copy(centro).addScaledVector(direccion, mirada.distancia);
    this.camara.up.copy(arriba);
    this.camara.lookAt(centro);
  }
}

function dibujarNube() {
  const lienzo = Object.assign(document.createElement('canvas'), { width: 256, height: 128 });
  const ctx = lienzo.getContext('2d');
  for (let i = 0; i < 14; i++) {
    const x = 50 + Math.random() * 156;
    const y = 55 + Math.random() * 30;
    const radio = 20 + Math.random() * 30;
    const degradado = ctx.createRadialGradient(x, y - radio / 3, 0, x, y, radio);
    degradado.addColorStop(0, 'rgba(255,255,255,0.9)');
    degradado.addColorStop(0.6, 'rgba(235,240,248,0.5)');
    degradado.addColorStop(1, 'rgba(220,228,240,0)');
    ctx.fillStyle = degradado;
    ctx.fillRect(0, 0, 256, 128);
  }
  return lienzo;
}
