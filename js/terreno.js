import * as THREE from 'three';
import { RADIO_TIERRA, CENTRO_TIERRA } from './nave.js';
import { direccionEnLaTierra } from './tierra.js';

// Imágenes de satélite reales (Esri World Imagery) alrededor de la plataforma 39A del Centro Espacial Kennedy.
const SERVIDOR = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile';
const PLATAFORMA_39A = { latitud: 28.6084, longitud: -80.6043 };
const TESELAS_POR_LADO = 8;
const PIXELES_TESELA = 256;
const DIVISIONES = 64;

// Seis niveles de detalle, de 540 m a 4.400 km de lado. Los más detallados quedan un poco por encima
// para que no se mezclen con los de debajo.
const NIVELES = [
  { zoom: 19, altura: 0.3 },
  { zoom: 17, altura: 0 },
  { zoom: 15, altura: -2 },
  { zoom: 12, altura: -10 },
  { zoom: 9, altura: -40 },
  { zoom: 6, altura: -100 },
];

// Máscara que difumina los bordes de cada capa para que se funda con la de debajo.
const BORDE_DIFUMINADO = (() => {
  const lienzo = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
  const ctx = lienzo.getContext('2d');
  const degradado = ctx.createRadialGradient(128, 128, 80, 128, 128, 128);
  degradado.addColorStop(0, '#ffffff');
  degradado.addColorStop(1, '#000000');
  ctx.fillStyle = degradado;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(lienzo);
})();

export function crearTerreno(anisotropia) {
  const terreno = new THREE.Group();
  NIVELES.forEach(({ zoom, altura }, indice) => {
    const capa = crearCapa(zoom, altura, anisotropia);
    // De la capa más gruesa a la más fina, y antes que el humo y las nubes.
    capa.renderOrder = -1 - indice;
    capa.receiveShadow = zoom >= 17;
    terreno.add(capa);
  });
  return terreno;
}

// Latitud y longitud de un punto de la cuadrícula de teselas (proyección de Mercator).
export function coordenadasDeTesela(zoom, x, y) {
  const teselas = 2 ** zoom;
  return {
    longitud: (x / teselas) * 360 - 180,
    latitud: THREE.MathUtils.radToDeg(Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / teselas)))),
  };
}

function crearCapa(zoom, altura, anisotropia) {
  const teselas = 2 ** zoom;
  const latitud = THREE.MathUtils.degToRad(PLATAFORMA_39A.latitud);
  const plataforma = {
    x: ((PLATAFORMA_39A.longitud + 180) / 360) * teselas,
    y: ((1 - Math.asinh(Math.tan(latitud)) / Math.PI) / 2) * teselas,
  };
  const primera = { x: Math.floor(plataforma.x) - TESELAS_POR_LADO / 2, y: Math.floor(plataforma.y) - TESELAS_POR_LADO / 2 };

  // Cada vértice se coloca en su latitud y longitud reales sobre la esfera terrestre.
  const posiciones = [];
  const coordenadas = [];
  for (let fila = 0; fila <= DIVISIONES; fila++) {
    for (let columna = 0; columna <= DIVISIONES; columna++) {
      const { latitud: latitudPunto, longitud } = coordenadasDeTesela(zoom,
        primera.x + (columna / DIVISIONES) * TESELAS_POR_LADO, primera.y + (fila / DIVISIONES) * TESELAS_POR_LADO);
      const punto = direccionEnLaTierra(latitudPunto, longitud).multiplyScalar(RADIO_TIERRA + altura).add(CENTRO_TIERRA);
      posiciones.push(punto.x, punto.y, punto.z);
      coordenadas.push(columna / DIVISIONES, 1 - fila / DIVISIONES);
    }
  }
  const indices = [];
  for (let fila = 0; fila < DIVISIONES; fila++) {
    for (let columna = 0; columna < DIVISIONES; columna++) {
      const a = fila * (DIVISIONES + 1) + columna;
      const b = a + DIVISIONES + 1;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute('position', new THREE.Float32BufferAttribute(posiciones, 3));
  geometria.setAttribute('uv', new THREE.Float32BufferAttribute(coordenadas, 2));
  geometria.setIndex(indices);
  geometria.computeVertexNormals();

  const capa = new THREE.Mesh(geometria, new THREE.MeshLambertMaterial({
    map: cargarTeselas(zoom, primera, anisotropia), alphaMap: BORDE_DIFUMINADO, transparent: true,
  }));
  capa.userData = { zoom, primera };
  return capa;
}

// Junta las 64 teselas en un lienzo, que se actualiza a medida que van llegando.
function cargarTeselas(zoom, primera, anisotropia) {
  const lado = PIXELES_TESELA * TESELAS_POR_LADO;
  const lienzo = Object.assign(document.createElement('canvas'), { width: lado, height: lado });
  const ctx = lienzo.getContext('2d');
  ctx.fillStyle = '#2b3b2e';
  ctx.fillRect(0, 0, lado, lado);
  const textura = new THREE.CanvasTexture(lienzo);
  textura.colorSpace = THREE.SRGBColorSpace;
  textura.anisotropy = anisotropia;

  // Subir un lienzo tan grande a la tarjeta gráfica es caro: se hace cada ocho teselas, no con cada una.
  // Cuando han llegado todas, el lienzo queda disponible para plantar la vegetación.
  let recibidas = 0;
  let avisarCompleto;
  textura.userData.completo = new Promise((resolver) => { avisarCompleto = resolver; });
  const recibir = () => {
    recibidas++;
    if (recibidas % 8 === 0) textura.needsUpdate = true;
    if (recibidas === TESELAS_POR_LADO ** 2) avisarCompleto(ctx);
  };
  for (let fila = 0; fila < TESELAS_POR_LADO; fila++) {
    for (let columna = 0; columna < TESELAS_POR_LADO; columna++) {
      const imagen = new Image();
      imagen.crossOrigin = 'anonymous';
      imagen.onerror = recibir;
      imagen.onload = () => {
        ctx.drawImage(imagen, columna * PIXELES_TESELA, fila * PIXELES_TESELA);
        recibir();
      };
      imagen.src = `${SERVIDOR}/${zoom}/${primera.y + fila}/${primera.x + columna}`;
    }
  }
  return textura;
}
