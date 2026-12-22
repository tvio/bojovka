// Editable route draft. Unlike parseGame, a draft may be incomplete (no points,
// missing start/finish, empty texts); validateDraft/exportYaml decide whether it is playable.
import { parseGame, distance, MIN_RADIUS, MAX_RADIUS, DEFAULT_RADIUS } from './core.js';
import { dump } from '../vendor/js-yaml.mjs';

export const TYPE_LABEL = { start: 'Start', task: 'Úkol', question: 'Otázka', finish: 'Cíl' };
const WAYPOINT_ORDER = ['id', 'type', 'title', 'latitude', 'longitude', 'text', 'hint', 'arrivalRadiusM', 'options', 'correctAnswer'];
const EDITOR_ONLY = new Set(['uid', 'coordDraft']);
let uidCounter = 0;
const newUid = () => `p${++uidCounter}`;
const round7 = n => Math.round(n * 1e7) / 1e7;
const filled = s => typeof s === 'string' && s.trim() !== '';

export function emptyDraft() {
  return { settings: { arrivalRadiusM: DEFAULT_RADIUS, showDistance: true, showTarget: false }, points: [] };
}
export function draftFromGame(game) {
  const { waypoints, ...settings } = structuredClone(game);
  return { settings, points: waypoints.map(w => ({ ...w, uid: newUid() })) };
}
// Imports stay strict: a file or YAML that is not a valid game never replaces the draft.
export const draftFromYaml = text => draftFromGame(parseGame(text));

export function formatCoordinates(p) {
  return `${Math.abs(p.latitude)}${p.latitude < 0 ? 'S' : 'N'}, ${Math.abs(p.longitude)}${p.longitude < 0 ? 'W' : 'E'}`;
}
export function parseCoordinates(text) {
  const cardinal = text.trim().match(/^(\d+(?:\.\d+)?)\s*([NS])\s*,\s*(\d+(?:\.\d+)?)\s*([EW])$/i);
  const decimal = text.trim().match(/^([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)$/);
  let latitude, longitude;
  if (cardinal) {
    latitude = Number(cardinal[1]) * (cardinal[2].toUpperCase() === 'S' ? -1 : 1);
    longitude = Number(cardinal[3]) * (cardinal[4].toUpperCase() === 'W' ? -1 : 1);
  } else if (decimal) {
    latitude = Number(decimal[1]); longitude = Number(decimal[2]);
  }
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 || !Number.isFinite(longitude) || Math.abs(longitude) > 180) {
    throw new Error('Zadej GPS ve formátu 48.8078519N, 16.6407364E nebo 48.8078519, 16.6407364. Šířka musí být od −90 do 90 a délka od −180 do 180.');
  }
  return { latitude, longitude };
}

export const indexOf = (draft, uid) => draft.points.findIndex(p => p.uid === uid);
export const radiusOf = (draft, p) => p.arrivalRadiusM ?? draft.settings.arrivalRadiusM;

function nextId(draft, taken) {
  const ids = new Set([...draft.points.map(p => p.id), ...taken]);
  let n = draft.points.length + 1;
  while (ids.has(`bod-${n}`)) n++;
  return `bod-${n}`;
}
// First point of an empty route is the start; later ones are tasks, inserted before an existing finish.
// `taken` lists IDs that must not be reused (e.g. a deleted point that can still be restored).
export function addPoint(draft, { latitude, longitude }, taken = []) {
  const points = draft.points;
  const point = { uid: newUid(), id: '', type: points.length ? 'task' : 'start', title: '', latitude: round7(latitude), longitude: round7(longitude), text: '' };
  point.id = point.type === 'start' && !points.some(p => p.id === 'start') && !taken.includes('start') ? 'start' : nextId(draft, taken);
  const index = points.length && points.at(-1).type === 'finish' ? points.length - 1 : points.length;
  points.splice(index, 0, point);
  return point;
}

