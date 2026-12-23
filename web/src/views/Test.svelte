<script>
  // Test de paso de nivel: oír, leer, escribir y hablar. Se guarda tras cada item para poder seguir otro día.
  import { onMount, onDestroy } from 'svelte';
  import * as api from '../lib/api.js';
  import { Player } from '../lib/player.js';
  import { LEVELS, SECTIONS, SECTION_NAMES, itemsById, sample, verdict, weakTopics } from '../lib/exam.js';
  import { attempts, saveAttempt } from '../lib/tests.js';
  import ExamItem from '../ex/ExamItem.svelte';
  import Talk from './Talk.svelte';

  let { id, settings, user } = $props();
  const player = new Player();
  onDestroy(() => player.stop());

  let test = $state(null);
  let units = $state([]);     // unidades del subnivel, para nombrar los temas a repasar
  let byId = new Map();
  let order = $state([]);
  let pos = $state(0);
  let results = $state({});   // id -> {earned, total}
  let rec = null;             // fila de test_results del intento en curso
  let open = $state(null);    // intento a medias encontrado al entrar
  let history = $state([]);
  let phase = $state('loading');   // loading | intro | running | done
  let final = $state(null);
  let error = $state('');

  onMount(async () => {
    try {
      const [t, c, list] = await Promise.all([api.test(id), api.curso(), attempts(user, id).catch(() => [])]);
      test = t;
      byId = itemsById(t);
      units = c.find((s) => s.test?.id === id)?.unidades ?? [];
      history = list.filter((a) => a.finished);
      const o = list.find((a) => !a.finished && a.state?.order?.every((k) => byId.has(k)));
      open = o ?? null;
      phase = 'intro';
    } catch (e) {
      error = 'No se pudo cargar el test: ' + e.message;
    }
  });

  const item = $derived(byId.get(order[pos]));
  const section = $derived(item?.section);
  const firstOfSection = $derived(item && (pos === 0 || byId.get(order[pos - 1])?.section !== section));
  let sectionIntro = $state(true);   // pantalla de presentación al entrar en cada sección

  async function start(resume) {
    if (resume) {
      rec = resume; order = resume.state.order; pos = resume.state.pos; results = resume.state.results ?? {};
    } else {
      rec = null; order = sample(test); pos = 0; results = {};
    }
    sectionIntro = true;
    phase = 'running';
    await save();
  }

  async function save(extra = {}) {
    try {
      rec = await saveAttempt(user, id, { finished: false, state: { order, pos, results }, ...extra }, rec?.id);
    } catch (e) {
      error = 'No se pudo guardar el progreso del test: ' + e.message;
    }
  }

  async function done(r) {
    results[item.id] = { earned: r.earned, total: r.total };
    pos++;
    sectionIntro = true;
    window.scrollTo(0, 0);
    if (pos < order.length) return save();
    const v = verdict(results, byId, test.aprobado);
    final = { ...v, weak: weakTopics(results, byId) };
    phase = 'done';
    await save({ finished: true, passed: v.passed, score: v.score, sections: v.sections, state: { order, pos, results } });
  }

  // La conversación puntúa por objetivos cumplidos.
  const talkDone = (res) => {
    const objs = res?.objetivos ?? [];
    done({ earned: objs.filter((o) => o.cumplido).length, total: item.objetivos.length });
  };
  const unitName = (u) => { const i = units.findIndex((x) => x.id === u); return i >= 0 ? `Unidad ${i + 1}: ${units[i].titulo}` : u; };
  const isLast = $derived(test?.id === `${LEVELS.at(-1)}-test`);
  const sectionCount = (s) => order.filter((k) => byId.get(k)?.section === s).length;
  const sectionPos = $derived(order.slice(0, pos + 1).filter((k) => byId.get(k)?.section === section).length);
</script>

