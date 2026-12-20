<script>
  import { onMount } from 'svelte';
  import * as api from '../lib/api.js';
  import { allProgress } from '../lib/progress.js';

  let subs = $state([]);
  let progress = $state(new Map());
  let error = $state('');

  onMount(async () => {
    try {
      const [c, p] = await Promise.all([api.curso(), allProgress().catch(() => [])]);
      subs = c;
      progress = new Map(p.map((r) => [r.lesson, r]));
    } catch (e) {
      error = 'No se pudo cargar el curso: ' + e.message;
    }
  });

  // La siguiente lección sin completar, para el botón «Continuar»
  // primero una lección a medias; si no hay, la primera sin completar
  const flat = $derived(subs.flatMap((s) => s.unidades.flatMap((u) => u.lecciones)));
  const next = $derived(flat.find((l) => progress.get(l.id)?.state) ?? flat.find((l) => !progress.get(l.id)?.completed));
</script>

<div class="top"><a href="#/">← Inicio</a></div>
<h1>Curso</h1>
{#if error}<p class="err">{error}</p>{/if}
{#if next}
  <button class="primary next" style="margin-top: 12px" onclick={() => (location.hash = '#/leccion/' + next.id)}>Continuar: {next.titulo}</button>
{/if}

{#each subs as s}
  <h2>{s.subnivel} · {s.titulo}</h2>
  <p class="mut small">{s.puede_hacer}</p>
  {#each s.unidades as u, ui}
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
{/each}

<style>
  .unit { margin-bottom: 10px; display: grid; gap: 6px; }
  .lesson { display: flex; justify-content: space-between; gap: 8px; color: inherit; text-decoration: none;
    padding: 8px 10px; border: 1px solid var(--line); border-radius: 10px; }
  .lesson:hover { border-color: var(--acc); }
</style>
