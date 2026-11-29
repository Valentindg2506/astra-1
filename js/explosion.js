import * as THREE from 'three';

const BOLAS_DE_FUEGO = 30;
const BOCANADAS_DE_HUMO = 40;
const DURACION_FUEGO = 3;
const DURACION_HUMO = 40;

const bocanada = (() => {
  const lienzo = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
  const ctx = lienzo.getContext('2d');
  const degradado = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  degradado.addColorStop(0, 'rgba(255,255,255,1)');
  degradado.addColorStop(0.45, 'rgba(255,255,255,0.6)');
  degradado.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = degradado;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(lienzo);
})();

// Bola de fuego del combustible que arde, destello y nube de humo que se queda flotando.
// Se coloca dentro del grupo de la nave, así que acompaña a los restos mientras caen.
export class Explosion {
  constructor() {
    this.grupo = new THREE.Group();
    this.destello = new THREE.PointLight(0xffaa55, 0, 3000, 1);
    this.grupo.add(this.destello);
    this.particulas = [
      ...Array.from({ length: BOLAS_DE_FUEGO }, () => this.crearParticula(true)),
      ...Array.from({ length: BOCANADAS_DE_HUMO }, () => this.crearParticula(false)),
    ];
    this.edad = Infinity;
  }

  crearParticula(fuego) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: bocanada,
      depthWrite: false,
      transparent: true,
      blending: fuego ? THREE.AdditiveBlending : THREE.NormalBlending,
    }));
    sprite.visible = false;
    this.grupo.add(sprite);
    return { sprite, fuego, velocidad: new THREE.Vector3(), tamano: 1, retraso: 0 };
  }

  // densidadAire: en el vacío no hay humo que se quede flotando y el fuego dura menos.
  detonar(densidadAire) {
    this.edad = 0;
    this.aire = Math.min(1, densidadAire / 1.225);
    for (const particula of this.particulas) {
      const rapidez = particula.fuego ? 30 + Math.random() * 60 : 10 + Math.random() * 30;
      particula.velocidad.randomDirection().multiplyScalar(rapidez);
      particula.sprite.position.set(0, 0, 20 + (Math.random() - 0.5) * 30);
      particula.tamano = particula.fuego ? 70 + Math.random() * 80 : 90 + Math.random() * 120;
      particula.retraso = Math.random() * (particula.fuego ? 0.6 : 1.5);
      particula.sprite.visible = false;
    }
  }

  actualizar(dt) {
    if (this.edad > DURACION_HUMO) return;
    this.edad += dt;
    this.destello.intensity = 4000 * Math.max(0, 1 - this.edad / 1.5);

    for (const particula of this.particulas) {
      const tiempo = this.edad - particula.retraso;
      const duracion = particula.fuego ? DURACION_FUEGO : DURACION_HUMO * (0.2 + 0.8 * this.aire);
      const vida = tiempo / duracion;
      particula.sprite.visible = vida > 0 && vida < 1;
      if (!particula.sprite.visible) continue;

      particula.velocidad.multiplyScalar(Math.exp(-(0.2 + this.aire) * dt));
      particula.sprite.position.addScaledVector(particula.velocidad, dt);
      particula.sprite.scale.setScalar(particula.tamano * (0.3 + Math.sqrt(vida) * (particula.fuego ? 2 : 4)));

      const material = particula.sprite.material;
      if (particula.fuego) {
        // De blanco amarillento a rojo oscuro; los valores por encima de 1 hacen que el posprocesado lo haga brillar.
        material.color.setRGB(4 * (1 - vida * 0.5), 2.5 * (1 - vida) ** 1.5, 0.8 * (1 - vida) ** 3);
        material.opacity = (1 - vida) ** 2;
      } else {
        material.color.setRGB(0.18, 0.16, 0.15);
        material.opacity = 0.75 * Math.min(1, tiempo * 2) * (1 - vida);
      }
    }
  }
}
