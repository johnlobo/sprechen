<script>
  // Repaso diario de palabras. Las recientes se reconocen (alemán -> ¿la sabías?); las que ya suenan se
  // escriben (español -> alemán). Cada respuesta se guarda al momento; las falladas salen otra vez al
  // final de la sesión, solo para practicar (no vuelven a contar).
  import { onMount, onDestroy } from 'svelte';
  import * as api from '../lib/api.js';
  import { Player } from '../lib/player.js';
  import { allProgress } from '../lib/progress.js';
  import { allReviews, allDays, saveReview, saveDay } from '../lib/reviews.js';
  import { grade, modeFor, checkWord, learnedWords, dueToday, session, localDay, spoken } from '../lib/srs.js';
  import { label } from '../lib/lexicon.js';
  import { autoNext } from '../ex/auto.js';
  import Umlaut from '../ex/Umlaut.svelte';
  import Say from '../ex/Say.svelte';

  let { settings, user } = $props();
  const player = new Player();
  let words = new Map();
  let rows = new Map();     // palabra -> fila de reviews
  let learned = [];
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
  const speed = $derived(settings.speech_speed);

  onMount(async () => {
    try {
      const [subs, lex, prog, revs, days] = await Promise.all([api.curso(), api.lexico(), allProgress(), allReviews(), allDays()]);
      words = new Map(lex.map((x) => [x.id, x]));
      rows = new Map(revs.map((r) => [r.word, r]));
      learned = learnedWords(subs, new Map(prog.map((r) => [r.lesson, r])));
      day = days.find((d) => d.day === localDay()) ?? { day: localDay(), done: 0, correct: 0, fresh: 0 };
      refresh();
      phase = left.due.length + left.fresh.length ? 'intro' : 'empty';
    } catch (e) {
      error = 'No se pudo cargar el repaso: ' + e.message;
    }
  });

  function refresh() {
    left = dueToday([...rows.values()], learned, words, day.fresh);
  }

  async function start() {
    await player.unlock().catch(() => {});
    queue = session(left).map((id) => ({ id, again: false, mode: modeFor(rows.get(id)?.state, words.get(id)) }));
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
      const next = grade(old?.state, ok);
      rows.set(id, { ...old, word: id, ...next });
      day = { ...day, done: day.done + 1, correct: day.correct + (ok ? 1 : 0), fresh: day.fresh + (old ? 0 : 1) };
      stats = { done: stats.done + 1, correct: stats.correct + (ok ? 1 : 0) };
      if (!ok) { missed.push(words.get(id)); queue.push({ ...item, again: true }); }
      store(id, next, { ...day });
    }
    if (i + 1 < queue.length) { i++; show(); } else finish();
  }

  // Se guarda en orden y sin parar el repaso; si falla, se avisa (la palabra volverá a salir).
  function store(id, next, today) {
    saving = saving.then(async () => {
      try {
        const r = await saveReview(user, id, next, rows.get(id).id);
        rows.set(id, { ...rows.get(id), id: r.id });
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
<h1>Repaso de palabras</h1>
{#if error}<p class="err">{error}</p>{/if}

{#if phase === 'loading' && !error || phase === 'saving'}
  <p class="mut">{phase === 'saving' ? 'Guardando…' : 'Cargando…'}</p>
{:else if phase === 'empty'}
  <div class="card center">
    {#if learned.length}
      <p class="q">✅ Hoy no te toca repasar nada más</p>
      <p class="mut small">Vuelve mañana, o sigue con una lección para añadir palabras nuevas.</p>
    {:else}
      <p class="q">Todavía no hay palabras que repasar</p>
      <p class="mut small">Aquí aparecerán las palabras de las lecciones que termines.</p>
    {/if}
    <button class="primary next" onclick={() => (location.hash = '#/curso')}>Ir al curso</button>
  </div>
{:else if phase === 'intro'}
  <div class="card center">
    <p class="q"><b>{Math.min(left.due.length + left.fresh.length, 20)}</b> palabras para esta sesión</p>
    <p class="mut small">Hoy: {left.due.length} por repasar y {left.fresh.length} nuevas.</p>
    <p class="mut small">Las recientes solo tienes que reconocerlas; las que ya te suenan, escribirlas en alemán.</p>
    <button class="primary next" onclick={start}>Empezar</button>
  </div>
{:else if phase === 'run'}
  <div class="progress"><div style="width: {(100 * i) / queue.length}%"></div></div>
  {#key i}
    <div class="ex">
      <p class="mut small">{mode === 'ver' ? '¿Sabes qué significa?' : 'Escríbelo en alemán'}{#if item.again} · <b>otra vez</b>{/if}</p>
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
  {/key}
{:else if phase === 'end'}
  <div class="card center pop-in">
    <p class="q">🎉 ¡Repaso terminado!</p>
    <p><b>{stats.correct} de {stats.done}</b> a la primera</p>
    {#if missed.length}
      <p class="mut small">Mañana vuelven:</p>
      <ul class="missed">{#each missed as m}<li><b>{label(m)}</b> <span class="mut">{m.es}</span></li>{/each}</ul>
    {/if}
    {#if left.due.length + left.fresh.length}
      <p class="mut small">Aún te quedan {left.due.length + left.fresh.length} para hoy.</p>
      <button class="next" onclick={start}>Otra sesión</button>
    {/if}
    <button class="primary next" onclick={() => (location.hash = '#/')}>Volver a Inicio</button>
  </div>
{/if}

<style>
  .center { text-align: center; display: grid; gap: 10px; justify-items: center; padding: 24px 16px; margin-top: 14px; }
  .center p { margin: 0; }
  .face { min-height: 150px; align-content: center; margin: 8px 0 14px; }
  .face input { width: 85%; text-align: center; }
  .face .q { overflow-wrap: anywhere; }
  .es { color: var(--ok); }
  .two { flex-wrap: nowrap; }
  .dunno { display: block; margin: 12px auto 0; }
  .missed { list-style: none; padding: 0; margin: 0; display: grid; gap: 4px; }
  .progress { margin: 10px 0 14px; }
</style>
