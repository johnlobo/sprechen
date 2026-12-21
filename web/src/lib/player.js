// Reproduce trozos de audio en orden, en cuanto cada uno está listo, sin huecos entre frases.
export class Player {
  constructor() {
    this.ctx = null;
    this.chain = Promise.resolve();
    this.nextStart = 0;
    this.sources = new Set();
    this.generation = 0;
  }

  // Llamar desde un clic: los navegadores solo dejan sonar audio tras un gesto del usuario.
  async unlock() {
    if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    // 'suspended' antes del primer clic; 'interrupted' en iOS tras usar el micrófono o una llamada
    if (this.ctx.state !== 'running') await this.ctx.resume();
  }

  // bufferPromise: Promise<ArrayBuffer> (WAV). Devuelve una promesa que se cumple cuando acaba de sonar.
  enqueue(bufferPromise) {
    const gen = this.generation;
    const decoded = bufferPromise.then((b) => this.ctx.decodeAudioData(b));
    decoded.catch(() => {});
    // .catch: si una frase falla, las siguientes siguen sonando
    this.chain = this.chain.catch(() => {}).then(async () => {
      const buf = await decoded;
      if (gen !== this.generation) return;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.ctx.destination);
      const at = Math.max(this.ctx.currentTime + 0.02, this.nextStart);
      src.start(at);
      this.nextStart = at + buf.duration;
      this.sources.add(src);
      src.onended = () => this.sources.delete(src);
    });
    return this.chain;
  }

  // Promesa que se cumple cuando termina todo lo encolado.
  async idle() {
    await this.chain.catch(() => {});
    const wait = Math.max(0, this.nextStart - (this.ctx?.currentTime ?? 0));
    await new Promise((r) => setTimeout(r, wait * 1000));
  }

  stop() {
    this.generation++;
    this.sources.forEach((s) => { try { s.stop(); } catch { /* ya parado */ } });
    this.sources.clear();
    this.chain = Promise.resolve();
    this.nextStart = 0;
  }
}
