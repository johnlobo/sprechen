<script>
  import { onMount } from 'svelte';
  import { pb } from '../lib/pb.js';
  import Corrections from './Corrections.svelte';
  import { finalize } from '../lib/finalize.js';

  let { id, scenarios } = $props();
  let conv = $state(null);
  let messages = $state([]);
  let error = $state('');
  let preparing = $state(false);

  onMount(async () => {
    try {
      conv = await pb.collection('conversations').getOne(id);
      messages = await pb.collection('messages').getFullList({ filter: pb.filter('conversation = {:id}', { id }), sort: 'created' });
    } catch (e) {
      error = 'No se pudo cargar la conversación: ' + e.message;
      return;
    }
    // Conversación a medias (p. ej. se cerró la pestaña): se preparan ahora sus correcciones.
    if (!conv.ended && messages.some((m) => m.role === 'user')) {
      preparing = true;
      try {
        const [leccion, ejercicio] = conv.scenario.includes('/') ? conv.scenario.split('/') : [];
        const r = await finalize(id, messages.map((m) => ({ role: m.role, content: m.text })), leccion ? { leccion, ejercicio } : null);
        conv = { ...conv, ended: new Date().toISOString(), corrections: r.items, summary: r.summary };
      } catch (e) {
        error = 'No se pudieron preparar las correcciones: ' + e.message;
      }
      preparing = false;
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
  <a href="#/historial">← Historial</a>
  {#if conv}<button onclick={remove}>Borrar</button>{/if}
</div>
{#if error}<p class="err">{error}</p>{/if}
{#if conv}
  <h1>{scenarios.find((s) => s.key === conv.scenario)?.title ?? (conv.scenario.includes('/') ? 'Lección ' + conv.scenario.split('/')[0] : conv.scenario)}</h1>
  <p class="mut small">{new Date(conv.created).toLocaleString('es-ES')}</p>
  {#each messages as m}
    <div class="bubble {m.role}">{m.text}</div>
  {/each}
  <h2>Correcciones</h2>
  {#if preparing}
    <p class="mut">Preparando correcciones…</p>
  {:else if conv.ended}
    <Corrections items={conv.corrections ?? []} summary={conv.summary} />
  {:else}
    <p class="mut">No hablaste en esta conversación, así que no hay nada que corregir.</p>
  {/if}
{/if}
