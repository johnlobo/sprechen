<script>
  import { parseGaps, matches } from '../lib/check.js';
  let { ex, ondone } = $props();
  // Cada ejercicio se monta de nuevo ({#key}), así que basta con el valor inicial de ex.
  // svelte-ignore state_referenced_locally
  const parts = parseGaps(ex.texto);
  const gaps = parts.filter((p) => 'gap' in p);
  let values = $state(gaps.map(() => ''));
  let res = $state(null);   // [{ok, exact, expected}]

  function check() {
    res = gaps.map((g, i) => matches(values[i], g.answers));
  }
  const allOk = $derived(res?.every((r) => r.ok));
</script>

<div class="ex">
  <p class="mut small">Completa los huecos.</p>
  <p class="q">
    {#each parts as p}
      {#if 'gap' in p}
        <input class="gapin" class:good={res?.[p.gap]?.ok} class:bad={res && !res[p.gap].ok}
          bind:value={values[p.gap]} disabled={!!res} autocapitalize="off" autocomplete="off" spellcheck="false"
          onkeydown={(e) => e.key === 'Enter' && !res && check()} />{#if p.hint}<span class="hint">({p.hint})</span>{/if}
      {:else}{p.text}{/if}
    {/each}
  </p>
  {#if !res}
    <button class="primary next" onclick={check} disabled={values.some((v) => !v.trim())}>Comprobar</button>
  {:else}
    <div class="fb" class:ok={allOk} class:ko={!allOk}>
      {#if allOk}<b class="good">¡Bien!</b>{:else}<b class="bad">No del todo.</b>{/if}
      {#each res as r, i}
        {#if !r.ok}<div>Hueco {i + 1}: <b>{gaps[i].answers[0]}</b></div>
        {:else if !r.exact}<div class="small">Hueco {i + 1}: se escribe <b>{r.expected}</b></div>{/if}
      {/each}
    </div>
    <button class="primary next" onclick={() => ondone(allOk)}>Continuar</button>
  {/if}
</div>
