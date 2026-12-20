<script>
  // Paso de teoría de la lección: una pantalla y, si la tiene, una pregunta rápida para comprobar.
  import TheoryScreen from './TheoryScreen.svelte';
  import Elegir from './Elegir.svelte';
  let { t, player, speed, ondone } = $props();
  let checking = $state(false);
</script>

<div class="ex">
  <div class="card"><TheoryScreen {t} {player} {speed} /></div>
  {#if !t.check}
    <button class="primary next" style="margin-top: 12px" onclick={() => ondone(true)}>Siguiente</button>
  {:else if !checking}
    <button class="primary next" style="margin-top: 12px" onclick={() => (checking = true)}>Entendido, compruébalo</button>
  {:else}
    <div class="pop-in" style="margin-top: 12px"><Elegir ex={t.check} {player} {speed} {ondone} /></div>
  {/if}
</div>
