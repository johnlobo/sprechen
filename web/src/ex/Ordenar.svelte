<script>
  import { onDestroy } from 'svelte';
  import { checkOrder } from '../lib/check.js';
  import Say from './Say.svelte';
  import { autoNext } from './auto.js';
  let { ex, ondone, player, speed, ontheory = null } = $props();
  const shuffle = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(([, v]) => v);
  // fichas con id para poder repetir palabras. Cada ejercicio se monta de nuevo ({#key}).
  // svelte-ignore state_referenced_locally
  let pool = $state(shuffle(ex.fichas.map((t, i) => ({ i, t }))));
  let answer = $state([]);
  let res = $state(null);
  let cancel = () => {};
  onDestroy(() => cancel());

  function check() {
    res = checkOrder(answer.map((f) => f.t), ex.soluciones);
    if (res.ok) cancel = autoNext(() => ondone(true));
  }
  // al colocar la última ficha se comprueba solo
  const take = (f) => {
    if (res) return;
    pool = pool.filter((x) => x.i !== f.i); answer.push({ ...f });
    if (!pool.length) check();
  };
  const back = (f) => { if (res) return; answer = answer.filter((x) => x.i !== f.i); pool.push({ ...f }); };
</script>

<div class="ex">
  <div class="row" style="justify-content: space-between">
    <span class="mut small">Toca las palabras en el orden correcto.</span>
    {#if res}<Say text={ex.soluciones[0]} {player} {speed} label="🔊 Respuesta" />{/if}
  </div>
  <div class="tiles answer">
    {#each answer as f (f.i)}<button class="tile" onclick={() => back(f)}>{f.t}</button>{/each}
  </div>
  <div class="tiles">
    {#each pool as f (f.i)}<button class="tile" onclick={() => take(f)}>{f.t}</button>{/each}
  </div>
  {#if res}
    <div class="fb pop-in" class:ok={res.ok} class:ko={!res.ok}>
      {#if res.ok}<b class="good">¡Bien!</b> {ex.soluciones[0]}{:else}<b class="bad">No.</b> Se dice: <b>{ex.soluciones[0]}</b>
        {#if ontheory}<button class="tlink" onclick={ontheory}>📖 Repasar la teoría</button>{/if}{/if}
      {#if ex.explicacion}<div class="mut small">{ex.explicacion}</div>{/if}
    </div>
    {#if !res.ok}<button class="primary next" onclick={() => ondone(false)}>Continuar</button>{/if}
  {/if}
</div>
