<script>
  import { onMount } from 'svelte';
  import { pb } from '../lib/pb.js';
  import { convTitle, SCENARIO_ICONS } from '../lib/format.js';
  import Icon from '../ui/Icon.svelte';

  let { scenarios } = $props();
  let items = $state([]);
  let loaded = $state(false);
  let error = $state('');

  onMount(async () => {
    try {
      items = (await pb.collection('conversations').getList(1, 100, { sort: '-created' })).items;
    } catch (e) {
      error = 'No se pudo cargar el historial: ' + e.message;
    }
    loaded = true;
  });

  // Agrupar por día: «Hoy», «Ayer» o la fecha
  const dayLabel = (iso) => {
    const d = new Date(iso), t = new Date();
    const diff = Math.round((new Date(t.toDateString()) - new Date(d.toDateString())) / 864e5);
    return diff === 0 ? 'Hoy' : diff === 1 ? 'Ayer' : d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  };
  const groups = $derived.by(() => {
    const out = [];
    for (const c of items) {
      const k = dayLabel(c.created);
      if (out.at(-1)?.k !== k) out.push({ k, items: [] });
      out.at(-1).items.push(c);
    }
    return out;
  });
  const hora = (iso) => new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
</script>

<header class="pagehead">
  <h1>Historial</h1>
  <p class="mut">Tus conversaciones con el tutor y sus correcciones.</p>
  <a class="pill acc errs" href="#/errores"><Icon name="target" size={16} /> Mis errores</a>
</header>
{#if error}<p class="err">{error}</p>{/if}
{#if loaded && !items.length && !error}
  <div class="card empty">Aún no hay conversaciones. <a href="#/hablar">Empieza una</a>.</div>
{/if}

{#each groups as g}
  <h2 class="day">{g.k}</h2>
  <div class="list">
    {#each g.items as c}
      <a class="card item" href={'#/conv/' + c.id}>
        <span class="icon-tile"><Icon name={SCENARIO_ICONS[c.scenario] ?? (c.scenario.startsWith('mio:') ? 'chat' : c.scenario.includes('-test/') ? 'test' : 'book')} /></span>
        <div class="grow">
          <b>{convTitle(c.scenario, scenarios, c.title)}</b>
          <span class="mut small">{hora(c.created)}{#if c.summary}{' · '}{c.summary}{/if}</span>
        </div>
        {#if !c.ended}
          <span class="pill">sin terminar</span>
        {:else}
          <span class="pill {(c.corrections ?? []).length ? 'acc' : 'ok'}">{(c.corrections ?? []).length} correcciones</span>
        {/if}
      </a>
    {/each}
  </div>
{/each}

<style>
  .pagehead .errs { display: inline-flex; margin-top: 10px; padding: 7px 14px; text-decoration: none; }
  .day { text-transform: capitalize; font-size: 15px; color: var(--mut); }
  .list { display: grid; gap: 10px; }
  .item { display: flex; align-items: center; gap: 12px; padding: 12px 14px; }
  .grow { flex: 1; display: grid; min-width: 0; }
  .grow span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pill { flex: none; }
  @media (max-width: 560px) { .pill { display: none; } }
</style>
