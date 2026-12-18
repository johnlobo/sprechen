<script>
  import { onMount } from 'svelte';
  import { pb } from '../lib/pb.js';
  import Corrections from './Corrections.svelte';

  let { id, scenarios } = $props();
  let conv = $state(null);
  let messages = $state([]);
  let error = $state('');

  onMount(async () => {
    try {
      conv = await pb.collection('conversations').getOne(id);
      messages = await pb.collection('messages').getFullList({ filter: pb.filter('conversation = {:id}', { id }), sort: 'created' });
    } catch (e) {
      error = 'No se pudo cargar la conversación: ' + e.message;
    }
  });

  async function remove() {
    if (!confirm('¿Borrar esta conversación?')) return;
    try {
      await pb.collection('conversations').delete(id);
      location.hash = '';
    } catch (e) {
      error = 'No se pudo borrar: ' + e.message;
    }
  }
</script>

<div class="top">
  <a href="#/">← Inicio</a>
  {#if conv}<button onclick={remove}>Borrar</button>{/if}
</div>
{#if error}<p class="err">{error}</p>{/if}
{#if conv}
  <h1>{scenarios.find((s) => s.key === conv.scenario)?.title ?? conv.scenario}</h1>
  <p class="mut small">{new Date(conv.created).toLocaleString('es-ES')}</p>
  {#each messages as m}
    <div class="bubble {m.role}">{m.text}</div>
  {/each}
  <h2>Correcciones</h2>
  {#if conv.ended}
    <Corrections items={conv.corrections ?? []} summary={conv.summary} />
  {:else}
    <p class="mut">La conversación no se terminó, así que no tiene correcciones.</p>
  {/if}
{/if}
