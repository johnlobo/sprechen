<script>
  import { onMount } from 'svelte';
  import * as api from '../lib/api.js';
  import { allProgress } from '../lib/progress.js';
  import { attempts, summary } from '../lib/tests.js';
  import { LEVELS, placedIndex } from '../lib/exam.js';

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

  // La siguiente lección sin completar, para el botón «Continuar»
  // primero una lección a medias; si no hay, la primera sin completar
  // Un subnivel está bloqueado si el anterior tiene test y no está aprobado.
  const locked = (i) => i > 0 && LEVELS.indexOf(subs[i].id) > placed && !!subs[i - 1].test && !tests.get(subs[i - 1].test.id)?.passed;
  // Primera vez: sin lecciones empezadas ni test de nivel
  const firstTime = $derived(loaded && !skipped && progress.size === 0 && placed < 0);
  const skip = () => { localStorage.setItem('sprechen.nivel.skip', '1'); skipped = true; };
  const flat = $derived(subs.flatMap((s, i) => (locked(i) ? [] : s.unidades.flatMap((u) => u.lecciones))));
  const next = $derived(flat.find((l) => progress.get(l.id)?.state) ?? flat.find((l) => !progress.get(l.id)?.completed));
</script>

<div class="top"><a href="#/">← Inicio</a></div>
<h1>Curso</h1>
{#if error}<p class="err">{error}</p>{/if}
{#if firstTime}
  <div class="card pop-in" style="margin-top: 12px">
    <b>¿Ya sabes algo de alemán?</b>
    <p class="small">Haz el test de nivel (unos 10 minutos) y empieza directamente en tu subnivel.</p>
    <div class="row" style="flex-wrap: nowrap">
      <button class="next" onclick={skip}>Empezar desde cero</button>
      <button class="primary next" onclick={() => (location.hash = '#/nivelacion')}>Hacer el test</button>
    </div>
  </div>
{:else}
  <p class="small" style="margin: 6px 0 0"><a href="#/nivelacion">📍 Test de nivel</a>{#if placed >= 0} <span class="mut">· tu nivel: {LEVELS[placed].toUpperCase()}</span>{/if}</p>
{/if}
{#if next && !firstTime}
  <button class="primary next" style="margin-top: 12px" onclick={() => (location.hash = '#/leccion/' + next.id)}>Continuar: {next.titulo}</button>
{/if}

{#each subs as s, si}
  <h2>{locked(si) ? '🔒 ' : ''}{s.subnivel} · {s.titulo}</h2>
  <p class="mut small">{s.puede_hacer}</p>
  {#if locked(si)}<p class="small">Aprueba el {subs[si - 1].test.titulo} para desbloquear este subnivel.</p>{/if}
  {#each locked(si) ? [] : s.unidades as u, ui}
    <div class="card unit">
      <b>{ui + 1}. {u.titulo}</b> <span class="mut small">{u.tema}</span>
      {#if !u.lecciones.length}
        <div class="mut small">Próximamente</div>
      {:else}
        {#each u.lecciones as l, li}
          {@const p = progress.get(l.id)}
          <a class="lesson" href={'#/leccion/' + l.id}>
            <span>{p?.completed ? '✅' : p?.state ? '⏸' : '⬜'} {li + 1}. {l.titulo}{#if l.repaso} <span class="mut small">(repaso)</span>{/if}</span>
            {#if p?.state}<span class="mut small">a medias</span>{:else if p?.completed}<span class="mut small">{p.score} %</span>{/if}
          </a>
        {/each}
      {/if}
    </div>
  {/each}
  {#if s.test && !locked(si)}
    {@const t = tests.get(s.test.id)}
    <a class="card test" href={'#/test/' + s.test.id}>
      <span>📝 <b>{s.test.titulo}</b><br /><span class="mut small">Oír, leer, escribir y hablar · aprobarlo desbloquea el siguiente subnivel</span></span>
      <span class="small">{t?.passed ? `✅ ${t.best} %` : t ? `mejor: ${t.best} %` : ''}</span>
    </a>
  {/if}
{/each}

<style>
  .unit { margin-bottom: 10px; display: grid; gap: 6px; }
  .lesson { display: flex; justify-content: space-between; gap: 8px; color: inherit; text-decoration: none;
    padding: 8px 10px; border: 1px solid var(--line); border-radius: 10px; }
  .lesson:hover { border-color: var(--acc); }
  .test { display: flex; justify-content: space-between; align-items: center; gap: 8px; color: inherit;
    text-decoration: none; margin-bottom: 18px; border-color: var(--acc); }
</style>
