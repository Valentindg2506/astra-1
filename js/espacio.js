import * as THREE from 'three';
import { RADIO_TIERRA, CENTRO_TIERRA, MU_TIERRA } from './nave.js';
import { cargarModeloNasa, colocar } from './modelos.js';

const TEXTURAS = 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/textures/';
const DISTANCIA_FONDO = 3e8;
const DISTANCIA_LUNA = 3.844e8;
const RADIO_LUNA = 1.737e6;

// Órbita de la Estación Espacial Internacional en el juego: un poco más alta que la del piloto automático
// y colocada para que, unos diez minutos después del despegue, quede unos kilómetros por delante de la nave.
const ALTITUD_ESTACION = 140000;
const RADIO_ESTACION = RADIO_TIERRA + ALTITUD_ESTACION;
const VELOCIDAD_ANGULAR_ESTACION = Math.sqrt(MU_TIERRA / RADIO_ESTACION ** 3);
const FASE_ESTACION = 0.2758 - VELOCIDAD_ANGULAR_ESTACION * 600;
const ESCALA_ESTACION = 2.4; // el modelo de la NASA mide 45 m; la estación real, unos 109 m de lado a lado

// Satélites reales de la NASA, a su tamaño real (largo mayor, en metros). Se colocan en órbitas cercanas a la de
// llegada del piloto automático, por delante y por detrás de la nave, para que se crucen con ella. La deriva
// lateral hace que pasen a unos kilómetros de distancia, sin chocar.
export const SATELITES = [
  { nombre: 'Telescopio espacial Hubble', archivo: 'hubble.glb', tamano: 13, altitud: 137000, adelanto: 0.0015, deriva: 0.0002 },
  { nombre: 'Landsat 8', archivo: 'landsat-8.glb', tamano: 10, altitud: 133000, adelanto: -0.002, deriva: -0.0003 },
  { nombre: 'CloudSat', archivo: 'cloudsat.glb', tamano: 5, altitud: 139000, adelanto: 0.004, deriva: 0.0004 },
  { nombre: 'Satélite de comunicaciones TDRS', archivo: 'tdrs.glb', tamano: 21, altitud: 145000, adelanto: 0.007, deriva: -0.0006 },
  { nombre: 'Satélite meteorológico GOES', archivo: 'goes.glb', tamano: 25, altitud: 150000, adelanto: -0.006, deriva: 0.0008 },
];
const TIEMPO_DE_LLEGADA = 600; // segundos tras el despegue en que el piloto automático alcanza la órbita
const FASE_DE_LLEGADA = 0.2758; // ángulo recorrido alrededor de la Tierra en ese momento

// Desde la órbita baja los planetas se ven como puntos muy brillantes, no como discos.
const PLANETAS = [
  { direccion: [-0.55, 0.3, 0.78], color: 0xfff6e0, tamano: 4.5 }, // Venus
  { direccion: [0.2, 0.55, 0.81], color: 0xffeccc, tamano: 3.5 }, // Júpiter
  { direccion: [-0.8, -0.1, -0.55], color: 0xffb27a, tamano: 2.8 }, // Marte
];

export class Espacio {
  constructor(escena, direccionSol) {
    this.escena = escena;
    this.direccionSol = direccionSol;
    this.cargador = new THREE.TextureLoader();
    this.fondo = new THREE.Group(); // lo que está tan lejos que acompaña a la cámara
    this.materiales = [];
    escena.add(this.fondo);

    this.crearViaLactea();
    this.crearEstrellas();
    this.crearPlanetas();
    this.crearSol();
    this.crearLuna();
    this.crearSatelites();
    this.crearEstacion();
  }

  // Material que aparece poco a poco a medida que el cielo se oscurece.
  material(material) {
    Object.assign(material, { transparent: true, opacity: 0, fog: false, depthWrite: false });
    this.materiales.push(material);
    return material;
  }

