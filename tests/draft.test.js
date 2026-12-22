import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseGame } from '../web/src/core.js';
import { emptyDraft, draftFromYaml, addPoint, movePoint, canMove, deletePoint, restorePoint, allowedTypes, setType, typeChangeNeedsConfirm, validateDraft, exportYaml, closePairs, parseCoordinates, isIncomplete, githubPublish, draftStorageKey } from '../web/src/draft.js';
const source = readFileSync(new URL('../web/games/lucni-stezka.yaml', import.meta.url), 'utf8');
const at = (lat, lon = 14.42) => ({ latitude: lat, longitude: lon });

test('new route: first click is start, then tasks, finish closes, new points go before finish', () => {
  const d = emptyDraft();
  assert.deepEqual(validateDraft(d).map(e => e.message), ['Trasa potřebuje aspoň Start a Cíl.']);
  const a = addPoint(d, at(50.1)), b = addPoint(d, at(50.101)), c = addPoint(d, at(50.102));
  assert.deepEqual(d.points.map(p => p.type), ['start', 'task', 'task']);
  assert.deepEqual(d.points.map(p => p.id), ['start', 'bod-2', 'bod-3']);
  assert.equal(a.text, ''); assert.equal(isIncomplete(d, a), true);
  assert.equal(allowedTypes(d, 1).includes('finish'), false);
  assert.ok(setType(d, 2, 'finish'));
  const e = addPoint(d, at(50.103));
  assert.deepEqual(d.points.map(p => p.uid), [a.uid, b.uid, e.uid, c.uid]);
  assert.equal(d.points.at(-1).type, 'finish');
  assert.equal(new Set(d.points.map(p => p.id)).size, 4);
});

test('only one start/finish, only at the ends; content change needs confirmation', () => {
  const d = emptyDraft(); addPoint(d, at(50.1)); addPoint(d, at(50.101));
  assert.deepEqual(allowedTypes(d, 0), ['start', 'task', 'question']);
  assert.deepEqual(allowedTypes(d, 1), ['task', 'question', 'finish']);
  assert.equal(setType(d, 1, 'start'), false);
  d.points[1].text = 'Najdi strom';
  assert.equal(typeChangeNeedsConfirm(d.points[1], 'finish'), true);
  assert.equal(typeChangeNeedsConfirm(d.points[1], 'question'), false);
  setType(d, 1, 'question'); d.points[1].options = ['A', 'B']; d.points[1].correctAnswer = 1;
  setType(d, 1, 'task'); setType(d, 1, 'question');
  assert.deepEqual([d.points[1].options, d.points[1].correctAnswer], [['A', 'B'], 1]);
});

test('reorder keeps start/finish fixed and keeps ids and answers', () => {
  const d = draftFromYaml(source);
  assert.equal(canMove(d, 0, 1), false); assert.equal(canMove(d, 2, 3), false);
  assert.ok(movePoint(d, 2, 1));
  assert.deepEqual(d.points.map(p => p.id), ['start', 'rozhlizeni', 'svetove-strany', 'cil']);
  const { yaml } = exportYaml(d, 'x');
  const q = parseGame(yaml).waypoints[2];
  assert.deepEqual([q.id, q.correctAnswer, q.options.length], ['svetove-strany', 1, 3]);
});

test('delete and restore bring back the whole point at its place; deleted id is not reused', () => {
  const d = draftFromYaml(source), before = structuredClone(d.points);
  const deleted = deletePoint(d, d.points[1].uid);
  assert.equal(d.points.length, 3);
  const fresh = addPoint(d, at(50.2), [deleted.point.id]);
  assert.notEqual(fresh.id, deleted.point.id);
  deletePoint(d, fresh.uid); restorePoint(d, deleted);
  assert.deepEqual(d.points, before);
});

test('incomplete drafts are reported per point and field and cannot be exported', () => {
  const d = draftFromYaml(source);
  d.points[2].text = ' '; d.points[1].options[1] = ''; d.points[3].coordDraft = '50.1';
  deletePoint(d, d.points[0].uid);
  const fields = validateDraft(d, 'Spatny nazev').map(e => `${e.uid === 'settings' ? 's' : d.points.findIndex(p => p.uid === e.uid) + 1}:${e.field}`);
  assert.deepEqual(fields, ['s:slug', '1:type', '1:option-1', '2:text', '3:coordinates']);
  assert.ok(exportYaml(d, 'x').errors.length);
  const one = emptyDraft(); addPoint(one, at(50));
  assert.ok(validateDraft(one).some(e => /Start a Cíl/.test(e.message)));
});

