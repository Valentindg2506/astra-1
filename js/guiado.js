import * as THREE from 'three';

export const PERIGEO_OBJETIVO = 125000;

const ALTITUD_OBJETIVO = 135000;
const ALTITUD_INICIO_GIRO = 300; // la inclinación empieza con poca presión dinámica
const ALTITUD_FIN_GIRO = 80000;
const GRADOS = 180 / Math.PI;

// Con los aceleradores se sigue un programa fijo de giro gravitatorio. Con el tanque externo se calcula
// el cabeceo en cada momento para subir hasta la altitud objetivo sin caer mientras se gana velocidad horizontal.
// Mientras el aire es denso, el morro no se separa mucho de la trayectoria para no romper la estructura.
export function cabeceoGuiado(nave) {
  const deseado = nave.etapa !== 1 || nave.empuje === 0 ? programaDeGiro(nave.altitud) : cabeceoParaSubir(nave);
  const velocidad = nave.velocidad.length();
  if (velocidad < 50) return deseado;

  const trayectoria = Math.asin(THREE.MathUtils.clamp(nave.velocidadVertical / velocidad, -1, 1)) * GRADOS;
  const margen = Math.min(90, 80 / (nave.presionDinamica / 1000 + 0.01));
  return THREE.MathUtils.clamp(deseado, trayectoria - margen, trayectoria + margen);
}

function cabeceoParaSubir(nave) {
  const vertical = nave.velocidadVertical;
  const horizontal = Math.sqrt(Math.max(0, nave.velocidad.lengthSq() - vertical ** 2));
  const radio = nave.altitud + 6371000;
  const gravedadAparente = nave.gravedad - horizontal ** 2 / radio;
  const verticalDeseada = THREE.MathUtils.clamp((ALTITUD_OBJETIVO - nave.altitud) / 40, -50, 250);
  const aceleracionNecesaria = (verticalDeseada - vertical) / 10 + gravedadAparente;
  return Math.asin(THREE.MathUtils.clamp(aceleracionNecesaria / (nave.empuje / nave.masa), -0.3, 1)) * GRADOS;
}

function programaDeGiro(altitud) {
  const progreso = THREE.MathUtils.clamp((altitud - ALTITUD_INICIO_GIRO) / (ALTITUD_FIN_GIRO - ALTITUD_INICIO_GIRO), 0, 1);
  return 90 * (1 - progreso ** 0.6);
}

// Dirección hacia la que debería apuntar el morro: hacia el este, con el cabeceo calculado.
export function direccionGuiada(nave) {
  const arriba = nave.vertical();
  const este = new THREE.Vector3(arriba.y, -arriba.x, 0).normalize();
  const cabeceo = THREE.MathUtils.degToRad(cabeceoGuiado(nave));
  return este.multiplyScalar(Math.cos(cabeceo)).addScaledVector(arriba, Math.sin(cabeceo));
}
