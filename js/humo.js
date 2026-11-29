import * as THREE from 'three';

const PARTICULAS = 240;
const VIDA = 25;
const EMISION = 10; // bocanadas por segundo
const ALTURA_MAXIMA = 45000; // más arriba el aire es tan fino que la estela apenas se ve
const CERCA_DEL_SUELO = 200;
const TAMANO_MAXIMO_EN_PANTALLA = 350; // píxeles: limita cuánto pinta cada bocanada si la cámara está dentro del humo

// Humo dibujado con una sola nube de puntos (una sola llamada a la tarjeta gráfica).
// Cada punto lleva su tamaño y su opacidad, y se dibuja como una bocanada difuminada.
const SOMBREADO = {
  vertexShader: /* glsl */ `
    #include <common>
    #include <logdepthbuf_pars_vertex>
    attribute float tamano;
    attribute float opacidad;
    uniform float uEscala;
    uniform float uMaximo;
    varying float vOpacidad;
    void main() {
      vec4 posicion = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = min(tamano * uEscala / -posicion.z, uMaximo);
      // Las bocanadas que pasan pegadas a la cámara se desvanecen para no tapar toda la pantalla.
      vOpacidad = opacidad * smoothstep(tamano * 0.3, tamano * 1.5, -posicion.z);
      gl_Position = projectionMatrix * posicion;
      #include <logdepthbuf_vertex>
    }`,
  fragmentShader: /* glsl */ `
    #include <logdepthbuf_pars_fragment>
    uniform vec3 uColor;
    varying float vOpacidad;
    void main() {
      #include <logdepthbuf_fragment>
      float distancia = length(gl_PointCoord - 0.5) * 2.0;
      float alfa = smoothstep(1.0, 0.2, distancia) * vOpacidad;
      if (alfa < 0.01) discard;
      gl_FragColor = vec4(uColor, alfa);
      #include <colorspace_fragment>
    }`,
};

export class Humo {
  constructor() {
    this.posiciones = new Float32Array(PARTICULAS * 3);
    this.tamanos = new Float32Array(PARTICULAS);
    this.opacidades = new Float32Array(PARTICULAS);
    this.particulas = Array.from({ length: PARTICULAS }, () => ({ velocidad: new THREE.Vector3(), edad: VIDA, tamano: 1, crecimiento: 1 }));

    const geometria = new THREE.BufferGeometry();
    geometria.setAttribute('position', new THREE.BufferAttribute(this.posiciones, 3));
    geometria.setAttribute('tamano', new THREE.BufferAttribute(this.tamanos, 1));
    geometria.setAttribute('opacidad', new THREE.BufferAttribute(this.opacidades, 1));
    this.material = new THREE.ShaderMaterial({
      ...SOMBREADO,
      uniforms: { uColor: { value: new THREE.Color(0xdcd9d2) }, uEscala: { value: 1 }, uMaximo: { value: TAMANO_MAXIMO_EN_PANTALLA } },
      transparent: true,
      depthWrite: false,
    });
    this.grupo = new THREE.Points(geometria, this.material);
    this.grupo.frustumCulled = false;
    this.siguiente = 0;
    this.acumulado = 0;
  }

  // El tamaño de los puntos depende de la altura de la ventana y del campo de visión de la cámara.
  ajustarEscala(alturaPantalla, camara) {
    this.material.uniforms.uEscala.value = alturaPantalla / (2 * Math.tan(THREE.MathUtils.degToRad(camara.fov / 2)));
  }

  actualizar(dt, nave, tobera) {
    if (nave.motorEncendido && nave.altitud < ALTURA_MAXIMA) {
      this.acumulado += dt * EMISION;
      for (; this.acumulado >= 1; this.acumulado--) this.emitir(tobera, nave);
    }
    this.particulas.forEach((particula, i) => {
      if (particula.edad >= VIDA) {
        this.opacidades[i] = 0;
        return;
      }
      particula.edad += dt;
      particula.velocidad.multiplyScalar(Math.exp(-0.3 * dt));
      const vida = particula.edad / VIDA;
      this.posiciones[i * 3] += particula.velocidad.x * dt;
      this.posiciones[i * 3 + 1] += particula.velocidad.y * dt;
      this.posiciones[i * 3 + 2] += particula.velocidad.z * dt;
      this.tamanos[i] = particula.tamano * (1 + vida * particula.crecimiento);
      this.opacidades[i] = 0.8 * (1 - vida) ** 1.5;
    });
    const atributos = this.grupo.geometry.attributes;
    atributos.position.needsUpdate = atributos.tamano.needsUpdate = atributos.opacidad.needsUpdate = true;
  }

  emitir(tobera, nave) {
    const i = this.siguiente;
    this.siguiente = (this.siguiente + 1) % PARTICULAS;
    const particula = this.particulas[i];
    const angulo = Math.random() * Math.PI * 2;
    particula.edad = 0;
    this.posiciones.set(tobera.toArray(), i * 3);
    if (nave.altitud < CERCA_DEL_SUELO) {
      // El chorro choca con la plataforma y sale por la zanja de llamas en forma de nube enorme.
      const fuerza = 25 + Math.random() * 35;
      particula.tamano = 70;
      particula.crecimiento = 4;
      particula.velocidad.set(Math.cos(angulo) * fuerza, 4 + Math.random() * 8, Math.sin(angulo) * fuerza);
      this.posiciones[i * 3 + 1] = 10 + Math.random() * 10;
    } else {
      // La columna se ensancha con la altura porque el aire es menos denso.
      particula.tamano = 30 + nave.altitud / 400;
      particula.crecimiento = 3;
      particula.velocidad.set(Math.cos(angulo) * 2, Math.random() * 2, Math.sin(angulo) * 2);
    }
  }
}
