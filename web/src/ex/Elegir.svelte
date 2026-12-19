<script>
  import { md } from '../lib/md.js';
  let { ex, ondone } = $props();
  let picked = $state(null);
  const ok = $derived(picked === ex.correcta);
</script>

<div class="ex">
  <p class="mut small">Elige la opción correcta.</p>
  <p class="q">{ex.pregunta}</p>
  <div class="opts">
    {#each ex.opciones as o, i}
      <button disabled={picked !== null} onclick={() => (picked = i)}
        class:good={picked !== null && i === ex.correcta} class:bad={picked === i && !ok}>{o}</button>
    {/each}
  </div>
  {#if picked !== null}
    <div class="fb expl" class:ok class:ko={!ok}>
      {#if ok}<b class="good">¡Correcto!</b>{:else}<b class="bad">No es esa.</b>{/if}
      {#if ex.explicacion}{@html md(ex.explicacion)}{/if}
    </div>
    <button class="primary next" onclick={() => ondone(ok)}>Continuar</button>
  {/if}
</div>
