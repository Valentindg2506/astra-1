import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RADIO_TIERRA, CENTRO_TIERRA } from './nave.js';
import { direccionEnLaTierra } from './tierra.js';
import { coordenadasDeTesela } from './terreno.js';

const ARBOLES = 25000;
const INTENTOS = 400000;
const PIXELES_TESELA = 256;
const ZONA_DESPEJADA = 0.0018; // en grados: la plataforma y su entorno inmediato no tienen árboles

function pintar(geometria, color) {
  const colores = new Float32Array(geometria.attributes.position.count * 3);
  for (let i = 0; i < colores.length; i += 3) color.toArray(colores, i);
  return geometria.setAttribute('color', new THREE.BufferAttribute(colores, 3));
}

// Las dos especies miden 1 m de alto y se escalan al plantarlas. El tronco es marrón; la copa, blanca,
// toma el color de cada árbol.
const TRONCO = new THREE.Color(0x4a3a2a);
const COPA = new THREE.Color(0xffffff);

// Pino: tronco fino y copa en dos pisos.
function geometriaPino() {
  return mergeGeometries([
    pintar(new THREE.CylinderGeometry(0.025, 0.04, 0.45, 5).translate(0, 0.22, 0), TRONCO),
    pintar(new THREE.ConeGeometry(0.2, 0.45, 7).translate(0, 0.55, 0), COPA),
    pintar(new THREE.ConeGeometry(0.14, 0.4, 7).translate(0, 0.8, 0), COPA),
  ]);
}

// Roble: tronco corto y copa redondeada y ancha.
function geometriaRoble() {
  const copa = new THREE.IcosahedronGeometry(0.38, 1).scale(1, 0.75, 1).translate(0, 0.62, 0);
  return mergeGeometries([
    pintar(new THREE.CylinderGeometry(0.04, 0.06, 0.4, 5).translate(0, 0.2, 0), TRONCO),
    pintar(copa.toNonIndexed(), COPA),
  ].map((geometria) => (geometria.index ? geometria.toNonIndexed() : geometria)));
}

// Un píxel es vegetación si es verde y oscuro (bosque o matorral), no si es agua, arena o asfalto.
// El agua de las lagunas también es verde oscura, pero mucho más negra.
function esVegetacion(r, g, b) {
  return g > r * 1.05 && g > b * 1.1 && g > 55 && r + g + b < 330;
}

// Planta árboles donde la imagen de satélite muestra vegetación, en su posición real.
export async function plantarVegetacion(capa) {
  const ctx = await capa.material.map.userData.completo;
  const { zoom, primera } = capa.userData;
  const lado = ctx.canvas.width;
  const pixeles = ctx.getImageData(0, 0, lado, lado).data;
  const centro = coordenadasDeTesela(zoom, primera.x + lado / PIXELES_TESELA / 2, primera.y + lado / PIXELES_TESELA / 2);

  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const especies = [
    { malla: new THREE.InstancedMesh(geometriaPino(), material, ARBOLES), altura: [8, 18], anchura: 0.9 },
    { malla: new THREE.InstancedMesh(geometriaRoble(), material, ARBOLES), altura: [5, 11], anchura: 1.3 },
  ];
  for (const { malla } of especies) malla.count = 0; // se va ampliando con cada árbol plantado
  const matriz = new THREE.Matrix4();
  const orientacion = new THREE.Quaternion();
  const giro = new THREE.Quaternion();
  const escala = new THREE.Vector3();
  const color = new THREE.Color();
  let plantados = 0;

  for (let intento = 0; intento < INTENTOS && plantados < ARBOLES; intento++) {
    const x = Math.random() * lado;
    const y = Math.random() * lado;
    const i = (Math.floor(y) * lado + Math.floor(x)) * 4;
    if (!esVegetacion(pixeles[i], pixeles[i + 1], pixeles[i + 2])) continue;

    const { latitud, longitud } = coordenadasDeTesela(zoom, primera.x + x / PIXELES_TESELA, primera.y + y / PIXELES_TESELA);
    if (Math.abs(latitud - centro.latitud) < ZONA_DESPEJADA && Math.abs(longitud - centro.longitud) < ZONA_DESPEJADA) continue;

    const especie = especies[Math.random() < 0.55 ? 0 : 1];
    const arriba = direccionEnLaTierra(latitud, longitud);
    orientacion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), arriba).multiply(giro.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.28));
    const altura = THREE.MathUtils.lerp(especie.altura[0], especie.altura[1], Math.random() ** 1.5);
    const anchura = altura * especie.anchura * (0.8 + Math.random() * 0.4);
    escala.set(anchura, altura, anchura);
    matriz.compose(arriba.clone().multiplyScalar(RADIO_TIERRA - 0.5).add(CENTRO_TIERRA), orientacion, escala);
    const indice = especie.malla.count++;
    especie.malla.setMatrixAt(indice, matriz);
    // El tono sale del propio píxel, con algo de variación entre árboles vecinos.
    color.setRGB(pixeles[i] / 255, pixeles[i + 1] / 255, pixeles[i + 2] / 255, THREE.SRGBColorSpace).multiplyScalar(0.85 + Math.random() * 0.4);
    especie.malla.setColorAt(indice, color);
    plantados++;
  }

  const bosque = new THREE.Group();
  for (const { malla } of especies) {
    malla.instanceMatrix.needsUpdate = true;
    malla.instanceColor.needsUpdate = true;
    malla.computeBoundingSphere();
    bosque.add(malla);
  }
  return bosque;
}
