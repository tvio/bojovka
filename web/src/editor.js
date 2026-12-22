import { MIN_RADIUS, MAX_RADIUS, gamesIndex } from './core.js';
import { TYPE_LABEL, emptyDraft, draftFromYaml, draftYaml, exportYaml, validateDraft, formatCoordinates, parseCoordinates, addPoint, canMove, movePoint, deletePoint, restorePoint, allowedTypes, setType, typeChangeNeedsConfirm, isIncomplete, closePairs, indexOf, radiusOf, middleRange, githubPublish, draftStorageKey } from './draft.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SYMBOL = { start: '▶', task: '✎', question: '?', finish: '⚑' };
const DEFAULT_VIEW = { center: [49.8, 15.5], zoom: 7 };

// The chosen web/games folder handle is kept in IndexedDB so "Uložit do games" does not ask for it every time.
function handleStore(mode, action) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('bojovka-editor', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('handles');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction('handles', mode), request = action(tx.objectStore('handles'));
        tx.oncomplete = () => { db.close(); resolve(request.result); };
        tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
      } catch (err) { db.close(); reject(err); }
    };
  });
}

// source is the route YAML (null = new route); fromDraft means it came from "Hrát koncept", not from web/games.
export function initEditor(root, source, initialSlug, { fromDraft = false } = {}) {
  let draft = source ? draftFromYaml(source) : emptyDraft();
  let slug = initialSlug || 'nova-trasa';
  let selected = null, adding = !source, lastDeleted = null, dirty = false, yamlEdited = false, showErrors = false;

  root.innerHTML = `<div class="medit">
    <div class="me-mapwrap">
      <div id="emap" class="me-map" aria-label="Mapa trasy. Body lze přetahovat."></div>
      <div class="me-tools" role="toolbar" aria-label="Nástroje mapy">
        <button id="addMode" aria-pressed="false">＋ Přidávat body</button>
        <button id="finishRoute" class="secondary">⚑ Ukončit trasu</button>
        <button id="fit" class="secondary">Celá trasa</button>
        <button id="locate" class="secondary" aria-pressed="false">◎ Sledovat polohu</button>
        <button id="addHere" hidden>＋ Bod sem</button>
      </div>
      <div id="addHint" class="me-hint" hidden>Klepni do mapy. První bod je Start, další jsou Úkoly.</div>
      <div id="mapNotice" class="me-mapnotice" hidden>Mapový podklad se nenačetl. Body můžeš dál přetahovat nebo je přidat podle souřadnic v panelu.</div>
    </div>
    <dialog id="pasteDialog" class="me-paste" aria-labelledby="pasteTitle"><h2 id="pasteTitle">Vlož trasu na GitHubu</h2><p id="pasteWhy"></p>
      <ol><li>Klepni na <strong>Otevřít GitHub</strong>.</li><li id="pasteStep"></li><li>Dole dej <strong>Commit changes</strong>.</li></ol>
      <p id="pasteClip" class="notice" role="status"></p>
      <details id="pasteManual"><summary>Schránka nefunguje? Zkopíruj text ručně</summary><textarea id="pasteText" readonly rows="6" spellcheck="false"></textarea></details>
      <div class="row"><button id="pasteOpen">Otevřít GitHub</button><button id="pasteCopy" class="secondary">Zkopírovat znovu</button><button id="pasteClose" class="secondary">Zrušit</button></div></dialog>
    <aside class="me-panel" id="panel">
      <div class="me-head"><div><div class="eyebrow"><a class="link" href="../admin/">← Trasy</a> · Editor bojovky</div><strong id="summary"></strong></div><button id="togglePanel" class="secondary me-toggle" aria-expanded="true" aria-controls="panelBody">Sbalit</button></div>
      <div class="me-body" id="panelBody">
        <p id="feedback" role="status"></p>
        <div id="undo" class="me-undo" hidden><span id="undoText"></span> <button id="undoDelete" class="secondary">Vrátit smazání</button></div>
        <div id="errors" class="notice" hidden></div>
        <div id="warnings"></div>
        <section id="detail" class="me-detail" aria-label="Detail stanoviště"></section>
        <section class="me-section"><h2>Stanoviště</h2>
          <p class="muted">Čára na mapě ukazuje jen pořadí stanovišť, nezaručuje průchodnou cestu.</p>
          <ol id="list" class="me-list"></ol>
          <details id="manualBox"><summary>Přidat bod podle souřadnic</summary><label>GPS souřadnice<input id="manualCoords" placeholder="48.8078519N, 16.6407364E" spellcheck="false"></label><button id="manualAdd" class="secondary">Přidat bod</button></details>
        </section>
        <section class="me-section"><h2>Trasa a soubor</h2>
          <label>Název hry pro hráče (nepovinný)<input data-setting="title" value="${esc(draft.settings.title ?? '')}" placeholder="Např. Luční stezka"></label>
          <label>Název souboru (bez .yaml)<input id="slug" data-setting="slug" value="${esc(slug)}" pattern="[a-z0-9-]+" required spellcheck="false"></label>
          <div class="row"><button id="export">Stáhnout YAML</button><button id="saveDir" class="secondary" hidden>Uložit do games</button><button id="publish" class="secondary">Publikovat na GitHubu</button></div>
          <p id="dirInfo" class="muted" hidden>Ukládám do složky <strong id="dirName"></strong>. <button id="changeDir" class="linklike">Změnit složku</button></p>
          <div class="row"><button id="playDraft" class="secondary">Hrát koncept</button><button id="playDraftDev" class="secondary">Koncept v simulaci</button></div>
          <div class="row"><label class="button secondary">Načíst YAML<input type="file" id="import" accept=".yaml,.yml" hidden></label><button id="newRoute" class="secondary">Nová trasa</button></div>
          <p class="muted"><strong>Publikovat na GitHubu</strong> otevře GitHub s předvyplněným souborem <code>web/games/název.yaml</code>; po commitu ho workflow za 1–2 minuty nasadí na <code>?game=název</code>. <span id="saveDirHelp" hidden><strong>Uložit do games</strong> zapíše soubor rovnou do vybrané složky <code>web/games</code> v repozitáři. </span><strong>Hrát koncept</strong> spustí trasu jen v tomto prohlížeči, bez zveřejnění. Rozpracovaný koncept se jinak nikam neukládá.</p>
          <details><summary>Nastavení hry</summary>
            <label>Poloměr hry (${MIN_RADIUS}–${MAX_RADIUS} m)<input data-setting="arrivalRadiusM" type="number" min="${MIN_RADIUS}" max="${MAX_RADIUS}" step="any" value="${esc(draft.settings.arrivalRadiusM)}"></label>
            <label class="check"><input data-setting="showDistance" type="checkbox"> Ukazovat vzdálenost</label>
            <label class="check"><input data-setting="showTarget" type="checkbox"> Ukazovat cílový bod na mapě</label>
          </details>
          ${initialSlug ? `<p><a class="link" href="?${fromDraft ? 'draft' : 'game'}=${encodeURIComponent(initialSlug)}">Zpět do ${fromDraft ? 'konceptu' : 'hry'} ${esc(initialSlug)}</a></p>` : ''}
        </section>
        <details class="me-section" id="yamlBox"><summary>Zdrojový YAML (pokročilé)</summary>
          <textarea class="yaml" id="yaml" aria-label="Zdrojový YAML" spellcheck="false"></textarea>
          <div id="yamlPending" class="notice" hidden>YAML má nepoužité úpravy. Editor ho nepřepíše, dokud je nepoužiješ nebo nezahodíš.</div>
          <div class="row"><button id="applyYaml" class="secondary">Použít YAML</button><button id="discardYaml" class="secondary">Zahodit úpravy YAML</button></div>
          <p class="muted">Použít jde jen úplná a platná trasa. Neplatný YAML koncept nezmění.</p>
        </details>
      </div>
    </aside>
  </div>`;
  const $ = s => root.querySelector(s);
  const feedback = (text, error = false, links = []) => {
    const el = $('#feedback');
    el.textContent = text; el.className = error ? 'notice' : 'status';
    for (const { href, label, external } of links) {
      const a = Object.assign(document.createElement('a'), { href, textContent: label, className: 'link' });
      if (external) { a.target = '_blank'; a.rel = 'noopener'; }
      el.append(' ', a);
    }
  };
  const current = () => draft.points.find(p => p.uid === selected) ?? null;
  const narrow = () => matchMedia('(max-width: 760px)').matches;

  // --- map -------------------------------------------------------------
  const map = L.map($('#emap'), { zoomControl: true, doubleClickZoom: !adding }).setView(DEFAULT_VIEW.center, DEFAULT_VIEW.zoom);
  let tilesFailed = false;
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' })
    .on('tileerror', () => { if (!tilesFailed) { tilesFailed = true; $('#mapNotice').hidden = false; } }).addTo(map);
  const line = L.polyline([], { color: '#245edb', weight: 3, dashArray: '6 8', interactive: false }).addTo(map);
  const markers = new Map(), circles = new Map();
  let here = null;
  new ResizeObserver(() => map.invalidateSize()).observe($('#emap'));

  function icon(p, i) {
    const label = p.type === 'start' ? '<em>START</em>' : p.type === 'finish' ? '<em>CÍL</em>' : '';
    const cls = `me-pin t-${p.type}${isIncomplete(draft, p) ? ' incomplete' : ''}${p.uid === selected ? ' selected' : ''}`;
    return L.divIcon({ className: 'me-pin-wrap', html: `<div class="${cls}"><b>${i + 1}</b><span aria-hidden="true">${SYMBOL[p.type] ?? ''}</span></div>${label}`, iconSize: [36, 36], iconAnchor: [18, 18] });
  }
  function renderMap() {
    const live = new Set(draft.points.map(p => p.uid));
    const focused = [...markers].find(([, m]) => m.getElement() === document.activeElement)?.[0];
    for (const [uid, m] of markers) if (!live.has(uid)) { m.remove(); markers.delete(uid); circles.get(uid).remove(); circles.delete(uid); }
    draft.points.forEach((p, i) => {
      const ll = [p.latitude, p.longitude], title = `${i + 1}. ${TYPE_LABEL[p.type] ?? p.type}${p.title ? ` – ${p.title}` : ''}${isIncomplete(draft, p) ? ' (nedokončené)' : ''}`;
      let m = markers.get(p.uid);
      if (!m) {
        m = L.marker(ll, { draggable: true, keyboard: true, autoPan: true }).addTo(map);
        m.on('click', () => select(p.uid, { expand: true }));
        m.on('keypress', e => { if (e.originalEvent.key === 'Enter' || e.originalEvent.key === ' ') { e.originalEvent.preventDefault(); select(p.uid, { expand: true }); } });
        m.on('dragend', () => { const { lat, lng } = m.getLatLng(); Object.assign(p, parseCoordinates(`${lat.toFixed(7)}, ${lng.toFixed(7)}`)); delete p.coordDraft; changed(); if (p.uid === selected) renderDetail(); });
        markers.set(p.uid, m);
        circles.set(p.uid, L.circle(ll, { radius: 1, color: '#245edb', weight: 1, fillOpacity: .06, interactive: false }).addTo(map));
      }
      const ic = icon(p, i);
      m.setLatLng(ll);
      if (m.options.icon.options.html !== ic.options.html) { m.setIcon(ic); if (p.uid === focused) m.getElement()?.focus(); }
      m.getElement()?.setAttribute('title', title); m.getElement()?.setAttribute('aria-label', title);
      m.setZIndexOffset(p.uid === selected ? 1000 : 0);
      circles.get(p.uid).setLatLng(ll).setRadius(radiusOf(draft, p) || 1);
    });
    line.setLatLngs(draft.points.map(p => [p.latitude, p.longitude]));
  }
  function fitRoute() {
    if (!draft.points.length) return;
    if (draft.points.length === 1) map.setView([draft.points[0].latitude, draft.points[0].longitude], Math.max(map.getZoom(), 17));
    else map.fitBounds(draft.points.map(p => [p.latitude, p.longitude]), { padding: [40, 40], maxZoom: 19 });
  }
  map.on('click', e => {
    if (!adding) return;
    const p = addPoint(draft, { latitude: e.latlng.lat, longitude: e.latlng.lng }, lastDeleted ? [lastDeleted.point.id] : []);
    clearUndo(); selected = p.uid; changed({ structure: true });
    feedback(`Přidán bod ${indexOf(draft, p.uid) + 1} (${TYPE_LABEL[p.type]}). Obsah můžeš doplnit později.`);
  });
  function setAdding(on) {
    adding = on;
    $('#addMode').setAttribute('aria-pressed', String(on)); $('#addMode').textContent = on ? '✓ Přidávám body' : '＋ Přidávat body';
    $('#addHint').hidden = !on; $('#emap').classList.toggle('adding', on);
    on ? map.doubleClickZoom.disable() : map.doubleClickZoom.enable();
    if (on && narrow()) setPanel(false); // on phones the map needs the room while clicking the route
  }
  $('#addMode').onclick = () => setAdding(!adding);
  $('#fit').onclick = fitRoute;
  // --- field editing: follow the organizer's position, add or move a station where they stand ------------
  // Checking the route on foot shows points that cannot be reached; the organizer fixes them on the spot.
  const FRESH_FIX_MS = 10000, PRECISE_M = 20;
  let watchId = null, fix = null, followMe = false, hereAccuracy = null, freshTimer = null;
  const freshFix = () => fix && Date.now() - fix.timestamp <= FRESH_FIX_MS ? fix : null;
  function showTracking() {
    const tracking = watchId !== null, f = freshFix();
    $('#locate').setAttribute('aria-pressed', String(tracking));
    $('#locate').textContent = !tracking ? '◎ Sledovat polohu' : f ? `◎ Poloha ±${Math.round(f.accuracy)} m` : '◎ Hledám polohu…';
    $('#addHere').hidden = !f;
    const move = root.querySelector('#moveHere'); if (move) move.hidden = !f;
  }
  function stopTracking() {
    if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    watchId = null; fix = null; clearInterval(freshTimer); showTracking();
  }
  map.on('dragstart', () => { followMe = false; });
  $('#locate').onclick = () => {
    if (watchId !== null) { stopTracking(); feedback('Sledování polohy je vypnuté.'); return; }
    if (!isSecureContext || !navigator.geolocation) { feedback('Poloha je dostupná jen přes HTTPS nebo localhost. Mapu můžeš dál posouvat ručně.', true); return; }
    feedback('Zjišťuji polohu…'); followMe = true;
    watchId = navigator.geolocation.watchPosition(pos => {
      const first = !fix;
      fix = { latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy, timestamp: pos.timestamp };
      const ll = [fix.latitude, fix.longitude];
      here ??= L.circleMarker(ll, { radius: 8, color: 'white', weight: 3, fillColor: '#245edb', fillOpacity: 1, interactive: false }).addTo(map);
      hereAccuracy ??= L.circle(ll, { radius: fix.accuracy, color: '#245edb', weight: 1, fillOpacity: .08, interactive: false }).addTo(map);
      here.setLatLng(ll); hereAccuracy.setLatLng(ll).setRadius(fix.accuracy);
      if (first) { map.setView(ll, Math.max(map.getZoom(), 17)); feedback('Sleduji tvoji polohu. Bod přidáš tlačítkem Bod sem, vybraný bod přesuneš tlačítkem Přesunout sem.'); }
      else if (followMe) map.panTo(ll);
      showTracking();
    }, err => {
      // Only a denied permission ends tracking; an unavailable fix or a timeout is often momentary, so keep watching.
      if (err.code === 1) stopTracking();
      feedback(err.code === 1 ? 'Poloha nebyla povolena. Mapu můžeš dál posouvat ručně.' : 'Polohu se teď nepodařilo zjistit, zkouším dál. Mapu můžeš posouvat ručně.', true);
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
    freshTimer = setInterval(showTracking, 2000); // a fix older than 10 s must not place a station
    showTracking();
  };
  const preciseEnough = f => f.accuracy <= PRECISE_M || confirm(`Poloha je nepřesná (±${Math.round(f.accuracy)} m). Bod může skončit vedle. Přesto ho umístit sem?`);
  $('#addHere').onclick = () => {
    const f = freshFix();
    if (!f || !preciseEnough(f)) return;
    const p = addPoint(draft, f, lastDeleted ? [lastDeleted.point.id] : []);
    clearUndo(); selected = p.uid; changed({ structure: true });
    feedback(`Přidán bod ${indexOf(draft, p.uid) + 1} (${TYPE_LABEL[p.type]}) na tvé poloze (±${Math.round(f.accuracy)} m). Pořadí můžeš změnit v seznamu.`);
  };
  function moveSelectedHere() {
    const p = current(), f = freshFix();
    if (!p || !f || !preciseEnough(f)) return;
    Object.assign(p, parseCoordinates(`${f.latitude.toFixed(7)}, ${f.longitude.toFixed(7)}`)); delete p.coordDraft;
    changed({ structure: true });
    feedback(`Bod ${indexOf(draft, p.uid) + 1} je přesunutý na tvoji polohu (±${Math.round(f.accuracy)} m).`);
  }

  // --- selection, list, detail -----------------------------------------
  function select(uid, { pan = false, expand = false } = {}) {
    selected = uid;
    if (expand) setPanel(true);
    renderDetail(); renderList(); renderMap();
    const p = current();
    if (p && pan) { map.invalidateSize(); map.panInside([p.latitude, p.longitude], { padding: [50, 50] }); }
    if (p && expand) $('#detail').scrollIntoView({ block: 'nearest' });
  }
  function renderList() {
    const [lo, hi] = middleRange(draft);
    $('#list').innerHTML = draft.points.map((p, i) => {
      const movable = i >= lo && i <= hi;
      return `<li data-uid="${p.uid}" class="${p.uid === selected ? 'selected' : ''}" ${movable ? 'draggable="true"' : ''}>
        <button class="me-item" data-select="${p.uid}" aria-current="${p.uid === selected}"><span class="me-num t-${p.type}">${i + 1}</span><span><strong>${esc(TYPE_LABEL[p.type] ?? p.type)}</strong> ${esc(p.title || '(bez názvu)')}${isIncomplete(draft, p) ? ' <span class="me-tag">nedokončené</span>' : ''}</span></button>
        <span class="me-move">${movable ? `<button class="secondary" data-move="-1" aria-label="Posunout bod ${i + 1} výš" ${canMove(draft, i, i - 1) ? '' : 'disabled'}>↑</button><button class="secondary" data-move="1" aria-label="Posunout bod ${i + 1} níž" ${canMove(draft, i, i + 1) ? '' : 'disabled'}>↓</button>` : ''}</span></li>`;
    }).join('');
    $('#summary').textContent = draft.points.length ? `${draft.points.length} ${draft.points.length === 1 ? 'stanoviště' : draft.points.length < 5 ? 'stanoviště' : 'stanovišť'}${dirty ? ' · neuloženo' : ''}` : 'Prázdná trasa';
  }
  $('#list').onclick = e => {
    const sel = e.target.closest('[data-select]'), mv = e.target.closest('[data-move]');
    if (sel) select(sel.dataset.select, { pan: true });
    if (mv) { const i = indexOf(draft, mv.closest('li').dataset.uid); move(i, i + Number(mv.dataset.move)); }
  };
  let dragFrom = null;
  $('#list').ondragstart = e => { const li = e.target.closest('li'); dragFrom = li ? indexOf(draft, li.dataset.uid) : null; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', li?.dataset.uid ?? ''); };
  $('#list').ondragover = e => { const li = e.target.closest('li'); if (dragFrom !== null && li && canMove(draft, dragFrom, indexOf(draft, li.dataset.uid))) e.preventDefault(); };
  $('#list').ondrop = e => { e.preventDefault(); const li = e.target.closest('li'); if (dragFrom !== null && li) move(dragFrom, indexOf(draft, li.dataset.uid)); dragFrom = null; };
  $('#list').ondragend = () => { dragFrom = null; };
  function move(from, to) {
    const uid = draft.points[from]?.uid;
    if (!movePoint(draft, from, to)) return;
    clearUndo(); changed({ structure: true });
    root.querySelector(`#list li[data-uid="${uid}"] [data-move="${to < from ? -1 : 1}"]:not(:disabled)`)?.focus() ?? root.querySelector(`#list li[data-uid="${uid}"] .me-item`)?.focus();
    feedback(`Bod přesunut na pozici ${to + 1}.`);
  }

  function renderDetail() {
    const p = current(), el = $('#detail');
    if (!p) {
      el.innerHTML = draft.points.length ? '<p class="muted">Vyber bod na mapě nebo v seznamu a doplň jeho obsah.</p>' : '<p class="muted">Zapni <strong>Přidávat body</strong> a klepni do mapy. První bod bude Start, další Úkoly. Trasu dokončíš tlačítkem <strong>Ukončit trasu</strong>.</p>';
      return;
    }
    const i = indexOf(draft, p.uid), types = allowedTypes(draft, i);
    const options = p.type === 'question' ? (p.options ?? []).map((o, k) => `<div class="me-option"><input type="radio" name="correct" data-field="correctAnswer" value="${k}" ${p.correctAnswer === k ? 'checked' : ''} aria-label="Odpověď ${k + 1} je správná"><input data-field="option-${k}" value="${esc(o)}" aria-label="Odpověď ${k + 1}" placeholder="Odpověď ${k + 1}">${p.options.length > 2 ? `<button class="secondary" data-remove-option="${k}" aria-label="Odebrat odpověď ${k + 1}">✕</button>` : ''}</div>`).join('') : '';
    el.innerHTML = `<div class="row between"><h2>${i + 1}. ${esc(TYPE_LABEL[p.type] ?? p.type)}</h2><button id="closeDetail" class="secondary" aria-label="Zavřít detail">Zavřít</button></div>
      <label>Typ<select data-field="type">${types.map(t => `<option value="${t}" ${p.type === t ? 'selected' : ''}>${TYPE_LABEL[t]}</option>`).join('')}</select></label>
      <label>Název<input data-field="title" value="${esc(p.title ?? '')}" placeholder="Např. Kudy vychází slunce?"></label>
      <label>Zadání<textarea data-field="text" placeholder="Co má hráč na stanovišti udělat nebo zodpovědět">${esc(p.text ?? '')}</textarea></label>
      ${p.type === 'question' ? `<fieldset class="me-answers"><legend>Odpovědi (vyber správnou)</legend><div data-field="options">${options}</div><button class="secondary" id="addOption">Přidat odpověď</button></fieldset>` : ''}
      <label>Nápověda (volitelná)<textarea data-field="hint" rows="2">${esc(p.hint ?? '')}</textarea></label>
      <label>GPS souřadnice<input data-field="coordinates" value="${esc(p.coordDraft ?? formatCoordinates(p))}" spellcheck="false" aria-describedby="coordHelp" ${p.coordDraft !== undefined ? 'aria-invalid="true"' : ''}><small id="coordHelp">Bod můžeš přetáhnout na mapě, nebo sem vložit souřadnice (i z Mapy.com).</small></label>
      <p id="coordError" class="notice" ${p.coordDraft !== undefined ? '' : 'hidden'}>Souřadnice jsou neplatné; bod zůstává na původním místě a export je zablokovaný.</p>
      <label>Poloměr příchodu v m (prázdné = ${esc(draft.settings.arrivalRadiusM)} m podle hry)<input data-field="arrivalRadiusM" type="number" min="${MIN_RADIUS}" max="${MAX_RADIUS}" step="any" value="${esc(p.arrivalRadiusM ?? '')}"></label>
      <details><summary>Pokročilé</summary><label>ID (neměnné při přečíslování)<input data-field="id" value="${esc(p.id)}" spellcheck="false"></label></details>
      <div class="row"><button id="moveHere" class="secondary" ${freshFix() ? '' : 'hidden'}>◎ Přesunout sem</button><button id="deletePoint" class="danger">Smazat bod</button></div>`;
  }
  $('#detail').oninput = e => {
    const f = e.target.dataset.field, p = current();
    if (!f || !p || f === 'type') return;
    const v = e.target.value;
    if (f === 'coordinates') {
      try { Object.assign(p, parseCoordinates(v)); delete p.coordDraft; e.target.removeAttribute('aria-invalid'); $('#coordError').hidden = true; }
      catch { p.coordDraft = v; e.target.setAttribute('aria-invalid', 'true'); $('#coordError').hidden = false; }
    } else if (f === 'arrivalRadiusM') { if (v === '') delete p.arrivalRadiusM; else p.arrivalRadiusM = Number(v); }
    else if (f === 'correctAnswer') p.correctAnswer = Number(v);
    else if (f.startsWith('option-')) p.options[Number(f.slice(7))] = v;
    else p[f] = v;
    changed();
  };
  $('#detail').onchange = e => {
    const p = current();
    if (!p || e.target.dataset.field !== 'type') return;
    const type = e.target.value;
    if (typeChangeNeedsConfirm(p, type) && !confirm(`Změnit bod na ${TYPE_LABEL[type]}? Vyplněný text zůstane, odpovědi otázky se do hry neexportují.`)) { renderDetail(); return; }
    if (setType(draft, indexOf(draft, p.uid), type)) { clearUndo(); changed({ structure: true }); }
  };
  $('#detail').onclick = e => {
    const p = current();
    if (!p) return;
    if (e.target.id === 'closeDetail') { selected = null; renderDetail(); renderList(); renderMap(); }
    if (e.target.id === 'addOption') { p.options.push(''); changed({ structure: true }); root.querySelector(`[data-field="option-${p.options.length - 1}"]`)?.focus(); }
    if (e.target.dataset.removeOption !== undefined) {
      const k = Number(e.target.dataset.removeOption);
      p.options.splice(k, 1);
      if (p.correctAnswer === k) p.correctAnswer = undefined; else if (p.correctAnswer > k) p.correctAnswer--;
      changed({ structure: true });
    }
    if (e.target.id === 'deletePoint') remove(p.uid);
    if (e.target.id === 'moveHere') moveSelectedHere();
  };

  // --- delete / undo / types -------------------------------------------
  function clearUndo() { lastDeleted = null; $('#undo').hidden = true; }
  function remove(uid) {
    const deleted = deletePoint(draft, uid);
    if (!deleted) return;
    lastDeleted = deleted; selected = null;
    $('#undoText').textContent = `Bod ${deleted.index + 1} (${TYPE_LABEL[deleted.point.type]}${deleted.point.title ? `: ${deleted.point.title}` : ''}) byl smazán.`;
    $('#undo').hidden = false; changed({ structure: true }); $('#undoDelete').focus();
  }
  $('#undoDelete').onclick = () => {
    if (!lastDeleted) return;
    restorePoint(draft, lastDeleted); const uid = lastDeleted.point.uid; clearUndo();
    changed({ structure: true }); select(uid, { pan: true }); feedback('Smazaný bod je zpět.');
  };
  function assignType(index, type) {
    const p = draft.points[index];
    if (!p) return false;
    if (typeChangeNeedsConfirm(p, type) && !confirm(`Bod ${index + 1} už má vyplněný obsah. Opravdu ho změnit na ${TYPE_LABEL[type]}? Text zůstane, odpovědi otázky se do hry neexportují.`)) return false;
    if (!setType(draft, index, type)) return false;
    clearUndo(); changed({ structure: true }); return true;
  }
  $('#finishRoute').onclick = () => {
    const n = draft.points.length;
    if (n < 2) { feedback('Trasa potřebuje aspoň dva body: Start a Cíl.', true); return; }
    if (draft.points[n - 1].type !== 'finish' && !assignType(n - 1, 'finish')) return;
    setAdding(false); setPanel(true); feedback(`Trasa ukončena. Bod ${n} je Cíl. Teď doplň obsah stanovišť.`);
  };
  $('#warnings').onclick = e => {
    const a = e.target.dataset.assign;
    if (a === 'start') assignType(0, 'start');
    if (a === 'finish') assignType(draft.points.length - 1, 'finish');
  };
  function renderWarnings() {
    const n = draft.points.length, out = [];
    if (n && draft.points[0].type !== 'start') out.push(`<div class="notice">Trasa nemá Start. <button class="secondary" data-assign="start">Nastavit bod 1 jako Start</button></div>`);
    if (n >= 2 && draft.points[n - 1].type !== 'finish') out.push(`<div class="notice">Trasa nemá Cíl. <button class="secondary" data-assign="finish">Nastavit bod ${n} jako Cíl</button></div>`);
    const close = closePairs(draft);
    if (close.length) out.push(`<div class="notice" id="spacing">Stanoviště jsou moc blízko, půjdou odemknout z jednoho místa: ${close.map(c => `${c.from + 1}. → ${c.to + 1}. jsou od sebe ${Math.round(c.distance)} m (potřeba aspoň ${c.needed} m)`).join('; ')}. Posuň body dál od sebe nebo zmenši poloměr.</div>`);
    $('#warnings').innerHTML = out.join('');
  }

  // --- validation & export ---------------------------------------------
  function renderErrors() {
    const errors = showErrors ? validateDraft(draft, slug) : [];
    $('#errors').hidden = !errors.length;
    $('#errors').innerHTML = errors.length ? `<strong>Trasu zatím nejde exportovat:</strong><ul>${errors.map(e => `<li>${e.uid ? `<button class="linklike" data-err-uid="${e.uid}" data-err-field="${esc(e.field ?? '')}">${esc(e.message)}</button>` : esc(e.message)}</li>`).join('')}</ul>` : '';
    if (showErrors && !errors.length) showErrors = false;
  }
  $('#errors').onclick = e => {
    const b = e.target.closest('[data-err-uid]');
    if (!b) return;
    const { errUid: uid, errField: field } = b.dataset;
    if (uid === 'settings') { const input = root.querySelector(`[data-setting="${field}"]`); input?.closest('details')?.setAttribute('open', ''); input?.focus(); return; }
    select(uid, { pan: true, expand: true });
    const target = root.querySelector(`#detail [data-field="${field}"]`) ?? root.querySelector(`#detail [data-field="${field === 'options' ? 'option-0' : field}"]`);
    target?.closest('details')?.setAttribute('open', '');
    (target?.matches('div') ? target.querySelector('input') : target)?.focus();
  };
  // Every way out of the editor (download, folder, GitHub, draft play) goes through the same full validation.
  function validYaml() {
    if (yamlEdited) { feedback('Zdrojový YAML má nepoužité úpravy. Použij je, nebo je zahoď.', true); $('#yamlBox').open = true; return null; }
    const result = exportYaml(draft, slug);
    if (result.errors) { showErrors = true; renderErrors(); feedback(`Export zablokován: ${result.errors.length} ${result.errors.length === 1 ? 'chyba' : result.errors.length < 5 ? 'chyby' : 'chyb'}. Klikni na chybu a oprav ji.`, true); $('#errors').scrollIntoView({ block: 'nearest' }); return null; }
    return result.yaml;
  }
  const exported = () => { dirty = false; renderList(); };
  $('#export').onclick = () => {
    const yaml = validYaml();
    if (!yaml) return;
    const url = URL.createObjectURL(new Blob([yaml], { type: 'application/yaml' }));
    const a = document.createElement('a'); a.href = url; a.download = `${slug}.yaml`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    exported();
    feedback(`Soubor ${slug}.yaml je připravený ke stažení. Pro zveřejnění ho ulož do web/games/ a nasaď projekt.`);
  };

  // --- save into the web/games folder (File System Access API, Chrome/Edge on a computer) ---------
  let gamesDir = null, savedName = null;
  const canSaveToDir = typeof window.showDirectoryPicker === 'function';
  $('#saveDir').hidden = $('#saveDirHelp').hidden = !canSaveToDir;
  function showDir() { $('#dirInfo').hidden = !gamesDir; $('#dirName').textContent = gamesDir?.name ?? ''; }
  if (canSaveToDir) handleStore('readonly', store => store.get('games')).then(dir => { if (dir && !gamesDir) { gamesDir = dir; showDir(); } }).catch(() => {});
  async function pickDir() {
    const dir = await window.showDirectoryPicker({ id: 'bojovka-games', mode: 'readwrite' });
    if (dir.name !== 'games' && !confirm(`Vybraná složka se jmenuje „${dir.name}“, ne „games“. Hra načítá trasy ze složky web/games. Přesto ukládat sem?`)) return null;
    gamesDir = dir; savedName = null; showDir();
    try { await handleStore('readwrite', store => store.put(dir, 'games')); } catch {} // remembering the folder is only a convenience
    return dir;
  }
  async function writable(dir) {
    const mode = { mode: 'readwrite' };
    return dir && (await dir.queryPermission(mode) === 'granted' || await dir.requestPermission(mode) === 'granted');
  }
  async function saveToDir(forcePick) {
    const yaml = validYaml();
    if (!yaml) return;
    const name = `${slug}.yaml`, game = slug;
    try {
      const dir = !forcePick && await writable(gamesDir) ? gamesDir : await pickDir();
      if (!dir) { feedback('Ukládání zrušeno.'); return; }
      let exists = true;
      try { await dir.getFileHandle(name); } catch (err) { if (err.name !== 'NotFoundError') throw err; exists = false; }
      const ownFile = name === savedName || (game === initialSlug && !fromDraft);
      if (exists && !ownFile && !confirm(`Soubor ${name} ve složce ${dir.name} už existuje. Přepsat ho?`)) { feedback('Ukládání zrušeno, soubor zůstal beze změny.'); return; }
      const out = await (await dir.getFileHandle(name, { create: true })).createWritable();
      await out.write(yaml); await out.close();
      savedName = name; exported();
      await refreshGamesIndex(dir);
      feedback(`Uloženo do ${dir.name}/${name}.`, false, [{ href: `?game=${encodeURIComponent(game)}`, label: `Otevřít hru ${game}`, external: true }]);
    } catch (err) {
      if (err.name === 'AbortError') feedback('Ukládání zrušeno.');
      else feedback(`Soubor se nepodařilo uložit: ${err.message}`, true);
    }
  }
  // The local server's home screen reads games/index.json; keep it in step with the saved files.
  async function refreshGamesIndex(dir) {
    try {
      const files = [];
      for await (const [entry, handle] of dir.entries()) if (handle.kind === 'file' && entry.endsWith('.yaml')) files.push({ slug: entry.slice(0, -5), text: await (await handle.getFile()).text() });
      const out = await (await dir.getFileHandle('index.json', { create: true })).createWritable();
      await out.write(JSON.stringify({ games: gamesIndex(files).games }, null, 1) + '\n'); await out.close();
    } catch {} // the list is regenerated by npm start and at deployment anyway
  }
  $('#saveDir').onclick = () => saveToDir(false);
  $('#changeDir').onclick = () => saveToDir(true);

  // --- publish through GitHub's web editor --------------------------------------------------------
  // GitHub takes new content only from a short link; a long route or an existing file has to be pasted there.
  // That step is easy to miss on a phone (the panel is collapsed), so it gets its own dialog before GitHub opens.
  async function copyYaml(yaml) { try { await navigator.clipboard.writeText(yaml); return true; } catch { return false; } }
  function published(link, existing) {
    exported();
    feedback(`Po commitu na GitHubu a nasazení (1–2 min) bude hra na adrese ${link.gameUrl}.`, false, [
      existing ? { href: link.newUrl, label: 'Je to nová hra? Vytvořit soubor', external: true } : { href: link.editUrl, label: 'Soubor už existuje? Upravit ho', external: true },
      { href: link.gameUrl, label: 'Otevřít nasazenou hru', external: true },
    ]);
  }
  let pending = null;
  $('#publish').onclick = async () => {
    const yaml = validYaml();
    if (!yaml) return;
    const existing = slug === initialSlug && !fromDraft, link = githubPublish(slug, yaml, { existing });
    if (!link.needsPaste) { window.open(link.url, '_blank', 'noopener'); published(link, existing); return; }
    // Copy before anything else: the clipboard refuses writes once the page loses focus.
    const copied = await copyYaml(yaml);
    pending = { yaml, link, existing };
    $('#pasteWhy').textContent = existing ? `Upravuješ existující soubor ${link.path}. GitHub otevře jeho úpravu a obsah je potřeba nahradit trasou ze schránky.`
      : `Trasa je na odkaz moc dlouhá, GitHub ji v odkazu nepřijme. Otevře prázdný soubor ${link.path} a trasu do něj vložíš ze schránky.`;
    $('#pasteStep').textContent = existing ? 'Klepni do obsahu souboru, označ vše a vlož (telefon: podrž prst → Vybrat vše → Vložit; počítač: Ctrl+A, Ctrl+V).'
      : 'Klepni do prázdného obsahu souboru a vlož (telefon: podrž prst → Vložit; počítač: Ctrl+V).';
    $('#pasteClip').textContent = copied ? 'Trasa je zkopírovaná ve schránce.' : 'Schránka není dostupná: zkopíruj text níže ručně.';
    $('#pasteText').value = yaml; $('#pasteManual').open = !copied;
    $('#pasteDialog').showModal();
  };
  $('#pasteCopy').onclick = async () => { if (pending) $('#pasteClip').textContent = await copyYaml(pending.yaml) ? 'Trasa je znovu zkopírovaná ve schránce.' : 'Schránka není dostupná: zkopíruj text níže ručně.'; };
  $('#pasteOpen').onclick = async () => {
    if (!pending) return;
    await copyYaml(pending.yaml); // again, in case something else was copied meanwhile
    window.open(pending.link.url, '_blank', 'noopener');
    $('#pasteDialog').close(); published(pending.link, pending.existing); pending = null;
  };
  $('#pasteClose').onclick = () => { $('#pasteDialog').close(); pending = null; };

  // --- play the draft in this browser without publishing --------------------------------------------
  function playDraft(simulated) {
    const yaml = validYaml();
    if (!yaml) return;
    try { localStorage.setItem(draftStorageKey(slug), yaml); }
    catch { feedback('Koncept se nepodařilo uložit do prohlížeče (úložiště je plné nebo zakázané).', true); return; }
    const href = `?draft=${encodeURIComponent(slug)}${simulated ? '&dev=1' : ''}`;
    const opened = window.open(href, '_blank');
    feedback(`Koncept ${slug} je uložený v tomto prohlížeči${opened ? ' a otevřel se v nové kartě' : ''}. Editor zůstává otevřený, změny do hry přeneseš dalším stiskem.`, false, [{ href, label: 'Otevřít koncept', external: true }]);
  }
  $('#playDraft').onclick = () => playDraft(false);
  $('#playDraftDev').onclick = () => playDraft(true);

  // --- settings, file actions, YAML ------------------------------------
  function syncSettingsInputs() {
    root.querySelector('[data-setting="arrivalRadiusM"]').value = draft.settings.arrivalRadiusM ?? '';
    root.querySelector('[data-setting="showDistance"]').checked = draft.settings.showDistance !== false;
    root.querySelector('[data-setting="showTarget"]').checked = !!draft.settings.showTarget;
    root.querySelector('[data-setting="title"]').value = draft.settings.title ?? '';
    $('#slug').value = slug;
  }
  root.querySelector('.me-panel').addEventListener('input', e => {
    const key = e.target.dataset.setting;
    if (!key) return;
    if (key === 'slug') { slug = e.target.value.trim(); if (showErrors) renderErrors(); return; }
    if (key === 'arrivalRadiusM') draft.settings.arrivalRadiusM = e.target.value === '' ? undefined : Number(e.target.value);
    else if (key === 'title') { if (e.target.value.trim()) draft.settings.title = e.target.value; else delete draft.settings.title; }
    else draft.settings[key] = e.target.checked;
    changed();
  });
  const confirmReplace = () => !dirty || confirm('Koncept má neexportované změny. Opravdu ho nahradit?');
  function replaceDraft(next, message, { fit = true, keepDirty = false } = {}) {
    draft = next; selected = null; clearUndo(); showErrors = false; yamlEdited = false; dirty = keepDirty;
    syncSettingsInputs(); changed({ structure: true, markDirty: keepDirty }); if (fit) fitRoute(); feedback(message);
  }
  $('#newRoute').onclick = () => {
    if (!confirmReplace()) return;
    slug = 'nova-trasa';
    replaceDraft(emptyDraft(), 'Nová prázdná trasa. Zapni Přidávat body a klepni do mapy.', { fit: false });
    setAdding(true);
  };
  $('#import').onchange = async e => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    let next;
    try { next = draftFromYaml(await file.text()); } catch (err) { feedback(`Soubor nejde načíst, koncept zůstal beze změny: ${err.message}`, true); return; }
    if (!confirmReplace()) return;
    slug = file.name.replace(/\.ya?ml$/i, '').toLowerCase();
    replaceDraft(next, `Soubor ${file.name} je načtený.`); setAdding(false);
  };
  function syncYaml() { if (!yamlEdited) $('#yaml').value = draftYaml(draft); $('#yamlPending').hidden = !yamlEdited; }
  $('#yaml').oninput = () => { yamlEdited = true; $('#yamlPending').hidden = false; };
  $('#applyYaml').onclick = () => {
    let next;
    try { next = draftFromYaml($('#yaml').value); } catch (err) { feedback(`YAML nejde použít, koncept zůstal beze změny: ${err.message}`, true); return; }
    if (!confirmReplace()) return;
    replaceDraft(next, 'YAML je použitý v editoru.', { keepDirty: true });
  };
  $('#discardYaml').onclick = () => { yamlEdited = false; syncYaml(); feedback('Úpravy YAML jsou zahozené.'); };
  $('#manualAdd').onclick = () => {
    let coords;
    try { coords = parseCoordinates($('#manualCoords').value); } catch (err) { feedback(err.message, true); $('#manualCoords').focus(); return; }
    const p = addPoint(draft, coords, lastDeleted ? [lastDeleted.point.id] : []);
    clearUndo(); $('#manualCoords').value = ''; changed({ structure: true }); select(p.uid, { pan: true });
    feedback(`Přidán bod ${indexOf(draft, p.uid) + 1} (${TYPE_LABEL[p.type]}).`);
  };

  // --- panel (bottom sheet on phones) ------------------------------------
  function setPanel(open) {
    $('#panel').classList.toggle('collapsed', !open);
    $('#togglePanel').setAttribute('aria-expanded', String(open)); $('#togglePanel').textContent = open ? 'Sbalit' : 'Rozbalit';
  }
  $('#togglePanel').onclick = () => setPanel($('#panel').classList.contains('collapsed'));

  // --- shared refresh ----------------------------------------------------
  // Text edits refresh the map, list and warnings but never re-render the detail, so focus and typed values stay.
  function changed({ structure = false, markDirty = true } = {}) {
    if (markDirty) dirty = true;
    if (structure) renderDetail();
    renderMap(); renderList(); renderWarnings(); renderErrors(); syncYaml();
  }
  addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  setPanel(!narrow()); syncSettingsInputs(); setAdding(adding);
  changed({ structure: true, markDirty: false });
  fitRoute();
}
