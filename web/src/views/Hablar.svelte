<script>
  import Icon from '../ui/Icon.svelte';
  import { SCENARIO_ICONS } from '../lib/format.js';

  let { scenarios } = $props();
</script>

<header class="pagehead">
  <h1>Hablar</h1>
  <p class="mut">Conversaciones libres por voz con el tutor. Elige una situación de trabajo y habla en alemán:
    al final verás las correcciones.</p>
</header>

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
  .go { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; color: var(--fg); margin-top: 4px; }
  .tip { margin-top: 20px; box-shadow: none; background: var(--card2); }
</style>
