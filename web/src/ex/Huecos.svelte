<script>
  import Umlaut from './Umlaut.svelte';
  import { onDestroy } from 'svelte';
  import { parseGaps, matches } from '../lib/check.js';
  import Say from './Say.svelte';
  import { autoNext } from './auto.js';
  let { ex, ondone, player, speed, ontheory = null } = $props();
  // Cada ejercicio se monta de nuevo ({#key}), así que basta con el valor inicial de ex.
  // svelte-ignore state_referenced_locally
  const parts = parseGaps(ex.texto);
  const gaps = parts.filter((p) => 'gap' in p);
  const question = parts.map((p) => ('gap' in p ? '…' : p.text)).join('');
  const answer = parts.map((p) => ('gap' in p ? p.answers[0] : p.text)).join('');
  let values = $state(gaps.map(() => ''));
  let res = $state(null);   // [{ok, exact, expected}]
  let cancel = () => {};
  onDestroy(() => cancel());

  const allOk = $derived(res?.every((r) => r.ok));
  function check() {
    res = gaps.map((g, i) => matches(values[i], g.answers));
    if (res.every((r) => r.ok && r.exact)) cancel = autoNext(() => ondone(true));
  }
  function key(e, i) {
    if (e.key !== 'Enter' || res) return;
    if (i + 1 < gaps.length && !values[i + 1]) document.querySelectorAll('.gapin')[i + 1]?.focus();
    else if (values.every((v) => v.trim())) check();
  }
</script>

<div class="ex">
  <div class="row" style="justify-content: space-between">
    <span class="mut small">Completa los huecos.</span>
    <Say text={res ? answer : question} {player} {speed} label={res ? '🔊 Respuesta' : '🔊 Pregunta'} />
  </div>
  <p class="q">
    {#each parts as p}
      {#if 'gap' in p}
        <!-- svelte-ignore a11y_autofocus -->
        <input class="gapin" class:good={res?.[p.gap]?.ok} class:bad={res && !res[p.gap].ok}
          bind:value={values[p.gap]} disabled={!!res} autocapitalize="off" autocomplete="off" spellcheck="false"
          autofocus={p.gap === 0} onkeydown={(e) => key(e, p.gap)} />{#if p.hint}<span class="hint">({p.hint})</span>{/if}
      {:else}{p.text}{/if}
    {/each}
  </p>
  {#if !res}
    <Umlaut />
    <button class="primary next" onclick={check} disabled={values.some((v) => !v.trim())}>Comprobar</button>
  {:else}
    <div class="fb pop-in" class:ok={allOk} class:ko={!allOk}>
      {#if allOk}<b class="good">¡Bien!</b>{:else}<b class="bad">No del todo.</b>{/if}
      {#each res as r, i}
        {#if !r.ok}<div>Hueco {i + 1}: <b>{gaps[i].answers[0]}</b></div>
        {:else if !r.exact}<div class="small">Hueco {i + 1}: se escribe <b>{r.expected}</b></div>{/if}
      {/each}
      {#if !allOk}{#if ontheory}<button class="tlink" onclick={ontheory}>📖 Repasar la teoría</button>{/if}{/if}
      {#if ex.explicacion}<div class="mut small">{ex.explicacion}</div>{/if}
    </div>
    {#if !(allOk && res.every((r) => r.exact))}
      <button class="primary next" onclick={() => ondone(allOk)}>Continuar</button>
    {/if}
  {/if}
</div>
