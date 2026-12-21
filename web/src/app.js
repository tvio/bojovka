import { parseGame, distance, bearing, usable, Arrival, newState, restoreState, answer, score } from './core.js';
import { initEditor } from './editor.js';
import { draftStorageKey } from './draft.js';
const $ = s => document.querySelector(s), root = $('#app');
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const params = new URLSearchParams(location.search);
// ?draft=<slug> plays a route saved by the editor's "Hrát koncept" in this browser only.
const isDraft = params.has('draft');
const slug = isDraft ? params.get('draft') : params.get('game') || location.pathname.match(/\/bojovka\/([a-z0-9-]+)\/?$/)?.[1] || 'lucni-stezka';
const mock = params.get('dev') === '1';
let storageWarning = false;
function warnStorage() { if (!storageWarning) { storageWarning = true; const el = document.createElement('div'); el.className = 'storage'; el.textContent = 'Průběh se nedaří uložit. Nezavírej tuto stránku.'; document.body.append(el); } }
function save(key, value) { try { localStorage.setItem(key, value); } catch { warnStorage(); } }
function read(key) { try { return localStorage.getItem(key); } catch { warnStorage(); return null; } }
async function boot() {
  if (params.get('mode') === 'edit' && !params.has('game') && !isDraft) { initEditor(root, null, null); return; }
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error('Neplatný název hry v URL.');
  let text;
  if (isDraft) { text = read(draftStorageKey(slug)); if (!text) throw new Error(`Koncept trasy ${slug} v tomto prohlížeči není. Spusť ho v editoru tlačítkem Hrát koncept.`); }
  else try { const res = await fetch(new URL(`../games/${slug}.yaml`, import.meta.url), { cache: 'no-cache' }); if (!res.ok) throw new Error(`Hra ${slug} nebyla nalezena.`); text = await res.text(); parseGame(text); save(`route:${slug}`, text); }
  catch (err) { text = read(`route:${slug}`); if (!text) throw err; }
  if (params.get('mode') === 'edit') { initEditor(root, text, slug, { fromDraft: isDraft }); return; }
  const game = parseGame(text);
  const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(game))))].map(n => n.toString(16).padStart(2,'0')).join('');
  const stateKey = `progress:${mock ? 'mock' : 'real'}:${isDraft ? 'draft:' : ''}${slug}:${digest}`;
  let state = newState(), recovered = false;
  const saved = read(stateKey);
  if (saved) { try { state = restoreState(saved, game); } catch { recovered = true; } }
  const persist = () => save(stateKey, JSON.stringify(state));
  root.innerHTML = `<div id="map" class="map" aria-label="Mapa bojovky"></div>
    <header class="top"><div class="row between"><h1>${esc(slug)}</h1><span id="time" class="time">00:00</span></div><small id="progress"></small><div id="status" class="status" role="status">Čekám na polohu…</div><div id="offline" class="status"></div></header>
    <nav class="toolbar" aria-label="Ovládání mapy"><button id="center" aria-label="Vycentrovat na hráče">◎ Moje poloha</button><button id="orientation">Směr: sever</button><button id="retry">Povolit polohu</button></nav>
    <div class="bottom"><div class="compass" aria-label="Kompas"><span class="north">S</span><span class="east">V</span><span class="south">J</span><span class="west">Z</span><div id="arrow" class="arrow">↑</div></div><section class="navcard"><small id="target"></small><div id="distance" class="distance">—</div><button id="hint" class="secondary">Nápověda</button><button id="manual" hidden>Jsem na místě</button><button id="reopen" hidden>Otevřít stanoviště</button></section></div>
    <dialog id="station"></dialog><dialog id="hintDialog"><h2>Nápověda</h2><p class="prose" id="hintText"></p><button id="closeHint">Zavřít</button></dialog>`;
  if (recovered) { const el = document.createElement('p'); el.className = 'notice'; el.textContent = 'Uložený průběh je poškozený. Hra začíná znovu.'; $('.top').append(el); }
  const map = L.map('map', { zoomControl: true }).setView([game.waypoints[0].latitude, game.waypoints[0].longitude], 17);
  let tilesFailed = false;
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).on('tileerror', () => { tilesFailed = true; offline(); }).addTo(map);
  const visited = L.layerGroup().addTo(map);
  let player, accuracyCircle, targetMarker, position = null, visibleSince = Date.now(), startedWatching = Date.now(), watchId = null, errorText = '', heading = null, headingAt = 0, useCompass = false, follow = true;
  const arrival = new Arrival();
  let mockPosition = { latitude: game.waypoints[0].latitude - .00035, longitude: game.waypoints[0].longitude }, walking = false, mockError = '';
  function current() { return game.waypoints[state.index]; }
  // Online/offline listeners live only as long as the game screen; finish() aborts them.
  const gameEvents = new AbortController();
  function offline() { const el = $('#offline'); if (el) el.textContent = !navigator.onLine || tilesFailed ? 'Mapa může chybět. Šipka a načtená hra fungují dál.' : ''; }
  addEventListener('online', () => { tilesFailed = false; offline(); }, { signal: gameEvents.signal }); addEventListener('offline', offline, { signal: gameEvents.signal }); offline();
  map.on('dragstart', () => { follow = false; });
  $('#center').onclick = () => { follow = true; if (position) map.setView([position.latitude, position.longitude], map.getZoom()); };
  function displayProgress() {
    $('#progress').textContent = `Stanoviště ${Math.min(state.index + 1, game.waypoints.length)} z ${game.waypoints.length}${isDraft ? ' · KONCEPT' : ''}${mock ? ' · TESTOVACÍ REŽIM' : ''}`;
    $('#target').textContent = current()?.title || current()?.id || 'Hotovo';
    visited.clearLayers();
    game.waypoints.slice(0, state.index).forEach(w => L.circleMarker([w.latitude, w.longitude], { radius: 7, color: '#247548', fillOpacity: .85 }).bindTooltip(esc(w.title || w.id)).addTo(visited));
    if (targetMarker) map.removeLayer(targetMarker);
    if ((game.showTarget || mock) && current()) targetMarker = L.circle([current().latitude, current().longitude], { radius: current().arrivalRadiusM ?? game.arrivalRadiusM, color: '#245edb' }).addTo(map);
  }
  function stopWatch() { if (watchId !== null) navigator.geolocation?.clearWatch(watchId); watchId = null; }
  function startWatch() {
    stopWatch(); position = null; arrival.reset(); startedWatching = Date.now(); errorText = '';
    if (mock) return;
    if (!isSecureContext) { errorText = 'Poloha vyžaduje HTTPS nebo localhost.'; return; }
    if (!navigator.geolocation) { errorText = 'Tento prohlížeč nepodporuje určování polohy.'; return; }
    watchId = navigator.geolocation.watchPosition(p => receive({ ...p.coords.toJSON?.(), latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy, timestamp: p.timestamp }), e => { position = null; errorText = ({ 1:'Povol polohu v nastavení prohlížeče a telefonu, potom zkus znovu.', 2:'Poloha není dostupná. Zkontroluj určování polohy.', 3:'Získání polohy trvá déle. Čekám na další měření.' })[e.code] || 'Polohu se nepodařilo získat.'; arrival.reset(); }, { enableHighAccuracy:true, maximumAge:0, timeout:15000 });
    $('#retry').textContent = 'Zkusit polohu znovu';
  }
  $('#retry').onclick = startWatch;
  function receive(p) {
    if (document.hidden || p.timestamp < visibleSince || state.finishedAt !== null) return;
    if (!Number.isFinite(p.latitude) || Math.abs(p.latitude) > 90 || !Number.isFinite(p.longitude) || Math.abs(p.longitude) > 180 || !Number.isFinite(p.accuracy) || p.accuracy <= 0 || !Number.isFinite(p.timestamp)) { arrival.reset(); return; }
    position = p; errorText = '';
    const latlng = [p.latitude, p.longitude];
    if (!player) { accuracyCircle = L.circle(latlng, { radius:p.accuracy,color:'#245edb',weight:1,fillOpacity:.08 }).addTo(map); player = L.circleMarker(latlng, { radius:8,color:'white',weight:3,fillColor:'#245edb',fillOpacity:1 }).addTo(map); }
    else { player.setLatLng(latlng); accuracyCircle.setLatLng(latlng).setRadius(p.accuracy); }
    if (follow) map.panTo(latlng);
    tick();
  }
  function unlock(manual = false) {
    if (state.unlocked || !current()) return;
    state.unlocked = true; state.arrivals[state.index] = { manual, at:Date.now() }; persist(); arrival.reset(); showStation();
  }
  function checkArrival(now) { return current() && !document.hidden && position?.timestamp >= visibleSince ? arrival.update(position, current(), current().arrivalRadiusM ?? game.arrivalRadiusM, now) : (arrival.reset(), { auto:false,manual:false }); }
  $('#manual').onclick = () => { if (checkArrival(Date.now()).manual) unlock(true); };
  $('#reopen').onclick = showStation;
  $('#hint').onclick = () => { $('#hintText').textContent = current()?.hint || 'Nápověda není k dispozici, snaž se víc.'; $('#hintDialog').showModal(); };
  $('#closeHint').onclick = () => $('#hintDialog').close();
  function showStation() {
    if (!state.unlocked || !current()) return;
    const w = current(), dialog = $('#station');
    dialog.innerHTML = `<div class="eyebrow">${esc(w.type === 'question' ? 'Otázka' : w.type === 'task' ? 'Úkol' : w.type === 'start' ? 'Start' : 'Cíl')} · ${state.index + 1}/${game.waypoints.length}</div><h2>${esc(w.title || w.id)}</h2><p class="prose">${esc(w.text)}</p><form id="answerForm">${w.type === 'question' ? w.options.map((o,i) => `<label class="option"><input type="radio" name="answer" value="${i}" required><span>${esc(o)}</span></label>`).join('') + '<small>Odpověď je konečná. Výsledek uvidíš v cíli.</small>' : ''}<button type="submit">${({start:'Vyrazit na cestu',finish:'Dokončit a vyhodnotit',task:'Úkol splněn',question:'Odeslat odpověď'})[w.type]}</button><button type="button" class="secondary" id="backMap">Zpět na mapu</button></form>`;
    $('#backMap').onclick = () => dialog.close();
    $('#answerForm').onsubmit = event => {
      event.preventDefault();
      const value = w.type === 'question' ? Number(new FormData(event.target).get('answer')) : null;
      answer(state,game,value,Date.now()); persist(); dialog.close(); arrival.reset(); displayProgress();
      if (state.finishedAt !== null) finish(); else tick();
    };
    if (!dialog.open) dialog.showModal();
  }
  function duration(ms) { const s = Math.max(0,Math.floor(ms / 1000)); return `${Math.floor(s / 60).toString().padStart(2,'0')}:${(s % 60).toString().padStart(2,'0')}`; }
  function finish() {
    stopWatch(); clearInterval(timer); wake?.release(); gameEvents.abort();
    try { map.remove(); } catch {}
    const result = score(state,game);
    root.innerHTML = `<section class="summary"><div class="eyebrow">Bojovka dokončena${mock ? ' · test' : ''}</div><h1>${esc(slug)}</h1><h2>Cesta je za tebou!</h2><div class="score">${result.correct} / ${result.total}</div><p>Správné odpovědi · čas <strong>${duration(state.finishedAt - state.startedAt)}</strong></p>${game.waypoints.map((w,i) => w.type === 'question' ? `<div class="result"><strong>${esc(w.title || w.id)}</strong><p>Tvoje odpověď: ${esc(w.options[state.answers[i]])}<br>Správná odpověď: ${esc(w.options[w.correctAnswer])}</p></div>` : '').join('')}<p class="muted">Splněné úkoly: ${game.waypoints.filter(w => w.type === 'task').length}. Ruční příchody: ${state.arrivals.filter(a => a?.manual).length}.</p><button id="restart">Hrát znovu</button> <a class="button secondary" href="?mode=edit&${isDraft ? 'draft' : 'game'}=${encodeURIComponent(slug)}">Editor trasy</a></section>`;
    $('#restart').onclick = () => { if (confirm('Smazat tento průběh a začít znovu?')) { save(stateKey, JSON.stringify(newState())); location.reload(); } };
  }
  function tick() {
    if (state.finishedAt !== null) return;
    const now = Date.now(), age = now - (position?.timestamp ?? startedWatching);
    const stale = age > 10000;
    let status = errorText || (!position ? 'Čekám na polohu…' : `Přesnost ±${Math.round(position.accuracy)} m · před ${Math.max(0,Math.floor(age / 1000))} s`);
    if (age >= 30000) status += ' · Nedaří se určit aktuální polohu. Zkontroluj oprávnění a přesuň se na otevřenější místo.';
    else if (stale) status += ' · Poloha je zastaralá.';
    const needed = current() ? current().arrivalRadiusM ?? game.arrivalRadiusM : Infinity, imprecise = position?.accuracy > needed;
    if (!(age >= 30000) && !stale && imprecise) status += ` · Poloha je nepřesná (stanoviště potřebuje ±${needed} m), přesuň se na otevřenější místo.`;
    $('#status').textContent = status; $('#status').classList.toggle('warn', stale || !!errorText || imprecise);
    $('#time').textContent = duration(state.startedAt === null ? 0 : now - state.startedAt);
    if (useCompass && now - headingAt > 5000) { useCompass = false; $('#orientation').textContent = 'Kompas nedostupný · sever'; }
    if (position && current()) {
      const d = distance(position,current());
      $('#distance').textContent = game.showDistance === false ? (d <= 30 ? 'Už jsi blízko' : d <= 100 ? 'Blížíš se' : 'Pokračuj') : `${Math.round(d)} m`;
      $('#arrow').style.transform = `rotate(${bearing(position,current()) - (useCompass ? heading : 0)}deg)`;
      $('#arrow').style.opacity = usable(position,now) ? String(.45 + .55 * Math.max(0, 1 - d / 300)) : '.25';
    }
    const check = checkArrival(now);
    $('#manual').hidden = state.unlocked || !check.manual;
    $('#reopen').hidden = !state.unlocked;
    if (!state.unlocked && check.auto) unlock();
  }
  function orientation(event) {
    let h = Number.isFinite(event.webkitCompassHeading) ? event.webkitCompassHeading : event.absolute && Number.isFinite(event.alpha) ? (360 - event.alpha) % 360 : null;
    if (h === null) return;
    // Heading of the top edge of the displayed screen; map remains north-up.
    h = (h + (screen.orientation?.angle ?? window.orientation ?? 0) + 360) % 360;
    heading = heading === null ? h : (heading + .25 * ((h - heading + 540) % 360 - 180) + 360) % 360; headingAt = Date.now();
  }
  addEventListener('deviceorientationabsolute',orientation); addEventListener('deviceorientation',orientation);
  $('#orientation').onclick = async () => {
    if (useCompass) { useCompass = false; $('#orientation').textContent = 'Směr: sever'; return; }
    try { if (typeof window.DeviceOrientationEvent?.requestPermission === 'function' && await DeviceOrientationEvent.requestPermission() !== 'granted') throw new Error(); }
    catch { $('#orientation').textContent = 'Kompas nepovolen · sever'; return; }
    if (heading === null || Date.now() - headingAt > 5000) { $('#orientation').textContent = 'Kompas nedostupný · zkus znovu'; return; }
    useCompass = true; $('#orientation').textContent = 'Směr: telefon';
  };
  let wake;
  async function requestWake() { try { if (!document.hidden && navigator.wakeLock && state.finishedAt === null) wake = await navigator.wakeLock.request('screen'); } catch {} }
  document.addEventListener('visibilitychange', () => { arrival.reset(); if (!document.hidden) { visibleSince = Date.now(); position = null; startedWatching = visibleSince; requestWake(); } });
  if (mock) {
    $('#retry').hidden = true;
    const panel = document.createElement('details'); panel.className = 'dev'; panel.open = true;
    panel.innerHTML = `<summary>Simulace GPS</summary><p>Kliknutí do mapy přesune hráče.</p><label>Přesnost (m) <input id="mockAccuracy" type="number" min="1" value="8"></label><label>Stáří (s) <input id="mockAge" type="number" min="0" value="0"></label><label>Signál <select id="mockError"><option value="">V pořádku</option><option value="pause">Výpadek</option><option value="permission">Zamítnutý</option></select></label><button id="walk">Jít po trase (5 km/h)</button><button id="teleport">Na aktuální bod</button>`;
    root.append(panel);
    map.on('click',e => { mockPosition = { latitude:e.latlng.lat,longitude:e.latlng.lng }; emitMock(); });
    $('#mockError').onchange = e => { mockError = e.target.value; if (mockError) { position = null; errorText = mockError === 'permission' ? 'Povol polohu v nastavení prohlížeče a telefonu.' : 'Simulovaný výpadek polohy.'; arrival.reset(); } };
    $('#walk').onclick = () => { walking = !walking; $('#walk').textContent = walking ? 'Zastavit chůzi' : 'Jít po trase (5 km/h)'; };
    $('#teleport').onclick = () => { if (current()) { mockPosition = { latitude:current().latitude,longitude:current().longitude }; emitMock(); } };
  }
  function emitMock() {
    if (mockError || document.hidden || state.finishedAt !== null) return;
    if (walking && current() && !state.unlocked) { const d = distance(mockPosition,current()), f = Math.min(1, (5 / 3.6) / Math.max(d,.001)); mockPosition.latitude += (current().latitude - mockPosition.latitude) * f; mockPosition.longitude += (current().longitude - mockPosition.longitude) * f; }
    receive({ ...mockPosition, accuracy:Number($('#mockAccuracy').value), timestamp:Date.now() - Number($('#mockAge').value) * 1000 });
  }
  const timer = setInterval(() => { if (mock) emitMock(); tick(); },1000);
  displayProgress(); startWatch(); requestWake();
  if (state.finishedAt !== null) finish(); else if (state.unlocked) showStation();
}
boot().catch(err => { root.innerHTML = `<section class="errorpage"><h1>Hru se nepodařilo otevřít</h1><p>${esc(err.message)}</p><a class="button" href="?game=lucni-stezka">Otevřít ukázkovou hru</a></section>`; });
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register(new URL('../sw.js',import.meta.url)).catch(() => {});
