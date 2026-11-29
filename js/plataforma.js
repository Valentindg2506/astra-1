import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ALTURA_CABINA } from './nave.js';

// Complejo de lanzamiento 39A en la época de la lanzadera, en metros. El este es +X y el norte, -Z.
// La lanzadera se apoya sobre la plataforma de lanzamiento móvil: los aceleradores en x = 9,1 y z = ±6,6
// y los motores principales del orbitador sobre x = 1,5 y z = 0.
const ALTURA_PLATAFORMA_MOVIL = 7.6;
const TORRE = { x: 4, z: -27, lado: 12, alto: 75, piso: 6 };
const NARIZ_TANQUE = { x: 9.1, y: 55, z: 0 };

function lienzo(ancho, alto, dibujar) {
  const elemento = Object.assign(document.createElement('canvas'), { width: ancho, height: alto });
  dibujar(elemento.getContext('2d'), ancho, alto);
  const textura = new THREE.CanvasTexture(elemento);
  textura.colorSpace = THREE.SRGBColorSpace;
  textura.anisotropy = 8;
  textura.wrapS = textura.wrapT = THREE.RepeatWrapping;
  return textura;
}

// Hormigón claro con juntas y desgaste.
function dibujarHormigon(ctx, ancho, alto) {
  ctx.fillStyle = '#c4bfb3';
  ctx.fillRect(0, 0, ancho, alto);
  for (let i = 0; i < 2000; i++) {
    const gris = 160 + Math.random() * 50;
    ctx.fillStyle = `rgba(${gris},${gris},${gris - 8},0.25)`;
    ctx.fillRect(Math.random() * ancho, Math.random() * alto, 2 + Math.random() * 6, 2 + Math.random() * 6);
  }
  ctx.strokeStyle = 'rgba(80, 78, 72, 0.4)';
  for (let x = 0; x < ancho; x += 128) ctx.strokeRect(x, 0, 128, alto);
  for (let y = 0; y < alto; y += 128) ctx.strokeRect(0, y, ancho, 128);
}

const texturaHormigon = lienzo(512, 512, dibujarHormigon);
texturaHormigon.repeat.set(4, 4);
const acero = new THREE.MeshStandardMaterial({ color: 0x8a8984, roughness: 0.8, metalness: 0.3 });
const planchas = new THREE.MeshStandardMaterial({ color: 0x6d6c68, roughness: 0.9, metalness: 0.2, envMapIntensity: 0.3 });
const hormigon = new THREE.MeshStandardMaterial({ map: texturaHormigon, color: 0xf2ebdf, roughness: 1, envMapIntensity: 0 });
const forro = new THREE.MeshStandardMaterial({ color: 0xd4d3ce, roughness: 0.75, metalness: 0.2 });
const zanja = new THREE.MeshStandardMaterial({ color: 0x3a3632, roughness: 1 });
const blanco = new THREE.MeshStandardMaterial({ color: 0xe9e7e1, roughness: 0.7, metalness: 0.1 });
const negro = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 1 });
const rojo = new THREE.MeshStandardMaterial({ color: 0xb33a24, roughness: 0.7 });

function caja(ancho, alto, fondo, material, x, y, z) {
  const malla = new THREE.Mesh(new THREE.BoxGeometry(ancho, alto, fondo), material);
  malla.position.set(x, y, z);
  return malla;
}

// Viga recta entre dos puntos.
function viga(desde, hasta, grosor) {
  const direccion = hasta.clone().sub(desde);
  const geometria = new THREE.BoxGeometry(grosor, direccion.length(), grosor);
  geometria.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direccion.clone().normalize()));
  return geometria.translate(...desde.clone().add(hasta).multiplyScalar(0.5).toArray());
}

// Estructura de celosía en forma de caja: pilares en las esquinas, travesaños en cada piso y diagonales.
function celosia(ancho, alto, fondo, piso, grosor) {
  const vigas = [];
  const esquinas = [[0, 0], [ancho, 0], [ancho, fondo], [0, fondo]];
  for (const [x, z] of esquinas) vigas.push(viga(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, alto, z), grosor));
  for (let y = 0; y <= alto + 0.01; y += piso) {
    esquinas.forEach(([x1, z1], i) => {
      const [x2, z2] = esquinas[(i + 1) % 4];
      vigas.push(viga(new THREE.Vector3(x1, y, z1), new THREE.Vector3(x2, y, z2), grosor * 0.6));
      if (y + piso <= alto + 0.01) vigas.push(viga(new THREE.Vector3(x1, y, z1), new THREE.Vector3(x2, y + piso, z2), grosor * 0.4));
    });
  }
  return mergeGeometries(vigas).translate(-ancho / 2, 0, -fondo / 2);
}

