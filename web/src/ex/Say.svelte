<script>
  // Botón 🔊: lee en voz alta un texto en alemán (una frase por línea) con la voz del tutor.
  import * as api from '../lib/api.js';
  let { text, player, speed, label = '🔊' } = $props();
  let busy = $state(false);

  async function say() {
    await player.unlock();
    player.stop();
    busy = true;
    const lines = String(text).split('\n').map((l) => l.replace(/^[^:]{1,20}: /, '').trim()).filter(Boolean);
    for (const l of lines) player.enqueue(api.tts(l, speed)).catch(() => {});
    await player.idle();
    busy = false;
  }
</script>

<button class="say" class:busy onclick={say} title="Escuchar" aria-label="Escuchar">{label}</button>

<style>
  .say { padding: 6px 10px; }
  .busy { border-color: var(--acc); }
</style>
