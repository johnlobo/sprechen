<script>
  import { onMount } from 'svelte';
  import { initPb, login, logout, pb } from './lib/pb.js';
  import { scenarios as loadScenarios } from './lib/api.js';
  import Home from './views/Home.svelte';
  import Talk from './views/Talk.svelte';
  import Conversation from './views/Conversation.svelte';
  import Settings from './views/Settings.svelte';
  import Course from './views/Course.svelte';
  import Lesson from './views/Lesson.svelte';
  import Test from './views/Test.svelte';
  import Nivelacion from './views/Nivelacion.svelte';

  const DEFAULTS = { speech_speed: 1.4, correction_mode: 'end' };

  let ready = $state(false);
  let user = $state(null);
  let error = $state('');
  let hash = $state(location.hash);
  let scenarios = $state([]);
  let settings = $state({ ...DEFAULTS });

  // Rutas en el # (la app es una sola página): #/talk/<escenario>, #/conv/<id>, #/settings, #/curso, #/leccion/<id>, #/test/<id>, #/nivelacion
  let route = $derived.by(() => {
    const [, name = '', arg = ''] = hash.split('/');
    return { name, arg };
  });

  async function loadSettings() {
    try {
      const r = await pb.collection('settings').getFirstListItem(pb.filter('owner = {:id}', { id: user.id }));
      settings = { ...DEFAULTS, ...r };
    } catch {
      settings = { ...DEFAULTS };
    }
  }

  async function saveSettings(next) {
    const data = { speech_speed: next.speech_speed, correction_mode: next.correction_mode, owner: user.id };
    settings = settings.id
      ? await pb.collection('settings').update(settings.id, data)
      : await pb.collection('settings').create(data);
  }

  onMount(async () => {
    window.addEventListener('hashchange', () => (hash = location.hash));
    try {
      error = (await initPb()) || '';
      user = pb.authStore.isValid ? pb.authStore.record : null;
      pb.authStore.onChange(() => (user = pb.authStore.isValid ? pb.authStore.record : null));
      scenarios = await loadScenarios();
      if (user) await loadSettings();
    } catch (e) {
      error = 'No se pudo cargar la app: ' + (e?.message || e);
    }
    ready = true;
  });

  async function doLogin() {
    try { await login(); } catch (e) { error = e?.message || String(e); }
  }

  function doLogout() {
    logout();
    location.hash = '';
  }
</script>

<main>
  {#if !ready}
    <p class="mut">Cargando…</p>
  {:else if !user}
    <div class="card" style="margin-top: 15vh; text-align: center">
      <h1>sprechen</h1>
      <p class="mut">Practica alemán de trabajo hablando con un tutor.</p>
      <button class="primary" onclick={doLogin}>Entrar</button>
      {#if error}<p class="err">{error}</p>{/if}
    </div>
  {:else if route.name === 'talk'}
    {#key route.arg}
      <Talk scenario={scenarios.find((s) => s.key === route.arg) ?? scenarios[0]} {settings} {user} />
    {/key}
  {:else if route.name === 'conv'}
    <Conversation id={route.arg} {scenarios} />
  {:else if route.name === 'curso'}
    <Course {user} />
  {:else if route.name === 'leccion'}
    {#key route.arg}
      <Lesson id={route.arg} {settings} {user} />
    {/key}
  {:else if route.name === 'test'}
    {#key route.arg}
      <Test id={route.arg} {settings} {user} />
    {/key}
  {:else if route.name === 'nivelacion'}
    <Nivelacion {settings} {user} />
  {:else if route.name === 'settings'}
    <Settings {settings} onsave={saveSettings} />
  {:else}
    <Home {scenarios} {user} onlogout={doLogout} />
  {/if}
</main>
