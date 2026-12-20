<script>
  // Vocabulario de la lección en una tabla: cada palabra se puede escuchar y traducir;
  // al traducirla, el alumno marca si la sabía. Las que no sabía se refuerzan en las tarjetas de escribir.
  import { label } from '../lib/lexicon.js';
  import Say from './Say.svelte';
  let { words, speed, player, ondone } = $props();

  let shown = $state({});   // id -> true cuando se ha pulsado «Traducir»
  let known = $state({});   // id -> true (la sabía) / false (no la sabía)
  const spoken = (w) => (w.art ? `${w.art} ${w.de}` : w.de);
  const marked = $derived(words.filter((w) => w.id in known).length);
  const allMarked = $derived(marked === words.length);

  function finish() {
    const unknown = words.filter((w) => !known[w.id]).map((w) => w.id);
    ondone(unknown.length === 0, { unknown });
  }
</script>

<div class="ex">
  <p class="mut small">Escucha cada palabra, pulsa «Traducir» y marca si la sabías. ({marked} / {words.length})</p>
  <table class="vocab">
    <tbody>
      {#each words as w (w.id)}
        <tr class:k={known[w.id] === true} class:u={known[w.id] === false}>
          <td class="say"><Say text={spoken(w)} {player} {speed} /></td>
          <td class="de"><b>{label(w)}</b>
            {#if shown[w.id]}<div class="es">{w.es}</div>{/if}
          </td>
          <td class="act">
            {#if !shown[w.id]}
              <button onclick={() => (shown[w.id] = true)}>Traducir</button>
            {:else}
              <span class="marks">
                <button class:on={known[w.id] === true} onclick={() => (known[w.id] = true)} title="La sabía" aria-label="La sabía">✓</button>
                <button class:on={known[w.id] === false} onclick={() => (known[w.id] = false)} title="No la sabía" aria-label="No la sabía">✗</button>
              </span>
            {/if}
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
  .say { width: 1%; }
  .es { color: var(--mut); font-size: 14px; margin-top: 2px; }
  .act { text-align: right; white-space: nowrap; width: 1%; }
  .act button { padding: 6px 10px; }
  .marks { display: inline-flex; gap: 6px; }
  .marks button:first-child.on { border-color: var(--ok); color: var(--ok); }
  .marks button:last-child.on { border-color: var(--acc2); color: var(--acc2); }
  tr.k .de b { color: var(--ok); }
  tr.u .de b { color: var(--acc2); }
</style>
