import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseGame, distance, bearing, usable, Arrival, newState, restoreState, answer, score } from '../web/src/core.js';
const source = readFileSync(new URL('../web/games/lucni-stezka.yaml',import.meta.url),'utf8');
const game = parseGame(source), w = { latitude:0,longitude:0 }, p = (meters, timestamp = 100000, accuracy = 10) => ({latitude:meters / 6371000 * 180 / Math.PI,longitude:0,accuracy,timestamp});
test('YAML accepts defaults and rejects invalid coordinates, radius and question', () => {
  assert.equal(game.arrivalRadiusM,15);
  assert.throws(() => parseGame(source.replace('arrivalRadiusM: 15','arrivalRadiusM: 9')), /Poloměr/);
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
