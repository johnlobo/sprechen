<script>
  import { onMount } from 'svelte';
  import * as api from '../lib/api.js';
  import { allProgress } from '../lib/progress.js';
  import { attempts, summary } from '../lib/tests.js';
  import { LEVELS, placedIndex } from '../lib/exam.js';
  import { courseState } from '../lib/course.js';
  import Icon from '../ui/Icon.svelte';

  let { user } = $props();
  let subs = $state([]);
  let progress = $state(new Map());
  let tests = $state(new Map());   // id del test -> {passed, best}
  let placed = $state(-1);         // índice en LEVELS desbloqueado por el test de nivel
  let loaded = $state(false);
  let skipped = $state(localStorage.getItem('sprechen.nivel.skip') === '1');
  let error = $state('');

  onMount(async () => {
    try {
      const [c, p, a] = await Promise.all([api.curso(), allProgress().catch(() => []), attempts(user).catch(() => [])]);
      subs = c;
      progress = new Map(p.map((r) => [r.lesson, r]));
      tests = summary(a);
      placed = placedIndex(a);
      loaded = true;
    } catch (e) {
      error = 'No se pudo cargar el curso: ' + e.message;
    }
  });

  const cs = $derived(courseState(subs, progress, tests, placed));
  const locked = (i) => cs.locked(i);
  // Primera vez: sin lecciones empezadas ni test de nivel
  const firstTime = $derived(loaded && !skipped && progress.size === 0 && placed < 0);
  const skip = () => { localStorage.setItem('sprechen.nivel.skip', '1'); skipped = true; };
  const next = $derived(cs.next);
  const pct = (st) => (st.total ? Math.round((100 * st.done) / st.total) : 0);
</script>

