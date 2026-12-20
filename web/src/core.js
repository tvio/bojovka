import { load, JSON_SCHEMA } from '../vendor/js-yaml.mjs';
const finite = Number.isFinite;
export const MIN_RADIUS = 5, MAX_RADIUS = 30, DEFAULT_RADIUS = 10, MAX_ACCURACY = 20;
const radius = n => finite(n) && n >= MIN_RADIUS && n <= MAX_RADIUS;
export function parseGame(text) {
  const g = load(text, { schema: JSON_SCHEMA });
  const fail = msg => { throw new Error(msg); };
  if (!g || typeof g !== 'object' || !Array.isArray(g.waypoints) || g.waypoints.length < 2) fail('Hra musí mít alespoň start a cíl.');
  g.arrivalRadiusM ??= DEFAULT_RADIUS;
  if (!radius(g.arrivalRadiusM)) fail(`Poloměr hry musí být číslo od ${MIN_RADIUS} do ${MAX_RADIUS} m.`);
  for (const key of ['showDistance', 'showTarget']) { if (g[key] !== undefined && typeof g[key] !== 'boolean') fail(`${key} musí být true nebo false.`); }
  const ids = new Set();
  g.waypoints.forEach((w, i) => {
    const prefix = `Stanoviště ${i + 1}: `;
    if (!w || typeof w !== 'object') fail(prefix + 'chybí údaje.');
    if (typeof w.id !== 'string' || !w.id.trim() || ids.has(w.id)) fail(prefix + 'ID musí být neprázdné a jedinečné.');
    ids.add(w.id);
    if (!finite(w.latitude) || Math.abs(w.latitude) > 90 || !finite(w.longitude) || Math.abs(w.longitude) > 180) fail(prefix + 'neplatné souřadnice.');
    if (w.arrivalRadiusM !== undefined && !radius(w.arrivalRadiusM)) fail(prefix + `poloměr musí být ${MIN_RADIUS}–${MAX_RADIUS} m.`);
    if (typeof w.text !== 'string' || !w.text.trim()) fail(prefix + 'chybí text.');
    if (w.title !== undefined && typeof w.title !== 'string') fail(prefix + 'název musí být text.');
    if (w.hint !== undefined && typeof w.hint !== 'string') fail(prefix + 'nápověda musí být text.');
    const expected = i === 0 ? 'start' : i === g.waypoints.length - 1 ? 'finish' : null;
    if (expected ? w.type !== expected : !['question', 'task'].includes(w.type)) fail(prefix + (expected ? `typ musí být ${expected}.` : 'typ musí být question nebo task.'));
    if (w.type === 'question' && (!Array.isArray(w.options) || w.options.length < 2 || !w.options.every(o => typeof o === 'string' && o.trim()) || !Number.isInteger(w.correctAnswer) || w.correctAnswer < 0 || w.correctAnswer >= w.options.length)) fail(prefix + 'otázka potřebuje alespoň dvě odpovědi a platný index correctAnswer (od 0).');
  });
  return g;
}
const rad = n => n * Math.PI / 180;
export function distance(a, b) {
  const h = Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, h)));
}
export function bearing(a, b) {
  const d = rad(b.longitude - a.longitude), x = Math.sin(d) * Math.cos(rad(b.latitude));
  const y = Math.cos(rad(a.latitude)) * Math.sin(rad(b.latitude)) - Math.sin(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.cos(d);
  return (Math.atan2(x, y) * 180 / Math.PI + 360) % 360;
}
export function usable(p, now, maxAccuracy = MAX_ACCURACY) {
  return !!p && finite(p.latitude) && Math.abs(p.latitude) <= 90 && finite(p.longitude) && Math.abs(p.longitude) <= 180 && finite(p.accuracy) && p.accuracy > 0 && p.accuracy <= maxAccuracy && finite(p.timestamp) && now - p.timestamp >= 0 && now - p.timestamp <= 10000;
}
export class Arrival {
  reset() { this.since = null; this.last = null; }
  constructor() { this.reset(); }
  // Auto unlock: within r and the fix is at least as precise as r.
  // Manual button: 30 s of fixes within 2r with accuracy at most 2r (capped at MAX_ACCURACY).
  update(p, w, r, now) {
    if (!usable(p, now, Math.min(MAX_ACCURACY, 2 * r)) || distance(p, w) > 2 * r) { this.reset(); return { auto: false, manual: false }; }
    if (this.last !== null && (p.timestamp - this.last > 10000 || p.timestamp < this.last)) this.reset();
    this.since ??= p.timestamp;
    this.last = p.timestamp;
    return { auto: distance(p, w) <= r && p.accuracy <= r, manual: p.timestamp - this.since >= 30000 };
  }
}
export function newState() { return { index: 0, unlocked: false, answers: [], arrivals: [], startedAt: null, finishedAt: null }; }
export function restoreState(raw, game) {
  const s = JSON.parse(raw);
  if (!s || !Number.isInteger(s.index) || s.index < 0 || s.index > game.waypoints.length || typeof s.unlocked !== 'boolean' || !Array.isArray(s.answers) || s.answers.length !== s.index || !Array.isArray(s.arrivals) || (s.startedAt !== null && !finite(s.startedAt)) || (s.finishedAt !== null && !finite(s.finishedAt)) || (s.index > 0 && s.startedAt === null) || (s.index === game.waypoints.length && s.finishedAt === null)) throw new Error('Neplatný uložený průběh.');
  s.answers.forEach((a, i) => { const w = game.waypoints[i]; if (w.type === 'question' ? !Number.isInteger(a) || a < 0 || a >= w.options.length : a !== null) throw new Error('Neplatná uložená odpověď.'); });
  return s;
}
export function answer(state, game, value, now) {
  if (!state.unlocked || state.finishedAt !== null) throw new Error('Stanoviště není otevřené.');
  const w = game.waypoints[state.index];
  if (w.type === 'question' && (!Number.isInteger(value) || value < 0 || value >= w.options.length)) throw new Error('Vyber jednu odpověď.');
  if (w.type === 'start') state.startedAt = now;
  if (w.type === 'finish') state.finishedAt = now;
  state.answers.push(w.type === 'question' ? value : null); state.index++; state.unlocked = false;
}
export function score(state, game) { return game.waypoints.reduce((s, w, i) => w.type === 'question' ? { total: s.total + 1, correct: s.correct + (state.answers[i] === w.correctAnswer ? 1 : 0) } : s, { total: 0, correct: 0 }); }
