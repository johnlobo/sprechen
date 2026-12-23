<script>
  import { onDestroy } from 'svelte';
  import { pb } from '../lib/pb.js';
  import * as api from '../lib/api.js';
  import { startMic } from '../lib/mic.js';
  import { Player } from '../lib/player.js';
  import { splitSentences } from '../lib/sentences.js';
  import { finalize } from '../lib/finalize.js';
  import { miNivel } from '../lib/situaciones.js';
  import Corrections from './Corrections.svelte';
  import Say from '../ex/Say.svelte';

  // lesson (opcional): {leccion, ejercicio, objetivos, ondone(result)} cuando la conversación es el paso 4 de una lección
  // player (opcional): en una lección se usa el mismo reproductor que el resto de la lección; algunos
  // navegadores (sobre todo en el móvil) dejan mudo un segundo AudioContext creado más tarde.
  let { scenario, settings, user, lesson = null, player: shared = null } = $props();
  // scenario.ficha: situación a medida, con sus objetivos y expresiones; va entera en cada petición (el servidor no guarda nada)
  const ficha = $derived(scenario.ficha ?? null);
  const objetivos = $derived(lesson?.objetivos ?? ficha?.objetivos ?? null);
  let level = $state('');
  let aid = $state(false);         // panel de expresiones abierto
  // svelte-ignore state_referenced_locally
  const levelReady = lesson ? null : Promise.resolve(scenario.subnivel || miNivel(user)).then((n) => (level = n));
  const lessonRef = $derived(lesson ? { leccion: lesson.leccion, ejercicio: lesson.ejercicio } : { subnivel: level, ...(ficha ? { ficha } : {}) });

  // start | thinking | speaking | idle | opening | listening | transcribing | correcting | done
  let status = $state('start');
  let streaming = $state(false);
  let messages = $state([]);       // {role, content}
  let partial = $state('');
  let error = $state('');
  let note = $state('');
  let result = $state(null);
  let conv = $state(null);
  let mic = null;
  let destroyed = false;
  // svelte-ignore state_referenced_locally
  const player = shared ?? new Player();

  const history = () => messages.filter((m) => m.content).map(({ role, content }) => ({ role, content }));

  async function save(role, text, engine = '') {
    try {
      await pb.collection('messages').create({ owner: user.id, conversation: conv.id, role, text, engine });
    } catch (e) {
      error = 'No se pudo guardar el mensaje: ' + e.message;
    }
  }

  async function begin() {
    await player.unlock();   // el audio solo puede empezar tras un clic
    status = 'thinking'; aid = false;
    await levelReady;
    try {
      conv = await pb.collection('conversations').create({
        owner: user.id, scenario: scenario.key, correction_mode: settings.correction_mode, level: level || 'A1-A2',
        ...(ficha ? { title: scenario.title } : {}),
      });
    } catch (e) {
      error = 'No se pudo crear la conversación: ' + e.message;
      status = 'start';
      return;
    }
    await tutorTurn();
  }

  async function tutorTurn() {
    status = 'thinking';
    streaming = true;
    error = '';
    const hist = history().slice(-40);
    player.unlock().catch(() => {});   // por si el micrófono dejó el audio suspendido o interrumpido
    messages.push({ role: 'assistant', content: '' });
    const msg = messages[messages.length - 1];
    let pend = '', full = '', engine = '';
    const speak = (s) => player.enqueue(api.tts(s, settings.speech_speed))
      .then(() => { if (status === 'thinking') status = 'speaking'; })
      .catch((e) => { error = 'No se pudo leer en voz alta: ' + e.message; });
    try {
      for await (const ev of api.chat({ scenario: scenario.key, correction_mode: settings.correction_mode, messages: hist, ...lessonRef })) {
        if (ev.type === 'engine') {
          engine = ev.engine;
          note = ev.engine === 'ollama' ? 'Responde el tutor local de respaldo (el principal no contestó).' : '';
        } else if (ev.type === 'delta') {
          full += ev.text; pend += ev.text; msg.content = full;
          const [done, rest] = splitSentences(pend);
          pend = rest;
          done.forEach(speak);
        } else if (ev.type === 'error') {
          throw new Error(ev.message);
        }
      }
      splitSentences(pend, true)[0].forEach(speak);
      if (!full.trim()) throw new Error('El tutor no respondió');
      streaming = false;
      await save('assistant', full, engine);
      await player.idle();
    } catch (e) {
      error = e.message;
      if (!full) messages.pop();
    }
    streaming = false;
    if (!destroyed && !['opening', 'listening'].includes(status) && status !== 'correcting' && status !== 'done') status = 'idle';
  }

  async function micButton() {
    if (status === 'start') return begin();
    if (status === 'listening') return finishListening();
    if (streaming || !['idle', 'speaking'].includes(status)) return;
    player.stop();   // interrumpe al tutor
    error = ''; partial = ''; status = 'opening';
    try {
      const m = await startMic({ onPartial: (t) => (partial = t) });
      if (destroyed) { m.cancel(); return; }
      mic = m;
      status = 'listening';
    } catch (e) {
      error = 'No hay acceso al micrófono: ' + e.message;
      status = 'idle';
    }
  }

  async function finishListening() {
    status = 'transcribing';
    let text = '';
    try { text = ((await mic.stop()).text || '').trim(); } catch (e) { error = e.message; }
    mic = null; partial = '';
    if (!text) {
      if (!error) error = 'No te he entendido. Prueba otra vez.';
      status = 'idle';
      return;
    }
    messages.push({ role: 'user', content: text });
    await save('user', text);
    await tutorTurn();
  }

  async function finish() {
    mic?.cancel(); mic = null; player.stop();
    status = 'correcting';
    try {
      result = await finalize(conv.id, history(), lessonRef);
    } catch (e) {
      error = 'No se pudieron preparar las correcciones: ' + e.message + '. Puedes verlas luego en el historial.';
      result = { items: [], summary: '' };
    }
    status = 'done';
  }

  // Si se sale sin pulsar «Terminar», las correcciones se preparan igualmente en segundo plano.
  onDestroy(() => {
    destroyed = true; mic?.cancel(); player.stop();
    if (conv && status !== 'done' && status !== 'correcting' && spoke) finalize(conv.id, history(), lessonRef).catch(() => {});
  });

  const spoke = $derived(messages.some((m) => m.role === 'user' && m.content));
  const canFinish = $derived(conv && spoke && !streaming && ['idle', 'speaking'].includes(status));

  const LABELS = {
    start: 'Empezar conversación', thinking: 'El tutor está pensando…', speaking: '🎤 Interrumpir y hablar',
    idle: '🎤 Hablar', opening: '⏳ Espera, abriendo el micrófono…', listening: '⏹ He terminado', transcribing: 'Un momento…', correcting: 'Preparando correcciones…',
  };