<header class="pagehead head">
  <div>
    <h1>Curso</h1>
    <p class="mut">Del A1 al B1, paso a paso: vocabulario, gramática, lectura y conversación.</p>
  </div>
  {#if !firstTime && loaded}
    <a class="pill acc lvl" href="#/nivelacion"><Icon name="pin" size={15} /> {placed >= 0 ? `Test de nivel: ${LEVELS[placed].toUpperCase()}` : 'Test de nivel'}</a>
  {/if}
</header>
{#if error}<p class="err">{error}</p>{/if}
{#if firstTime}
  <div class="card pop-in first">
    <span class="icon-tile"><Icon name="target" /></span>
    <div>
      <b>¿Ya sabes algo de alemán?</b>
      <p class="small mut">Haz el test de nivel (unos 10 minutos) y empieza directamente en tu subnivel.</p>
      <div class="row">
        <button onclick={skip}>Empezar desde cero</button>
        <button class="primary" onclick={() => (location.hash = '#/nivelacion')}>Hacer el test</button>
      </div>
    </div>
  </div>
{/if}
{#if next && !firstTime}
  <a class="card cont" href={'#/leccion/' + next.id}>
    <span class="icon-tile"><Icon name="play" /></span>
    <span class="grow"><span class="mut small">{progress.get(next.id)?.state ? 'Continuar' : 'Siguiente'} · {next.sub.subnivel} · Unidad {next.unidadNum}</span><b>{next.titulo}</b></span>
    <Icon name="arrow" />
  </a>
{/if}

{#each subs as s, si}
  {@const st = cs.subStats(s)}
  <section class="sub" class:locked={locked(si)}>
    <div class="subhead">
      <div class="badge">{s.subnivel}</div>
      <div class="grow">
        <h2>{s.titulo}</h2>
        <p class="mut small">{s.puede_hacer}</p>
      </div>
      {#if !locked(si)}
        <div class="subprog">
          <span class="small"><b>{st.done}</b>/{st.total}</span>
          <div class="progress"><div style="width: {pct(st)}%"></div></div>
        </div>
      {/if}
    </div>
    {#if locked(si)}
      <div class="card lockmsg small"><Icon name="lock" size={18} /> Aprueba el {subs[si - 1].test.titulo} para desbloquear este subnivel.</div>
    {:else}
      <div class="units">
        {#each s.unidades as u, ui}
          {@const ust = cs.stats(u.lecciones)}
          <div class="card unit" class:done={ust.total && ust.done === ust.total}>
            <div class="uhead">
              <span class="num">{ui + 1}</span>
              <div class="grow"><h3>{u.titulo}</h3><span class="mut small">{u.tema}</span></div>
              {#if ust.total}<span class="pill {ust.done === ust.total ? 'ok' : ''}">{ust.done}/{ust.total}</span>{/if}
            </div>
            {#if !u.lecciones.length}
              <div class="mut small soon">Próximamente</div>
            {:else}
              {#each u.lecciones as l, li}
                {@const p = progress.get(l.id)}
                <a class="lesson" class:cur={next?.id === l.id} href={'#/leccion/' + l.id}>
                  <span class="st {p?.completed ? 'ok' : p?.state ? 'half' : ''}">{p?.completed ? '✓' : p?.state ? '…' : li + 1}</span>
                  <span class="grow">{l.titulo}{#if l.repaso} <span class="mut small">· repaso</span>{/if}</span>
                  {#if p?.state}<span class="mut small">a medias</span>{:else if p?.completed}<span class="mut small">{p.score} %</span>{/if}
                </a>
              {/each}
            {/if}
          </div>
        {/each}
      </div>
      {#if s.test}
        {@const t = tests.get(s.test.id)}
        <a class="card test" href={'#/test/' + s.test.id}>
          <span class="icon-tile"><Icon name="test" /></span>
          <span class="grow"><b>{s.test.titulo}</b><span class="mut small">Oír, leer, escribir y hablar · {s.id === LEVELS.at(-1) ? 'el último del curso' : 'aprobarlo desbloquea el siguiente subnivel'}</span></span>
          {#if t}<span class="pill {t.passed ? 'ok' : ''}">{t.passed ? `✓ ${t.best} %` : `mejor: ${t.best} %`}</span>{/if}
        </a>
      {/if}
    {/if}
  </section>
{/each}

<style>
  .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
  .lvl { text-decoration: none; padding: 7px 14px; font-size: 13.5px; }
  .first { display: flex; gap: 14px; align-items: flex-start; margin-bottom: 16px; }
  .first p { margin: 4px 0 12px; }
  .cont { display: flex; align-items: center; gap: 14px; margin-bottom: 8px; border-color: var(--acc);
    background: linear-gradient(135deg, var(--acc-soft), var(--card) 75%); }
  .grow { flex: 1; min-width: 0; display: grid; }
  .sub { margin-top: 30px; }
  .subhead { display: flex; align-items: center; gap: 14px; margin-bottom: 14px; flex-wrap: wrap; }
  .subhead h2 { margin: 0; }
  .subhead p { margin: 2px 0 0; }
  .badge { flex: none; display: grid; place-items: center; width: 58px; height: 58px; border-radius: 16px;
    background: var(--acc); color: var(--accfg); font-weight: 800; font-size: 17px; }
  .locked .badge { background: var(--card2); color: var(--mut); }
  .subprog { width: 160px; display: grid; gap: 4px; justify-items: end; }
  .subprog .progress { width: 100%; }
  @media (max-width: 640px) { .subprog { width: 100%; } .subhead { align-items: flex-start; } }
  .lockmsg { display: flex; align-items: center; gap: 10px; box-shadow: none; background: var(--card2); }
  .units { display: grid; gap: 14px; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); }
  @media (max-width: 400px) { .units { grid-template-columns: 1fr; } }
  .unit { display: grid; gap: 6px; align-content: start; padding: 16px; }
  .unit.done { border-color: color-mix(in srgb, var(--ok) 45%, var(--line)); }
  .uhead { display: flex; align-items: flex-start; gap: 10px; margin-bottom: 4px; }
  .num { flex: none; display: grid; place-items: center; width: 30px; height: 30px; border-radius: 9px;
    background: var(--card2); font-weight: 700; font-size: 14px; }
  .soon { padding: 6px 0; }
  .lesson { display: flex; align-items: center; gap: 10px; color: inherit; text-decoration: none;
    padding: 8px 10px; border-radius: 10px; font-size: 15px; }
  .lesson:hover { background: var(--card2); }
  .lesson.cur { background: var(--acc-soft); }
  .st { flex: none; display: grid; place-items: center; width: 24px; height: 24px; border-radius: 50%;
    border: 1.5px solid var(--line); font-size: 12px; font-weight: 700; color: var(--mut); }
  .st.ok { background: var(--ok); border-color: var(--ok); color: #fff; }
  .st.half { border-color: var(--acc); color: var(--fg); }
  .test { display: flex; align-items: center; gap: 14px; margin-top: 14px; border-style: dashed; }
</style>