// Start stays first and finish last; only the points in between can be reordered.
export function middleRange(draft) {
  const n = draft.points.length;
  const lo = n && draft.points[0].type === 'start' ? 1 : 0;
  const hi = n && draft.points[n - 1].type === 'finish' ? n - 2 : n - 1;
  return [lo, hi];
}
export function canMove(draft, from, to) {
  const [lo, hi] = middleRange(draft);
  return from !== to && from >= lo && from <= hi && to >= lo && to <= hi;
}
export function movePoint(draft, from, to) {
  if (!canMove(draft, from, to)) return false;
  const [point] = draft.points.splice(from, 1);
  draft.points.splice(to, 0, point);
  return true;
}

export function deletePoint(draft, uid) {
  const index = indexOf(draft, uid);
  if (index < 0) return null;
  const [point] = draft.points.splice(index, 1);
  return { point, index };
}
export function restorePoint(draft, deleted) {
  draft.points.splice(Math.min(deleted.index, draft.points.length), 0, deleted.point);
}

export function allowedTypes(draft, index) {
  const n = draft.points.length, other = type => draft.points.some((p, i) => p.type === type && i !== index);
  const types = ['task', 'question'];
  if (index === 0 && !other('start')) types.unshift('start');
  if (index === n - 1 && n >= 2 && !other('finish')) types.push('finish');
  return types;
}
// Changing a point that already has content into Start/Finish must be confirmed by the user.
// Question answers stay in the draft when the type changes, so switching back restores them.
export const hasContent = p => filled(p.text) || filled(p.title) || filled(p.hint) || (p.options ?? []).some(filled);
export const typeChangeNeedsConfirm = (p, type) => (type === 'start' || type === 'finish') && p.type !== type && hasContent(p);
export function setType(draft, index, type) {
  if (!allowedTypes(draft, index).includes(type)) return false;
  const p = draft.points[index];
  p.type = type;
  if (type === 'question') { p.options ??= ['', '']; p.correctAnswer ??= 0; }
  return true;
}

export function isIncomplete(draft, p) {
  return !filled(p.text) || p.coordDraft !== undefined || (p.type === 'question' && pointErrors(draft, p, 0).some(e => e.field === 'options' || e.field === 'correctAnswer'));
}

const validRadius = r => Number.isFinite(r) && r >= MIN_RADIUS && r <= MAX_RADIUS;
function pointErrors(draft, p, i) {
  const errors = [], n = draft.points.length, name = `Stanoviště ${i + 1}${filled(p.title) ? ` (${p.title.trim()})` : ''}`;
  const add = (field, message) => errors.push({ uid: p.uid, field, message: `${name}: ${message}` });
  const expected = i === 0 ? 'start' : i === n - 1 ? 'finish' : null;
  if (expected === 'start' && p.type !== 'start') add('type', 'první bod musí být Start.');
  else if (expected === 'finish' && p.type !== 'finish') add('type', 'poslední bod musí být Cíl.');
  else if (!expected && !['task', 'question'].includes(p.type)) add('type', 'prostřední bod musí být Úkol nebo Otázka.');
  if (!filled(p.id)) add('id', 'chybí ID.');
  else if (draft.points.some((o, j) => j !== i && o.id === p.id)) add('id', `ID „${p.id}“ se opakuje.`);
  if (p.coordDraft !== undefined) add('coordinates', 'neplatné souřadnice.');
  else if (!Number.isFinite(p.latitude) || Math.abs(p.latitude) > 90 || !Number.isFinite(p.longitude) || Math.abs(p.longitude) > 180) add('coordinates', 'chybí platné souřadnice.');
  if (!filled(p.text)) add('text', 'chybí zadání.');
  if (p.arrivalRadiusM !== undefined && !validRadius(p.arrivalRadiusM)) add('arrivalRadiusM', `poloměr musí být ${MIN_RADIUS}–${MAX_RADIUS} m.`);
  if (p.type === 'question') {
    const options = p.options ?? [];
    if (options.length < 2) add('options', 'otázka potřebuje aspoň dvě odpovědi.');
    options.forEach((o, k) => { if (!filled(o)) add(`option-${k}`, `odpověď ${k + 1} je prázdná.`); });
    if (!Number.isInteger(p.correctAnswer) || p.correctAnswer < 0 || p.correctAnswer >= options.length) add('correctAnswer', 'vyber správnou odpověď.');
  }
  return errors;
}
export function validateDraft(draft, slug) {
  const errors = [], s = draft.settings, settingsError = (field, message) => errors.push({ uid: 'settings', field, message });
  if (slug !== undefined && !/^[a-z0-9-]+$/.test(slug)) settingsError('slug', 'Název souboru smí obsahovat jen malá písmena a–z, čísla a pomlčky.');
  if (!validRadius(s.arrivalRadiusM)) settingsError('arrivalRadiusM', `Poloměr hry musí být ${MIN_RADIUS}–${MAX_RADIUS} m.`);
  if (draft.points.length < 2) errors.push({ uid: null, field: null, message: 'Trasa potřebuje aspoň Start a Cíl.' });
  draft.points.forEach((p, i) => errors.push(...pointErrors(draft, p, i)));
  return errors;
}

