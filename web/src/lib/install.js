// Instalar la app: Chrome/Edge avisan con beforeinstallprompt, que hay que guardar nada más arrancar.
// En iPhone no existe ese aviso: se instala a mano desde Compartir.
let prompt = null;
const subs = new Set();
const notify = () => subs.forEach((f) => f());

export function listenInstall() {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; notify(); });
  window.addEventListener('appinstalled', () => { prompt = null; notify(); });
}

export const onInstallChange = (f) => { subs.add(f); return () => subs.delete(f); };

// 'instalada' | 'boton' | 'ios' | 'menu'
export function installState() {
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) return 'instalada';
  if (prompt) return 'boton';
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return ios ? 'ios' : 'menu';
}

export async function install() {
  const p = prompt;
  prompt = null;   // solo se puede usar una vez
  await p?.prompt();
  notify();
}
