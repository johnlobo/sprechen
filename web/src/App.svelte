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
  import TalkMio from './views/TalkMio.svelte';
  import Situacion from './views/Situacion.svelte';
  import Hablar from './views/Hablar.svelte';
  import Historial from './views/Historial.svelte';
  import Repaso from './views/Repaso.svelte';
  import Errores from './views/Errores.svelte';
  import Icon from './ui/Icon.svelte';

  const DEFAULTS = { speech_speed: 1.4, correction_mode: 'end' };

  let ready = $state(false);
  let user = $state(null);
  let error = $state('');
  let hash = $state(location.hash);
  let scenarios = $state([]);
  let settings = $state({ ...DEFAULTS });

  // Rutas en el # (la app es una sola página): #/talk/<escenario o mio:id>, #/situacion, #/conv/<id>, #/settings, #/curso, #/leccion/<id>,
  // #/test/<id>, #/nivelacion, #/hablar, #/historial, #/repaso, #/errores
  let route = $derived.by(() => {
    const [, name = '', arg = ''] = hash.split('/');
    return { name, arg };
  });
  // Pantallas de trabajo (lección, test, conversación): sin pestañas en el móvil y columna más estrecha.
  const FOCUS = ['leccion', 'test', 'talk', 'situacion', 'nivelacion', 'repaso'];
  const SECTION = { '': 'inicio', repaso: 'inicio', curso: 'curso', leccion: 'curso', test: 'curso', nivelacion: 'curso',
    hablar: 'hablar', talk: 'hablar', situacion: 'hablar', historial: 'historial', conv: 'historial', errores: 'historial', settings: 'settings' };
  const NAV = [
    { id: 'inicio', href: '#/', icon: 'home', label: 'Inicio' },
    { id: 'curso', href: '#/curso', icon: 'book', label: 'Curso' },
    { id: 'hablar', href: '#/hablar', icon: 'mic', label: 'Hablar' },
    { id: 'historial', href: '#/historial', icon: 'clock', label: 'Historial' },
    { id: 'settings', href: '#/settings', icon: 'settings', label: 'Ajustes' },
  ];
  let section = $derived(SECTION[route.name] ?? 'inicio');
  $effect(() => { route.name; window.scrollTo(0, 0); });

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

{#if !ready}
  <p class="mut loading">Cargando…</p>
{:else if !user}
  <div class="login">
    <div class="card">
      <span class="flag big"><i></i><i></i><i></i></span>
      <h1>sprechen</h1>
      <p class="mut">Aprende alemán para el trabajo: lecciones por niveles y conversaciones por voz con un tutor.</p>
      <button class="primary next" onclick={doLogin}>Entrar</button>
      {#if error}<p class="err">{error}</p>{/if}
    </div>
  </div>
{:else}
<div class="shell" class:focus={FOCUS.includes(route.name)}>
  <nav class="nav">
    <a class="brand" href="#/"><span class="flag"><i></i><i></i><i></i></span> sprechen</a>
    {#each NAV as n}
      <a href={n.href} class:on={section === n.id} aria-current={section === n.id ? 'page' : undefined}>
        <Icon name={n.icon} /> <span>{n.label}</span>
      </a>
    {/each}
    <div class="spacer"></div>
    <span class="who">{user.name || user.email}</span>
    <button class="out" onclick={doLogout}><Icon name="logout" size={20} /> Salir</button>
  </nav>
<main>
  {#if route.name === 'talk'}
    {#key route.arg}
      {#if route.arg.startsWith('mio:')}
        <TalkMio id={route.arg.slice(4)} {settings} {user} />
      {:else}
        <Talk scenario={scenarios.find((s) => s.key === route.arg) ?? scenarios[0]} {settings} {user} />
      {/if}
    {/key}
  {:else if route.name === 'situacion'}
    <Situacion {settings} {user} />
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
  {:else if route.name === 'repaso'}
    <Repaso {settings} {user} />
  {:else if route.name === 'errores'}
    <Errores {user} />
  {:else if route.name === 'settings'}
    <Settings {settings} {user} onsave={saveSettings} onlogout={doLogout} />
  {:else if route.name === 'hablar'}
    <Hablar {scenarios} />
  {:else if route.name === 'historial'}
    <Historial {scenarios} />
  {:else}
    <Home {scenarios} {user} />
  {/if}
</main>
</div>
{/if}

<style>
  .loading { padding: 40px; text-align: center; }
  .login { min-height: 100vh; display: grid; place-items: center; padding: 16px; }
  .login .card { max-width: 420px; text-align: center; padding: 36px 28px; display: grid; gap: 10px; justify-items: center; }
  .login h1 { font-size: 34px; }
  .flag.big { width: 54px; height: 36px; border-radius: 8px; }
</style>
