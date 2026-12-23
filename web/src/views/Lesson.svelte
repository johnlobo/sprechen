<script>
  import { onMount, onDestroy } from 'svelte';
  import * as api from '../lib/api.js';
  import { formIndex } from '../lib/lexicon.js';
  import { Player } from '../lib/player.js';
  import { getProgress, saveProgress } from '../lib/progress.js';
  import { allItems, initialOrder, addRetries, points as pointsFor, skipWriting, needsMic } from '../lib/plan.js';
  import Parejas from '../ex/Parejas.svelte';
  import Tarjetas from '../ex/Tarjetas.svelte';
  import TablaVocab from '../ex/TablaVocab.svelte';
  import Teoria from '../ex/Teoria.svelte';
  import TheoryModal from './TheoryModal.svelte';
  import Huecos from '../ex/Huecos.svelte';
  import Elegir from '../ex/Elegir.svelte';
  import Ordenar from '../ex/Ordenar.svelte';
  import Texto from '../ex/Texto.svelte';
  import Dictado from '../ex/Dictado.svelte';
  import Repetir from '../ex/Repetir.svelte';
  import Responder from '../ex/Responder.svelte';
  import Talk from './Talk.svelte';

  let { id, settings, user } = $props();
  const STEP_NAMES = { vocabulario: 'Vocabulario', gramatica: 'Gramática', repaso: 'Repasa lo que fallaste',
    lectura: 'Lectura', audio: 'Oír y hablar', hablar: 'Responde en voz alta', conversacion: 'Conversación' };
  const player = new Player();

  let lesson = $state(null);
  let words = $state([]);
  let index = $state(null);
  let items = new Map();      // clave -> paso (no cambia)
  let order = $state([]);     // claves en el orden en que se hacen (con los repasos añadidos)
  let pos = $state(0);
  let results = $state({});   // {clave: true/false} — primer intento; los repasos van en clave#r
  let streak = $state(0);
  let points = $state(0);
  let unknown = $state([]);   // ids de palabras que no sabía en la tabla de vocabulario
  let noSpeak = false;        // «Ahora no puedo hablar»: se saltan los ejercicios de repetir y responder que queden
  let gained = $state(0);
  let theoryOpen = $state(null);   // null = cerrada; {focus} = abierta en esa pantalla     // para la animación «+10»
  let progressRec = null;     // fila de lesson_progress
  let resume = $state(null);  // estado guardado a medias, si lo hay
  let started = $state(false);
  let finished = $state(null);
  let error = $state('');

  onMount(async () => {
    try {
      const [l, lex, prog] = await Promise.all([api.leccion(id), api.lexico(), getProgress(user, id).catch(() => null)]);
      const byId = new Map(lex.map((w) => [w.id, w]));
      words = (l.vocabulario ?? []).map((w) => byId.get(w)).filter(Boolean);
      index = formIndex(lex);
      items = allItems(l);
      progressRec = prog;
      const st = prog?.state;
      // Solo se reanuda si todas las claves siguen existiendo (la lección pudo cambiar).
      if (st?.order?.length && st.pos > 0 && st.pos < st.order.length && st.order.every((k) => items.has(k))) resume = st;
      lesson = l;
      if (!resume) start(null);
    } catch (e) {
      error = 'No se pudo cargar la lección: ' + e.message;
    }
  });
  onDestroy(() => player.stop());

  function start(st) {
    order = st?.order ?? initialOrder(lesson);
    pos = st?.pos ?? 0;
    results = st?.results ?? {};
    streak = st?.streak ?? 0;
    points = st?.points ?? 0;
    unknown = st?.unknown ?? [];
    while (skipWriting(items.get(order[pos]), unknown)) pos++;   // sin palabras que escribir
    resume = null;
    started = true;
  }

  const item = $derived(items.get(order[pos]));
  const firstTry = $derived(Object.entries(results).filter(([k]) => !k.endsWith('#r')).map(([, v]) => v));
  const score = $derived(firstTry.length ? Math.round((100 * firstTry.filter(Boolean).length) / firstTry.length) : 100);

  async function save(data) {
    try {
      progressRec = await saveProgress(user, lesson.id, data, progressRec?.id);
    } catch (e) {
      error = 'No se pudo guardar tu progreso: ' + e.message;
    }
  }

  function done(ok, extra) {
    if (extra?.unknown) unknown = extra.unknown;
    // la teoría sin pregunta y los ejercicios saltados (ok === null) no cuentan para la nota
    if (ok !== null && item.key && !(item.kind === 'teoria' && !item.t.check)) {
      results[item.key] = ok;
      if (ok) { streak++; gained = pointsFor(streak); points += gained; } else streak = 0;
    }
    pos++;
    while (skipWriting(items.get(order[pos]), unknown) || (noSpeak && needsMic(items.get(order[pos])))) pos++;
    order = addRetries(order, pos, results, items);
    window.scrollTo(0, 0);
    // se guarda tras cada ejercicio, para poder dejar la lección y seguir otro día
    save({ completed: !!progressRec?.completed, score: progressRec?.score ?? 0,
      state: { order, pos, results, streak, points, unknown } });
  }

  // Si el ejercicio dice a qué pantalla de teoría corresponde, al fallar se ofrece repasarla.
  const theoryFor = (it) => (it.ex?.teoria ? () => (theoryOpen = { focus: it.ex.teoria }) : null);

  async function finishLesson(talkResult) {
    finished = { score, points, objetivos: talkResult?.objetivos ?? [] };
    await save({ completed: true, score, results, objetivos: finished.objetivos, unknown, state: null });
  }
