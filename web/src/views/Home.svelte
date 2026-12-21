<script>
  import { onMount } from 'svelte';
  import { pb } from '../lib/pb.js';

  let { scenarios, user, onlogout } = $props();
  let recent = $state([]);
  let error = $state('');

  const title = (key) => scenarios.find((s) => s.key === key)?.title ?? (key.includes('/') ? (key.split('/')[0].endsWith('-test') ? 'Test ' : 'Lección ') + key.split('/')[0] : key);
  const fecha = (iso) => new Date(iso).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' });

  onMount(async () => {
    try {
      recent = (await pb.collection('conversations').getList(1, 20, { sort: '-created' })).items;
    } catch (e) {
      error = 'No se pudo cargar el historial: ' + e.message;
    }
  });
</script>

<div class="top">
  <h1>sprechen</h1>
  <div class="row">
    <a href="#/settings">Ajustes</a>
    <button onclick={onlogout}>Salir</button>
  </div>
</div>
<p class="mut small">Hola, {user.name || user.email}. Elige una situación y habla en alemán.</p>

<a class="card scen course" href="#/curso">
  <b>📚 Curso</b>
  <span class="mut small">Lecciones por niveles: vocabulario, gramática, lectura y conversación.</span>
</a>

<h2>Conversación libre</h2>
<div class="grid">
  {#each scenarios as s}
    <a class="card scen" href={'#/talk/' + s.key}>
      <b>{s.title}</b>
      <span class="mut small">{s.description}</span>
    </a>
  {/each}
</div>

<h2>Conversaciones anteriores</h2>
{#if error}<p class="err small">{error}</p>{/if}
{#if !recent.length && !error}<p class="mut">Aún no hay conversaciones.</p>{/if}
{#each recent as c}
  <a class="card item" href={'#/conv/' + c.id}>
    <div class="row" style="justify-content: space-between">
      <b>{title(c.scenario)}</b><span class="mut small">{fecha(c.created)}</span>
    </div>
    <span class="mut small">
      {#if !c.ended}Sin terminar{:else}{(c.corrections ?? []).length} correcciones{#if c.summary} · {c.summary}{/if}{/if}
    </span>
  </a>
{/each}

<style>
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 10px; }
  .scen, .item { display: flex; flex-direction: column; gap: 4px; text-decoration: none; color: inherit; }
  .scen:hover, .item:hover { border-color: var(--acc); }
  .item { margin-bottom: 8px; }
  .course { margin: 12px 0 4px; border-color: var(--acc); }
</style>
