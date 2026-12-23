<script>
  // Conversación con una situación guardada por el alumno (#/talk/mio:<id>)
  import { pb } from '../lib/pb.js';
  import { comoEscenario } from '../lib/situaciones.js';
  import Talk from './Talk.svelte';

  let { id, settings, user } = $props();
  // svelte-ignore state_referenced_locally
  const load = pb.collection('scenarios').getOne(id).then(comoEscenario);
</script>

{#await load}
  <p class="mut">Cargando…</p>
{:then scenario}
  <Talk {scenario} {settings} {user} />
{:catch e}
  <div class="top"><a href="#/hablar">← Hablar</a></div>
  <p class="err">{e?.status === 404 ? 'Esta situación ya no existe.' : 'No se pudo cargar la situación: ' + e.message}</p>
{/await}