// Plain game object in the YAML key order; keeps unknown fields from imported files.
export function draftToGame(draft) {
  const waypoints = draft.points.map(p => {
    const out = {};
    for (const key of [...WAYPOINT_ORDER, ...Object.keys(p)]) {
      if (key in out || EDITOR_ONLY.has(key) || p[key] === undefined) continue;
      if ((key === 'options' || key === 'correctAnswer') && p.type !== 'question') continue;
      if ((key === 'title' || key === 'hint') && !filled(p[key])) continue;
      out[key] = p[key];
    }
    return out;
  });
  return { ...draft.settings, waypoints };
}
export const draftYaml = draft => dump(draftToGame(draft), { lineWidth: 100, noRefs: true });
export function exportYaml(draft, slug) {
  const errors = validateDraft(draft, slug);
  if (errors.length) return { errors };
  const yaml = draftYaml(draft);
  try { parseGame(yaml); } catch (e) { return { errors: [{ uid: null, field: null, message: e.message }] }; }
  return { yaml };
}

// Neighbouring stations whose arrival circles overlap can be unlocked from one spot.
export function closePairs(draft) {
  const pairs = [], pts = draft.points;
  for (let i = 1; i < pts.length; i++) {
    const needed = radiusOf(draft, pts[i - 1]) + radiusOf(draft, pts[i]), d = distance(pts[i - 1], pts[i]);
    if (d < needed) pairs.push({ from: i - 1, to: i, distance: d, needed });
  }
  return pairs;
}

// Draft routes played straight from the editor ("Hrát koncept") live only in this browser, never under route:<slug>.
export const draftStorageKey = slug => `draft-route:${slug}`;

// Where "Publikovat na GitHubu" sends the route. Change this for a fork of the project.
export const GITHUB_REPO = { owner: 'tvio', repo: 'bojovka', branch: 'main', dir: 'web/games' };
// GitHub answered 500 to a ~7000-character link and 414 above ~9000 (checked 2026-12-22); longer routes go through the clipboard.
const MAX_URL_LENGTH = 6000;
// GitHub's web editor takes the new file's name and content from the URL, so publishing needs no token or backend.
// An existing file can only be opened for editing; its new content then has to be pasted.
export function githubPublish(slug, yaml, { existing = false, repo = GITHUB_REPO } = {}) {
  const site = `https://github.com/${repo.owner}/${repo.repo}`, path = `${repo.dir}/${slug}.yaml`;
  const editUrl = `${site}/edit/${repo.branch}/${path}`;
  const blankUrl = `${site}/new/${repo.branch}/${repo.dir}?filename=${encodeURIComponent(`${slug}.yaml`)}`;
  const filledUrl = `${blankUrl}&value=${encodeURIComponent(yaml)}`;
  const newUrl = filledUrl.length <= MAX_URL_LENGTH ? filledUrl : blankUrl;
  return {
    path, editUrl, newUrl,
    url: existing ? editUrl : newUrl,
    needsPaste: existing || newUrl === blankUrl,
    gameUrl: `https://${repo.owner}.github.io/${repo.repo}/hra/?game=${encodeURIComponent(slug)}`,
  };
}
