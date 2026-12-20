import { sendTelemetry } from './telemetry';

/** The 7 secrets. Order = the order they're listed once found. */
export const EGGS = [
  { id: 'palette', name: 'Power user', hint: 'Ctrl/⌘+K' },
  { id: 'console', name: 'Called hire() from the console', hint: 'DevTools' },
  { id: 'konami', name: 'Konami code', hint: '↑↑↓↓←→←→BA' },
  { id: 'mascot', name: 'Talked to little me', hint: 'Stick around' },
  { id: 'chat', name: 'Asked me something', hint: 'Ask me anything' },
  { id: 'ultra', name: 'Overclocked the system', hint: 'The corner button' },
  { id: 'python', name: 'Survived the python', hint: 'Inside ultra mode' },
];

const KEY = 'eggs_found';

export function foundEggs() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v.filter((id) => EGGS.some((e) => e.id === id)) : [];
  } catch {
    return [];
  }
}

/** Marks an egg found (once). Fires a window 'egg-found' event the toast listens to. */
export function findEgg(id) {
  const egg = EGGS.find((e) => e.id === id);
  if (!egg) return;
  const found = foundEggs();
  if (found.includes(id)) return;
  const next = [...found, id];
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage blocked: still celebrate */
  }
  sendTelemetry('EGG_FOUND', { egg: id, count: next.length });
  if (next.length === EGGS.length) sendTelemetry('ALL_EGGS', { count: next.length });
  window.dispatchEvent(new CustomEvent('egg-found', { detail: { egg, count: next.length, total: EGGS.length } }));
}
