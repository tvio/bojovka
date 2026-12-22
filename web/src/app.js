import { parseGame, distance, bearing, usable, Arrival, newState, restoreState, serializeState, routeChanged, answer, score, screenHeading, smoothAngle, rotateVector } from './core.js';
import { initEditor } from './editor.js';
import { draftStorageKey } from './draft.js';
import { showHome } from './home.js';
const $ = s => document.querySelector(s), root = $('#app');
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const params = new URLSearchParams(location.search);
// ?draft=<slug> plays a route saved by the editor's "Hrát koncept" in this browser only.
const isDraft = params.has('draft');
const pathSlug = location.pathname.match(/\/bojovka\/([a-z0-9-]+)\/?$/)?.[1];
const slug = isDraft ? params.get('draft') : params.get('game') || (pathSlug === 'hra' || pathSlug === 'admin' ? null : pathSlug) || null;
// hra/ is the player's app, admin/ the organizer's; each folder has its own manifest scope, so they install as two apps.
const area = document.documentElement.dataset.area === 'admin' ? 'admin' : 'player';
const mock = params.get('dev') === '1';
let storageWarning = false;
function warnStorage() { if (!storageWarning) { storageWarning = true; const el = document.createElement('div'); el.className = 'storage'; el.textContent = 'Průběh se nedaří uložit. Nezavírej tuto stránku.'; document.body.append(el); } }
function save(key, value) { try { localStorage.setItem(key, value); } catch { warnStorage(); } }
function read(key) { try { return localStorage.getItem(key); } catch { warnStorage(); return null; } }
async function boot() {
  if (params.get('mode') === 'edit' && !params.has('game') && !isDraft) { initEditor(root, null, null); return; }
  if (slug === null) { await showHome(root, area); return; }
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error('Neplatný název hry v URL.');
  let text;
  if (isDraft) { text = read(draftStorageKey(slug)); if (!text) throw new Error(`Koncept trasy ${slug} v tomto prohlížeči není. Spusť ho v editoru tlačítkem Hrát koncept.`); }
  else try { const res = await fetch(new URL(`../games/${slug}.yaml`, import.meta.url), { cache: 'no-cache' }); if (!res.ok) throw new Error(`Hra ${slug} nebyla nalezena.`); text = await res.text(); parseGame(text); save(`route:${slug}`, text); }
  catch (err) { text = read(`route:${slug}`); if (!text) throw err; }
  if (params.get('mode') === 'edit') { initEditor(root, text, slug, { fromDraft: isDraft }); return; }
  const game = parseGame(text), title = game.title?.trim() || slug;
  document.title = `${title} · Bojovka`;
  // Progress is kept per game and mode (and separately for drafts). It stores the waypoint ids, so it survives route edits.
  const stateKey = `progress:${mock ? 'mock' : 'real'}:${isDraft ? 'draft:' : ''}${slug}`;
  let state = newState(), recovered = false, rebased = false, saved = read(stateKey);
  if (!saved) {
    // Progress saved before 2026-12-22 was keyed by a hash of the route content and has no ids: take it over if the route is unchanged.
    const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(game))))].map(n => n.toString(16).padStart(2,'0')).join('');
    saved = read(`${stateKey}:${digest}`);
  }
  if (saved) { try { rebased = routeChanged(saved, game); state = restoreState(saved, game); } catch { recovered = true; } }
  const persist = () => save(stateKey, serializeState(state, game));
  if (saved && !recovered) persist();
  root.innerHTML = `<div class="mapwrap"><div id="map" class="map" aria-label="Mapa bojovky"></div></div><div id="mapAttribution" class="mapattribution"></div>
    <header class="top"><div class="row between"><h1>${esc(title)}</h1><span id="time" class="time">00:00</span></div><small id="progress"></small><div id="status" class="status" role="status">Čekám na polohu…</div><div id="offline" class="status"></div><div id="compassNote" class="status warn" role="status" hidden></div><div id="routeUpdate" class="notice routeupdate" role="status" hidden>Trasa byla upravena. <button id="loadUpdate">Načíst novou verzi</button></div>
    <nav class="mapbar" aria-label="Ovládání mapy"><button id="center" title="Vycentrovat mapu na moji polohu">◎ Poloha</button><button id="orientation" aria-pressed="false">Mapa: sever</button><button id="zoomOut" aria-label="Oddálit mapu">−</button><button id="zoomIn" aria-label="Přiblížit mapu">+</button><button id="retry" hidden>Zkusit polohu znovu</button></nav></header>
    <div class="bottom"><div class="compass" aria-label="Kompas"><div class="rose"><span class="north">S</span><span class="east">V</span><span class="south">J</span><span class="west">Z</span></div><div id="arrow" class="arrow">↑</div></div><section class="navcard"><small id="target"></small><div id="distance" class="distance">—</div><button id="hint" class="secondary">Nápověda</button><button id="manual" hidden>Jsem na místě</button><button id="reopen" hidden>Otevřít stanoviště</button></section></div>
    <dialog id="station"></dialog><dialog id="hintDialog"><h2>Nápověda</h2><p class="prose" id="hintText"></p><button id="closeHint">Zavřít</button></dialog>`;
  if (recovered) { const el = document.createElement('p'); el.className = 'notice'; el.textContent = 'Uložený průběh je poškozený. Hra začíná znovu.'; $('.top').append(el); }
  else if (rebased) {
    const el = document.createElement('p'), skipped = state.skipped.length;
    el.className = 'notice'; el.textContent = `Trasa byla upravena. Tvůj postup zůstal zachovaný${skipped ? `, ${skipped === 1 ? 'jedno stanoviště za tebou se přeskočí' : `${skipped} stanoviště za tebou se přeskočí`}` : ''}.`;
    $('.top').append(el); setTimeout(() => el.remove(), 15000);
  }
  const map = L.map('map', { zoomControl: false, attributionControl: false }).setView([game.waypoints[0].latitude, game.waypoints[0].longitude], 17);
  // Controls live outside the map element, because the map element itself rotates with the phone.
  $('#zoomIn').onclick = () => map.zoomIn(); $('#zoomOut').onclick = () => map.zoomOut();
  $('#mapAttribution').append(L.control.attribution().addTo(map).getContainer());
  let tilesFailed = false;
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).on('tileerror', () => { tilesFailed = true; offline(); }).addTo(map);
  const visited = L.layerGroup().addTo(map);
  let player, accuracyCircle, targetMarker, position = null, visibleSince = Date.now(), startedWatching = Date.now(), watchId = null, errorText = '', heading = null, headingAt = 0, follow = true;
  const arrival = new Arrival();
  let mockPosition = { latitude: game.waypoints[0].latitude - .00035, longitude: game.waypoints[0].longitude }, walking = false, mockError = '', mockCompassTick = () => {};
  function current() { return game.waypoints[state.index]; }
  // Online/offline listeners live only as long as the game screen; finish() aborts them.
  const gameEvents = new AbortController();
  function offline() { const el = $('#offline'); if (el) el.textContent = !navigator.onLine || tilesFailed ? 'Mapa může chybět. Šipka a načtená hra fungují dál.' : ''; }
  addEventListener('online', () => { tilesFailed = false; offline(); }, { signal: gameEvents.signal }); addEventListener('offline', offline, { signal: gameEvents.signal }); offline();
  map.on('dragstart', () => { follow = false; });
  // Map orientation: 'phone' turns the map with the compass (default, children do not keep the phone pointing north), 'north' keeps north up.
  let orientationChoice = read('pref:mapOrientation') === 'north' ? 'north' : 'phone', rotation = 0, rotationFrame = 0, compassDenied = false;
  // iOS Safari sends compass data only after DeviceOrientationEvent.requestPermission() from a tap.
  let compassNeedsTap = typeof window.DeviceOrientationEvent?.requestPermission === 'function';
  const compassLive = () => heading !== null && Date.now() - headingAt <= 5000;
  const rotating = () => orientationChoice === 'phone' && compassLive();
  function sizeMap() {
    // A rotated map must be a square covering the screen diagonal, otherwise its corners show empty background.
    const el = $('#map'); if (!el) return;
    const turned = rotating(), side = Math.ceil(Math.hypot(innerWidth, innerHeight));
    if (el.classList.contains('rotating') === turned && (!turned || el.style.getPropertyValue('--side') === `${side}px`)) return;
    el.classList.toggle('rotating', turned); el.style.setProperty('--side', `${side}px`);
    map.invalidateSize({ animate: false });
  }
  function applyRotation() {
    rotationFrame = 0;
    if (state.finishedAt !== null || !$('#map')) return;
    sizeMap();
    rotation = rotating() ? heading : 0;
    $('#map').style.transform = rotation ? `rotate(${-rotation}deg)` : '';
    $('.compass').style.setProperty('--heading', rotation);
    if (position && current()) $('#arrow').style.transform = `rotate(${bearing(position,current()) - rotation}deg)`;
  }
  const scheduleRotation = () => { if (!rotationFrame) rotationFrame = requestAnimationFrame(applyRotation); };
  addEventListener('resize', scheduleRotation, { signal: gameEvents.signal });
  // Leaflet moves the map by the raw finger offset; inside the rotated element it must be turned back to the screen direction.
  map.dragging._draggable.on('predrag', function () {
    if (!rotation) return;
    const scale = this._parentScale, d = this._newPos.subtract(this._startPos), v = rotateVector(d.x * scale.x, d.y * scale.y, rotation);
    this._newPos = this._startPos.add(L.point(v.x, v.y));
  });
  // Leaflet only zooms around the fingers correctly without rotation.
  const zoomAround = () => { const value = rotation ? 'center' : true; map.options.touchZoom = map.options.scrollWheelZoom = map.options.doubleClickZoom = value; };
  ['touchstart','wheel','dblclick'].forEach(type => $('#map').addEventListener(type, zoomAround, { capture: true, passive: true }));
  function screenToLatLng(clientX, clientY) {
    const v = rotateVector(clientX - innerWidth / 2, clientY - innerHeight / 2, rotation), size = map.getSize();
    return map.containerPointToLatLng([size.x / 2 + v.x, size.y / 2 + v.y]);
  }
  function displayOrientation() {
    const button = $('#orientation'); if (!button) return;
    const live = compassLive();
    const [label, title] = orientationChoice === 'north' ? ['Mapa: sever', 'Sever je nahoře. Klepni pro otáčení mapy s telefonem.'] : live ? ['Mapa: telefon', 'Mapa se otáčí s telefonem. Klepni pro sever nahoře.'] : compassDenied ? ['Kompas nepovolen', 'Kompas není povolený, sever je nahoře. Klepni pro nový pokus.'] : compassNeedsTap ? ['Zapnout kompas', 'Klepni a povol kompas, mapa se pak bude otáčet s telefonem.'] : ['Bez kompasu', 'Telefon neposílá data kompasu, sever je nahoře.'];
    button.textContent = label; button.title = title;
    button.setAttribute('aria-pressed', String(orientationChoice === 'phone' && live));
    scheduleRotation();
  }
  $('#center').onclick = () => { follow = true; if (position) map.setView([position.latitude, position.longitude], map.getZoom()); };
  function displayProgress() {
    $('#progress').textContent = `Stanoviště ${Math.min(state.index + 1, game.waypoints.length)} z ${game.waypoints.length}${isDraft ? ' · KONCEPT' : ''}${mock ? ' · TESTOVACÍ REŽIM' : ''}`;
    $('#target').textContent = current()?.title || current()?.id || 'Hotovo';
    visited.clearLayers();
    game.waypoints.slice(0, state.index).forEach((w, i) => !state.skipped.includes(i) && L.circleMarker([w.latitude, w.longitude], { radius: 7, color: '#247548', fillOpacity: .85 }).bindTooltip(esc(w.title || w.id)).addTo(visited));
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
  // Arrival signal: on a long clear path the player does not watch the screen. Browsers allow sound only after a tap
  // on the page and play nothing while it is hidden (locked phone), so the audio context is unlocked by any tap.
  let audio = null;
  function unlockAudio() {
    try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume().catch(() => {}); } catch { audio = null; }
  }
  addEventListener('pointerdown', unlockAudio, { signal: gameEvents.signal, capture: true }); addEventListener('keydown', unlockAudio, { signal: gameEvents.signal, capture: true });
  function signalArrival() {
    try { navigator.vibrate?.([300, 120, 300]); } catch {}
    if (audio?.state !== 'running') return;
    const t = audio.currentTime;
    for (const [frequency, delay] of [[880, 0], [1320, .2], [1760, .4]]) {
      const tone = audio.createOscillator(), gain = audio.createGain();
      tone.frequency.value = frequency;
      gain.gain.setValueAtTime(.0001, t + delay); gain.gain.exponentialRampToValueAtTime(.5, t + delay + .02); gain.gain.exponentialRampToValueAtTime(.0001, t + delay + .3);
      tone.connect(gain).connect(audio.destination); tone.start(t + delay); tone.stop(t + delay + .32);
    }
  }
  function unlock(manual = false) {
    if (state.unlocked || !current()) return;
    if (!manual) signalArrival();
    state.unlocked = true; state.arrivals[state.index] = { manual, at:Date.now() }; persist(); arrival.reset(); showStation();
  }
  function checkArrival(now) { return current() && !document.hidden && position?.timestamp >= visibleSince ? arrival.update(position, current(), current().arrivalRadiusM ?? game.arrivalRadiusM, now) : (arrival.reset(), { auto:false,manual:false }); }
  $('#manual').onclick = () => { if (checkArrival(Date.now()).manual) unlock(true); };
  $('#reopen').onclick = showStation;
  // A reached station stays open until it is solved: a mistaken close made players walk on and come back later.
  $('#station').addEventListener('cancel', event => event.preventDefault());
  // Android back may still close it (browsers ignore repeated cancel prevention), so reopen anything still unsolved.
  $('#station').addEventListener('close', () => setTimeout(() => { if (state.unlocked && state.finishedAt === null && $('#station') && !$('#station').open) showStation(); }));
  $('#hint').onclick = () => { $('#hintText').textContent = current()?.hint || 'Nápověda není k dispozici, snaž se víc.'; $('#hintDialog').showModal(); };
  $('#closeHint').onclick = () => $('#hintDialog').close();
  function showStation() {
    if (!state.unlocked || !current()) return;
    const w = current(), dialog = $('#station');
    dialog.innerHTML = `<div class="eyebrow">${esc(w.type === 'question' ? 'Otázka' : w.type === 'task' ? 'Úkol' : w.type === 'start' ? 'Start' : 'Cíl')} · ${state.index + 1}/${game.waypoints.length}</div><h2>${esc(w.title || w.id)}</h2><p class="prose">${esc(w.text)}</p><form id="answerForm">${w.type === 'question' ? w.options.map((o,i) => `<label class="option"><input type="radio" name="answer" value="${i}" required><span>${esc(o)}</span></label>`).join('') + '<small>Odpověď je konečná. Výsledek uvidíš v cíli.</small>' : ''}<button type="submit">${({start:'Vyrazit na cestu',finish:'Dokončit a vyhodnotit',task:'Úkol splněn',question:'Odeslat odpověď'})[w.type]}</button></form>`;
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
    stopWatch(); clearInterval(timer); audio?.close().catch(() => {}); cancelAnimationFrame(rotationFrame); clearTimeout(compassNoteTimer); wake?.release(); gameEvents.abort();
    try { map.remove(); } catch {}
    const result = score(state,game);
    root.innerHTML = `<section class="summary"><div class="eyebrow">Bojovka dokončena${mock ? ' · test' : ''}</div><h1>${esc(title)}</h1><h2>Cesta je za tebou!</h2><div class="score">${result.correct} / ${result.total}</div><p>Správné odpovědi · čas <strong>${duration(state.finishedAt - state.startedAt)}</strong></p>${game.waypoints.map((w,i) => w.type === 'question' ? `<div class="result"><strong>${esc(w.title || w.id)}</strong><p>Tvoje odpověď: ${state.skipped.includes(i) ? 'přeskočeno (stanoviště přibylo nebo se změnilo během hry)' : esc(w.options[state.answers[i]])}<br>Správná odpověď: ${esc(w.options[w.correctAnswer])}</p></div>` : '').join('')}<p class="muted">Splněné úkoly: ${game.waypoints.filter((w, i) => w.type === 'task' && !state.skipped.includes(i)).length}.${state.skipped.length ? ` Přeskočená stanoviště: ${state.skipped.length}.` : ''} Ruční příchody: ${state.arrivals.filter(a => a?.manual).length}.</p><button id="restart">Hrát znovu</button> <a class="button secondary" href="./">${area === 'admin' ? 'Správa tras' : 'Výběr bojovek'}</a></section>`;
    $('#restart').onclick = () => { if (confirm('Smazat tento průběh a začít znovu?')) { save(stateKey, serializeState(newState(), game)); location.reload(); } };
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
    $('#retry').hidden = mock || !(errorText || stale);
    $('#status').textContent = status; $('#status').classList.toggle('warn', stale || !!errorText || imprecise);
    $('#time').textContent = duration(state.startedAt === null ? 0 : now - state.startedAt);
    displayOrientation();
    if (position && current()) {
      const d = distance(position,current());
      $('#distance').textContent = game.showDistance === false ? (d <= 30 ? 'Už jsi blízko' : d <= 100 ? 'Blížíš se' : 'Pokračuj') : `${Math.round(d)} m`;
      $('#arrow').style.transform = `rotate(${bearing(position,current()) - rotation}deg)`;
      $('#arrow').style.opacity = usable(position,now) ? String(.45 + .55 * Math.max(0, 1 - d / 300)) : '.25';
    }
    const check = checkArrival(now);
    $('#manual').hidden = state.unlocked || !check.manual;
    $('#reopen').hidden = !state.unlocked;
    if (!state.unlocked && check.auto) unlock();
  }
  function receiveHeading(h, smooth = true) {
    if (state.finishedAt !== null) return;
    const wasLive = compassLive();
    compassNeedsTap = compassDenied = false; heading = smooth ? smoothAngle(wasLive ? heading : null, h) : h; headingAt = Date.now();
    if (!wasLive) { $('#compassNote').hidden = true; displayOrientation(); } else if (orientationChoice === 'phone') scheduleRotation();
  }
  function orientation(event) {
    const h = screenHeading(event, screen.orientation?.angle ?? window.orientation ?? 0);
    if (h !== null) receiveHeading(h);
  }
  let compassNoteTimer;
  function explainMissingCompass() {
    // A tap that changes nothing looks broken; say why the map stays north-up.
    clearTimeout(compassNoteTimer);
    compassNoteTimer = setTimeout(() => {
      const note = $('#compassNote'); if (!note || compassLive()) return;
      note.textContent = compassDenied ? 'Kompas není povolený. Povol pohybové senzory v nastavení prohlížeče, mapa zatím zůstává se severem nahoře.' : mock ? 'Počítač nemá kompas. V panelu Simulace GPS zapni Kompas a nastav směr telefonu.' : 'Telefon neposílá data kompasu, mapa zůstává se severem nahoře. Šipka i hra fungují dál.';
      note.hidden = false;
      compassNoteTimer = setTimeout(() => { if ($('#compassNote')) $('#compassNote').hidden = true; }, 6000);
    }, compassDenied ? 0 : 1500); // data usually start right after the permission is granted
  }
  addEventListener('deviceorientationabsolute', orientation, { signal: gameEvents.signal }); addEventListener('deviceorientation', orientation, { signal: gameEvents.signal });
  $('#orientation').onclick = async () => {
    if (orientationChoice === 'phone' && compassLive()) orientationChoice = 'north';
    else {
      orientationChoice = 'phone';
      try { if (typeof window.DeviceOrientationEvent?.requestPermission === 'function') compassDenied = await DeviceOrientationEvent.requestPermission() !== 'granted'; }
      catch { compassDenied = true; }
      if (!compassDenied) compassNeedsTap = false;
    }
    save('pref:mapOrientation', orientationChoice); displayOrientation();
    if (orientationChoice === 'phone' && !compassLive()) explainMissingCompass();
  };
  // The organizer may edit the route during the game. Offer the new version instead of swapping it under the player;
  // the reload keeps the progress because it is matched by waypoint ids.
  const UPDATE_CHECK_MS = 120000, gameJson = JSON.stringify(game);
  let lastUpdateCheck = Date.now(), checkingUpdate = false;
  async function checkForUpdate() {
    if (checkingUpdate || document.hidden || state.finishedAt !== null) return;
    checkingUpdate = true; lastUpdateCheck = Date.now();
    try {
      let latest;
      if (isDraft) latest = read(draftStorageKey(slug));
      else { const res = await fetch(new URL(`../games/${slug}.yaml`, import.meta.url), { cache: 'no-cache' }); if (res.ok) latest = await res.text(); }
      if (latest && JSON.stringify(parseGame(latest)) !== gameJson && state.finishedAt === null && $('#routeUpdate')) $('#routeUpdate').hidden = false;
    } catch {} // offline or a broken file on the server: keep playing the loaded route
    finally { checkingUpdate = false; }
  }
  $('#loadUpdate').onclick = () => { persist(); location.reload(); };
  let wake;
  async function requestWake() { try { if (!document.hidden && navigator.wakeLock && state.finishedAt === null) wake = await navigator.wakeLock.request('screen'); } catch {} }
  document.addEventListener('visibilitychange', () => { arrival.reset(); if (!document.hidden) { visibleSince = Date.now(); position = null; startedWatching = visibleSince; requestWake(); if (audio?.state === 'suspended') audio.resume().catch(() => {}); checkForUpdate(); } });
  if (mock) {
    const panel = document.createElement('details'); panel.className = 'dev'; panel.open = true;
    panel.innerHTML = `<summary>Simulace GPS</summary><p>Kliknutí do mapy přesune hráče.</p><label>Přesnost (m) <input id="mockAccuracy" type="number" min="1" value="8"></label><label>Stáří (s) <input id="mockAge" type="number" min="0" value="0"></label><label>Signál <select id="mockError"><option value="">V pořádku</option><option value="pause">Výpadek</option><option value="permission">Zamítnutý</option></select></label><label class="check"><input id="mockCompass" type="checkbox"> Kompas</label><label>Směr telefonu <input id="mockHeading" type="range" min="0" max="355" step="5" value="0" disabled> <output id="mockHeadingValue">0°</output></label><button id="walk">Jít po trase (5 km/h)</button><button id="teleport">Na aktuální bod</button>`;
    root.append(panel);
    map.on('click',e => { const latlng = screenToLatLng(e.originalEvent.clientX, e.originalEvent.clientY); mockPosition = { latitude:latlng.lat,longitude:latlng.lng }; emitMock(); });
    const emitHeading = () => { if ($('#mockCompass').checked) receiveHeading(Number($('#mockHeading').value), false); };
    $('#mockCompass').onchange = e => { $('#mockHeading').disabled = !e.target.checked; emitHeading(); };
    $('#mockHeading').oninput = e => { $('#mockHeadingValue').textContent = `${e.target.value}°`; emitHeading(); };
    mockCompassTick = emitHeading;
    $('#mockError').onchange = e => { mockError = e.target.value; if (mockError) { position = null; errorText = mockError === 'permission' ? 'Povol polohu v nastavení prohlížeče a telefonu.' : 'Simulovaný výpadek polohy.'; arrival.reset(); } };
    $('#walk').onclick = () => { walking = !walking; $('#walk').textContent = walking ? 'Zastavit chůzi' : 'Jít po trase (5 km/h)'; };
    $('#teleport').onclick = () => { if (current()) { mockPosition = { latitude:current().latitude,longitude:current().longitude }; emitMock(); } };
  }
  function emitMock() {
    if (mockError || document.hidden || state.finishedAt !== null) return;
    if (walking && current() && !state.unlocked) { const d = distance(mockPosition,current()), f = Math.min(1, (5 / 3.6) / Math.max(d,.001)); mockPosition.latitude += (current().latitude - mockPosition.latitude) * f; mockPosition.longitude += (current().longitude - mockPosition.longitude) * f; }
    receive({ ...mockPosition, accuracy:Number($('#mockAccuracy').value), timestamp:Date.now() - Number($('#mockAge').value) * 1000 });
  }
  const timer = setInterval(() => { if (mock) { emitMock(); mockCompassTick(); } tick(); if (Date.now() - lastUpdateCheck >= UPDATE_CHECK_MS) checkForUpdate(); },1000);
  displayProgress(); displayOrientation(); startWatch(); requestWake();
  if (state.finishedAt !== null) finish(); else if (state.unlocked) showStation();
}
boot().catch(err => { root.innerHTML = `<section class="errorpage"><h1>Hru se nepodařilo otevřít</h1><p>${esc(err.message)}</p><a class="button" href="./">Výběr bojovek</a></section>`; });
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register(new URL('../sw.js',import.meta.url)).catch(() => {});
