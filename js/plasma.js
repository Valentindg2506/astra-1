import * as THREE from 'three';

// En la reentrada el aire que hay delante de la nave se comprime tanto que se calienta a miles de grados y
// brilla: una envoltura de plasma rosada y anaranjada por delante y una estela incandescente por detrás.
// Ambas se orientan según la trayectoria, no según hacia dónde apunte la nave.
const CALOR_VISIBLE = 0.08;
const CALOR_MAXIMO = 0.7;

const SOMBREADO = {
  vertexShader: /* glsl */ `
    #include <common>
    #include <logdepthbuf_pars_vertex>
    varying vec3 vLocal;
    varying vec3 vNormal;
    varying vec3 vVista;
    void main() {
      vLocal = position;
      vec4 posicion = modelViewMatrix * vec4(position, 1.0);
      vNormal = normalize(normalMatrix * normal);
      vVista = normalize(-posicion.xyz);
      gl_Position = projectionMatrix * posicion;
      #include <logdepthbuf_vertex>
    }`,
  fragmentShader: /* glsl */ `
    #include <logdepthbuf_pars_fragment>
    uniform float uIntensidad;
    uniform float uTiempo;
    uniform float uEstela;
    varying vec3 vLocal;
    varying vec3 vNormal;
    varying vec3 vVista;
    void main() {
      #include <logdepthbuf_fragment>
      // vLocal.z va de -1 (delante, donde choca el aire) a +1 (detrás).
      float delante = uEstela > 0.5 ? pow(1.0 - (vLocal.z * 0.5 + 0.5), 3.0) : smoothstep(1.0, -1.0, vLocal.z);
      float borde = pow(1.0 - abs(dot(normalize(vNormal), normalize(vVista))), 1.5);
      float parpadeo = 0.75 + 0.25 * sin(uTiempo * 31.0 + vLocal.z * 9.0 + vLocal.x * 5.0) * sin(uTiempo * 17.0 + vLocal.y * 7.0);
      vec3 color = uEstela > 0.5 ? mix(vec3(0.9, 0.25, 0.05), vec3(1.0, 0.55, 0.3), delante) : mix(vec3(1.0, 0.3, 0.05), vec3(1.0, 0.6, 0.55), delante);
      // Brilla sobre todo en el contorno y en la parte que choca con el aire: el centro deja ver la nave.
      float brillo = uIntensidad * parpadeo * (uEstela > 0.5 ? delante * borde * 0.5 : (delante * borde * 1.6 + delante * delante * 0.25));
      gl_FragColor = vec4(color * 2.0 * brillo, brillo);
      #include <colorspace_fragment>
    }`,
};

function materialPlasma(estela) {
  return new THREE.ShaderMaterial({
    ...SOMBREADO,
    uniforms: { uIntensidad: { value: 0 }, uTiempo: { value: 0 }, uEstela: { value: estela ? 1 : 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

export class Plasma {
  constructor() {
    // Envoltura: un elipsoide que rodea la nave, más largo que ancho.
    this.envoltura = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), materialPlasma(false));
    this.envoltura.scale.set(14, 14, 30);
    // Estela: un cono que se abre hacia atrás, de unos 250 m.
    this.estela = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.3, 2, 32, 1, true).rotateX(Math.PI / 2), materialPlasma(true));
    this.estela.scale.set(12, 12, 90);
    this.estela.position.z = 100;
    this.grupo = new THREE.Group().add(this.envoltura, this.estela);
    this.grupo.visible = false;
    this.tiempo = 0;
  }

  // Entre 0 (nada) y 1 (máximo brillo), según el calor de la reentrada.
  static intensidad(nave) {
    return THREE.MathUtils.smoothstep(nave.calentamiento, CALOR_VISIBLE, CALOR_MAXIMO);
  }

  actualizar(nave, dt) {
    const intensidad = nave.estado === 'vuelo' ? Plasma.intensidad(nave) : 0;
    this.grupo.visible = intensidad > 0.01;
    if (!this.grupo.visible) return;

    this.tiempo += dt;
    for (const malla of [this.envoltura, this.estela]) {
      malla.material.uniforms.uIntensidad.value = intensidad;
      malla.material.uniforms.uTiempo.value = this.tiempo;
    }
    // Centrado en la mitad del orbitador y orientado según la trayectoria.
    this.grupo.position.copy(nave.posicion).addScaledVector(nave.eje(0, 0, 1), 15);
    this.grupo.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), nave.velocidad.clone().normalize());
  }
}
