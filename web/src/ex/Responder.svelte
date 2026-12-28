<script>
  // Responder: se oye una pregunta y se contesta de viva voz; TinyASR transcribe (Vosk mientras se habla) y la IA dice si contesta y
  // cómo se diría bien. Se puede intentar varias veces; cuenta como acierto si algún intento vale.
  import { onMount, onDestroy } from 'svelte';
  import * as api from '../lib/api.js';
  import { startMic } from '../lib/mic.js';
  import { errorExercise } from '../lib/errors.js';
  import { saveOralError, deleteOralError } from '../lib/reviews.js';
  let { ex, leccion, user, ondone, onskip, player, speed } = $props();
  let mic = $state(null);
  let starting = $state(false);
  let checking = $state(false);
  let partial = $state('');
  let heard = $state('');
  let res = $state(null);       // último intento corregido: {responde, corregida, explicacion}
  let anyOk = $state(false);
  let tried = $state(false);
  let showEs = $state(false);
  let showModel = $state(false);
  let error = $state('');
  let kept = $state(null);      // error del último intento en el banco: {id} | {removed} | null
  let gone = false;
  onDestroy(() => { gone = true; mic?.cancel(); player.stop(); });

  async function play(text, slow = false) {
    await player.unlock();
    player.stop();
    player.enqueue(api.tts(text, (speed ?? 1.4) * (slow ? 1.5 : 1))).catch(() => {});
    await player.idle();
  }
  onMount(() => { play(ex.pregunta).catch(() => {}); });

  async function record() {
    error = ''; partial = ''; heard = ''; res = null; kept = null; starting = true;
    player.stop();
    try {
      const m = await startMic({ onPartial: (t) => (partial = t), precise: true });
      if (gone) m.cancel(); else mic = m;
    } catch (e) {
      error = 'No se pudo usar el micrófono: ' + e.message;
    }
    starting = false;
  }

  async function stop() {
    const m = mic;
    mic = null; checking = true;
    try { heard = ((await m.stop()).text || '').trim(); } catch (e) { error = e.message; checking = false; return; }
    if (!heard) { error = 'No te he oído. Inténtalo otra vez.'; checking = false; return; }
    await grade();
  }

  async function grade() {
    error = ''; checking = true;
    try {
      const r = await api.responder({ leccion, ejercicio: ex.id, texto: heard });
      if (gone) return;
      res = r; tried = true;
      if (r.responde) anyOk = true;
      keep(r);
    } catch (e) {
      error = e.message;
    }
    checking = false;
  }

  // La corrección va al banco de errores (repaso diario). Si no se puede guardar, la lección sigue igual.
  // «leida» es lo oído sin los fallos de pronunciación o del micrófono: así solo se practica el error de verdad.
  async function keep(r) {
    const mine = res;
    const e = { lesson: leccion, question: ex.pregunta, original: r.leida || heard, corrected: r.corregida, explanation: r.explicacion };
    if (!r.responde || !r.corregida || !errorExercise(e)) return;
    try {
      const row = await saveOralError(user, e);
      if (res === mine) kept = { id: row.id };
    } catch (x) { console.warn('No se pudo guardar el error', x); }
  }

  // «No dije eso»: el micrófono entendió mal, así que no es un error suyo.
  async function drop() {
    const { id } = kept;
    kept = { removed: true };
    try { await deleteOralError(id); } catch (x) { kept = { id }; error = 'No se pudo quitar: ' + x.message; }
  }
</script>

<div class="ex">
  <span class="mut small">Escucha la pregunta y contesta en voz alta.</span>
  <p class="q sent">{ex.pregunta}</p>
  {#if showEs}<p class="mut small es">{ex.es}</p>{/if}
  <div class="row listen">
    <button onclick={() => play(ex.pregunta)} disabled={!!mic}>🔊 Escuchar</button>
    <button onclick={() => play(ex.pregunta, true)} disabled={!!mic}>🐢 Más despacio</button>
    {#if !showEs}<button class="tlink" onclick={() => (showEs = true)}>¿Qué significa?</button>{/if}
  </div>
  <p class="task">💬 {ex.pide}</p>

  {#if mic}
    <div class="live">{partial || '🟢 ¡Habla ahora!'}</div>
    <button class="primary next rec" onclick={stop}>⏹ He terminado</button>
  {:else if checking}
    <div class="live">{heard || partial || 'Un momento…'}</div>
    <p class="mut small">{heard ? 'Corrigiendo…' : 'Escuchando tu respuesta con calma…'}</p>
  {:else}
    {#if res}
      <div class="fb pop-in" class:ok={res.responde} class:ko={!res.responde}>
        {#if !res.responde}<b class="bad">Todavía no. Inténtalo otra vez.</b>
        {:else if res.corregida}<b class="good">¡Se entiende!</b> Mejor así:
          <p class="fixed">{res.corregida} <button class="say" aria-label="Escuchar la frase corregida" onclick={() => play(res.corregida)}>🔊</button></p>
        {:else}<b class="good">¡Muy bien!</b>{/if}
        {#if res.explicacion}<div class="small">{res.explicacion}</div>{/if}
        <div class="small mut">He entendido: «{heard}»</div>
        {#if kept?.id}<div class="small mut">Lo practicarás en tu repaso. <button class="tlink" onclick={drop}>No dije eso</button></div>
        {:else if kept?.removed}<div class="small mut">Quitado: no saldrá en tu repaso.</div>{/if}
      </div>
    {/if}
    {#if error}<p class="err">{error}</p>{/if}
    {#if error && heard}<button class="next" onclick={grade}>Volver a corregir</button>{/if}
    <button class="next" class:primary={!res?.responde} onclick={record} disabled={starting}>
      {starting ? '⏳ Espera, abriendo el micrófono…' : res || error ? '🎤 Otra vez' : '🎤 Contestar'}</button>
    {#if res}<button class="next" class:primary={res.responde} onclick={() => ondone(anyOk)}>Continuar</button>
    {:else if error && heard}<button class="next" onclick={() => ondone(tried ? anyOk : null)}>Continuar sin corregir</button>{/if}
    {#if showModel}
      <p class="small model">Por ejemplo: <b>{ex.modelo}</b> <button class="say" aria-label="Escuchar el ejemplo" onclick={() => play(ex.modelo)}>🔊</button></p>
    {:else}<button class="tlink skip" onclick={() => (showModel = true)}>Ver un ejemplo</button>{/if}
    {#if !tried}<button class="tlink skip" onclick={onskip}>Ahora no puedo hablar</button>{/if}
  {/if}
</div>

<style>
  .sent { margin: 12px 0 4px; }
  .es { margin: 0 0 6px; }
  .listen { gap: 8px; margin: 10px 0; flex-wrap: wrap; }
  .task { margin: 0 0 14px; }
  .live { padding: 12px 14px; border-radius: 12px; border: 1px dashed var(--acc); min-height: 22px; margin-bottom: 10px; }
  .rec { animation: pulse 1.4s ease-in-out infinite; }
  @keyframes pulse { 50% { opacity: .75; } }
  .next + .next { margin-top: 8px; }
  .fixed { margin: 4px 0; font-weight: 600; }
  .say { padding: 2px 8px; }
  .model { margin: 12px 0 0; }
  .skip { display: block; margin: 12px auto 0; }
</style>
