import * as THREE from 'three';
import { RADIO_TIERRA, CENTRO_TIERRA } from './nave.js';

// Imágenes de la NASA (Blue Marble y Black Marble) publicadas con el paquete three-globe.
const IMAGENES = 'https://unpkg.com/three-globe@2.31.0/example/';
const CABO_CANAVERAL = { latitud: 28.6084, longitud: -80.6043 };

const cargador = new THREE.TextureLoader();

function textura(ruta, color = true) {
  const imagen = cargador.load(IMAGENES + ruta);
  if (color) imagen.colorSpace = THREE.SRGBColorSpace;
  imagen.anisotropy = 8;
  return imagen;
}

// Planeta con día, noche, relieve, sombras de las nubes, reflejo del sol en el agua y la neblina azul
// de la atmósfera vista desde arriba.
const SOMBREADO_TIERRA = {
  vertexShader: /* glsl */ `
    #include <common>
    #include <logdepthbuf_pars_vertex>
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vEste;
    varying vec3 vNorte;
    varying vec3 vPosicion;
    void main() {
      vUv = uv;
      // Ejes locales de la superficie: hacia el este y hacia el norte, para inclinar la normal con el relieve.
      vec3 este = normalize(cross(vec3(0.0, 1.0, 0.0), normal));
      vNormal = normalize(mat3(modelMatrix) * normal);
      vEste = normalize(mat3(modelMatrix) * este);
      vNorte = cross(vNormal, vEste);
      vec4 mundo = modelMatrix * vec4(position, 1.0);
      vPosicion = mundo.xyz;
      gl_Position = projectionMatrix * viewMatrix * mundo;
      #include <logdepthbuf_vertex>
    }`,
  fragmentShader: /* glsl */ `
    #include <logdepthbuf_pars_fragment>
    uniform sampler2D mapaDia;
    uniform sampler2D mapaNoche;
    uniform sampler2D mapaAgua;
    uniform sampler2D mapaRelieve;
    uniform sampler2D mapaNubes;
    uniform vec3 uSol;
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vEste;
    varying vec3 vNorte;
    varying vec3 vPosicion;

    const vec2 PIXEL_RELIEVE = vec2(1.0 / 2048.0, 1.0 / 1024.0);
    const float EXAGERACION = 1.2; // el relieve real visto desde la órbita es casi invisible

    void main() {
      #include <logdepthbuf_fragment>
      vec3 normalEsfera = normalize(vNormal);
      float haciaEste = texture2D(mapaRelieve, vUv + vec2(PIXEL_RELIEVE.x, 0.0)).r - texture2D(mapaRelieve, vUv - vec2(PIXEL_RELIEVE.x, 0.0)).r;
      float haciaNorte = texture2D(mapaRelieve, vUv + vec2(0.0, PIXEL_RELIEVE.y)).r - texture2D(mapaRelieve, vUv - vec2(0.0, PIXEL_RELIEVE.y)).r;
      vec3 normal = normalize(normalEsfera - EXAGERACION * (haciaEste * normalize(vEste) + haciaNorte * normalize(vNorte)));

      vec3 vista = normalize(cameraPosition - vPosicion);
      float luz = dot(normal, uSol);
      float luzEsfera = dot(normalEsfera, uSol);
      float diurno = smoothstep(-0.05, 0.2, luzEsfera);

      // Las nubes, más altas, dejan su sombra un poco desplazada respecto al sol.
      vec2 desplazamiento = vec2(dot(uSol, normalize(vEste)), dot(uSol, normalize(vNorte))) * 0.0015;
      float sombraNube = texture2D(mapaNubes, vUv - desplazamiento).a;

      vec3 color = texture2D(mapaDia, vUv).rgb * (0.02 + 1.5 * max(luz, 0.0)) * (1.0 - 0.45 * sombraNube);

      float agua = texture2D(mapaAgua, vUv).r;
      vec3 medio = normalize(uSol + vista);
      color += vec3(1.0, 0.9, 0.75) * pow(max(dot(normalEsfera, medio), 0.0), 120.0) * agua * diurno * 2.0;

      vec3 ciudades = texture2D(mapaNoche, vUv).rgb;
      color += ciudades * vec3(1.0, 0.75, 0.45) * (1.0 - smoothstep(-0.2, 0.05, luzEsfera)) * 1.2;

      // Hacia el borde se ve a través de más aire: la superficie se vuelve azul y brillante.
      float borde = pow(1.0 - max(dot(normalEsfera, vista), 0.0), 3.0);
      vec3 neblina = vec3(0.4, 0.65, 1.0) * (0.15 + 1.3 * max(luzEsfera, 0.0));
      color = mix(color, neblina, clamp(borde * diurno, 0.0, 0.95));
      color += vec3(1.0, 0.45, 0.15) * 0.3 * borde * (1.0 - abs(clamp(luzEsfera * 4.0, -1.0, 1.0)));

      gl_FragColor = vec4(color, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

// Capa fina de aire alrededor del planeta: azul en el lado del día y anaranjada en el terminador.
const SOMBREADO_ATMOSFERA = {
  vertexShader: /* glsl */ `
    #include <common>
    #include <logdepthbuf_pars_vertex>
    varying vec3 vNormal;
    varying vec3 vPosicion;
    void main() {
      vNormal = normalize(mat3(modelMatrix) * normal);
      vec4 mundo = modelMatrix * vec4(position, 1.0);
      vPosicion = mundo.xyz;
      gl_Position = projectionMatrix * viewMatrix * mundo;
      #include <logdepthbuf_vertex>
    }`,
  fragmentShader: /* glsl */ `
    #include <logdepthbuf_pars_fragment>
    uniform vec3 uSol;
    uniform float uIntensidad;
    varying vec3 vNormal;
    varying vec3 vPosicion;
    void main() {
      #include <logdepthbuf_fragment>
      vec3 normal = normalize(vNormal);
      vec3 vista = normalize(cameraPosition - vPosicion);
      float espesor = pow(clamp(-dot(normal, vista), 0.0, 1.0), 6.0);
      float luz = dot(normal, uSol);
      vec3 color = mix(vec3(1.0, 0.45, 0.2), vec3(0.3, 0.6, 1.0), smoothstep(-0.1, 0.3, luz));
      float brillo = espesor * smoothstep(-0.3, 0.2, luz) * 4.0;
      gl_FragColor = vec4(color * brillo, brillo * uIntensidad);
      #include <colorspace_fragment>
    }`,
};

export class Tierra {
  constructor(escena, direccionSol) {
    const texturaNubes = textura('clouds/clouds.png');
    // Un poco más pequeña que la Tierra real para que las imágenes de satélite queden siempre por encima.
    this.planeta = new THREE.Mesh(new THREE.SphereGeometry(RADIO_TIERRA - 200, 512, 256), new THREE.ShaderMaterial({
      ...SOMBREADO_TIERRA,
      uniforms: {
        mapaDia: { value: textura('img/earth-blue-marble.jpg') },
        mapaNoche: { value: textura('img/earth-night.jpg') },
        mapaAgua: { value: textura('img/earth-water.png', false) },
        mapaRelieve: { value: textura('img/earth-topology.png', false) },
        mapaNubes: { value: texturaNubes },
        uSol: { value: direccionSol },
      },
    }));

    this.nubes = new THREE.Mesh(
      new THREE.SphereGeometry(RADIO_TIERRA + 6000, 256, 128),
      new THREE.MeshLambertMaterial({ map: texturaNubes, transparent: true, depthWrite: false }),
    );

    this.atmosfera = new THREE.Mesh(new THREE.SphereGeometry(RADIO_TIERRA + 70000, 256, 128), new THREE.ShaderMaterial({
      ...SOMBREADO_ATMOSFERA,
      uniforms: { uSol: { value: direccionSol }, uIntensidad: { value: 0 } },
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }));

    for (const capa of [this.planeta, this.nubes, this.atmosfera]) {
      capa.position.copy(CENTRO_TIERRA);
      capa.quaternion.copy(ORIENTACION);
      escena.add(capa);
    }
  }

  actualizar(altitud) {
    this.nubes.material.opacity = 0.8 * THREE.MathUtils.smoothstep(altitud, 6000, 20000);
    this.nubes.visible = this.nubes.material.opacity > 0.01;
    // El halo es una capa de 70 km: solo se ve bien desde fuera. Desde dentro blanquearía todo el cielo.
    this.atmosfera.material.uniforms.uIntensidad.value = THREE.MathUtils.smoothstep(altitud, 75000, 130000);
  }
}

// Gira la Tierra para que Cabo Cañaveral quede justo debajo de la base y el norte hacia -Z.
const ORIENTACION = (() => {
  const plataforma = direccionLocal(CABO_CANAVERAL.latitud, CABO_CANAVERAL.longitud);
  const subir = new THREE.Quaternion().setFromUnitVectors(plataforma, new THREE.Vector3(0, 1, 0));
  const norte = new THREE.Vector3(0, 1, 0).applyQuaternion(subir);
  const alinear = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI - Math.atan2(norte.x, norte.z));
  return alinear.multiply(subir);
})();

// Dirección desde el centro de la Tierra hacia una latitud y longitud, igual que la usa la textura de la esfera.
function direccionLocal(latitud, longitud) {
  const lat = THREE.MathUtils.degToRad(latitud);
  const fi = THREE.MathUtils.degToRad(longitud + 180);
  return new THREE.Vector3(-Math.cos(fi) * Math.cos(lat), Math.sin(lat), Math.sin(fi) * Math.cos(lat));
}

// La misma dirección, ya en el mundo del juego.
export function direccionEnLaTierra(latitud, longitud) {
  return direccionLocal(latitud, longitud).applyQuaternion(ORIENTACION);
}
