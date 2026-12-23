<script>
  // Repaso diario de palabras, gramática (un ejercicio distinto del tema cada vez) y errores propios (errors.js: se corrigen por escrito y luego se dicen).
  // Palabras: Las recientes se reconocen (alemán -> ¿la sabías?); las que ya suenan se
  // escriben (español -> alemán). Cada respuesta se guarda al momento; las falladas salen otra vez al
  // final de la sesión, solo para practicar (no vuelven a contar).
  import { onMount, onDestroy } from 'svelte';
  import * as api from '../lib/api.js';
  import { Player } from '../lib/player.js';
  import { allProgress } from '../lib/progress.js';
  import { allReviews, allDays, allErrors, saveReview, saveDay } from '../lib/reviews.js';
  import { grade, modeFor, checkWord, learnedWords, dueToday, session, localDay, spoken, grammarTopics, learnedGrammar, topicExercise, countKinds, isGrammar } from '../lib/srs.js';
  import { label } from '../lib/lexicon.js';
  import { autoNext } from '../ex/auto.js';
  import Umlaut from '../ex/Umlaut.svelte';
  import Say from '../ex/Say.svelte';
  import Huecos from '../ex/Huecos.svelte';
  import Ordenar from '../ex/Ordenar.svelte';
  import Elegir from '../ex/Elegir.svelte';
  import TheoryModal from './TheoryModal.svelte';
  import ErrorHablado from '../ex/ErrorHablado.svelte';
  import { errorExercise } from '../lib/errors.js';
  import { wordMatch } from '../lib/audio.js';

  let { settings, user } = $props();
  const player = new Player();
  let words = new Map();
  let rows = new Map();     // palabra -> fila de reviews
  let learned = $state.raw([]);
  let errors = [];          // ids de errores
  let grammar = [];         // ids de temas de gramática
  let topics = new Map();   // tema -> {teoria, ejercicios, ...}, se piden al empezar la sesión
  let theory = $state.raw(null);   // pantalla de teoría abierta
  let day = null;           // fila de review_days de hoy

  let phase = $state('loading');   // loading | empty | intro | run | end
  let left = $state({ due: [], fresh: [] });
  let queue = $state([]);          // [{id, again}]
  let i = $state(0);
  let shown = $state(false);
  let input = $state('');
  let res = $state(null);
  let stats = $state({ done: 0, correct: 0 });
  let missed = $state([]);
  let error = $state('');
  let saving = Promise.resolve();
  let cancel = () => {};
  onDestroy(() => { cancel(); player.stop(); });

  const item = $derived(queue[i]);
  const w = $derived(item && words.get(item.id));
  const mode = $derived(item?.mode);
  const ex = $derived(mode === 'corregir' ? errorExercise(w) : null);
  const kinds = $derived(countKinds([...left.due, ...left.fresh]));
  const speed = $derived(settings.speech_speed);

  onMount(async () => {
    try {
      const [subs, lex, prog, revs, days, errs] = await Promise.all([api.curso(), api.lexico(), allProgress(), allReviews(), allDays(), allErrors()]);
      const grs = grammarTopics(subs), byLesson = new Map(prog.map((r) => [r.lesson, r]));
      words = new Map([...lex, ...errs, ...grs].map((x) => [x.id, x]));
      grammar = learnedGrammar(grs, byLesson);
      errors = errs.map((x) => x.id);
      rows = new Map(revs.map((r) => [r.word, r]));
      learned = learnedWords(subs, byLesson);
      day = days.find((d) => d.day === localDay()) ?? { day: localDay(), done: 0, correct: 0, fresh: 0 };
      refresh();
      phase = left.due.length + left.fresh.length ? 'intro' : 'empty';
    } catch (e) {
      error = 'No se pudo cargar el repaso: ' + e.message;
    }
  });

  function refresh() {
    left = dueToday([...rows.values()], learned, words, day.fresh, new Date(), errors, grammar);
  }

  async function start() {
    await player.unlock().catch(() => {});
    error = '';
    const ids = session(left);
    const need = ids.filter((id) => isGrammar(id) && !topics.has(id));
    try {
      if (need.length) for (const t of await api.gramatica(need.map((id) => id.slice(3)))) topics.set('gr:' + t.id, t);
    } catch (e) {
      error = 'No se pudo cargar la gramática: ' + e.message + '. Sigues con lo demás.';
    }
    queue = ids.filter((id) => !isGrammar(id) || topics.has(id)).map((id) => (isGrammar(id)
      ? { id, again: false, mode: 'gramatica', ex: topicExercise(topics.get(id), rows.get(id)?.state?.n) }
      : { id, again: false, mode: modeFor(rows.get(id)?.state, words.get(id)) }));
    if (!queue.length) return;
    i = 0; stats = { done: 0, correct: 0 }; missed = [];
    phase = 'run';
    show();
  }

  function show() {
    shown = false; input = ''; res = null;
    if (queue[i].mode === 'ver') say();
  }

  function say() {
    player.stop();
    player.enqueue(api.tts(spoken(words.get(queue[i].id)), speed)).catch(() => {});
  }

  function check() {
    res = checkWord(w, input);
    say();
    if (res.ok && res.exact) cancel = autoNext(() => answer(true));
  }

  function answer(ok) {
    cancel();
    const { id, again } = item;
    if (!again) {
      const old = rows.get(id);
      const gr = isGrammar(id);
      const next = grade(old?.state, ok, new Date(), !gr);
      if (gr) next.state.n = (old?.state?.n ?? 0) + 1;
      rows.set(id, { ...old, word: id, ...next });
      day = { ...day, done: day.done + 1, correct: day.correct + (ok ? 1 : 0), fresh: day.fresh + (old || gr || id.startsWith('err:') ? 0 : 1) };
      stats = { done: stats.done + 1, correct: stats.correct + (ok ? 1 : 0) };
      if (!ok) { missed.push(words.get(id)); queue.push({ ...item, again: true, mode: item.mode === 'decir' ? 'corregir' : item.mode }); }
      store(id, next, { ...day });
    }
    advance();
  }

  function advance() {
    if (i + 1 < queue.length) { i++; show(); } else finish();
  }

  // «No era un error»: no vuelve a salir (se puede recuperar en Mis errores) ni cuenta en la sesión.
  function discard() {
    player.stop();
    const { id } = item;
    const old = rows.get(id);
    const next = { state: { ...(old?.state ?? {}), off: true }, due: old?.due || new Date().toISOString() };
    rows.set(id, { ...old, word: id, ...next });
    store(id, next, null);
    advance();
  }

  // Se guarda en orden y sin parar el repaso; si falla, se avisa (la palabra volverá a salir).
  function store(id, next, today) {
    saving = saving.then(async () => {
      try {
        const r = await saveReview(user, id, next, rows.get(id).id);
        rows.set(id, { ...rows.get(id), id: r.id, created: r.created });
        if (!today) return;
        const d = await saveDay(user, today.day, today, day.id);
        day = { ...day, id: d.id };
      } catch (e) {
        error = 'No se pudo guardar alguna respuesta: ' + e.message;
      }
    });
  }

  async function finish() {
    phase = 'saving';
    await saving;
    refresh();
    phase = 'end';
  }