// Plataforma de lanzamiento móvil (49 × 41 × 7,6 m), con los tres huecos de escape y los dos mástiles de cola.
function crearPlataformaMovil() {
  const grupo = new THREE.Group().add(caja(49, ALTURA_PLATAFORMA_MOVIL, 41, planchas, 6, ALTURA_PLATAFORMA_MOVIL / 2, 0));
  // Por cada hueco el chorro baja a la zanja de llamas: se pintan oscuros, a ras de la cubierta.
  for (const [x, z, ancho, fondo] of [[9.1, -6.6, 6, 6], [9.1, 6.6, 6, 6], [1.5, 0, 9, 5]]) {
    grupo.add(caja(ancho, 0.1, fondo, negro, x, ALTURA_PLATAFORMA_MOVIL + 0.05, z));
  }
  // Mástiles de servicio de cola, a ambos lados de los motores del orbitador.
  for (const z of [-7.5, 7.5]) {
    grupo.add(caja(4.5, 9.5, 4.5, planchas, -1.5, ALTURA_PLATAFORMA_MOVIL + 4.75, z));
    grupo.add(caja(4.7, 0.4, 4.7, acero, -1.5, ALTURA_PLATAFORMA_MOVIL + 9.6, z));
  }
  return grupo;
}

// Torre fija de servicio con su grúa, el mástil pararrayos, la pasarela de la tripulación con la «sala blanca»
// junto a la escotilla del orbitador y el brazo de venteo con la capucha sobre la nariz del tanque externo.
function crearTorreDeServicio() {
  const grupo = new THREE.Group();
  const torre = new THREE.Mesh(celosia(TORRE.lado, TORRE.alto, TORRE.lado, TORRE.piso, 0.9), acero);
  torre.position.set(TORRE.x, 0, TORRE.z);
  const mastil = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.9, 25, 12), rojo);
  mastil.position.set(TORRE.x, TORRE.alto + 18, TORRE.z);
  grupo.add(
    torre,
    caja(26, 2.5, 2.5, acero, TORRE.x - 4, TORRE.alto + 4, TORRE.z), // grúa
    caja(3, 4, 3, acero, TORRE.x, TORRE.alto + 2, TORRE.z),
    mastil,
  );

  const largoPasarela = Math.abs(TORRE.z) - TORRE.lado / 2 - 3;
  grupo.add(
    caja(2.4, 2.6, largoPasarela, acero, 0, ALTURA_CABINA - 1.5, TORRE.z + TORRE.lado / 2 + largoPasarela / 2),
    caja(3.2, 3.2, 3.2, blanco, 0, ALTURA_CABINA - 1.2, -3.6), // sala blanca
  );

  const brazo = new THREE.Mesh(viga(new THREE.Vector3(TORRE.x + 2, NARIZ_TANQUE.y + 3, TORRE.z + TORRE.lado / 2),
    new THREE.Vector3(NARIZ_TANQUE.x, NARIZ_TANQUE.y + 3, NARIZ_TANQUE.z - 3), 1.5), acero);
  const capucha = new THREE.Mesh(new THREE.SphereGeometry(3.4, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), blanco);
  capucha.position.set(NARIZ_TANQUE.x, NARIZ_TANQUE.y - 1, NARIZ_TANQUE.z);
  grupo.add(brazo, capucha);
  return grupo;
}

// Estructura de servicio giratoria: protegía la bahía de carga en la plataforma y se apartaba antes del
// lanzamiento, girando sobre una bisagra junto a la torre. Aquí está abierta, hacia el oeste.
function crearEstructuraGiratoria() {
  const armazon = new THREE.Mesh(celosia(48, 40, 12, 8, 1), acero);
  armazon.position.set(-24, 18, 0);
  const grupo = new THREE.Group().add(
    armazon,
    caja(46, 38, 10, forro, -24, 37, 0), // paneles que la forran
    caja(3, 18, 3, acero, -46, 9, 0), // columna sobre la que rueda
    caja(6, 2, 6, acero, -46, 1, 0),
  );
  grupo.position.set(TORRE.x - TORRE.lado / 2, 0, TORRE.z);
  grupo.rotation.y = -0.35;
  return grupo;
}

// Losa de hormigón de la plataforma y zanja de llamas que la cruza de norte a sur bajo la plataforma móvil.
function crearLosa() {
  const losa = new THREE.Mesh(new THREE.CylinderGeometry(70, 75, 1, 8), hormigon);
  losa.position.y = 0.2;
  losa.rotation.y = Math.PI / 8;
  // La zanja está tiznada del hollín de los lanzamientos: se aclara hacia los extremos.
  const fondo = caja(16, 0.2, 110, zanja, 5, 0.75, 0);
  return new THREE.Group().add(losa, fondo);
}

// Depósito de agua: inunda la plataforma al despegar para amortiguar el sonido y el calor.
function crearDepositoDeAgua() {
  const patas = [];
  for (let i = 0; i < 6; i++) {
    const angulo = (i / 6) * Math.PI * 2;
    patas.push(viga(new THREE.Vector3(Math.cos(angulo) * 9, 0, Math.sin(angulo) * 9),
      new THREE.Vector3(Math.cos(angulo) * 5, 70, Math.sin(angulo) * 5), 0.9));
  }
  const tanque = new THREE.Mesh(new THREE.SphereGeometry(9, 24, 16), blanco);
  tanque.scale.y = 0.75;
  tanque.position.y = 76;
  const grupo = new THREE.Group().add(new THREE.Mesh(mergeGeometries(patas), acero), tanque);
  grupo.position.set(-160, 0, -240);
  return grupo;
}

export function crearPlataforma() {
  const complejo = new THREE.Group().add(
    crearLosa(), crearPlataformaMovil(), crearTorreDeServicio(), crearEstructuraGiratoria(), crearDepositoDeAgua(),
  );
  complejo.traverse((pieza) => { pieza.castShadow = pieza.receiveShadow = true; });
  return complejo;
}
