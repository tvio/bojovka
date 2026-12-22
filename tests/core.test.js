import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseGame, distance, bearing, usable, Arrival, newState, restoreState, answer, score, serializeState, routeChanged, normalizeAngle, screenHeading, smoothAngle, rotateVector, gamesIndex, validGamesIndex } from '../web/src/core.js';
const source = readFileSync(new URL('../web/games/lucni-stezka.yaml',import.meta.url),'utf8');
const game = parseGame(source), w = { latitude:0,longitude:0 }, p = (meters, timestamp = 100000, accuracy = 10) => ({latitude:meters / 6371000 * 180 / Math.PI,longitude:0,accuracy,timestamp});
test('YAML accepts defaults and rejects invalid coordinates, radius and question', () => {
  assert.equal(game.arrivalRadiusM,15);
  assert.throws(() => parseGame(source.replace('arrivalRadiusM: 15','arrivalRadiusM: 4')), /Poloměr/);
  assert.equal(parseGame(source.replace('arrivalRadiusM: 15','arrivalRadiusM: 5')).arrivalRadiusM,5);
  assert.equal(parseGame(source.replace('arrivalRadiusM: 15\n','')).arrivalRadiusM,10);
  assert.throws(() => parseGame(source.replace('50.0960','100')), /souřadnice/);
  assert.throws(() => parseGame(source.replace('correctAnswer: 1','correctAnswer: 8')), /odpovědi/);
  assert.throws(() => parseGame(source.replace('id: cil','id: start')), /jedinečné/);
  assert.throws(() => parseGame(source.replace('showDistance: true','showDistance: ano')), /true/);
});
test('distance and bearing', () => { assert.ok(Math.abs(distance(w,p(15)) - 15) < 1e-8); assert.equal(bearing(w,p(15)),0); });
test('arrival boundary and quality limits', () => {
  const a = new Arrival();
  assert.equal(a.update(p(14.999),w,15,100000).auto,true);
  assert.equal(a.update(p(16),w,15,100000).auto,false);
  assert.equal(a.update(p(0,100000,21),w,15,100000).auto,false);
  assert.equal(usable(p(0),110000),true);
  assert.equal(usable(p(0),110001),false);
  assert.equal(usable(p(0,100001),100000),false);
  assert.equal(usable(p(0,100000,NaN),100000),false);
});
test('small radius needs a matching GPS accuracy', () => {
  const a = new Arrival();
  assert.equal(a.update(p(3,100000,8),w,5,100000).auto,false);
  assert.equal(a.update(p(3,101000,5),w,5,101000).auto,true);
  assert.equal(a.update(p(6,102000,5),w,5,102000).auto,false);
  const m = new Arrival();
  for (let t = 100000; t <= 130000; t += 5000) m.update(p(8,t,11),w,5,t);
  assert.equal(m.update(p(8,135000,11),w,5,135000).manual,false);
  for (let t = 140000; t < 170000; t += 5000) m.update(p(8,t,10),w,5,t);
  assert.equal(m.update(p(8,170000,10),w,5,170000).manual,true);
});
test('manual requires continuous fresh near measurements for 30 seconds', () => {
  const a = new Arrival();
  for (let t = 100000; t < 130000; t += 5000) assert.equal(a.update(p(25,t),w,15,t).manual,false);
  assert.equal(a.update(p(25,130000),w,15,130000).manual,true);
  assert.equal(a.update(p(31,131000),w,15,131000).manual,false);
  assert.equal(a.update(p(25,132000),w,15,132000).manual,false);
  a.update(p(25,160000),w,15,160000);
  assert.equal(a.update(p(25,165000),w,15,165000).manual,false);
});
test('stale, inaccurate and repeated positions do not accumulate manual wait', () => {
  const a = new Arrival(); a.update(p(25),w,15,100000);
  assert.equal(a.update(p(25),w,15,130000).manual,false);
  a.update(p(25,140000),w,15,140000); a.update(p(25,145000,21),w,15,145000);
  assert.equal(a.update(p(25,150000),w,15,150000).manual,false);
});
test('complete game, final answer and resume', () => {
  let s = newState(); assert.throws(() => answer(s,game,null,1000));
  s.unlocked = true; answer(s,game,null,1000); assert.equal(s.startedAt,1000);
  s.unlocked = true; s = restoreState(JSON.stringify(s),game); assert.equal(s.unlocked,true);
  answer(s,game,1,2000); assert.throws(() => answer(s,game,0,2001));
  s.unlocked = true; answer(s,game,null,3000);
  s.unlocked = true; answer(s,game,null,4000);
  assert.equal(s.finishedAt,4000); assert.deepEqual(score(s,game),{correct:1,total:1});
  assert.deepEqual(restoreState(JSON.stringify(s),game),s);
  assert.throws(() => restoreState('{"index":99}',game));
});
test('compass heading of the screen top from device orientation', () => {
  assert.equal(screenHeading({ webkitCompassHeading:90 }),90);
  assert.equal(screenHeading({ absolute:true, alpha:90 }),270);
  assert.equal(screenHeading({ absolute:true, alpha:0 }),0);
  assert.equal(screenHeading({ absolute:false, alpha:90 }),null, 'relative alpha drifts and is not a compass');
  assert.equal(screenHeading({ absolute:true, alpha:null }),null);
  assert.equal(screenHeading({ webkitCompassHeading:350 }, 90),80, 'landscape adds the screen angle');
  assert.equal(screenHeading(null),null);
});
test('angles wrap around north when normalized and smoothed', () => {
  assert.equal(normalizeAngle(-90),270); assert.equal(normalizeAngle(720),0);
  assert.equal(smoothAngle(null,370),10);
  assert.equal(smoothAngle(350,10,.5),0, 'takes the short way across north');
  assert.equal(smoothAngle(10,350,.25),5);
  assert.equal(smoothAngle(90,270,1),270);
});
test('screen vector maps into a map turned to the phone heading', () => {
  const near = (v, x, y) => { assert.ok(Math.abs(v.x - x) < 1e-9 && Math.abs(v.y - y) < 1e-9, JSON.stringify(v)); };
  near(rotateVector(0,-1,0),0,-1);
  near(rotateVector(0,-1,90),1,0); // facing east: screen up is map east
  near(rotateVector(0,-1,180),0,1);
  near(rotateVector(1,0,270),0,-1); // facing west: screen right is map north
});
test('optional game title must be non-empty text', () => {
  assert.equal(game.title,'Luční stezka');
  assert.equal(parseGame(source.replace('title: Luční stezka\n','')).title,undefined);
  assert.throws(() => parseGame(source.replace('title: Luční stezka','title: ""')), /Název hry/);
  assert.throws(() => parseGame(source.replace('title: Luční stezka','title: 5')), /Název hry/);
});
test('games index lists valid routes by title and reports broken files', () => {
  const { games, errors } = gamesIndex([
    { slug:'lucni-stezka', text:source },
    { slug:'barak', text:source.replace('title: Luční stezka\n','') },
    { slug:'rozbita', text:'waypoints: []' },
    { slug:'Spatne', text:source },
  ]);
  assert.deepEqual(games,[{ slug:'barak', title:'barak', stations:4 },{ slug:'lucni-stezka', title:'Luční stezka', stations:4 }]);
  assert.equal(errors.length,2); assert.match(errors[0],/^rozbita: /); assert.match(errors[1],/^Spatne: /);
  assert.equal(validGamesIndex({ games }),true);
  assert.equal(validGamesIndex({ games:[{ slug:'../x', title:'x', stations:2 }] }),false);
  assert.equal(validGamesIndex(null),false);
});
// Route variants built from the sample: start, svetove-strany (question, correct 1), rozhlizeni (task), cil.
const edited = change => { const g = structuredClone(game); change(g.waypoints); return g; };
const extra = (id, type = 'task') => ({ id, type, latitude:50.1, longitude:14.4, text:'Nový bod', ...(type === 'question' ? { options:['a','b'], correctAnswer:0 } : {}) });
function playedTo(index, { unlocked = false } = {}) {
  const s = newState();
  for (let i = 0; i < index; i++) { s.unlocked = true; s.arrivals[i] = { manual:false, at:900 + i }; answer(s,game,game.waypoints[i].type === 'question' ? 1 : null,1000 + i); }
  if (unlocked) { s.unlocked = true; s.arrivals[index] = { manual:true, at:999 }; }
  return s;
}
test('saved progress keeps route ids and restores unchanged', () => {
  const s = playedTo(2,{ unlocked:true }), raw = serializeState(s,game);
  assert.deepEqual(JSON.parse(raw).route,['start','svetove-strany','rozhlizeni','cil']);
  assert.equal(routeChanged(raw,game),false);
  assert.deepEqual(restoreState(raw,game),s);
});
test('edited route keeps done stations and answers by id', () => {
  const raw = serializeState(playedTo(2),game);
  const moved = edited(w => { w[1].latitude += .001; w.splice(3,0,extra('novy')); }); // moved answered point, new point ahead
  assert.equal(routeChanged(raw,moved),true);
  const s = restoreState(raw,moved);
  assert.equal(s.index,2); assert.deepEqual(s.answers,[null,1]); assert.deepEqual(s.skipped,[]); assert.equal(s.startedAt,1000);
  assert.deepEqual(s.arrivals,[{ manual:false, at:900 },{ manual:false, at:901 }]);
  assert.equal(moved.waypoints[s.index].id,'rozhlizeni');
});
test('station added behind the player is skipped, deleted done station drops out', () => {
  const behind = restoreState(serializeState(playedTo(3),game),edited(w => w.splice(1,0,extra('pridany','question'))));
  assert.equal(behind.index,4); assert.deepEqual(behind.skipped,[1]); assert.deepEqual(behind.answers,[null,null,1,null]);
  assert.deepEqual(score(behind,edited(w => w.splice(1,0,extra('pridany','question')))),{ correct:1, total:2 });
  const removed = restoreState(serializeState(playedTo(3),game),edited(w => w.splice(1,1)));
  assert.equal(removed.index,2); assert.deepEqual(removed.answers,[null,null]); assert.deepEqual(removed.skipped,[]);
});
test('open station stays open when moved, closes when deleted or overtaken', () => {
  const raw = serializeState(playedTo(2,{ unlocked:true }),game);
  const moved = restoreState(raw,edited(w => { w[2].latitude += .002; }));
  assert.equal(moved.unlocked,true); assert.deepEqual(moved.arrivals[2],{ manual:true, at:999 },'arrival of the open station is kept');
  const deleted = restoreState(raw,edited(w => w.splice(2,1)));
  assert.equal(deleted.unlocked,false); assert.equal(deleted.index,2);
  const inserted = restoreState(raw,edited(w => w.splice(2,0,extra('pred-otevrenym'))));
  assert.equal(inserted.unlocked,false,'a new station now comes first and needs its own arrival'); assert.equal(inserted.index,2);
});
test('changed question answer that no longer fits is skipped, finished game stays finished', () => {
  const s = restoreState(serializeState(playedTo(2),game),edited(w => { w[1].options = ['jediná správná', 'druhá']; w[1].correctAnswer = 0; w[1].options.length = 1; }));
  assert.deepEqual(s.skipped,[1]); assert.deepEqual(s.answers,[null,null]);
  const finished = playedTo(4);
  const after = restoreState(serializeState(finished,game),edited(w => w.splice(3,0,extra('po-cili'))));
  assert.equal(after.index,5); assert.equal(after.finishedAt,1003); assert.deepEqual(after.skipped,[3]);
});
test('legacy progress without route ids is restored as before', () => {
  const legacy = playedTo(1); delete legacy.skipped;
  assert.deepEqual(restoreState(JSON.stringify(legacy),game),{ ...legacy, skipped:[] });
  assert.throws(() => restoreState(JSON.stringify({ ...playedTo(1), route:'x' }),game));
});
