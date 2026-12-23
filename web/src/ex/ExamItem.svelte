<script>
  // Un item del test (oír, leer, elegir, huecos, redacción). Sin corrección a la vista: se elige,
  // se puede cambiar de opinión y al pulsar «Siguiente» se devuelven los puntos {earned, total}.
  import * as api from '../lib/api.js';
  import { parseGaps } from '../lib/check.js';
  import { scoreAuto } from '../lib/exam.js';
  import { optionOrder } from '../lib/plan.js';
  import Umlaut from './Umlaut.svelte';
  // skippable: «No lo sé» (0 puntos), para que el test de nivel no dependa de acertar al azar
  let { item, testId, player, speed, ondone, skippable = false } = $props();

  // Cada item se monta de nuevo ({#key}), así que basta con el valor inicial.
  // svelte-ignore state_referenced_locally
  const it = item;
  const qs = it.tipo === 'elegir' ? [{ tipo: 'elegir', enunciado: it.pregunta, opciones: it.opciones }] : (it.preguntas ?? []);
  const orders = qs.map((q) => optionOrder(q));
  const parts = it.tipo === 'huecos' ? parseGaps(it.texto) : [];
  const nGaps = parts.filter((p) => 'gap' in p).length;
  let answers = $state(it.tipo === 'huecos' ? Array(nGaps).fill('') : qs.map(() => null));
  let plays = $state(0);
  let text = $state('');
  let busy = $state(false);
  let error = $state('');
  const MAX_PLAYS = 2;
  const words = $derived(text.trim() ? text.trim().split(/\s+/).length : 0);
  const ready = $derived(it.tipo === 'redaccion' ? words > 0 : it.tipo === 'huecos' ? true : answers.every((a) => a !== null));

  async function play() {
    if (plays >= MAX_PLAYS) return;
    plays++;
    await player.unlock();
    player.stop();
    for (const l of it.audio.trim().split('\n')) player.enqueue(api.tts(l.replace(/^[^:]{1,20}: /, ''), speed)).catch(() => {});
  }

  async function next() {
    if (it.tipo !== 'redaccion') return ondone(scoreAuto(it, answers));
    busy = true; error = '';
    try {
      const r = await api.evaluar({ test: testId, item: it.id, texto: text });
      ondone({ earned: r.earned, total: r.total, feedback: r });
    } catch (e) {
      error = 'No se pudo evaluar el texto: ' + e.message + '. Vuelve a intentarlo.';
    }
    busy = false;
  }
</script>

<div class="ex">
  {#if it.tipo === 'escuchar'}
    <p class="mut small">Escucha y responde. Puedes oírlo {MAX_PLAYS} veces.</p>
    <button class="primary next" onclick={play} disabled={plays >= MAX_PLAYS}>
      🔊 {plays === 0 ? 'Escuchar' : plays < MAX_PLAYS ? 'Escuchar otra vez' : 'Ya lo has escuchado dos veces'}</button>
  {:else if it.tipo === 'texto'}
    <p class="mut small">Lee el texto y responde.</p>
    <div class="card"><b>{it.titulo}</b>{#each it.texto.trim().split('\n') as l}<p style="margin: 6px 0">{l}</p>{/each}</div>
  {:else if it.tipo === 'huecos'}
    <p class="mut small">Completa los huecos.</p>
    <p class="q">
      {#each parts as p}{#if 'gap' in p}<input class="gapin" bind:value={answers[p.gap]} autocapitalize="off" autocomplete="off"
        spellcheck="false" />{#if p.hint}<span class="hint">({p.hint})</span>{/if}{:else}{p.text}{/if}{/each}
    </p>
    <Umlaut />
  {:else if it.tipo === 'redaccion'}
    <p class="mut small">Escribe en alemán.</p>
    <div class="card"><p style="margin: 0">{it.consigna}</p>
      <ul class="small mut">{#each it.puntos as p}<li>{p.texto}</li>{/each}</ul></div>
    <textarea rows="6" bind:value={text} autocapitalize="sentences" spellcheck="false"></textarea>
    <p class="mut small" style="margin: 2px 0">{words} palabras</p>
    <Umlaut />
  {/if}

  {#if it.tipo !== 'huecos' && it.tipo !== 'redaccion'}
    {#each qs as q, qi}
      <div>
        <p style="margin: 10px 0 6px">{qs.length > 1 ? `${qi + 1}. ` : ''}{q.enunciado}</p>
        <div class="opts" style="grid-template-columns: repeat(auto-fit, minmax(110px, 1fr))">
          {#each orders[qi] as v}
            <button class:sel={answers[qi] === v} onclick={() => (answers[qi] = v)}>
              {q.tipo === 'vf' ? (v ? 'Verdadero' : 'Falso') : q.opciones[v]}</button>
          {/each}
        </div>
      </div>
    {/each}
  {/if}

  {#if error}<p class="err">{error}</p>{/if}
  <button class="primary next" style="margin-top: 14px" onclick={next} disabled={!ready || busy}>
    {busy ? 'Evaluando…' : it.tipo === 'redaccion' ? 'Enviar' : 'Siguiente'}</button>
  {#if skippable}<button class="tlink dunno" onclick={() => ondone(scoreAuto(it, []))}>No lo sé</button>{/if}
</div>

<style>
  .dunno { display: block; margin: 12px auto 0; }
  .sel { border-color: var(--acc); background: var(--card2); }
  textarea { width: 100%; box-sizing: border-box; font: inherit; color: var(--fg); background: var(--bg);
    border: 1px solid var(--line); border-radius: 10px; padding: 10px; margin-top: 10px; }
</style>
