import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

// Modelos 3D oficiales de la NASA, de dominio público (github.com/nasa/NASA-3D-Resources), copiados en la
// carpeta modelos/. Vienen comprimidos con Draco.
const CARPETA = 'modelos/';
const DRACO = 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/gltf/';
const PULGADA = 0.0254;

const cargador = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath(DRACO));

export async function cargarModeloNasa(archivo, escala = PULGADA) {
  const { scene } = await cargador.loadAsync(CARPETA + archivo);
  scene.scale.setScalar(escala);
  return new THREE.Group().add(scene);
}

// Mueve el modelo para que el punto de su caja indicado por `ancla` (0 = mínimo, 0.5 = centro, 1 = máximo
// en cada eje) quede en `destino`.
export function colocar(modelo, ancla, destino) {
  modelo.updateMatrixWorld(true);
  const caja = new THREE.Box3().setFromObject(modelo);
  const punto = new THREE.Vector3(
    THREE.MathUtils.lerp(caja.min.x, caja.max.x, ancla[0]),
    THREE.MathUtils.lerp(caja.min.y, caja.max.y, ancla[1]),
    THREE.MathUtils.lerp(caja.min.z, caja.max.z, ancla[2]),
  );
  modelo.position.add(destino.clone().sub(punto));
  return caja;
}
