<script>
  // Crear una situación a medida: descripción → ficha de la IA → guardar y empezar (docs/escenarios.md)
  import { onDestroy } from 'svelte';
  import * as api from '../lib/api.js';
  import { Player } from '../lib/player.js';
  import { NIVELES, miNivel, guardarSituacion } from '../lib/situaciones.js';
  import Say from '../ex/Say.svelte';
  import Icon from '../ui/Icon.svelte';

  let { user, settings } = $props();
  const EJEMPLOS = [
    'Le explico a un cliente que el proyecto se retrasa dos semanas. Es muy directo.',
    'Es mi primer día en un equipo nuevo y me presento a mis compañeros.',
    'Llamo a un proveedor porque el pedido ha llegado incompleto.',
  ];
  let situacion = $state('');
  let subnivel = $state('');
  let ficha = $state(null);
  let hecha = $state('');      // descripción y nivel con los que se hizo la ficha
  let busy = $state('');       // '' | crear | guardar
  let error = $state('');
  const player = new Player();
  // svelte-ignore state_referenced_locally
  miNivel(user).then((n) => { if (!subnivel) subnivel = n; });
  onDestroy(() => player.stop());

  const clave = $derived(subnivel + '|' + situacion.trim());
  const cambiada = $derived(ficha && hecha !== clave);

  async function crear() {
    busy = 'crear'; error = ''; player.stop();
    const k = clave;
    try {
      ficha = await api.escenario({ situacion: situacion.trim(), subnivel });
      hecha = k;
    } catch (e) { error = e.message; }
    busy = '';
  }

  async function empezar() {
    busy = 'guardar'; error = ''; player.stop();
    try {
      const r = await guardarSituacion(user, { situacion: situacion.trim(), subnivel, ficha });
      location.hash = '#/talk/mio:' + r.id;
    } catch (e) { error = 'No se pudo guardar: ' + e.message; busy = ''; }
  }
</script>

<div class="top"><a href="#/hablar">← Hablar</a></div>
<h1>Crear mi situación</h1>
<p class="mut">Cuenta en español qué conversación quieres ensayar: con quién hablas, de qué y qué quieres conseguir.</p>

<div class="card form">
  <textarea bind:value={situacion} rows="4" maxlength="600" aria-label="Tu situación" placeholder={EJEMPLOS[0]} disabled={!!busy}></textarea>
  {#if !situacion.trim()}
    <div class="ejs">
      {#each EJEMPLOS as e}<button class="small" onclick={() => (situacion = e)}>{e}</button>{/each}
    </div>
  {/if}
  <label class="small">Nivel del tutor
    <select bind:value={subnivel} disabled={!!busy}>{#each NIVELES as n}<option>{n}</option>{/each}</select>
  </label>
  <p class="mut small">🔒 Tu voz no sale del servidor, pero este texto y el de la conversación los procesa una IA externa: no pongas nombres
    de clientes ni datos confidenciales.</p>
  <button class:primary={!ficha || cambiada} onclick={crear} disabled={!!busy || !subnivel || situacion.trim().length < 10}>
    {busy === 'crear' ? 'Preparando la situación…' : ficha ? (cambiada ? 'Preparar con los cambios' : 'Proponer otra versión') : 'Preparar la situación'}
  </button>
</div>
{#if error}<p class="err">{error}</p>{/if}

{#if ficha}
  <div class="card ficha" class:old={cambiada || busy === 'crear'}>
    <h2>{ficha.titulo}</h2>
    <p>{ficha.descripcion}</p>
    <h3>Objetivos</h3>
    <ul>{#each ficha.objetivos as o}<li>{o.texto}</li>{/each}</ul>
    <h3>Expresiones útiles</h3>
    {#each ficha.expresiones as x}
      <div class="exp"><span><b lang="de">{x.de}</b><br /><span class="mut small">{x.es}</span></span>
        <Say text={x.de} {player} speed={settings.speech_speed} /></div>
    {/each}
    <button class="primary next" onclick={empezar} disabled={!!busy || cambiada}>
      <Icon name="mic" size={18} /> {busy === 'guardar' ? 'Guardando…' : 'Guardar y empezar'}</button>
  </div>
{/if}

<style>
  .form { display: grid; gap: 12px; }
  .form p { margin: 0; }
  textarea { width: 100%; box-sizing: border-box; font: inherit; padding: 12px; border-radius: 12px; resize: vertical; }
  .ejs { display: grid; gap: 6px; } .ejs button { text-align: left; font-weight: 400; }
  .ficha { margin-top: 16px; } .ficha.old { opacity: .5; }
  .ficha h2 { margin-top: 0; } .ficha ul { padding-left: 20px; }
  .exp { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin: 10px 0; }
  .next { width: 100%; margin-top: 12px; }
</style>