</script>

<div class="top">
  <a href="#/curso">← Curso</a>
  {#if started && !finished}
    <span class="row small">
      {#if lesson?.gramatica?.teoria?.length}<button class="tb" onclick={() => (theoryOpen = { focus: null })}>📖 Teoría</button>{/if}
      {#if streak >= 2}<span class="streak">🔥 {streak}</span>{/if}
      <span>⭐ {points}</span>
      {#key points}{#if gained && points}<span class="gain">+{gained}</span>{/if}{/key}
    </span>
  {/if}
</div>
{#if error}<p class="err">{error}</p>{/if}

{#if lesson}
  <h1>{lesson.titulo}</h1>
  {#if resume}
    <div class="card" style="margin-top: 14px">
      <p>Dejaste esta lección a medias: ejercicio {resume.pos + 1} de {resume.order.length}.</p>
      <div class="row" style="flex-wrap: nowrap">
        <button class="next" onclick={() => start(null)}>Empezar de nuevo</button>
        <button class="primary next" onclick={() => start(resume)}>Continuar</button>
      </div>
    </div>
  {:else if started && !finished}
    <p class="mut small step">{STEP_NAMES[item?.step] ?? ''}</p>
    <div class="bar"><div style="width: {(100 * pos) / order.length}%"></div></div>
    {#key pos}
      <div class="slide">
        {#if item.kind === 'teoria'}
          <Teoria t={item.t} {player} speed={settings.speech_speed} ondone={done} />
        {:else if item.kind === 'tarjeta'}
          {#if !words.length}<button class="primary next" onclick={() => done(true)}>Continuar</button>
          {:else if item.ex.modo === 'de-es'}
            <TablaVocab {words} speed={settings.speech_speed} {player} ondone={done} />
          {:else}
            <Tarjetas words={words.filter((w) => unknown.includes(w.id))} modo={item.ex.modo} speed={settings.speech_speed} {player} ondone={done} />
          {/if}
        {:else if item.kind === 'parejas'}
          <Parejas {words} speed={settings.speech_speed} {player} ondone={done} />
        {:else if item.kind === 'huecos'}
          <Huecos ex={item.ex} ondone={done} {player} speed={settings.speech_speed} ontheory={theoryFor(item)} />
        {:else if item.kind === 'elegir'}
          <Elegir ex={item.ex} ondone={done} {player} speed={settings.speech_speed} ontheory={theoryFor(item)} />
        {:else if item.kind === 'ordenar'}
          <Ordenar ex={item.ex} ondone={done} {player} speed={settings.speech_speed} ontheory={theoryFor(item)} />
        {:else if item.kind === 'texto'}
          <Texto ex={item.ex} {index} speed={settings.speech_speed} {player} ondone={done} />
        {:else if item.kind === 'oir'}
          <Dictado s={item.s} ondone={done} {player} speed={settings.speech_speed} />
        {:else if item.kind === 'decir'}
          <Repetir s={item.s} ondone={done} onskip={() => { noSpeak = true; done(null); }} {player} speed={settings.speech_speed} />
        {:else if item.kind === 'responder'}
          <Responder ex={item.ex} leccion={lesson.id} {user} ondone={done} onskip={() => { noSpeak = true; done(null); }} {player} speed={settings.speech_speed} />
        {:else if item.kind === 'conversacion'}
          <Talk {settings} {user} {player}
            scenario={{ key: `${lesson.id}/${item.ex.id}`, title: lesson.titulo, description: item.ex.escenario }}
            lesson={{ leccion: lesson.id, ejercicio: item.ex.id, objetivos: item.ex.objetivos, ondone: finishLesson }} />
        {/if}
      </div>
    {/key}
  {:else if finished}
    <div class="card pop-in" style="margin-top: 14px; text-align: center">
      <p class="q">🎉 ¡Lección terminada!</p>
      <p>⭐ <b>{finished.points}</b> puntos · <b>{finished.score} %</b> de aciertos a la primera</p>
      <p>Objetivos de la conversación: <b>{finished.objetivos.filter((o) => o.cumplido).length} de {finished.objetivos.length}</b></p>
    </div>
    <button class="primary next" style="margin-top: 14px" onclick={() => (location.hash = '#/curso')}>Volver al curso</button>
  {/if}
{:else if !error}
  <p class="mut">Cargando…</p>
{/if}

{#if theoryOpen}
  <TheoryModal screens={lesson.gramatica.teoria} focus={theoryOpen.focus} {player} speed={settings.speech_speed}
    onclose={() => (theoryOpen = null)} />
{/if}

<style>
  .step { margin: 4px 0 0; }
  .bar { height: 6px; background: var(--line); border-radius: 3px; margin: 6px 0 16px; overflow: hidden; }
  .bar div { height: 100%; background: var(--acc); transition: width .4s ease; }
  .slide { animation: slide .25s ease-out; }
  @keyframes slide { from { opacity: 0; transform: translateX(24px); } to { opacity: 1; transform: none; } }
  .tb { padding: 4px 10px; }
  .streak { color: var(--acc); font-weight: 600; }
  .gain { color: var(--ok); font-weight: 600; animation: rise .9s ease-out forwards; }
  @keyframes rise { from { opacity: 1; transform: none; } to { opacity: 0; transform: translateY(-14px); } }
</style>