  textura(ruta) {
    const textura = this.cargador.load(TEXTURAS + ruta);
    textura.colorSpace = THREE.SRGBColorSpace;
    return textura;
  }

  crearViaLactea() {
    const caras = ['px', 'nx', 'py', 'ny', 'pz', 'nz'].map((cara) =>
      this.material(new THREE.MeshBasicMaterial({ map: this.textura(`cube/MilkyWay/dark-s_${cara}.jpg`), side: THREE.BackSide })));
    const viaLactea = new THREE.Mesh(new THREE.BoxGeometry(DISTANCIA_FONDO * 2.5, DISTANCIA_FONDO * 2.5, DISTANCIA_FONDO * 2.5), caras);
    viaLactea.renderOrder = -10; // se dibuja la primera, detrás de todo
    this.fondo.add(viaLactea);
  }

  crearEstrellas() {
    const posiciones = [];
    const colores = [];
    const color = new THREE.Color();
    for (let i = 0; i < 4000; i++) {
      posiciones.push(...new THREE.Vector3().randomDirection().multiplyScalar(DISTANCIA_FONDO * 1.1).toArray());
      colores.push(...color.setHSL(Math.random() < 0.7 ? 0.6 : 0.08, 0.5, 0.5 + Math.random() * 0.5).toArray());
    }
    const geometria = new THREE.BufferGeometry();
    geometria.setAttribute('position', new THREE.Float32BufferAttribute(posiciones, 3));
    geometria.setAttribute('color', new THREE.Float32BufferAttribute(colores, 3));
    this.fondo.add(new THREE.Points(geometria, this.material(new THREE.PointsMaterial({ size: 1.8, sizeAttenuation: false, vertexColors: true }))));
  }

  crearPlanetas() {
    for (const { direccion, color, tamano } of PLANETAS) {
      const geometria = new THREE.BufferGeometry().setAttribute('position',
        new THREE.Float32BufferAttribute(new THREE.Vector3(...direccion).normalize().multiplyScalar(DISTANCIA_FONDO).toArray(), 3));
      this.fondo.add(new THREE.Points(geometria, this.material(new THREE.PointsMaterial({
        size: tamano, sizeAttenuation: false, color: new THREE.Color(color).multiplyScalar(2),
      }))));
    }
  }

  // Resplandor del sol en el vacío: sin aire que lo difumine, deslumbra.
  crearSol() {
    const resplandor = new THREE.Sprite(this.material(new THREE.SpriteMaterial({
      map: this.textura('lensflare/lensflare0.png'), blending: THREE.AdditiveBlending, color: new THREE.Color(0xfff1d6).multiplyScalar(1.5),
    })));
    resplandor.position.copy(this.direccionSol).multiplyScalar(DISTANCIA_FONDO);
    resplandor.scale.setScalar(DISTANCIA_FONDO * 0.06);
    this.fondo.add(resplandor);
  }

  // La Luna a su distancia y tamaño reales: medio grado en el cielo.
  crearLuna() {
    const luna = new THREE.Mesh(new THREE.SphereGeometry(RADIO_LUNA, 64, 32),
      this.material(new THREE.MeshStandardMaterial({ map: this.textura('planets/moon_1024.jpg'), roughness: 1 })));
    luna.position.set(0.45, 0.6, -0.66).normalize().multiplyScalar(DISTANCIA_LUNA).add(CENTRO_TIERRA);
    this.escena.add(luna);
  }

