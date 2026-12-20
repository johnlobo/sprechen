<script>
  // Tarjetas del vocabulario de la lección. de-es: ves el alemán y te autoevalúas.
  // es-de: ves el español y escribes el alemán (los sustantivos, con artículo).
  import { matches } from '../lib/check.js';
  import { label } from '../lib/lexicon.js';
  import * as api from '../lib/api.js';
  import { onDestroy } from 'svelte';
  import { autoNext } from './auto.js';
  import Umlaut from './Umlaut.svelte';
  let { words, modo, speed, player, ondone } = $props();
  let cancel = () => {};
  onDestroy(() => cancel());

  let i = $state(0);
  let shown = $state(false);
  let input = $state('');
  let res = $state(null);
  let fails = $state(0);
  // cola de tarjetas: en es-de, una palabra fallada se repite una vez al final
  let queue = $state([...words]);
  const requeued = new Set();
  const w = $derived(queue[i]);

  async function say(text) {
    await player.unlock();
    player.enqueue(api.tts(text, speed)).catch(() => {});
  }

  function check() {
    const valid = w.art ? [`${w.art} ${w.de}`] : [w.de];
    res = matches(input, valid);
    if (!res.ok && w.art && matches(input, [w.de]).ok) res = { ok: false, note: 'Falta el artículo.' };
    if (res.ok && res.exact) { say(spoken(w)); cancel = autoNext(() => next(true)); }
  }
  const spoken = (w) => (w.art ? `${w.art} ${w.de}` : w.de);

  function next(ok) {
    if (!ok) {
      if (!requeued.has(w.id)) fails++;   // solo cuenta el primer intento
      if (modo === 'es-de' && !requeued.has(w.id)) { requeued.add(w.id); queue.push(w); }
    }
    if (i + 1 >= queue.length) return ondone(fails === 0, { fallos: fails, total: words.length });
    i++; shown = false; input = ''; res = null;
    if (modo === 'de-es') say(spoken(queue[i]));
  }
</script>

<div class="ex">
  {#if modo === 'de-es' && i === 0 && !shown}<p class="mut small">Pulsa 🔊 para oír cada palabra.</p>{/if}
  <p class="mut small">Vocabulario {i + 1} / {queue.length} · {modo === 'de-es' ? '¿Qué significa?' : 'Escríbelo en alemán'}
    {#if requeued.has(w.id) && i >= words.length}· <b>otra vez</b>{/if}</p>
  {#key i}
    <div class="card" style="text-align: center; padding: 28px 14px">
      {#if modo === 'de-es'}
        <div class="q"><b>{label(w)}</b></div>
        <button style="margin-top: 10px" onclick={() => say(spoken(w))}>🔊 Escuchar</button>
        {#if shown}<p class="q">{w.es}</p>{/if}
      {:else}
        <div class="q">{w.es}</div>
        {#if w.art}<p class="mut small">Escríbelo con artículo (der / die / das).</p>{/if}
        <input class="gapin" style="width: 80%; margin-top: 12px; text-align: center" bind:value={input} disabled={!!res}
          autocapitalize="off" autocomplete="off" spellcheck="false" onkeydown={(e) => e.key === 'Enter' && !res && input.trim() && check()} />
      {/if}
    </div>
  {/key}

  {#if modo === 'de-es'}
    {#if !shown}
      <button class="primary next" onclick={() => (shown = true)}>Ver traducción</button>
    {:else}
      <div class="row" style="flex-wrap: nowrap">
        <button class="next" onclick={() => next(false)}>No la sabía</button>
        <button class="primary next" onclick={() => next(true)}>La sabía</button>
      </div>
    {/if}
  {:else if !res}
    <Umlaut />
    <button class="primary next" onclick={check} disabled={!input.trim()}>Comprobar</button>
  {:else}
    <div class="fb" class:ok={res.ok} class:ko={!res.ok}>
      {#if res.ok}<b class="good">¡Bien!</b>{#if !res.exact} Se escribe <b>{res.expected}</b>.{/if}
      {:else}<b class="bad">{res.note ?? 'No.'}</b> Es <b>{label(w)}</b>.{/if}
    </div>
    {#if !(res.ok && res.exact)}
      <button class="primary next" onclick={() => { say(spoken(w)); next(res.ok); }}>Continuar</button>
    {/if}
  {/if}
</div>
