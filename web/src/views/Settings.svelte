<script>
  import { onDestroy } from 'svelte';
  import { installState, onInstallChange, install } from '../lib/install.js';
  let { settings, user, onsave, onlogout } = $props();
  // Valores iniciales copiados de los ajustes guardados (se editan aquí y se guardan con el botón)
  // svelte-ignore state_referenced_locally
  let speed = $state(String(settings.speech_speed ?? 1.4));
  // svelte-ignore state_referenced_locally
  let mode = $state(settings.correction_mode ?? 'end');
  let msg = $state('');

  async function save() {
    msg = '';
    try {
      await onsave({ speech_speed: parseFloat(speed), correction_mode: mode });
      msg = 'Guardado.';
    } catch (e) {
      msg = 'No se pudo guardar: ' + e.message;
    }
  }

  let inst = $state(installState());
  onDestroy(onInstallChange(() => (inst = installState())));
</script>

<header class="pagehead">
  <h1>Ajustes</h1>
  <p class="mut">Cómo te habla y te corrige el tutor.</p>
</header>

<div class="card form">
  <label>
    <b>Velocidad de la voz del tutor</b>
    <span class="mut small">También se aplica al audio de las lecciones.</span>
    <select bind:value={speed}>
      <option value="1">Normal</option>
      <option value="1.2">Algo lenta</option>
      <option value="1.4">Lenta</option>
      <option value="1.6">Muy lenta</option>
    </select>
  </label>
  <label>
    <b>Corrección de errores</b>
    <span class="mut small">En las conversaciones con el tutor.</span>
    <select bind:value={mode}>
      <option value="end">Al final de la conversación</option>
      <option value="inline">Sobre la marcha (el tutor repite tu frase bien dicha) y al final</option>
    </select>
  </label>
  <div class="row"><button class="primary" onclick={save}>Guardar</button><span class="mut small">{msg}</span></div>
</div>

{#if inst !== 'instalada'}
  <div class="card form account">
    <div class="how"><b>Instalar como app</b>
      <div class="mut small">
        {#if inst === 'boton'}Tendrás el icono de sprechen en tu pantalla de inicio.
        {:else if inst === 'ios'}En iPhone o iPad: abre esta página en Safari, pulsa Compartir y elige «Añadir a pantalla de inicio».
        {:else}En el menú del navegador (⋮), elige «Instalar aplicación» o «Añadir a pantalla de inicio».{/if}
      </div>
    </div>
    {#if inst === 'boton'}<button class="primary" onclick={install}>Instalar</button>{/if}
  </div>
{/if}

<div class="card form account">
  <div><b>Cuenta</b><div class="mut small">{user.name || ''} {user.email ? `· ${user.email}` : ''}</div></div>
  <button onclick={onlogout}>Cerrar sesión</button>
</div>

<style>
  .form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px; max-width: 560px; }
  label { display: grid; gap: 4px; grid-template-columns: minmax(0, 1fr); }
  .how { flex: 1; min-width: 200px; }
  select { margin-top: 4px; width: 100%; min-width: 0; text-overflow: ellipsis; }
  .account { margin-top: 16px; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
</style>
