// Micrófono en streaming hacia Vosk: AudioWorklet -> PCM 16 kHz mono int16 -> WebSocket.
// Se pide un AudioContext a 16 kHz para que el navegador remuestree con calidad; si no lo admite,
// se remuestrea a mano (peor: el remuestreo manual hizo que Vosk entendiera menos en el prototipo).
import { pb } from './pb.js';

const WORKLET = "class P extends AudioWorkletProcessor{process(i){const c=i[0][0];if(c)this.port.postMessage(c.slice());return true;}}registerProcessor('cap',P);";

const LIVE_MS = 2500;   // espera máxima a que el micrófono dé sonido
const TAIL_MS = 350;    // lo que se sigue grabando tras pulsar «He terminado»

// Se resuelve cuando el micrófono ya está oyendo: solo entonces hay que decir «habla».
// phrases: frases que se espera oír (ejercicios de repetir): Vosk entiende mucho mejor el acento con esa pista.
// precise: el texto final lo da TinyASR (unos segundos más, pero entiende mejor); lo que se ve al hablar es de Vosk.
export async function startMic({ onPartial, phrases, precise }) {
  const mic = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
  });
  const AC = window.AudioContext || window.webkitAudioContext;
  let ac, src;
  try {
    ac = new AC({ sampleRate: 16000 });
    src = ac.createMediaStreamSource(mic);
  } catch {
    try { ac?.close(); } catch { /* nada */ }
    ac = new AC();
    src = ac.createMediaStreamSource(mic);
  }
  await ac.resume();
  await ac.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' })));
  const node = new AudioWorkletNode(ac, 'cap');
  const mute = ac.createGain();
  mute.gain.value = 0;
  src.connect(node); node.connect(mute); mute.connect(ac.destination);

  const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host +
    location.pathname.replace(/[^/]*$/, '') + 'ws/stt');
  let queue = [];
  let resolve, reject;
  const final = new Promise((res, rej) => { resolve = res; reject = rej; });
  final.catch(() => {});
  ws.onopen = () => {
    ws.send(JSON.stringify({ token: pb.authStore.token, frases: phrases, preciso: precise }));
    queue.forEach((b) => ws.send(b));
    queue = null;
  };
  ws.onerror = () => reject(new Error('Se cortó la conexión de voz'));
  ws.onclose = () => reject(new Error('Se cortó la conexión de voz'));
  ws.onmessage = (e) => {
    const j = JSON.parse(e.data);
    if (j.type === 'partial') onPartial?.(j.text);
    else if (j.type === 'final') resolve(j);
    else if (j.type === 'error') reject(new Error(j.message));
  };

  const ratio = ac.sampleRate / 16000;
  // El micrófono tarda en dar sonido de verdad (sobre todo en el móvil o con Bluetooth: al principio llegan
  // ceros). Hasta entonces no se le dice al alumno que hable, para no perder las primeras palabras.
  let onLive;
  const live = new Promise((res) => { onLive = res; });
  let acc = 0, n = 0, phase = 0, out = [];
  const flush = () => {
    if (!out.length) return;
    const pcm = new Int16Array(out.length);
    for (let i = 0; i < out.length; i++) pcm[i] = Math.max(-1, Math.min(1, out[i])) * 32767;
    out = [];
    if (queue) queue.push(pcm.buffer); else if (ws.readyState === 1) ws.send(pcm.buffer);
  };
  node.port.onmessage = (e) => {
    if (onLive && e.data.some((x) => x !== 0)) { onLive(); onLive = null; }
    for (const x of e.data) {
      acc += x; n++; phase += 1;
      if (phase >= ratio) { out.push(acc / n); acc = 0; n = 0; phase -= ratio; }
    }
    if (out.length >= 1600) flush(); // ~100 ms
  };

  const release = () => {
    node.port.onmessage = null;
    node.disconnect();
    mic.getTracks().forEach((t) => t.stop());
    ac.close();
  };

  await Promise.race([live, new Promise((r) => setTimeout(r, LIVE_MS))]);

  return {
    // Termina y devuelve {text, ms}. Sigue escuchando un instante para no cortar la última palabra.
    async stop() {
      await new Promise((r) => setTimeout(r, TAIL_MS));
      flush();
      release();
      const sendEnd = () => ws.send('end');
      if (ws.readyState === 1) sendEnd(); else ws.addEventListener('open', sendEnd);
      try { return await final; } finally { ws.onclose = null; try { ws.close(); } catch { /* nada */ } }
    },
    cancel() {
      release();
      ws.onclose = null;
      try { ws.close(); } catch { /* nada */ }
    },
  };
}
