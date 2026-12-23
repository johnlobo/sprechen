<script>
  import { onMount } from 'svelte';
  import { misSituaciones, borrarSituacion } from '../lib/situaciones.js';
  import Icon from '../ui/Icon.svelte';
  import { SCENARIO_ICONS } from '../lib/format.js';

  let { scenarios } = $props();
  let mias = $state([]);
  let error = $state('');
  onMount(async () => {
    try { mias = await misSituaciones(); } catch (e) { error = 'No se pudieron cargar tus situaciones: ' + e.message; }
  });
  async function borrar(s) {
    if (!confirm(`¿Borrar «${s.titulo}»? Las conversaciones que ya tuviste se conservan.`)) return;
    try {
      await borrarSituacion(s.id);
      mias = mias.filter((x) => x.id !== s.id);
    } catch (e) { error = 'No se pudo borrar: ' + e.message; }
  }
</script>

<header class="pagehead">
  <h1>Hablar</h1>
  <p class="mut">Conversaciones libres por voz con el tutor. Elige una situación de trabajo y habla en alemán:
    al final verás las correcciones.</p>
</header>

<h2>Mis situaciones</h2>
{#if error}<p class="err small">{error}</p>{/if}
<div class="grid">
  <a class="card sc new" href="#/situacion">
    <span class="icon-tile"><Icon name="target" /></span>
    <h3>Crear mi situación</h3>
    <p class="mut small">Describe una conversación que vayas a tener de verdad y ensáyala con el tutor.</p>
    <span class="go small">Crear</span>
  </a>
  {#each mias as s (s.id)}
    <div class="card sc">
      <a class="body" href={'#/talk/mio:' + s.id}>
        <h3>{s.titulo}</h3>
        <p class="mut small">{s.ficha.descripcion}</p>
        <span class="go small"><Icon name="mic" size={16} /> Empezar</span>
      </a>
      <div class="foot small"><span class="pill">{s.subnivel}</span><button class="small" onclick={() => borrar(s)} aria-label={'Borrar ' + s.titulo}>Borrar</button></div>
    </div>
  {/each}
</div>

<h2>Situaciones listas</h2>
<div class="grid">
  {#each scenarios as s}
    <a class="card sc" href={'#/talk/' + s.key}>
      <span class="icon-tile"><Icon name={SCENARIO_ICONS[s.key] ?? 'chat'} /></span>
      <h3>{s.title}</h3>
      <p class="mut small">{s.description}</p>
      <span class="go small"><Icon name="mic" size={16} /> Empezar</span>
    </a>
  {/each}
</div>

<div class="card tip small">
  💡 <b>Consejo:</b> en <a href="#/settings">Ajustes</a> puedes elegir si el tutor te corrige sobre la marcha o al final,
  y la velocidad de su voz.
</div>

<style>
  .sc { display: grid; gap: 8px; align-content: start; }
  .sc p { margin: 0; }
  .new { border-style: dashed; }
  .body { display: grid; gap: 8px; color: inherit; text-decoration: none; }
  .foot { display: flex; justify-content: space-between; align-items: center; align-self: end; }
  .go { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; color: var(--fg); margin-top: 4px; }
  .tip { margin-top: 20px; box-shadow: none; background: var(--card2); }
</style>
