<script>
  // Banco de errores, segunda fase: se ve la frase como la dijo el alumno y tiene que decirla bien en voz alta.
  // La respuesta correcta solo se enseña después, así que cuenta el primer intento (o «Lo he dicho bien»,
  // porque el reconocimiento también falla).
  import { onDestroy } from 'svelte';
  import { startMic } from '../lib/mic.js';
  import { spokenOk } from '../lib/errors.js';
  import Say from './Say.svelte';
  let { e, ondone, onwrite, player, speed } = $props();
  let mic = $state(null);
  let starting = $state(false);
  let checking = $state(false);
  let partial = $state('');
  let first = $state(null);   // resultado del primer intento
  let res = $state(null);     // último intento: {heard, diff, ok}
  let error = $state('');
  let gone = false;
  onDestroy(() => { gone = true; mic?.cancel(); player.stop(); });

  async function record() {
    error = ''; partial = ''; starting = true;
    player.stop();
    try {
      const m = await startMic({ onPartial: (t) => (partial = t), phrases: [e.corrected, e.original] });
      if (gone) m.cancel(); else mic = m;
    } catch (x) {
      error = 'No se pudo usar el micrófono: ' + x.message;
    }
    starting = false;
  }

  async function stop() {
    const m = mic;
    mic = null; checking = true;
    let heard = '';
    try { heard = ((await m.stop()).text || '').trim(); } catch (x) { error = x.message; return; } finally { checking = false; }
    if (!heard) { error = 'No te he oído. Prueba otra vez.'; return; }
    res = { heard, ...spokenOk(e, heard) };
    first ??= res.ok;
  }
</script>

<div class="ex">
  {#if res}
    <div class="fb pop-in" class:ok={res.ok} class:ko={!res.ok}>
      {#if res.ok}<b class="good">¡Muy bien!</b>{:else}<b class="bad">No del todo.</b>{/if}
      <p class="q sent">{#each res.diff.words as w}<span class:good={w.ok} class:miss={!w.ok}>{w.w}</span>{' '}{/each}</p>
      <div class="small">He entendido: «{res.heard}»</div>
      {#if e.explanation}<div class="mut small">{e.explanation}</div>{/if}
      <Say text={e.corrected} {player} {speed} label="🔊 Escuchar" />
    </div>
  {/if}
  {#if error}<p class="err">{error}</p>{/if}
  {#if mic}
    <div class="live">{partial || '🟢 ¡Habla ahora!'}</div>
    <button class="primary next" onclick={stop}>⏹ He terminado</button>
  {:else if checking}
    <div class="live">{partial || 'Un momento…'}</div>
  {:else if !res}
    <button class="primary next" onclick={record} disabled={starting}>{starting ? '⏳ Espera, abriendo el micrófono…' : '🎤 Decirla bien'}</button>
    <button class="tlink mid" onclick={onwrite}>Ahora no puedo hablar</button>
  {:else}
    <button class="primary next" onclick={() => ondone(first)}>Continuar</button>
    <button class="next" onclick={record} disabled={starting}>{starting ? '⏳ Espera, abriendo el micrófono…' : '🎤 Practicar otra vez'}</button>
    {#if !first}<button class="tlink mid" onclick={() => ondone(true)}>Lo he dicho bien: me ha entendido mal</button>{/if}
  {/if}
</div>

<style>
  .sent { margin: 6px 0; }
  .miss { color: var(--acc2); text-decoration: underline dotted; }
  .live { padding: 12px 14px; border-radius: 12px; border: 1px dashed var(--acc); min-height: 22px; margin-bottom: 10px; }
  .next + .next { margin-top: 8px; }
  .fb { margin-bottom: 12px; }
  .mid { display: block; margin: 12px auto 0; }
</style>