</script>

{#if !lesson}
  <div class="top">
    <a href="#/hablar">← Hablar</a>
  </div>
  <h1>{scenario.title}</h1>
  {#if level}<span class="pill">Nivel {level}</span>{/if}
{/if}
<p class="mut small">{scenario.description}</p>
{#if objetivos && status === 'start'}
  <div class="card small">
    <b>En esta conversación intenta:</b>
    {#each objetivos as o}<div>• {o.texto}</div>{/each}
  </div>
{/if}
{#if ficha && status !== 'done'}
  <details class="card small aid" class:live-aid={status !== 'start'} bind:open={aid}>
    <summary><b>Expresiones útiles{status === 'start' ? '' : ' y objetivos'}</b></summary>
    {#if status !== 'start'}{#each objetivos as o}<div>• {o.texto}</div>{/each}<hr />{/if}
    {#each ficha.expresiones as x}
      <div class="exp">
        <span><b lang="de">{x.de}</b><br /><span class="mut">{x.es}</span></span>
        {#if status === 'start' || status === 'idle'}<Say text={x.de} {player} speed={settings.speech_speed} />{/if}
      </div>
    {/each}
  </details>
{/if}

<div class="chat">
  {#each messages as m, i (i)}
    {#if m.content}<div class="bubble {m.role}">{m.content}</div>{/if}
  {/each}
  {#if status === 'listening' || status === 'transcribing'}
    <div class="bubble user live">{partial || (status === 'listening' ? '🟢 ¡Habla ahora!' : '…')}</div>
  {/if}
</div>

{#if note}<p class="mut small">{note}</p>{/if}
{#if error}<p class="err small">{error}</p>{/if}

{#if status === 'done'}
  {#if objetivos}
    <h2>Objetivos</h2>
    {#each objetivos as o}
      {@const hit = result?.objetivos?.find((x) => x.id === o.id)?.cumplido}
      <div>{hit ? '✅' : '⬜'} {o.texto}</div>
    {/each}
  {/if}
  <h2>Correcciones</h2>
  <Corrections items={result?.items ?? []} summary={result?.summary ?? ''} />
  {#if lesson}
    <button class="primary next" style="margin-top: 14px" onclick={() => lesson.ondone(result)}>{lesson.doneLabel ?? 'Terminar la lección'}</button>
  {:else}
    <div class="row" style="margin-top: 14px"><a href="#/historial">Ver en el historial</a> · <a href="#/hablar">Otra conversación</a></div>
  {/if}
{:else}
  <div class="dock">
    <button class="mic {status}" class:primary={status === 'start' || status === 'idle'} onclick={micButton}
      disabled={status === 'thinking' || status === 'opening' || status === 'transcribing' || status === 'correcting' || (streaming && status === 'speaking')}>
      {LABELS[status]}
    </button>
    {#if conv && spoke && status !== 'correcting'}
      <button class="finish" onclick={finish} disabled={!canFinish}>✓ Terminar y ver correcciones</button>
    {/if}
    {#if status === 'start'}
      <p class="mut small">Modo de corrección: {settings.correction_mode === 'inline' ? 'sobre la marcha' : 'al final'} ·
        <a href="#/settings">cambiar</a></p>
    {/if}
  </div>
{/if}

<style>
  .chat { min-height: 30vh; padding-bottom: 12px; }
  .aid { margin-top: 10px; } .aid summary { cursor: pointer; } .aid hr { border: 0; border-top: 1px solid var(--line, #8883); }
  .live-aid[open] { max-height: 38vh; overflow-y: auto; }
  .exp { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-top: 10px; }
  .live { opacity: .75; font-style: italic; }
  .dock { position: sticky; bottom: 0; margin: 0 -4px; padding: 24px 4px calc(12px + env(safe-area-inset-bottom));
    background: linear-gradient(transparent, var(--bg) 30%); text-align: center; z-index: 5; }
  .mic { width: 100%; font-size: 18px; padding: 18px; border-radius: 16px; box-shadow: var(--shadow); }
  .finish { width: 100%; margin-top: 8px; padding: 12px; border-radius: 14px; }
  .mic.listening { background: var(--acc2); border-color: var(--acc2); color: #fff; }
</style>
