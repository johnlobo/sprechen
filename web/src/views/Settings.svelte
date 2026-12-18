<script>
  let { settings, onsave } = $props();
  // Valores iniciales copiados de los ajustes guardados (se editan aquí y se guardan con el botón)
  // svelte-ignore state_referenced_locally
  let speed = $state(String(settings.speech_speed ?? 1.2));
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

<div class="top"><a href="#/">← Inicio</a></div>
<h1>Ajustes</h1>

<div class="card" style="display: grid; gap: 14px; margin-top: 12px">
  <label>
    <div>Velocidad de la voz del tutor</div>
    <select bind:value={speed}>
      <option value="1">Normal</option>
      <option value="1.2">Algo lenta</option>
      <option value="1.4">Lenta</option>
      <option value="1.6">Muy lenta</option>
    </select>
  </label>
  <label>
    <div>Corrección de errores</div>
    <select bind:value={mode}>
      <option value="end">Al final de la conversación</option>
      <option value="inline">Sobre la marcha (el tutor repite tu frase bien dicha) y al final</option>
    </select>
  </label>
  <div class="row"><button class="primary" onclick={save}>Guardar</button><span class="mut small">{msg}</span></div>
</div>
