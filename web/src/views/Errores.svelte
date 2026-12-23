<script>
  // «Mis errores»: el banco de errores completo, con su estado en el repaso. Se pueden descartar los que no
  // eran errores (a menudo, el micrófono entendió mal) y recuperarlos.
  import { onMount } from 'svelte';
  import { allReviews, allErrors, saveReview } from '../lib/reviews.js';
  import { fecha } from '../lib/format.js';
  let { user } = $props();
  let items = $state([]);
  let rows = $state(new Map());
  let loaded = $state(false);
  let error = $state('');
  let busy = $state(null);

  onMount(async () => {
    try {
      const [errs, revs] = await Promise.all([allErrors(), allReviews()]);
      items = errs.reverse();
      rows = new Map(revs.map((r) => [r.word, r]));
    } catch (e) {
      error = 'No se pudieron cargar tus errores: ' + e.message;
    }
    loaded = true;
  });

  const status = (r) => {
    if (!r?.state?.card) return r?.state?.off ? 'Descartado' : 'Sin practicar';
    if (r.state.off) return 'Descartado';
    return (r.state.racha ?? 0) >= 3 ? 'Dominado' : r.state.racha ? 'En práctica' : 'Fallado';
  };
  const active = $derived(items.filter((e) => !rows.get(e.id)?.state?.off).length);

  async function toggle(e) {
    const r = rows.get(e.id);
    busy = e.id; error = '';
    try {
      const saved = await saveReview(user, e.id, { state: { ...(r?.state ?? {}), off: !r?.state?.off }, due: r?.due || new Date().toISOString() }, r?.id);
      rows = new Map(rows).set(e.id, saved);
    } catch (x) {
      error = 'No se pudo guardar: ' + x.message;
    }
    busy = null;
  }
</script>

<div class="top"><a href="#/historial">← Historial</a></div>
<header class="pagehead">
  <h1>Mis errores</h1>
  <p class="mut">Tus fallos al hablar con el tutor y al responder en voz alta. Se practican solos en el repaso de cada día, 5 nuevos como mucho.</p>
</header>
{#if error}<p class="err">{error}</p>{/if}
{#if !loaded}<p class="mut">Cargando…</p>
{:else if !items.length && !error}
  <div class="card empty">Todavía no hay errores guardados. <a href="#/hablar">Habla con el tutor</a> y aparecerán aquí.</div>
{:else if items.length}
  <p class="mut small">{active} para practicar{#if items.length > active}{' · '}{items.length - active} descartados{/if}</p>
{/if}
<div class="list">
  {#each items as e (e.id)}
    {@const r = rows.get(e.id)}
    <div class="card item" class:off={r?.state?.off}>
      {#if e.question}<div class="mut small">{e.question}</div>{/if}
      <div><s>{e.original}</s></div>
      <div><b class="good">{e.corrected}</b></div>
      {#if e.explanation}<div class="mut small">{e.explanation}</div>{/if}
      <div class="foot">
        <span class="pill">{status(r)}</span>
        {#if e.conv}<a class="small" href={'#/conv/' + e.conv}>{fecha(e.date)}</a>{:else}<span class="mut small">{fecha(e.date)} · respuesta oral</span>{/if}
        <button class="drop" onclick={() => toggle(e)} disabled={busy === e.id}>{r?.state?.off ? 'Recuperar' : 'No era un error'}</button>
      </div>
    </div>
  {/each}
</div>

<style>
  .list { display: grid; gap: 10px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr)); }
  .item { display: grid; gap: 5px; align-content: start; padding: 14px; overflow-wrap: anywhere; }
  .item s { color: var(--mut); }
  .off { opacity: .6; }
  .foot { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 6px; }
  .drop { margin-left: auto; padding: 6px 10px; font-size: 14px; }
</style>
