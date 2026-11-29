import * as THREE from 'three';

const SENSIBILIDAD = 0.004;
const GIRO_MAXIMO = 1.9;
const INCLINACION_MAXIMA = 1.2;

// Arrastrar con el ratón mueve la cabeza del piloto (o la cámara exterior alrededor del cohete).
// La rueda acerca o aleja la cámara exterior. Doble clic centra la vista.
export class MiradaRaton {
  constructor(elemento) {
    this.giro = 0;
    this.inclinacion = 0;
    this.orientacion = new THREE.Quaternion();
    this.distancia = 100;

    elemento.addEventListener('pointermove', (evento) => {
      if (evento.buttons !== 1) return;
      this.giro = THREE.MathUtils.clamp(this.giro - evento.movementX * SENSIBILIDAD, -GIRO_MAXIMO, GIRO_MAXIMO);
      this.inclinacion = THREE.MathUtils.clamp(this.inclinacion - evento.movementY * SENSIBILIDAD, -INCLINACION_MAXIMA, INCLINACION_MAXIMA);
      this.actualizar();
    });
    elemento.addEventListener('wheel', (evento) => {
      this.distancia = THREE.MathUtils.clamp(this.distancia * 1.1 ** Math.sign(evento.deltaY), 40, 600);
    }, { passive: true });
    elemento.addEventListener('dblclick', () => this.centrar());
  }

  centrar() {
    this.giro = 0;
    this.inclinacion = 0;
    this.actualizar();
  }

  actualizar() {
    this.orientacion.setFromEuler(new THREE.Euler(this.inclinacion, this.giro, 0, 'YXZ'));
  }
}
