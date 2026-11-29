let contexto;
let rugido;
let chasquido;

// Dos capas de ruido: un rugido grave que se nota también en el vacío (vibración de la estructura)
// y un chasquido más agudo que solo se oye mientras hay aire.
export function iniciarSonido() {
  contexto = new AudioContext();
  const ruido = contexto.createBuffer(1, contexto.sampleRate * 3, contexto.sampleRate);
  const muestras = ruido.getChannelData(0);
  for (let i = 0; i < muestras.length; i++) muestras[i] = Math.random() * 2 - 1;

  const fuente = new AudioBufferSourceNode(contexto, { buffer: ruido, loop: true });
  rugido = crearCapa(fuente, { type: 'lowpass', frequency: 90 });
  chasquido = crearCapa(fuente, { type: 'bandpass', frequency: 900, Q: 0.6 });
  fuente.start();
}

function crearCapa(fuente, filtro) {
  const volumen = new GainNode(contexto, { gain: 0 });
  fuente.connect(new BiquadFilterNode(contexto, filtro)).connect(volumen).connect(contexto.destination);
  return volumen;
}

export function actualizarSonido(intensidad, densidadAire) {
  if (!contexto) return;
  const aire = Math.min(1, densidadAire);
  rugido.gain.setTargetAtTime(intensidad * (0.6 + 1.4 * aire), contexto.currentTime, 0.2);
  chasquido.gain.setTargetAtTime(intensidad * 0.12 * aire, contexto.currentTime, 0.2);
}

// Estruendo de la explosión: ruido grave que se apaga en unos segundos. En el vacío apenas se oye.
export function sonarExplosion(densidadAire) {
  if (!contexto) return;
  const duracion = 4;
  const ruido = contexto.createBuffer(1, contexto.sampleRate * duracion, contexto.sampleRate);
  const muestras = ruido.getChannelData(0);
  for (let i = 0; i < muestras.length; i++) muestras[i] = (Math.random() * 2 - 1) * (1 - i / muestras.length) ** 3;
  const fuente = new AudioBufferSourceNode(contexto, { buffer: ruido });
  fuente
    .connect(new BiquadFilterNode(contexto, { type: 'lowpass', frequency: 300 }))
    .connect(new GainNode(contexto, { gain: 0.3 + 1.7 * Math.min(1, densidadAire) }))
    .connect(contexto.destination);
  fuente.start();
}

export function hablar(texto) {
  speechSynthesis.cancel();
  speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(texto), { lang: 'es-ES', rate: 1.1 }));
}
