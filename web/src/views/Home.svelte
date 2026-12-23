<script>
  import { onMount } from 'svelte';
  import { pb } from '../lib/pb.js';
  import * as api from '../lib/api.js';
  import { allProgress } from '../lib/progress.js';
  import { attempts, summary } from '../lib/tests.js';
  import { LEVELS, placedIndex } from '../lib/exam.js';
  import { courseState, streakDays } from '../lib/course.js';
  import { allReviews, allDays, allErrors } from '../lib/reviews.js';
  import { learnedWords, dueToday, localDay, grammarTopics, learnedGrammar, countKinds } from '../lib/srs.js';
  import { convTitle, fecha } from '../lib/format.js';
  import Icon from '../ui/Icon.svelte';

  let { scenarios, user } = $props();
  let subs = $state([]);
  let progress = $state(new Map());
  let tests = $state(new Map());
  let placed = $state(-1);
  let recent = $state([]);
  let convDates = $state([]);
  let reviews = $state([]);
  let reviewDays = $state([]);
  let words = $state.raw(new Map());
  let errors = $state.raw([]);
  let loaded = $state(false);
  let error = $state('');

  onMount(async () => {
    try {
      const [c, p, a, conv, rev, days, lex, errs] = await Promise.all([
        api.curso(), allProgress().catch(() => []), attempts(user).catch(() => []),
        // requestKey null: allErrors() pide la misma colección a la vez y el SDK cancelaría esta petición
        pb.collection('conversations').getList(1, 50, { requestKey: null, sort: '-created', fields: 'id,scenario,title,created,ended,corrections,summary' }).catch(() => ({ items: [] })),
        allReviews().catch(() => []), allDays().catch(() => []), api.lexico().catch(() => []), allErrors().catch(() => []),
      ]);
      reviews = rev; reviewDays = days; errors = errs; words = new Map([...lex, ...errs, ...grammarTopics(c)].map((w) => [w.id, w]));
      subs = c;
      progress = new Map(p.map((r) => [r.lesson, r]));
      tests = summary(a);
      placed = placedIndex(a);
      recent = conv.items.slice(0, 3);
      convDates = conv.items.map((x) => x.created);
      loaded = true;
    } catch (e) {
      error = 'No se pudo cargar tu progreso: ' + e.message;
    }
  });

  const cs = $derived(courseState(subs, progress, tests, placed));
  const next = $derived(cs.next);
  // Subnivel actual: el de la siguiente lección (o el último si ya está todo hecho)
  const current = $derived(next?.sub ?? subs.at(-1));
  const curStats = $derived(current ? cs.subStats(current) : { done: 0, total: 0 });
  const completed = $derived([...progress.values()].filter((r) => r.completed));
  const today = $derived(dueToday(reviews, learnedWords(subs, progress), words, reviewDays.find((d) => d.day === localDay())?.fresh ?? 0, new Date(), errors.map((e) => e.id), learnedGrammar(grammarTopics(subs), progress)));
  const kinds = $derived(countKinds([...today.due, ...today.fresh]));
  const plural = (n, one, many) => (n ? [`${n} ${n === 1 ? one : many}`] : []);
  const todayText = $derived([...plural(kinds.palabras, 'palabra', 'palabras'), ...plural(kinds.gramatica, 'tema de gramática', 'temas de gramática'),
    ...plural(kinds.errores, 'error tuyo', 'errores tuyos')].join(' · '));
  const nToday = $derived(today.due.length + today.fresh.length);
  const weekAgo = Date.now() - 7 * 864e5;
  const thisWeek = $derived(completed.filter((r) => new Date(r.updated) >= weekAgo).length);
  const streak = $derived(streakDays([...[...progress.values()].map((r) => r.updated), ...convDates, ...reviewDays.map((d) => d.day + 'T12:00')]));
  const resumeLabel = $derived(next && progress.get(next.id)?.state ? 'Continuar donde lo dejaste' : 'Tu siguiente lección');
  const hello = $derived((user.name || '').split(' ')[0] || 'de nuevo');
  const go = (h) => (location.hash = h);
</script>

