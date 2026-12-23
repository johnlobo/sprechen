<script>
  // Test inicial de nivel: bloques de A1.1 a B1.2; se sube de bloque mientras se aprueba.
  import { onMount, onDestroy } from 'svelte';
  import * as api from '../lib/api.js';
  import { Player } from '../lib/player.js';
  import { LEVELS, sampleBlock, blockPassed } from '../lib/exam.js';
  import { saveAttempt } from '../lib/tests.js';
  import ExamItem from '../ex/ExamItem.svelte';

  let { settings, user } = $props();
  const player = new Player();
  onDestroy(() => player.stop());

  let data = $state(null);
  let available = $state(new Set());   // subniveles con contenido en el curso
  let phase = $state('loading');       // loading | intro | running | done
  let bi = $state(0);                  // bloque actual
  let items = $state([]);
  let pos = $state(0);
  let blockResults = [];
  let result = $state(null);           // id del subnivel donde empezar
  let allPassed = $state(false);
  let error = $state('');

  onMount(async () => {
    try {
      const [n, c] = await Promise.all([api.nivelacion(), api.curso()]);
      data = n;
      available = new Set(c.filter((s) => s.unidades.some((u) => u.lecciones.length)).map((s) => s.id));
      phase = 'intro';
    } catch (e) {
      error = 'No se pudo cargar el test de nivel: ' + e.message;
    }
  });

  function startBlock(i) {
    bi = i; items = sampleBlock(data.bloques[i]); pos = 0; blockResults = [];
  }
  function start() { startBlock(0); phase = 'running'; }

  async function done(r) {
    blockResults.push({ earned: r.earned, total: r.total });
    window.scrollTo(0, 0);
    if (++pos < items.length) return;
    const passed = blockPassed(blockResults, data.umbral);
    if (passed && bi + 1 < data.bloques.length) return startBlock(bi + 1);
    allPassed = passed;
    result = data.bloques[bi].id;
    phase = 'done';
    try {
      await saveAttempt(user, 'nivelacion', { finished: true, passed: true,
        score: Math.round((100 * (bi + (passed ? 1 : 0))) / LEVELS.length), sections: { nivel: result } });
    } catch (e) {
      error = 'No se pudo guardar el resultado: ' + e.message;
    }
  }

  const name = (id) => id.toUpperCase();
  const total = $derived(data ? data.bloques.length : 6);
</script>

<div class="top"><a href="#/curso">← Curso</a></div>
{#if error}<p class="err">{error}</p>{/if}
<h1>📍 Test de nivel</h1>

{#if phase === 'intro'}
  <div class="card">
    <p>Unos <b>10 minutos</b> de preguntas de gramática, vocabulario, lectura y comprensión oral.
      Empiezan muy fáciles y suben de nivel mientras aciertes; el test termina cuando un nivel se te resiste.</p>
    <p>Al final te diremos por qué subnivel empezar, y se desbloquea el curso hasta ahí.</p>
    <p class="mut small">Si no sabes una respuesta, pulsa «No lo sé» en vez de adivinar: así el resultado será más fiable. Durante el test no verás si aciertas.</p>
  </div>
  <button class="primary next" style="margin-top: 12px" onclick={start}>Empezar</button>

{:else if phase === 'running' && items[pos]}
  <div class="bar"><div style="width: {(100 * (bi + pos / items.length)) / total}%"></div></div>
  <p class="mut small">Nivel {name(data.bloques[bi].id)} · pregunta {pos + 1} de {items.length}</p>
  {#key `${bi}-${pos}`}
    <ExamItem item={items[pos]} testId="nivelacion" {player} speed={settings.speech_speed} skippable ondone={done} />
  {/key}

{:else if phase === 'done' && result}
  <div class="card pop-in" style="text-align: center">
    {#if allPassed}
      <p class="q">🎉 ¡Nivel B1 o superior!</p>
      <p>Has superado todos los bloques. Te recomendamos empezar por <b>B1.2</b> para repasar.</p>
    {:else if result === 'a1.1'}
      <p class="q">Empieza por <b>A1.1</b></p>
      <p>Es el primer subnivel: ahí aprenderás las bases desde el principio.</p>
    {:else}
      <p class="q">Tu nivel: empieza por <b>{name(result)}</b></p>
      <p>Lo anterior lo dominas: queda desbloqueado para repasar cuando quieras.</p>
    {/if}
  </div>
  {#if !available.has(result)}
    <p class="small" style="margin-top: 10px">El contenido de {name(result)} todavía está en preparación. Mientras, puedes repasar lo anterior
      o practicar con las conversaciones libres del inicio.</p>
  {/if}
  <button class="primary next" style="margin-top: 12px" onclick={() => (location.hash = '#/curso')}>Ir al curso</button>
{:else if !error}
  <p class="mut">Cargando…</p>
{/if}

<style>
  .bar { height: 6px; background: var(--line); border-radius: 3px; margin: 6px 0 16px; overflow: hidden; }
  .bar div { height: 100%; background: var(--acc); transition: width .4s ease; }
</style>
