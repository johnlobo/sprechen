<script>
  import { onMount, onDestroy } from 'svelte';
  import * as api from '../lib/api.js';
  import { formIndex } from '../lib/lexicon.js';
  import { md } from '../lib/md.js';
  import { Player } from '../lib/player.js';
  import { saveProgress } from '../lib/progress.js';
  import Tarjetas from '../ex/Tarjetas.svelte';
  import Huecos from '../ex/Huecos.svelte';
  import Elegir from '../ex/Elegir.svelte';
  import Ordenar from '../ex/Ordenar.svelte';
  import Texto from '../ex/Texto.svelte';
  import Talk from './Talk.svelte';

  let { id, settings, user } = $props();
  const STEP_NAMES = { vocabulario: 'Vocabulario', gramatica: 'Gramática', lectura: 'Lectura', conversacion: 'Conversación' };
  const player = new Player();

  let lesson = $state(null);
  let words = $state([]);
  let index = $state(null);
  let items = $state([]);     // [{step, kind, ex}]
  let pos = $state(0);
  let results = $state({});   // {clave: true/false}
  let finished = $state(null);
  let error = $state('');

  onMount(async () => {
    try {
      const [l, lex] = await Promise.all([api.leccion(id), api.lexico()]);
      const byId = new Map(lex.map((w) => [w.id, w]));
      words = (l.vocabulario ?? []).map((w) => byId.get(w)).filter(Boolean);
      index = formIndex(lex);
      const list = [];
      for (const step of ['vocabulario', 'gramatica', 'lectura', 'conversacion']) {
        const exs = l.pasos[step] ?? [];
        if (step === 'gramatica') list.push({ step, kind: 'explicacion' });
        exs.forEach((ex, i) => list.push({ step, kind: ex.tipo, ex, key: ex.id ?? `${step}-${i}` }));
      }
      items = list;
      lesson = l;
    } catch (e) {
      error = 'No se pudo cargar la lección: ' + e.message;
    }
  });
  onDestroy(() => player.stop());

  const item = $derived(items[pos]);
  const graded = $derived(Object.values(results));
  const score = $derived(graded.length ? Math.round((100 * graded.filter(Boolean).length) / graded.length) : 100);

  function done(ok) {
    if (item.key) results[item.key] = ok;
    pos++;
    window.scrollTo(0, 0);
  }

  async function finishLesson(talkResult) {
    finished = { score, objetivos: talkResult?.objetivos ?? [] };
    try {
      await saveProgress(user, lesson.id, { completed: true, score, results, objetivos: finished.objetivos });
    } catch (e) {
      error = 'No se pudo guardar tu progreso: ' + e.message;
    }
  }
</script>

<div class="top">
  <a href="#/curso">← Curso</a>
  {#if lesson && !finished}<span class="mut small">{STEP_NAMES[item?.step] ?? ''}</span>{/if}
</div>
{#if error}<p class="err">{error}</p>{/if}

{#if lesson}
  <h1>{lesson.titulo}</h1>
  {#if !finished}
    <div class="bar"><div style="width: {(100 * pos) / items.length}%"></div></div>
    {#key pos}
      {#if item.kind === 'explicacion'}
        <div class="ex">
          <div class="card expl">{@html md(lesson.gramatica.explicacion)}</div>
          <button class="primary next" onclick={() => pos++}>Practicar</button>
        </div>
      {:else if item.kind === 'tarjeta'}
        {#if words.length}
          <Tarjetas {words} modo={item.ex.modo} speed={settings.speech_speed} {player} ondone={done} />
        {:else}<button class="primary next" onclick={() => pos++}>Continuar</button>{/if}
      {:else if item.kind === 'huecos'}
        <Huecos ex={item.ex} ondone={done} />
      {:else if item.kind === 'elegir'}
        <Elegir ex={item.ex} ondone={done} />
      {:else if item.kind === 'ordenar'}
        <Ordenar ex={item.ex} ondone={done} />
      {:else if item.kind === 'texto'}
        <Texto ex={item.ex} {index} speed={settings.speech_speed} {player} ondone={done} />
      {:else if item.kind === 'conversacion'}
        <Talk {settings} {user}
          scenario={{ key: `${lesson.id}/${item.ex.id}`, title: lesson.titulo, description: item.ex.escenario }}
          lesson={{ leccion: lesson.id, ejercicio: item.ex.id, objetivos: item.ex.objetivos, ondone: finishLesson }} />
      {/if}
    {/key}
  {:else}
    <div class="card" style="margin-top: 14px; text-align: center">
      <p class="q">🎉 ¡Lección terminada!</p>
      <p>Ejercicios: <b>{finished.score} %</b> de aciertos</p>
      <p>Objetivos de la conversación: <b>{finished.objetivos.filter((o) => o.cumplido).length} de {finished.objetivos.length}</b></p>
    </div>
    <button class="primary next" style="margin-top: 14px" onclick={() => (location.hash = '#/curso')}>Volver al curso</button>
  {/if}
{:else if !error}
  <p class="mut">Cargando…</p>
{/if}

<style>
  .bar { height: 6px; background: var(--line); border-radius: 3px; margin: 10px 0 16px; overflow: hidden; }
  .bar div { height: 100%; background: var(--acc); transition: width .3s; }
</style>
