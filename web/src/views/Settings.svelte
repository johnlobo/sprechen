<script>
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

<div class="card form account">
  <div><b>Cuenta</b><div class="mut small">{user.name || ''} {user.email ? `· ${user.email}` : ''}</div></div>
  <button onclick={onlogout}>Cerrar sesión</button>
</div>

<style>
  .form { display: grid; gap: 18px; max-width: 560px; }
  label { display: grid; gap: 4px; }
  select { margin-top: 4px; }
  .account { margin-top: 16px; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
</style>
