<script>
  // Ventana con toda la teoría de la lección, abierta en la pantalla pedida (focus).
  import { onMount } from 'svelte';
  import TheoryScreen from '../ex/TheoryScreen.svelte';
  let { screens, focus = null, player, speed, onclose } = $props();
  let box;
  onMount(() => {
    if (focus) box.querySelector(`[data-t="${focus}"]`)?.scrollIntoView({ block: 'start' });
    const esc = (e) => e.key === 'Escape' && onclose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  });
</script>

<div class="back" role="presentation" onclick={(e) => e.target === e.currentTarget && onclose()}>
  <div class="modal" bind:this={box} role="dialog" aria-label="Teoría">
    <div class="head"><b>📖 Teoría</b><button onclick={onclose} aria-label="Cerrar">✕</button></div>
    {#each screens as t (t.id)}
      <div class="card scr" class:focus={t.id === focus} data-t={t.id}><TheoryScreen {t} {player} {speed} /></div>
    {/each}
  </div>
</div>

<style>
  .back { position: fixed; inset: 0; background: rgba(0, 0, 0, .6); z-index: 50; display: flex; justify-content: center; }
  .modal { background: var(--bg); width: min(720px, 100%); height: 100%; overflow-y: auto; padding: 0 14px 30px; }
  .head { position: sticky; top: 0; background: var(--bg); display: flex; justify-content: space-between;
    align-items: center; padding: 12px 0; z-index: 1; }
  .scr { margin-bottom: 12px; }
  .focus { border-color: var(--acc); }
</style>
