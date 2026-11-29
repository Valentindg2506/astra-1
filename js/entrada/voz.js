export class ReconocedorVoz {
  constructor({ alEscuchar, alOir, alEntender, alFallar }) {
    const Reconocimiento = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.disponible = Boolean(Reconocimiento);
    if (!this.disponible) return;

    this.reconocimiento = Object.assign(new Reconocimiento(), { lang: 'es-ES', continuous: true, interimResults: true });
    this.reconocimiento.onstart = alEscuchar;
    // Chrome corta la escucha tras un rato de silencio: se vuelve a arrancar.
    this.reconocimiento.onend = () => this.activo && this.reconocimiento.start();
    this.reconocimiento.onerror = ({ error }) => {
      if (error === 'no-speech') return;
      if (error === 'not-allowed') this.activo = false;
      alFallar(`Micrófono: ${error}`);
    };
    this.reconocimiento.onresult = ({ results, resultIndex }) => {
      // Se ignora lo que dice la propia nave por los altavoces.
      if (speechSynthesis.speaking) return;
      const resultado = results[resultIndex];
      const { transcript, confidence } = resultado[0];
      if (resultado.isFinal) alEntender(transcript, confidence);
      else alOir(transcript);
    };
  }

  activar() {
    this.activo = true;
    this.reconocimiento.start();
  }
}