<header class="pagehead">
  <h1>Hallo, {hello}! 👋</h1>
  <p class="mut">{new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
</header>
{#if error}<p class="err">{error}</p>{/if}

<div class="dash">
  <section class="card hero">
    {#if !loaded}
      <p class="mut">Cargando…</p>
    {:else if next}
      <span class="pill acc">{resumeLabel}</span>
      <p class="where mut small">{next.sub.subnivel} · Unidad {next.unidadNum}: {next.unidad.titulo}</p>
      <h2 class="lt">{next.titulo}</h2>
      {#if next.objetivos?.length}
        <ul class="objs small">{#each next.objetivos.slice(0, 3) as o}<li>{o}</li>{/each}</ul>
      {/if}
      <button class="primary go" onclick={() => go('#/leccion/' + next.id)}><Icon name="play" size={18} /> Empezar</button>
    {:else}
      <span class="pill ok">¡Todo al día!</span>
      <h2 class="lt">Has terminado todas las lecciones disponibles</h2>
      <p class="mut small">Repasa las que quieras o practica con una conversación libre.</p>
      <button class="primary go" onclick={() => go('#/hablar')}><Icon name="mic" size={18} /> Hablar</button>
    {/if}
  </section>

  <section class="card level">
    <div class="row between">
      <h3>Tu nivel</h3>
      <a class="small" href="#/nivelacion">Test de nivel</a>
    </div>
    {#if current}
      <div class="big">{current.subnivel}</div>
      <p class="mut small sub">{current.titulo}</p>
      <div class="progress"><div style="width: {curStats.total ? (100 * curStats.done) / curStats.total : 0}%"></div></div>
      <p class="small mut">{curStats.done} de {curStats.total} lecciones{#if placed >= 0}{' · '}test de nivel: {LEVELS[placed].toUpperCase()}{/if}</p>
      {#if current.test}
        {@const t = tests.get(current.test.id)}
        <a class="small" href={'#/test/' + current.test.id}>{t?.passed ? `✅ ${current.test.titulo} aprobado` : `📝 ${current.test.titulo}`}</a>
      {/if}
    {/if}
  </section>

  <section class="card review">
    <span class="icon-tile"><Icon name="calendar" /></span>
    <div class="grow">
      <h3>Repaso de hoy</h3>
      <p class="mut small">{#if !loaded}Cargando…{:else if nToday}{todayText}{:else if completed.length}Hoy no te toca nada más. ¡Bien!{:else}Aparecerán las palabras y la gramática de las lecciones que termines, y tus errores al hablar.{/if}</p>
    </div>
    {#if nToday}<button class="primary" onclick={() => go('#/repaso')}>Repasar</button>{/if}
  </section>

  <section class="stats">
    <div class="card stat"><span class="icon-tile"><Icon name="check" /></span><div><b>{completed.length}</b><span class="mut small">lecciones hechas</span></div></div>
    <div class="card stat"><span class="icon-tile"><Icon name="calendar" /></span><div><b>{thisWeek}</b><span class="mut small">esta semana</span></div></div>
    <div class="card stat"><span class="icon-tile"><Icon name="flame" /></span><div><b>{streak} {streak === 1 ? 'día' : 'días'}</b><span class="mut small">de racha</span></div></div>
  </section>

  <section class="talk">
    <div class="row between"><h2>Practica hablando</h2><a class="small" href="#/hablar">Ver todas</a></div>
    <div class="mini">
      {#each scenarios.slice(0, 4) as s}
        <a class="card sc" href={'#/talk/' + s.key}><b>{s.title}</b><span class="mut small">{s.description}</span></a>
      {/each}
    </div>
  </section>

  <section class="recent">
    <div class="row between"><h2>Últimas conversaciones</h2><a class="small" href="#/historial">Historial</a></div>
    {#if loaded && !recent.length}
      <div class="card empty small">Aún no has hablado con el tutor. ¡Prueba una conversación!</div>
    {/if}
    <div class="list">
      {#each recent as c}
        <a class="card item" href={'#/conv/' + c.id}>
          <span class="icon-tile"><Icon name="chat" /></span>
          <div class="grow">
            <b>{convTitle(c.scenario, scenarios, c.title)}</b>
            <span class="mut small">{fecha(c.created)} · {c.ended ? `${(c.corrections ?? []).length} correcciones` : 'sin terminar'}</span>
          </div>
        </a>
      {/each}
    </div>
  </section>
</div>

<style>
  .dash { display: grid; gap: 16px; grid-template-columns: 1fr; }
  @media (min-width: 1000px) {
    .dash { grid-template-columns: 1.6fr 1fr; grid-template-areas: 'hero level' 'review review' 'stats stats' 'talk recent'; }
    .review { grid-area: review; } .hero { grid-area: hero; } .level { grid-area: level; } .stats { grid-area: stats; } .talk { grid-area: talk; } .recent { grid-area: recent; }
  }
  .between { justify-content: space-between; }
  .hero { display: grid; gap: 6px; align-content: start; padding: 24px;
    background: linear-gradient(135deg, var(--acc-soft), var(--card) 70%); }
  .hero .pill { justify-self: start; }
  .where { margin: 6px 0 0; }
  .lt { margin: 0; font-size: 22px; }
  .objs { margin: 4px 0 8px; padding-left: 18px; color: var(--mut); }
  .go { justify-self: start; display: inline-flex; align-items: center; gap: 8px; padding: 12px 22px; margin-top: 6px; }
  .review { display: flex; align-items: center; gap: 12px; padding: 14px; }
  .review .grow { flex: 1; min-width: 0; } .review h3, .review p { margin: 0; }
  .level { display: grid; gap: 6px; align-content: start; }
  .big { font-size: 40px; font-weight: 800; line-height: 1; letter-spacing: -.02em; }
  .sub { margin: 0 0 6px; }
  .level p { margin: 0; }
  .stats { display: grid; gap: 12px; grid-template-columns: repeat(3, 1fr); }
  .stat { display: flex; align-items: center; gap: 12px; padding: 14px; }
  .stat div { display: grid; } .stat b { font-size: 20px; line-height: 1.2; }
  @media (max-width: 560px) {
    .stats { gap: 8px; } .stat { flex-direction: column; align-items: flex-start; gap: 8px; padding: 12px; }
    .stat b { font-size: 17px; } .stats .icon-tile { width: 36px; height: 36px; }
  }
  h2 { margin: 8px 0 10px; }
  .mini { display: grid; gap: 10px; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); }
  .sc { display: grid; gap: 4px; padding: 14px; }
  .list { display: grid; gap: 10px; }
  .item { display: flex; align-items: center; gap: 12px; padding: 12px 14px; }
  .item .grow { display: grid; min-width: 0; }
</style>
