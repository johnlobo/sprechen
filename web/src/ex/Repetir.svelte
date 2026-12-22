<script>
  // Repetir: se oye una frase y se dice en voz alta; Vosk la transcribe y se marcan las palabras reconocidas.
  // Se puede intentar varias veces; cuenta como acierto si algún intento vale.
  import { onMount, onDestroy } from 'svelte';
  import * as api from '../lib/api.js';
  import { startMic } from '../lib/mic.js';
  import { wordMatch, speechOk } from '../lib/audio.js';
  let { s, ondone, onskip, player, speed } = $props();
  let mic = $state(null);
  let partial = $state('');
  let starting = $state(false);
  let checking = $state(false);
  let gone = false;
  let res = $state(null);     // último intento: {heard, diff, ok}
  let anyOk = $state(false);
  let error = $state('');
  let busy = $state(false);
  onDestroy(() => { gone = true; mic?.cancel(); player.stop(); });

  async function play(slow = false) {
    await player.unlock();
    player.stop();
    busy = true;
    player.enqueue(api.tts(s.de, (speed ?? 1.4) * (slow ? 1.5 : 1))).catch(() => {});
    await player.idle();
    busy = false;
  }
  onMount(() => { play().catch(() => (busy = false)); });

  async function record() {
    error = ''; partial = ''; starting = true;
    player.stop();
    try {
      const m = await startMic({ onPartial: (t) => (partial = t), phrases: [s.de] });
      if (gone) m.cancel(); else mic = m;
    } catch (e) {
      error = 'No se pudo usar el micrófono: ' + e.message;
    }
    starting = false;
  }

  async function stop() {
    const m = mic;
    mic = null; checking = true;
    let heard = '';
    try { heard = ((await m.stop()).text || '').trim(); } catch (e) { error = e.message; return; } finally { checking = false; }
    partial = '';
    const diff = wordMatch(s.de, heard);
    res = { heard, diff, ok: speechOk(diff) };
    if (res.ok) anyOk = true;
  }
</script>

<div class="ex">
  <span class="mut small">Escucha y repite la frase en voz alta.</span>
  <p class="q sent">
    {#if res}{#each res.diff.words as w}<span class:good={w.ok} class:miss={!w.ok}>{w.w}</span>{' '}{/each}
    {:else}{s.de}{/if}
  </p>
  {#if s.es}<p class="mut small es">{s.es}</p>{/if}
  <div class="row listen">
    <button class:busy onclick={() => play()} disabled={!!mic}>🔊 Escuchar</button>
    <button onclick={() => play(true)} disabled={!!mic}>🐢 Más despacio</button>
  </div>

  {#if mic}
    <div class="live">{partial || '🟢 ¡Habla ahora!'}</div>
    <button class="primary next rec" onclick={stop}>⏹ He terminado</button>
  {:else if checking}
    <div class="live">{partial || 'Un momento…'}</div>
  {:else}
    {#if res}
      <div class="fb pop-in" class:ok={res.ok} class:ko={!res.ok}>
        {#if res.ok}<b class="good">¡Muy bien!</b>{:else}<b class="bad">Casi. Escúchala otra vez y repite.</b>{/if}
        <div class="small">He entendido: «{res.heard || '…'}» ({res.diff.hits} de {res.diff.total} palabras)</div>
      </div>
    {/if}
    {#if error}<p class="err">{error}</p>{/if}
    <button class="next" class:primary={!res || !res.ok} onclick={record} disabled={starting}>
      {starting ? '⏳ Espera, abriendo el micrófono…' : res ? '🎤 Otra vez' : '🎤 Hablar'}</button>
    {#if res}<button class="next" class:primary={res.ok} onclick={() => ondone(anyOk)}>Continuar</button>{/if}
    {#if !res}<button class="tlink skip" onclick={onskip}>Ahora no puedo hablar</button>{/if}
  {/if}
</div>

<style>
  .sent { margin: 12px 0 4px; }
  .sent .good { color: var(--ok); } .sent .miss { color: var(--mut); text-decoration: underline dotted; }
  .es { margin: 0 0 6px; }
  .listen { gap: 8px; margin: 10px 0 14px; }
  .busy { border-color: var(--acc); }
  .live { padding: 12px 14px; border-radius: 12px; border: 1px dashed var(--acc); min-height: 22px; margin-bottom: 10px; }
  .rec { animation: pulse 1.4s ease-in-out infinite; }
  @keyframes pulse { 50% { opacity: .75; } }
  .next + .next { margin-top: 8px; }
  .skip { display: block; margin: 12px auto 0; }
</style>
