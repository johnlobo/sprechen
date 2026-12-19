<script>
  import { checkOrder } from '../lib/check.js';
  let { ex, ondone } = $props();
  const shuffle = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(([, v]) => v);
  // fichas con id para poder repetir palabras
  // Cada ejercicio se monta de nuevo ({#key}), así que basta con el valor inicial de ex.
  // svelte-ignore state_referenced_locally
  let pool = $state(shuffle(ex.fichas.map((t, i) => ({ i, t }))));
  let answer = $state([]);
  let res = $state(null);

  const take = (f) => { if (res) return; pool = pool.filter((x) => x.i !== f.i); answer.push({ ...f }); };
  const back = (f) => { if (res) return; answer = answer.filter((x) => x.i !== f.i); pool.push({ ...f }); };
  const check = () => (res = checkOrder(answer.map((f) => f.t), ex.soluciones));
</script>

<div class="ex">
  <p class="mut small">Toca las palabras en el orden correcto.</p>
  <div class="tiles answer">
    {#each answer as f (f.i)}<button class="tile" onclick={() => back(f)}>{f.t}</button>{/each}
  </div>
  <div class="tiles">
    {#each pool as f (f.i)}<button class="tile" onclick={() => take(f)}>{f.t}</button>{/each}
  </div>
  {#if !res}
    <button class="primary next" onclick={check} disabled={pool.length > 0}>Comprobar</button>
  {:else}
    <div class="fb" class:ok={res.ok} class:ko={!res.ok}>
      {#if res.ok}<b class="good">¡Bien!</b> {ex.soluciones[0]}{:else}<b class="bad">No.</b> Se dice: <b>{ex.soluciones[0]}</b>{/if}
    </div>
    <button class="primary next" onclick={() => ondone(res.ok)}>Continuar</button>
  {/if}
</div>
