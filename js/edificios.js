import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RADIO_TIERRA, CENTRO_TIERRA } from './nave.js';
import { direccionEnLaTierra } from './tierra.js';

// Edificio de Ensamblaje de Vehículos (VAB), con sus medidas y coordenadas reales. Se modela a mano para
// poder pintarle la bandera y el logotipo de la NASA.
const EDIFICIO_ENSAMBLAJE = { latitud: 28.5864, longitud: -80.6508, ancho: 158, largo: 218, alto: 160 };

// Contornos y alturas de los demás edificios del Centro Espacial Kennedy, sacados de OpenStreetMap.
const DATOS_EDIFICIOS = 'datos/edificios-kennedy.json';
const ENTERRADO = 3; // la base baja un poco para que la curvatura del suelo no la deje flotando
// Tonos apagados de fachadas reales: hormigón, chapa clara, beige y gris azulado.
const COLORES = [0xa9a49a, 0x9a958b, 0x8b877f, 0x979b9e, 0xa49b87, 0x84888a, 0xb1ada3];

function lienzo(ancho, alto, dibujar) {
  const elemento = Object.assign(document.createElement('canvas'), { width: ancho, height: alto });
  dibujar(elemento.getContext('2d'), ancho, alto);
  const textura = new THREE.CanvasTexture(elemento);
  textura.colorSpace = THREE.SRGBColorSpace;
  textura.anisotropy = 8;
  return textura;
}

// Fachada de paneles metálicos con juntas verticales.
function dibujarFachada(ctx, ancho, alto) {
  ctx.fillStyle = '#d9dad6';
  ctx.fillRect(0, 0, ancho, alto);
  ctx.fillStyle = 'rgba(120, 124, 128, 0.35)';
  for (let x = 0; x < ancho; x += 8) ctx.fillRect(x, 0, 1, alto);
  ctx.fillStyle = 'rgba(90, 94, 100, 0.25)';
  for (let y = 0; y < alto; y += 64) ctx.fillRect(0, y, ancho, 2);
}

// Caras este y oeste del VAB: las puertas de las naves altas, dos franjas verticales enormes.
function dibujarPuertas(ctx, ancho, alto) {
  dibujarFachada(ctx, ancho, alto);
  for (const centro of [0.27, 0.73]) {
    ctx.fillStyle = '#9fa3a6';
    ctx.fillRect(ancho * (centro - 0.11), alto * 0.02, ancho * 0.22, alto * 0.98);
    ctx.fillStyle = 'rgba(70, 74, 80, 0.5)';
    for (let y = alto * 0.02; y < alto; y += alto / 14) ctx.fillRect(ancho * (centro - 0.11), y, ancho * 0.22, 3);
  }
}

