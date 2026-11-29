// Traduce una frase a una intención. No sabe nada de la pantalla ni del micrófono,
// así que se puede probar con texto escrito.

const VOCABULARIO = {
  DESPEGAR: ['despega', 'despegar', 'despegue', 'ignicion'],
  POTENCIA_MAXIMA: ['maxima', 'a tope'],
  MAS_POTENCIA: ['mas potencia', 'acelera', 'acelerar', 'sube'],
  MENOS_POTENCIA: ['menos potencia', 'reduce', 'baja'],
  CORTAR_MOTOR: ['corta', 'cortar', 'apaga', 'apagar'],
  PILOTO_AUTOMATICO: ['automatico', 'autopiloto'],
  PROGRADO: ['progrado', 'prograda'],
  RETROGRADO: ['retrogrado', 'retrograda', 'frenar', 'frena'],
  REENTRADA: ['reentrada', 'panza'],
  MANTENER: ['mantener', 'manten', 'estabiliza', 'estabilizar'],
  CAMBIAR_VISTA: ['camara', 'vista', 'exterior', 'interior'],
  REINICIAR: ['reinicia', 'reiniciar', 'reinicio'],
  CONFIRMAR: ['si', 'confirmo', 'confirmar', 'confirma'],
  CANCELAR: ['no', 'cancela', 'cancelar'],
};

export const DESCRIPCIONES = {
  DESPEGAR: 'Iniciar el despegue',
  POTENCIA_MAXIMA: 'Potencia máxima',
  MAS_POTENCIA: 'Subir potencia',
  MENOS_POTENCIA: 'Bajar potencia',
  CORTAR_MOTOR: 'Cortar el motor',
  PILOTO_AUTOMATICO: 'Conectar el piloto automático',
  PROGRADO: 'Apuntar en la dirección del movimiento',
  RETROGRADO: 'Apuntar hacia atrás para frenar',
  REENTRADA: 'Posición de reentrada, de panza',
  MANTENER: 'Mantener la actitud actual',
  CAMBIAR_VISTA: 'Cambiar de cámara',
  REINICIAR: 'Reiniciar la misión',
};

const ACCIONES_PELIGROSAS = ['CORTAR_MOTOR', 'REINICIAR'];

export function interpretar(texto) {
  const frase = ` ${normalizar(texto)} `;
  const encontrada = Object.entries(VOCABULARIO)
    .find(([, palabras]) => palabras.some((palabra) => frase.includes(` ${palabra} `)));
  return encontrada ? encontrada[0] : 'DESCONOCIDO';
}

export function esFiable(confianza) {
  return confianza >= 0.8;
}

export function requiereConfirmacion(intencion) {
  return ACCIONES_PELIGROSAS.includes(intencion);
}

function normalizar(texto) {
  return texto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z ]/g, '').trim();
}