</script>

<div class="top">
  <a href="#/">← Inicio</a>
  {#if phase === 'run'}<span class="small mut">{i + 1} / {queue.length}</span>{/if}
</div>
<h1>Repaso de hoy</h1>
{#if error}<p class="err">{error}</p>{/if}

{#if phase === 'loading' && !error || phase === 'saving'}
  <p class="mut">{phase === 'saving' ? 'Guardando…' : 'Cargando…'}</p>
{:else if phase === 'empty'}
  <div class="card center">
    {#if learned.length}
      <p class="q">✅ Hoy no te toca repasar nada más</p>
      <p class="mut small">Vuelve mañana, o sigue con una lección para añadir cosas nuevas.</p>
    {:else}
      <p class="q">Todavía no hay nada que repasar</p>
      <p class="mut small">Aquí aparecerán las palabras y la gramática de las lecciones que termines, y tus errores al hablar.</p>
    {/if}
    <button class="primary next" onclick={() => (location.hash = '#/curso')}>Ir al curso</button>
  </div>
{:else if phase === 'intro'}
  <div class="card center">
    <p class="q"><b>{Math.min(left.due.length + left.fresh.length, 20)}</b> para esta sesión</p>
    <p class="mut small">Hoy: {left.due.length} por repasar y {left.fresh.length} por estrenar.</p>
    <p class="small">{kinds.palabras} de vocabulario · {kinds.gramatica} de gramática · {kinds.errores} de tus errores</p>
    <p class="mut small">Las palabras recientes solo tienes que reconocerlas; las que ya te suenan, escribirlas. La gramática sale con un ejercicio distinto cada vez, si el tema tiene varios. Tus errores, corregirlos y luego decirlos bien.</p>
    <button class="primary next" onclick={start}>Empezar</button>
  </div>
{:else if phase === 'run'}
  <div class="progress"><div style="width: {(100 * i) / queue.length}%"></div></div>
  {#key i}
    {#if w.corrected}
      <p class="mut small">{mode === 'decir' ? 'Dilo bien en voz alta' : 'Corrige tu frase'}{#if item.again}{' · '}<b>otra vez</b>{/if}</p>
      <div class="card said">
        {#if w.question}<span class="mut small">Te preguntaron: {w.question}</span><br />{/if}
        <span class="mut small">Dijiste:</span>
        <p class="q">{#each wordMatch(w.original, w.corrected).words as x}<span class:bad={!x.ok}>{x.w}</span>{' '}{/each}</p>
      </div>
      {#if mode === 'decir'}
        <ErrorHablado e={w} ondone={answer} onwrite={() => (queue[i].mode = 'corregir')} {player} {speed} />
      {:else if ex.tipo === 'huecos'}
        <Huecos {ex} ondone={answer} {player} {speed} />
      {:else}
        <Ordenar {ex} ondone={answer} {player} {speed} />
      {/if}
      {#if !item.again}<button class="tlink dunno" onclick={discard}>No era un error: no lo repases</button>{/if}
    {:else if mode === 'gramatica'}
      <p class="mut small">Gramática: <b>{w.titulo}</b>{#if item.again}{' · '}<b>otra vez</b>{/if}</p>
      {@const Ex = { huecos: Huecos, ordenar: Ordenar, elegir: Elegir }[item.ex.tipo]}
      <Ex ex={item.ex} ondone={answer} {player} {speed} ontheory={() => (theory = topics.get(item.id).teoria)} />
    {:else}
    <div class="ex">
      <p class="mut small">{mode === 'ver' ? '¿Sabes qué significa?' : 'Escríbelo en alemán'}{#if item.again}{' · '}<b>otra vez</b>{/if}</p>
      <div class="card center face">
        {#if mode === 'ver'}
          <div class="q"><b>{label(w)}</b></div>
          <Say text={spoken(w)} {player} {speed} label="🔊 Escuchar" />
          {#if shown}<p class="q es">{w.es}</p>{/if}
        {:else}
          <div class="q">{w.es}</div>
          {#if w.art}<p class="mut small">Con artículo (der / die / das).</p>{/if}
          <!-- svelte-ignore a11y_autofocus -->
          <input class="gapin" class:good={res?.ok} class:bad={res && !res.ok} bind:value={input} disabled={!!res} autofocus
            aria-label="Tu respuesta en alemán" autocapitalize="off" autocomplete="off" spellcheck="false"
            onkeydown={(e) => e.key === 'Enter' && !res && input.trim() && check()} />
        {/if}
      </div>
      {#if mode === 'ver'}
        {#if !shown}
          <button class="primary next" onclick={() => (shown = true)}>Ver traducción</button>
        {:else}
          <div class="row two">
            <button class="next" onclick={() => answer(false)}>No la sabía</button>
            <button class="primary next" onclick={() => answer(true)}>La sabía</button>
          </div>
        {/if}
      {:else if !res}
        <Umlaut />
        <button class="primary next" onclick={check} disabled={!input.trim()}>Comprobar</button>
        <button class="tlink dunno" onclick={() => { res = { ok: false, note: 'No pasa nada.' }; say(); }}>No me acuerdo</button>
      {:else}
        <div class="fb pop-in" class:ok={res.ok} class:ko={!res.ok}>
          {#if res.ok}<b class="good">¡Bien!</b>{#if !res.exact} Se escribe <b>{res.expected}</b>.{/if}
          {:else}<b class="bad">{res.note ?? 'No.'}</b> Es <b>{label(w)}</b>.{/if}
        </div>
        {#if !(res.ok && res.exact)}
          <button class="primary next" onclick={() => answer(res.ok)}>Continuar</button>
          {#if !res.ok && input.trim() && !item.again}
            <button class="tlink dunno" onclick={() => answer(true)}>Era una errata: la sabía</button>
          {/if}
        {/if}
      {/if}
    </div>
    {/if}
  {/key}
{:else if phase === 'end'}
  <div class="card center pop-in">
    <p class="q">🎉 ¡Repaso terminado!</p>
    <p><b>{stats.correct} de {stats.done}</b> a la primera</p>
    {#if missed.length}
      <p class="mut small">Mañana vuelven:</p>
      <ul class="missed">{#each missed as m}<li><b>{m.corrected ?? (m.gr ? m.titulo : label(m))}</b> <span class="mut">{m.es ?? ''}</span></li>{/each}</ul>
    {/if}
    {#if left.due.length + left.fresh.length}
      <p class="mut small">Aún te quedan {left.due.length + left.fresh.length} para hoy.</p>
      <button class="next" onclick={start}>Otra sesión</button>
    {/if}
    <button class="primary next" onclick={() => (location.hash = '#/')}>Volver a Inicio</button>
  </div>
{/if}

{#if theory}
  <TheoryModal screens={[theory]} focus={theory.id} {player} {speed} onclose={() => (theory = null)} />
{/if}

<style>
  .center { text-align: center; display: grid; gap: 10px; justify-items: center; padding: 24px 16px; margin-top: 14px; }
  .center p { margin: 0; }
  .face { min-height: 150px; align-content: center; margin: 8px 0 14px; }
  .face input { width: 85%; text-align: center; }
  .face .q { overflow-wrap: anywhere; }
  .said { padding: 12px 16px; margin: 8px 0 14px; } .said p { margin: 2px 0 0; overflow-wrap: anywhere; }
  .said .bad { text-decoration: underline wavy; }
  .es { color: var(--ok); }
  .two { flex-wrap: nowrap; }
  .dunno { display: block; margin: 12px auto 0; }
  .missed { list-style: none; padding: 0; margin: 0; display: grid; gap: 4px; }
  .progress { margin: 10px 0 14px; }
</style>