// Cara sur del VAB: la bandera de Estados Unidos (pintada en vertical) y el logotipo de la NASA.
function dibujarBanderaYLogo(ctx, ancho, alto) {
  dibujarFachada(ctx, ancho, alto);
  const bandera = { x: ancho * 0.12, y: alto * 0.08, ancho: ancho * 0.22, alto: alto * 0.4 };
  for (let franja = 0; franja < 13; franja++) {
    ctx.fillStyle = franja % 2 ? '#ffffff' : '#b22234';
    ctx.fillRect(bandera.x + (franja * bandera.ancho) / 13, bandera.y, bandera.ancho / 13 + 1, bandera.alto);
  }
  ctx.fillStyle = '#3c3b6e';
  ctx.fillRect(bandera.x, bandera.y, bandera.ancho * (7 / 13), bandera.alto * 0.4);
  ctx.fillStyle = '#ffffff';
  for (let fila = 0; fila < 10; fila++) {
    for (let columna = 0; columna < 5; columna++) {
      ctx.beginPath();
      ctx.arc(bandera.x + bandera.ancho * 0.05 + columna * bandera.ancho * 0.1, bandera.y + bandera.alto * 0.025 + fila * bandera.alto * 0.037, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const logo = { x: ancho * 0.68, y: alto * 0.27, radio: ancho * 0.15 };
  ctx.fillStyle = '#0b3d91';
  ctx.beginPath();
  ctx.arc(logo.x, logo.y, logo.radio, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fc3d21';
  ctx.lineWidth = logo.radio * 0.12;
  ctx.beginPath();
  ctx.moveTo(logo.x - logo.radio * 1.1, logo.y + logo.radio * 0.4);
  ctx.quadraticCurveTo(logo.x, logo.y - logo.radio * 0.1, logo.x + logo.radio * 1.1, logo.y - logo.radio * 0.6);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${logo.radio * 0.55}px Helvetica, Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NASA', logo.x, logo.y);
}

// Muros de un edificio genérico: bandas de ventanas cada 3,5 m. La textura se repite cada 14 m.
function dibujarMuro(ctx, ancho, alto) {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, ancho, alto);
  ctx.fillStyle = 'rgba(60, 70, 80, 0.35)';
  for (let piso = 0; piso < 4; piso++) ctx.fillRect(0, piso * 64 + 26, ancho, 12);
}

// Punto de la superficie terrestre en el mundo del juego.
function puntoEnLaTierra(latitud, longitud, altura = 0) {
  return direccionEnLaTierra(latitud, longitud).multiplyScalar(RADIO_TIERRA + altura).add(CENTRO_TIERRA);
}

function crearEnsamblaje() {
  const { ancho, largo, alto } = EDIFICIO_ENSAMBLAJE;
  const fachada = lienzo(512, 512, dibujarFachada);
  const puertas = lienzo(512, 512, dibujarPuertas);
  const techo = lienzo(64, 64, (ctx) => { ctx.fillStyle = '#8d8f8c'; ctx.fillRect(0, 0, 64, 64); });
  const sur = lienzo(1024, 1024, dibujarBanderaYLogo);

  // Orden de las caras de una caja: este, oeste, techo, suelo, sur, norte.
  const malla = new THREE.Mesh(new THREE.BoxGeometry(ancho, alto, largo), [puertas, puertas, techo, techo, sur, fachada]
    .map((mapa) => new THREE.MeshStandardMaterial({ map: mapa, roughness: 0.7, metalness: 0.2 })));
  malla.position.copy(puntoEnLaTierra(EDIFICIO_ENSAMBLAJE.latitud, EDIFICIO_ENSAMBLAJE.longitud, alto / 2 - ENTERRADO));
  malla.castShadow = malla.receiveShadow = true;
  return malla;
}

// Levanta el contorno del edificio hasta su altura. La zona es pequeña (unos 10 km), así que basta con
// tomar el este como +X y el norte como -Z, igual que en la plataforma.
function geometriaEdificio({ altura, puntos }, color) {
  const esquinas = puntos.map(([latitud, longitud]) => puntoEnLaTierra(latitud, longitud));
  const centro = esquinas.reduce((suma, punto) => suma.add(punto), new THREE.Vector3()).divideScalar(esquinas.length);
  const contorno = new THREE.Shape(esquinas.map((punto) => new THREE.Vector2(punto.x - centro.x, centro.z - punto.z)));
  const geometria = new THREE.ExtrudeGeometry(contorno, { depth: altura + ENTERRADO, bevelEnabled: false });

  // Los muros se oscurecen cerca del suelo, como pasa con la luz que rebota en el terreno.
  const colores = [];
  const posiciones = geometria.attributes.position;
  for (let i = 0; i < posiciones.count; i++) {
    const sobreElSuelo = posiciones.getZ(i) - ENTERRADO;
    colores.push(...color.clone().multiplyScalar(0.6 + 0.4 * Math.min(1, Math.max(0, sobreElSuelo) / 8)).toArray());
  }
  geometria.setAttribute('color', new THREE.Float32BufferAttribute(colores, 3));

  // De (este, norte, altura) a los ejes del juego (X, -Z, Y), y la base un poco bajo el suelo.
  geometria.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0)));
  geometria.translate(centro.x, centro.y - ENTERRADO, centro.z);
  return geometria;
}

// La geometría de una extrusión trae dos grupos: tapas (0) y muros (1). Se separan para darles materiales distintos.
function parte(geometria, indiceGrupo) {
  const { start, count } = geometria.groups[indiceGrupo];
  const trozo = new THREE.BufferGeometry();
  for (const [nombre, atributo] of Object.entries(geometria.attributes)) {
    trozo.setAttribute(nombre, new THREE.BufferAttribute(atributo.array.slice(start * atributo.itemSize, (start + count) * atributo.itemSize), atributo.itemSize));
  }
  return trozo;
}

async function crearEdificiosReales() {
  const edificios = await (await fetch(DATOS_EDIFICIOS)).json();
  const geometrias = edificios.map((edificio, i) => geometriaEdificio(edificio, new THREE.Color(COLORES[(i * 7) % COLORES.length])));
  const muro = lienzo(256, 256, dibujarMuro);
  muro.wrapS = muro.wrapT = THREE.RepeatWrapping;
  muro.repeat.set(1 / 14, 1 / 14);

  const muros = new THREE.Mesh(mergeGeometries(geometrias.map((geometria) => parte(geometria, 1))),
    new THREE.MeshStandardMaterial({ map: muro, vertexColors: true, roughness: 0.9, metalness: 0, envMapIntensity: 0.25 }));
  const techos = new THREE.Mesh(mergeGeometries(geometrias.map((geometria) => parte(geometria, 0))),
    new THREE.MeshStandardMaterial({ color: 0x5f5d58, roughness: 1, envMapIntensity: 0.2 }));
  for (const malla of [muros, techos]) malla.castShadow = malla.receiveShadow = true;
  return new THREE.Group().add(muros, techos);
}

export function crearEdificios() {
  const grupo = new THREE.Group().add(crearEnsamblaje());
  crearEdificiosReales().then((malla) => grupo.add(malla)).catch((error) => console.warn('No se han podido cargar los edificios', error));
  return grupo;
}
