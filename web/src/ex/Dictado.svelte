<script>
  // Dictado: se oye una frase (Piper) y se escribe. Se puede oír las veces que haga falta, también despacio.
  import { onMount, onDestroy } from 'svelte';
  import * as api from '../lib/api.js';
  import { matches } from '../lib/check.js';
  import { wordMatch, dictationOk } from '../lib/audio.js';
  import Umlaut from './Umlaut.svelte';
  import { autoNext } from './auto.js';
  let { s, ondone, player, speed } = $props();
  let value = $state('');
  let res = $state(null);   // {ok, exact, diff}
  let busy = $state(false);
  let cancel = () => {};
  onDestroy(() => { cancel(); player.stop(); });

  async function play(slow = false) {
    await player.unlock();
    player.stop();
    busy = true;
    player.enqueue(api.tts(s.de, (speed ?? 1.4) * (slow ? 1.5 : 1))).catch(() => {});
    await player.idle();
    busy = false;
  }
  onMount(() => { play().catch(() => (busy = false)); });

  function check() {
    const ok = dictationOk(s.de, value);
    res = { ok, exact: ok && matches(value, [s.de]).exact, diff: wordMatch(s.de, value) };
    if (res.exact) cancel = autoNext(() => ondone(true));
  }
</script>

<div class="ex">
  <span class="mut small">Escucha y escribe la frase.</span>
  <div class="row listen">
    <button class="big" class:busy onclick={() => play()}>🔊 Escuchar</button>
    <button onclick={() => play(true)}>🐢 Más despacio</button>
  </div>
  <!-- svelte-ignore a11y_autofocus -->
  <input class="dict" class:good={res?.ok} class:bad={res && !res.ok} bind:value disabled={!!res} autofocus
    autocapitalize="sentences" autocomplete="off" spellcheck="false" placeholder="Escribe lo que oyes…"
    onkeydown={(e) => e.key === 'Enter' && !res && value.trim() && check()} />
  {#if !res}
    <Umlaut />
    <button class="primary next" onclick={check} disabled={!value.trim()}>Comprobar</button>
  {:else}
    <div class="fb pop-in" class:ok={res.ok} class:ko={!res.ok}>
      {#if res.ok}<b class="good">¡Bien!</b>{:else}<b class="bad">No del todo.</b>{/if}
      <p class="q sent">{#each res.diff.words as w}<span class:bad={!res.ok && !w.ok}>{w.w}</span>{' '}{/each}</p>
      {#if res.ok && !res.exact}<div class="small">Fíjate en cómo se escribe (mayúsculas y diéresis).</div>{/if}
      {#if s.es}<div class="mut small">{s.es}</div>{/if}
    </div>
    {#if !res.exact}<button class="primary next" onclick={() => ondone(res.ok)}>Continuar</button>{/if}
  {/if}
</div>

<style>
  .listen { gap: 8px; margin: 10px 0 14px; }
  .big { font-size: 17px; padding: 12px 18px; }
  .busy { border-color: var(--acc); }
  .dict { width: 100%; font-size: 18px; padding: 12px; box-sizing: border-box; }
  .dict.good { border-color: var(--ok); } .dict.bad { border-color: var(--acc2); }
  .sent { margin: 6px 0; }
  .sent .bad { text-decoration: underline wavy; }
</style>