<div class="top"><a href="#/curso">← Curso</a></div>
{#if error}<p class="err">{error}</p>{/if}

{#if test}
  <h1>📝 {test.titulo}</h1>

  {#if phase === 'intro'}
    <div class="card">
      <p>El test tiene cuatro partes: <b>oír</b>, <b>leer</b>, <b>escribir</b> y <b>hablar</b>. Dura unos 20–25 minutos.</p>
      <p>Apruebas con un <b>{test.aprobado.total} %</b> de media, sin bajar del <b>{test.aprobado.minimo} %</b> en ninguna parte.
        {isLast ? 'Es el último test del curso.' : 'Aprobarlo desbloquea el siguiente subnivel.'} Puedes repetirlo cuando quieras: cada intento tiene preguntas distintas.</p>
      <p class="mut small">Durante el test no verás si aciertas: los resultados salen al final. Puedes dejarlo a medias y seguir otro día.</p>
    </div>
    {#if history.length}
      <p class="small mut">Intentos anteriores: {#each history.slice(0, 5) as a, i}{i ? ' · ' : ''}{a.passed ? '✅' : '❌'} {a.score} %{/each}</p>
    {/if}
    {#if open}
      <div class="row" style="flex-wrap: nowrap; margin-top: 12px">
        <button class="next" onclick={() => start(null)}>Empezar de nuevo</button>
        <button class="primary next" onclick={() => start(open)}>Seguir (pregunta {open.state.pos + 1} de {open.state.order.length})</button>
      </div>
    {:else}
      <button class="primary next" style="margin-top: 12px" onclick={() => start(null)}>Empezar el test</button>
    {/if}

  {:else if phase === 'running' && item}
    <div class="bar"><div style="width: {(100 * pos) / order.length}%"></div></div>
    {#if firstOfSection && sectionIntro}
      <div class="card pop-in" style="text-align: center; padding: 26px 14px">
        <p class="mut small">Parte {SECTIONS.indexOf(section) + 1} de 4</p>
        <p class="q"><b>{SECTION_NAMES[section]}</b></p>
        <p class="small">{sectionCount(section)} {sectionCount(section) === 1 ? 'tarea' : 'tareas'}</p>
      </div>
      <button class="primary next" style="margin-top: 12px" onclick={() => (sectionIntro = false)}>Empezar</button>
    {:else}
      <p class="mut small">{SECTION_NAMES[section]} · {sectionPos} / {sectionCount(section)}</p>
      {#key pos}
        {#if item.tipo === 'conversacion'}
          <p class="small">{item.escenario}</p>
          <Talk {settings} {user} {player}
            scenario={{ key: `${test.id}/${item.id}`, title: test.titulo, description: item.escenario }}
            lesson={{ leccion: test.id, ejercicio: item.id, objetivos: item.objetivos, ondone: talkDone, doneLabel: 'Ver el resultado del test' }} />
        {:else}
          <ExamItem {item} testId={test.id} {player} speed={settings.speech_speed} ondone={done} />
        {/if}
      {/key}
    {/if}

  {:else if phase === 'done' && final}
    <div class="card pop-in" style="text-align: center">
      <p class="q">{final.passed ? '🎉 ¡Aprobado!' : 'Todavía no'}</p>
      {#if final.passed && isLast}<p>¡Has completado el curso hasta el nivel B1!</p>{/if}
      <p>Nota: <b>{final.score} %</b> (hace falta {test.aprobado.total} %)</p>
    </div>
    <div class="card" style="margin-top: 12px">
      {#each SECTIONS as s}
        <div class="sec">
          <span>{SECTION_NAMES[s]}</span>
          <div class="sbar"><div class:low={final.sections[s] < test.aprobado.minimo} style="width: {final.sections[s]}%"></div></div>
          <b>{final.sections[s]} %</b>
        </div>
      {/each}
    </div>
    {#if final.weak.length}
      <div class="card" style="margin-top: 12px">
        <b>Conviene repasar</b>
        <ul>{#each final.weak as u}<li>{unitName(u)}</li>{/each}</ul>
      </div>
    {/if}
    <div class="row" style="flex-wrap: nowrap; margin-top: 12px">
      <button class="next" onclick={() => start(null)}>Repetir el test</button>
      <button class="primary next" onclick={() => (location.hash = '#/curso')}>Volver al curso</button>
    </div>
  {/if}
{:else if !error}
  <p class="mut">Cargando…</p>
{/if}

<style>
  .bar { height: 6px; background: var(--line); border-radius: 3px; margin: 6px 0 16px; overflow: hidden; }
  .bar div { height: 100%; background: var(--acc); transition: width .4s ease; }
  .sec { display: grid; grid-template-columns: 70px 1fr 50px; gap: 10px; align-items: center; margin: 8px 0; }
  .sbar { height: 10px; background: var(--line); border-radius: 5px; overflow: hidden; }
  .sbar div { height: 100%; background: var(--ok); }
  .sbar div.low { background: var(--acc2); }
</style>