test('import → export round trip keeps order, content, types, coordinates and settings', () => {
  const d = draftFromYaml(source.replace('showTarget: false', 'showTarget: true'));
  d.points[1].arrivalRadiusM = 5; d.points[2].extraField = 'zachovat';
  const { yaml, errors } = exportYaml(d, 'lucni-stezka');
  assert.equal(errors, undefined);
  const original = parseGame(source.replace('showTarget: false', 'showTarget: true'));
  original.waypoints[1].arrivalRadiusM = 5; original.waypoints[2].extraField = 'zachovat';
  assert.deepEqual(parseGame(yaml), original);
  assert.throws(() => draftFromYaml('waypoints: ['), /./);
  assert.throws(() => draftFromYaml('arrivalRadiusM: 8\nwaypoints: []'), /start a cíl/);
});

test('close neighbours and coordinate parsing', () => {
  const d = draftFromYaml(source);
  assert.deepEqual(closePairs(d), []);
  Object.assign(d.points[1], at(d.points[0].latitude + 0.0001, d.points[0].longitude));
  assert.deepEqual(closePairs(d).map(p => [p.from, p.to, p.needed]), [[0, 1, 30]]);
  assert.deepEqual(parseCoordinates('48.8078519N, 16.6407364E'), { latitude: 48.8078519, longitude: 16.6407364 });
  assert.deepEqual(parseCoordinates('48.8078519s, 16.6407364w'), { latitude: -48.8078519, longitude: -16.6407364 });
  assert.throws(() => parseCoordinates('91N, 16E'));
});

test('GitHub publish links: prefilled new file, edit of an existing file, long routes without inline content', () => {
  const repo = { owner: 'ja', repo: 'hra', branch: 'main', dir: 'web/games' };
  const yaml = 'waypoints:\n  - text: "Ahoj & čau?"\n';
  const fresh = githubPublish('rybnik', yaml, { repo });
  assert.equal(fresh.path, 'web/games/rybnik.yaml');
  assert.equal(fresh.needsPaste, false);
  const u = new URL(fresh.url);
  assert.equal(u.origin + u.pathname, 'https://github.com/ja/hra/new/main/web/games');
  assert.equal(u.searchParams.get('filename'), 'rybnik.yaml');
  assert.equal(u.searchParams.get('value'), yaml, 'content survives URL encoding exactly');
  assert.equal(fresh.editUrl, 'https://github.com/ja/hra/edit/main/web/games/rybnik.yaml');
  assert.equal(fresh.gameUrl, 'https://ja.github.io/hra/hra/?game=rybnik'); // repository named "hra", player app in its hra/ folder

  const existing = githubPublish('rybnik', yaml, { repo, existing: true });
  assert.equal(existing.url, existing.editUrl);
  assert.equal(existing.needsPaste, true);

  const long = githubPublish('rybnik', 'x'.repeat(20000), { repo });
  assert.equal(new URL(long.url).searchParams.has('value'), false, 'too long for a URL: content goes through the clipboard');
  assert.equal(long.needsPaste, true);
  assert.ok(long.url.length < 8000);
  // GitHub answered 500 to a ~7000-character link and 414 above ~9000 (checked 2026-12-22); stay well below.
  const nearLimit = githubPublish('rybnik', 'x'.repeat(6500), { repo });
  assert.equal(nearLimit.needsPaste, true, 'a link GitHub rejects is never generated');
  assert.ok(githubPublish('rybnik', 'x'.repeat(5000), { repo }).url.length > 5000, 'routes that fit stay prefilled');
  assert.equal(githubPublish('rybnik', 'x'.repeat(5000), { repo }).needsPaste, false);
  assert.equal(new URL(githubPublish('rybnik', yaml).url).pathname.split('/').slice(1, 3).join('/'), 'tvio/bojovka', 'default repository');
});

test('draft storage key is separate from published routes', () => {
  assert.equal(draftStorageKey('rybnik'), 'draft-route:rybnik');
  assert.notEqual(draftStorageKey('rybnik'), 'route:rybnik');
});
