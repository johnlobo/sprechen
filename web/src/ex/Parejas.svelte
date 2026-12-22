<script>
  // Juego de parejas: en cada ronda, hasta 5 palabras en alemán y sus traducciones desordenadas.
  // Tocas una de cada columna; si casan, se oye la palabra y desaparecen. Con cronómetro.
  import { onMount, onDestroy } from 'svelte';
  import * as api from '../lib/api.js';
  import { rounds, shuffle } from '../lib/plan.js';
  import { autoNext } from './auto.js';
  let { words, speed, player, ondone } = $props();

  const groups = rounds(words, 5);
  let r = $state(0);
  let left = $state([]);
  let right = $state([]);
  let selL = $state(null);
  let selR = $state(null);
  let matched = $state({});   // id -> true
  let wrong = $state(null);   // {l, r} durante el destello rojo
  let mistakes = $state(0);
  let t0 = Date.now();
  let secs = $state(0);
  let finished = $state(false);
  let timer;
  let cancel = () => {};

  const spoken = (w) => (w.art ? `${w.art} ${w.de}` : w.de);
  function load() {
    left = shuffle(groups[r]);
    right = shuffle(groups[r]);
    selL = selR = null;
  }
  onMount(() => { load(); timer = setInterval(() => (secs = Math.floor((Date.now() - t0) / 1000)), 500); });
  onDestroy(() => { clearInterval(timer); cancel(); });

  async function say(w) {
    await player.unlock();
    player.stop();
    player.enqueue(api.tts(spoken(w), speed)).catch(() => {});
  }

  function pick(side, w) {
    if (matched[w.id] || wrong) return;
    if (side === 'l') selL = selL === w.id ? null : w.id; else selR = selR === w.id ? null : w.id;
    if (selL && selR) {
      if (selL === selR) {
        matched[selL] = true;
        say(groups[r].find((x) => x.id === selL));
        selL = selR = null;
        if (groups[r].every((x) => matched[x.id])) nextRound();
      } else {
        mistakes++;
        wrong = { l: selL, r: selR };
        cancel = autoNext(() => { wrong = null; selL = selR = null; }, 500);
      }
    }
  }

  function nextRound() {
    if (r + 1 < groups.length) { cancel = autoNext(() => { r++; load(); }, 500); return; }
    clearInterval(timer);
    secs = Math.round((Date.now() - t0) / 1000);
    finished = true;
    cancel = autoNext(() => ondone(mistakes === 0, { fallos: mistakes, segundos: secs }), 1800);
  }
</script>

<div class="ex">
  <p class="mut small row" style="justify-content: space-between">
    <span>Empareja cada palabra con su traducción · ronda {r + 1} / {groups.length}</span>
    <span>⏱ {secs} s{#if mistakes}{' · '}✗ {mistakes}{/if}</span>
  </p>
  {#if finished}
    <div class="card pop-in" style="text-align: center">
      <p class="q">{mistakes === 0 ? '¡Perfecto!' : '¡Hecho!'}</p>
      <p>{secs} s · {mistakes} {mistakes === 1 ? 'fallo' : 'fallos'}</p>
    </div>
  {:else}
    {#key r}
      <div class="cols pop-in">
        <div class="col">
          {#each left as w (w.id)}
            <button class:sel={selL === w.id} class:ok={matched[w.id]} class:ko={wrong?.l === w.id}
              disabled={matched[w.id]} onclick={() => pick('l', w)}>{spoken(w)}</button>
          {/each}
        </div>
        <div class="col">
          {#each right as w (w.id)}
            <button class:sel={selR === w.id} class:ok={matched[w.id]} class:ko={wrong?.r === w.id}
              disabled={matched[w.id]} onclick={() => pick('r', w)}>{w.es}</button>
          {/each}
        </div>
      </div>
    {/key}
  {/if}
</div>

<style>
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .col { display: grid; gap: 8px; align-content: start; }
  .col button { min-height: 52px; padding: 8px; transition: all .2s; }
  .sel { border-color: var(--acc); background: var(--card2); }
  .ok { border-color: var(--ok); color: var(--ok); opacity: .35; }
  .ko { border-color: var(--acc2); color: var(--acc2); animation: shake .3s; }
  @keyframes shake { 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
</style>
