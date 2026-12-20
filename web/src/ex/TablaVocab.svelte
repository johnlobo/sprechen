<script>
  // Vocabulario de la lección en una tabla: cada palabra se puede escuchar y traducir;
  // al traducirla, el alumno marca si la sabía. Las que no sabía se refuerzan en las tarjetas de escribir.
  import { label } from '../lib/lexicon.js';
  import * as api from '../lib/api.js';
  import Say from './Say.svelte';
  let { words, speed, player, ondone } = $props();

  let shown = $state({});   // id -> true cuando se ha pulsado «Comprobar»
  let reading = $state(null); // id de la palabra que se está leyendo antes de mostrar la traducción
  let known = $state({});   // id -> true (la sabía) / false (no la sabía)
  const spoken = (w) => (w.art ? `${w.art} ${w.de}` : w.de);
  const marked = $derived(words.filter((w) => w.id in known).length);
  const allMarked = $derived(marked === words.length);

  // «Comprobar»: primero lee la palabra y, al terminar, muestra la traducción y las opciones.
  async function check(w) {
    reading = w.id;
    try {
      await player.unlock();
      player.stop();
      player.enqueue(api.tts(spoken(w), speed)).catch(() => {});
      await player.idle();
    } catch {}
    reading = null;
    shown[w.id] = true;
  }

  function finish() {
    const unknown = words.filter((w) => !known[w.id]).map((w) => w.id);
    ondone(unknown.length === 0, { unknown });
  }
</script>

<div class="ex">
  <p class="mut small">Piensa qué significa cada palabra, pulsa «Comprobar» y marca si la sabías. ({marked} / {words.length})</p>
  <table class="vocab">
    <tbody>
      {#each words as w (w.id)}
        <tr class:k={known[w.id] === true} class:u={known[w.id] === false}>
          <td class="de"><b>{label(w)}</b>
            {#if shown[w.id]}<div class="es">{w.es}</div>{/if}
          </td>
          <td class="act">
            <span class="btns">
            <Say text={spoken(w)} {player} {speed} />
            {#if !shown[w.id]}
              <button onclick={() => check(w)} disabled={reading !== null}>{reading === w.id ? '🔊…' : 'Comprobar'}</button>
            {:else}
              <span class="marks">
                <button class:on={known[w.id] === true} onclick={() => (known[w.id] = true)} title="La sabía" aria-label="La sabía">✓</button>
                <button class:on={known[w.id] === false} onclick={() => (known[w.id] = false)} title="No la sabía" aria-label="No la sabía">✗</button>
              </span>
            {/if}
            </span>
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
  <button class="primary next" onclick={finish} disabled={!allMarked}>
    {allMarked ? 'Continuar' : `Marca todas las palabras (${words.length - marked} pendientes)`}
  </button>
</div>

<style>
  .vocab { width: 100%; border-collapse: collapse; margin: 6px 0 14px; }
  .vocab td { padding: 8px 4px; border-bottom: 1px solid var(--line); vertical-align: middle; }
  .es { color: var(--mut); font-size: 14px; margin-top: 2px; }
  .act { text-align: right; white-space: nowrap; width: 1%; }
  .act button { padding: 6px 10px; }
  .btns, .marks { display: inline-flex; gap: 6px; align-items: center; }
  .marks button:first-child.on { border-color: var(--ok); color: var(--ok); }
  .marks button:last-child.on { border-color: var(--acc2); color: var(--acc2); }
  tr.k .de b { color: var(--ok); }
  tr.u .de b { color: var(--acc2); }
</style>
