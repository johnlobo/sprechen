<script>
  // Una pantalla de teoría: texto, tabla, ejemplos con 🔊 y un «Ojo» con el error típico.
  import { md, inline } from '../lib/md.js';
  import Say from './Say.svelte';
  let { t, player, speed } = $props();
</script>

<div class="theory">
  <h2>{t.titulo}</h2>
  {#if t.texto}<div class="expl">{@html md(t.texto)}</div>{/if}
  {#if t.tabla}
    <div class="tw">
      <table>
        {#if t.cabecera}<thead><tr>{#each t.cabecera as c}<th>{@html inline(c)}</th>{/each}</tr></thead>{/if}
        <tbody>
          {#each t.tabla as row}<tr>{#each row as c}<td>{@html inline(c)}</td>{/each}</tr>{/each}
        </tbody>
      </table>
    </div>
  {/if}
  {#if t.ejemplos}
    <div class="ejs">
      {#each t.ejemplos as e}
        <div class="ej"><Say text={e.de} {player} {speed} /><div><b>{e.de}</b><div class="mut small">{e.es}</div></div></div>
      {/each}
    </div>
  {/if}
  {#if t.ojo}<div class="ojo">⚠️ <b>Ojo:</b> {@html inline(t.ojo)}</div>{/if}
</div>

<style>
  h2 { font-size: 19px; margin: 4px 0 8px; }
  .tw { overflow-x: auto; margin: 10px 0; }
  table { border-collapse: collapse; width: 100%; font-size: 15px; }
  th, td { border: 1px solid var(--line); padding: 6px 8px; text-align: left; }
  th { color: var(--mut); font-weight: 600; font-size: 13px; }
  .ejs { display: grid; gap: 8px; margin: 10px 0; }
  .ej { display: flex; gap: 10px; align-items: center; }
  .ojo { border-left: 3px solid var(--acc); padding: 8px 10px; background: var(--card); border-radius: 6px; margin: 10px 0; }
</style>
