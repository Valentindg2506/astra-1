import { DESCRIPCIONES, esFiable, requiereConfirmacion } from './interprete.js';

// Recibe intenciones de cualquier entrada (voz, gestos o teclado) y decide si se
// ejecutan directamente o si hay que pedir confirmación antes.
export class Asistente {
  constructor(ejecutar, alCambiar) {
    this.ejecutar = ejecutar;
    this.alCambiar = alCambiar;
    this.estado = 'IDLE';
    this.reposo = 'IDLE';
    this.pendiente = null;
  }

  recibir(intencion, confianza = 1) {
    if (this.pendiente) return this.resolver(intencion);
    if (intencion === 'CONFIRMAR' || intencion === 'CANCELAR') return;
    if (intencion === 'DESCONOCIDO') return this.cambiar('ERROR', 'No he entendido la orden');

    if (requiereConfirmacion(intencion) || !esFiable(confianza)) {
      this.pendiente = intencion;
      const motivo = esFiable(confianza) ? '' : ' (no estoy seguro de haberte entendido)';
      return this.cambiar('CONFIRMATION_REQUIRED', `¿${DESCRIPCIONES[intencion]}?${motivo}`);
    }
    this.completar(intencion);
  }

  resolver(respuesta) {
    if (respuesta === 'CONFIRMAR') {
      this.completar(this.pendiente);
    } else if (respuesta === 'CANCELAR') {
      this.pendiente = null;
      this.cambiar(this.reposo, 'Orden cancelada');
    }
  }

  completar(intencion) {
    this.pendiente = null;
    this.ejecutar(intencion);
    this.cambiar('EXECUTED', DESCRIPCIONES[intencion]);
  }

  escuchando() {
    this.reposo = 'LISTENING';
    if (this.estado === 'IDLE') this.cambiar('LISTENING');
  }

  oyendo(texto) {
    if (!this.pendiente) this.cambiar('PROCESSING', `«${texto}»`);
  }

  cambiar(estado, mensaje = '') {
    this.estado = estado;
    this.alCambiar(estado, mensaje);
    clearTimeout(this.temporizador);
    if (estado === 'EXECUTED' || estado === 'ERROR') {
      this.temporizador = setTimeout(() => this.cambiar(this.reposo), 2000);
    }
  }
}
