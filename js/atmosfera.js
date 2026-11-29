import * as THREE from 'three';

// Cúpula que rodea a la cámara. El color depende de hacia dónde se mire y de la altitud:
// azul claro en el horizonte, más oscuro en el cénit, y negro cuando ya no queda aire.
export function crearCielo(direccionSol) {
  const cielo = new THREE.Mesh(
    new THREE.SphereGeometry(1000, 32, 16),
    new THREE.ShaderMaterial({
      uniforms: {
        uArriba: { value: new THREE.Vector3(0, 1, 0) },
        uSol: { value: direccionSol },
        uAltitud: { value: 0 },
        uColorHorizonte: { value: new THREE.Color() },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDireccion;
        void main() {
          vDireccion = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uArriba;
        uniform vec3 uSol;
        uniform float uAltitud;
        uniform vec3 uColorHorizonte;
        varying vec3 vDireccion;
        void main() {
          vec3 direccion = normalize(vDireccion);
          float elevacion = max(dot(direccion, uArriba), 0.0);
          vec3 cenit = vec3(0.10, 0.28, 0.68) * exp(-uAltitud / 7000.0);
          vec3 color = mix(uColorHorizonte, cenit, pow(elevacion, 0.45));

          float alSol = max(dot(direccion, uSol), 0.0);
          color += vec3(1.0, 0.8, 0.55) * pow(alSol, 40.0) * 0.5 * exp(-uAltitud / 15000.0);
          color += vec3(1.0, 0.97, 0.9) * smoothstep(0.9996, 0.9999, alSol) * 12.0;
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      side: THREE.BackSide,
      depthTest: false,
      depthWrite: false,
      fog: false,
    }),
  );
  cielo.renderOrder = -1;
  return cielo;
}
