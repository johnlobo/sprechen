<script>
  // Lectura con palabras tocables y preguntas de comprensión.
  import { tokenize, label } from '../lib/lexicon.js';
  import * as api from '../lib/api.js';
  let { ex, index, speed, player, ondone } = $props();

  // Cada ejercicio se monta de nuevo ({#key}), así que basta con el valor inicial de ex.
  // svelte-ignore state_referenced_locally
  const lines = ex.texto.trim().split('\n').map((l) => tokenize(l, index));
  let word = $state(null);
  // svelte-ignore state_referenced_locally
  let answers = $state(ex.preguntas.map(() => null));
  const done = $derived(answers.every((a) => a !== null));
  const okCount = $derived(answers.filter((a, i) => a === ex.preguntas[i].correcta).length);

  async function say(text) {
    await player.unlock();
    player.stop?.();
    for (const s of text.trim().split('\n')) player.enqueue(api.tts(s.replace(/^[^:]{1,20}: /, ''), speed)).catch(() => {});
  }
</script>

<div class="ex">
  <p class="mut small">Lee el texto. Toca una palabra subrayada para ver qué significa.</p>
  <div class="card">
    <div class="row" style="justify-content: space-between"><b>{ex.titulo}</b>
      <button onclick={() => say(ex.texto)}>🔊 Escuchar</button></div>
    {#each lines as toks}
      <p style="margin: 8px 0">
        {#each toks as tk}{#if tk.w}<span class="word" role="button" tabindex="0" onclick={() => (word = tk.w)}
          onkeydown={(e) => e.key === 'Enter' && (word = tk.w)}>{tk.t}</span>{:else}{tk.t}{/if}{/each}
      </p>
    {/each}
  </div>
  {#if word}
    <div class="card pop row" style="justify-content: space-between">
      <span><b>{label(word)}</b> — {word.es}</span>
      <span class="row"><button onclick={() => say(word.art ? `${word.art} ${word.de}` : word.de)}>🔊</button>
        <button onclick={() => (word = null)}>✕</button></span>
    </div>
  {/if}

  {#each ex.preguntas as q, qi}
    <div>
      <p style="margin: 6px 0">{qi + 1}. {q.enunciado}</p>
      <div class="opts" style="grid-template-columns: repeat(auto-fit, minmax(110px, 1fr))">
        {#each q.tipo === 'vf' ? [true, false] : q.opciones.map((_, i) => i) as v}
          <button disabled={answers[qi] !== null} onclick={() => (answers[qi] = v)}
            class:good={answers[qi] !== null && v === q.correcta} class:bad={answers[qi] === v && v !== q.correcta}>
            {q.tipo === 'vf' ? (v ? 'Verdadero' : 'Falso') : q.opciones[v]}
          </button>
        {/each}
      </div>
    </div>
  {/each}
  {#if done}
    <div class="fb" class:ok={okCount === ex.preguntas.length} class:ko={okCount < ex.preguntas.length}>
      {okCount} de {ex.preguntas.length} respuestas correctas.
    </div>
    <button class="primary next" onclick={() => ondone(okCount === ex.preguntas.length)}>Continuar</button>
  {/if}
</div>
