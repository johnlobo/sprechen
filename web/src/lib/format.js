// Textos comunes de la interfaz.
export const fecha = (iso) => new Date(iso).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' });

// Título de una conversación guardada: el escenario libre, o la lección / test del que viene (clave «<id>/<ejercicio>»).
// saved: título guardado en la conversación (situaciones a medida, clave «mio:<id>»).
export function convTitle(key, scenarios = [], saved = '') {
  if (key.startsWith('mio:')) return saved || 'Mi situación';
  const s = scenarios.find((x) => x.key === key);
  if (s) return s.title;
  if (!key.includes('/')) return key;
  const id = key.split('/')[0];
  return (id.endsWith('-test') ? 'Test ' : 'Lección ') + id.replace(/-test$/, '').toUpperCase();
}

// Icono para cada escenario de conversación libre.
export const SCENARIO_ICONS = { smalltalk: 'users', meeting: 'briefcase', interview: 'target', email: 'mail' };