  // Los satélites de la NASA en 3D, y decenas de satélites lejanos que se ven como puntos de luz cruzando el cielo.
  crearSatelites() {
    this.satelitesReales = SATELITES.map((datos) => {
      const radio = RADIO_TIERRA + datos.altitud;
      const velocidadAngular = Math.sqrt(MU_TIERRA / radio ** 3);
      const modelo = new THREE.Group();
      this.escena.add(modelo);
      cargarModeloNasa(datos.archivo, 1).then((satelite) => {
        const tamano = new THREE.Box3().setFromObject(satelite).getSize(new THREE.Vector3());
        satelite.scale.multiplyScalar(datos.tamano / Math.max(tamano.x, tamano.y, tamano.z));
        colocar(satelite, [0.5, 0.5, 0.5], new THREE.Vector3());
        modelo.add(satelite);
      });
      return { ...datos, modelo, radio, velocidadAngular, fase: FASE_DE_LLEGADA + datos.adelanto - velocidadAngular * TIEMPO_DE_LLEGADA };
    });

    const material = this.material(new THREE.SpriteMaterial({ color: new THREE.Color(0xffffff).multiplyScalar(2), sizeAttenuation: false }));
    this.satelites = Array.from({ length: 40 }, () => {
      const radio = RADIO_TIERRA + 250000 + Math.random() * 600000;
      const eje = new THREE.Vector3().randomDirection();
      const destello = new THREE.Sprite(material);
      destello.scale.setScalar(0.005);
      this.escena.add(destello);
      return {
        destello, radio, eje,
        inicio: new THREE.Vector3().randomDirection().projectOnPlane(eje).normalize(),
        velocidadAngular: Math.sqrt(MU_TIERRA / radio ** 3),
        fase: Math.random() * Math.PI * 2,
      };
    });
  }

  crearEstacion() {
    this.estacion = new THREE.Group();
    this.escena.add(this.estacion);
    const modulo = new THREE.MeshStandardMaterial({ color: 0xdedcd6, metalness: 0.5, roughness: 0.45 });
    const panel = new THREE.MeshStandardMaterial({ color: 0x3a2c12, metalness: 0.8, roughness: 0.3, emissive: 0x0c0804 });
    cargarModeloNasa('estacion-espacial.glb', ESCALA_ESTACION).then((modelo) => {
      // El modelo no trae texturas: las piezas planas son paneles solares (dorados) y el resto, módulos.
      modelo.traverse((pieza) => {
        if (!pieza.isMesh) return;
        pieza.geometry.computeBoundingBox();
        const medidas = pieza.geometry.boundingBox.getSize(new THREE.Vector3()).toArray().sort((a, b) => a - b);
        pieza.material = medidas[0] < medidas[2] * 0.05 ? panel : modulo;
      });
      colocar(modelo, [0.5, 0.5, 0.5], new THREE.Vector3()); // el modelo trae el origen descentrado
      this.estacion.add(modelo);
    });
  }

  actualizar(camara, altitud, tiempo) {
    const visibilidad = THREE.MathUtils.smoothstep(altitud, 20000, 70000);
    for (const material of this.materiales) material.opacity = visibilidad;
    this.fondo.position.copy(camara.position);

    for (const satelite of this.satelitesReales) {
      const angulo = satelite.fase + satelite.velocidadAngular * tiempo;
      const arriba = new THREE.Vector3(Math.sin(angulo), Math.cos(angulo), satelite.deriva).normalize();
      satelite.modelo.position.copy(arriba).multiplyScalar(satelite.radio).add(CENTRO_TIERRA);
      satelite.modelo.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), arriba);
    }
    for (const satelite of this.satelites) {
      const angulo = satelite.fase + satelite.velocidadAngular * tiempo;
      satelite.destello.position.copy(satelite.inicio).applyAxisAngle(satelite.eje, angulo)
        .multiplyScalar(satelite.radio).add(CENTRO_TIERRA);
    }

    const angulo = FASE_ESTACION + VELOCIDAD_ANGULAR_ESTACION * tiempo;
    const arriba = new THREE.Vector3(Math.sin(angulo), Math.cos(angulo), 0);
    this.estacion.position.copy(arriba).multiplyScalar(RADIO_ESTACION).add(CENTRO_TIERRA);
    this.estacion.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), arriba);
  }
}
