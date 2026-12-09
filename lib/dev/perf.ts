// Instrumentation légère : compte les renders par composant (window.__rtmRenders)
const w: any = typeof window !== "undefined" ? window : null;
if (w) w.__rtmRenders = w.__rtmRenders || {};

export function bumpRender(key: string) {
  if (!w) return;
  w.__rtmRenders[key] = (w.__rtmRenders[key] || 0) + 1;
}