<script>
  import { onDestroy } from 'svelte';
  import { md } from '../lib/md.js';
  import Say from './Say.svelte';
  import { autoNext } from './auto.js';
  import { optionOrder, fillBlanks } from '../lib/plan.js';
  let { ex, ondone, player, speed, ontheory = null } = $props();
  let picked = $state(null);
  const order = $derived(optionOrder({ opciones: ex.opciones }));
  let cancel = () => {};
  onDestroy(() => cancel());
  const ok = $derived(picked === ex.correcta);
  // Solo se leen frases en alemán: la pregunta si tiene hueco (___); si no, solo la respuesta.
  const blank = /_{2,}/;
  const hasBlank = $derived(blank.test(ex.pregunta));
  const question = $derived(ex.pregunta.replace(/_{2,}/g, '…'));
  const answer = $derived(hasBlank ? fillBlanks(ex.pregunta, ex.opciones[ex.correcta]) : ex.opciones[ex.correcta]);

  function pick(i) {
    picked = i;
    if (i === ex.correcta && !ex.explicacion) cancel = autoNext(() => ondone(true));
    else if (i === ex.correcta) cancel = autoNext(() => ondone(true), 2200);
  }
</script>

<div class="ex">
  <div class="row" style="justify-content: space-between">
    <span class="mut small">Elige la opción correcta.</span>
    {#if picked !== null}<Say text={answer} {player} {speed} label="🔊 Respuesta" />
    {:else if hasBlank}<Say text={question} {player} {speed} label="🔊 Pregunta" />{/if}
  </div>
  <p class="q">{ex.pregunta}</p>
  <div class="opts">
    {#each order as i (i)}
      <button disabled={picked !== null} onclick={() => pick(i)}
        class:good={picked !== null && i === ex.correcta} class:bad={picked === i && !ok}>{ex.opciones[i]}</button>
    {/each}
  </div>
  {#if picked !== null}
    <div class="fb expl pop-in" class:ok class:ko={!ok}>
      {#if ok}<b class="good">¡Correcto!</b>{:else}<b class="bad">No es esa.</b>{/if}
      {#if ex.explicacion}{@html md(ex.explicacion)}{/if}
      {#if !ok}{#if ontheory}<button class="tlink" onclick={ontheory}>📖 Repasar la teoría</button>{/if}{/if}
    </div>
    {#if !ok}<button class="primary next" onclick={() => ondone(false)}>Continuar</button>{/if}
  {/if}
</div>
