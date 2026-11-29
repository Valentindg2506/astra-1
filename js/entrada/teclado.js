const ORDENES = {
  Space: 'DESPEGAR',
  KeyX: 'CORTAR_MOTOR',
  KeyT: 'PILOTO_AUTOMATICO',
  KeyP: 'PROGRADO',
  KeyO: 'RETROGRADO',
  KeyI: 'REENTRADA',
  KeyC: 'MANTENER',
  KeyV: 'CAMBIAR_VISTA',
  KeyN: 'REINICIAR',
  Enter: 'CONFIRMAR',
  Escape: 'CANCELAR',
};

export class Teclado {
  constructor() {
    this.pulsadas = new Set();
    this.alPulsar = () => {};
    addEventListener('keydown', (evento) => {
      if (ORDENES[evento.code] && !evento.repeat) {
        evento.preventDefault();
        this.alPulsar(ORDENES[evento.code]);
      }
      this.pulsadas.add(evento.code);
    });
    addEventListener('keyup', (evento) => this.pulsadas.delete(evento.code));
  }

  pulsada(tecla) {
    return this.pulsadas.has(tecla);
  }

  ejes() {
    const eje = (positiva, negativa) => this.pulsada(positiva) - this.pulsada(negativa);
    return {
      cabeceo: eje('KeyW', 'KeyS'),
      guinada: eje('KeyD', 'KeyA'),
      alabeo: eje('KeyE', 'KeyQ'),
      potencia: eje('KeyR', 'KeyF'),
    };
  }
}
