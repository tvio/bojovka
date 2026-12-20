import { parseGame, distance, MIN_RADIUS, MAX_RADIUS } from './core.js';
import { dump } from '../vendor/js-yaml.mjs';
const esc = s => String(s ?? '').replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function formatCoordinates(w) {
  return `${Math.abs(w.latitude)}${w.latitude < 0 ? 'S' : 'N'}, ${Math.abs(w.longitude)}${w.longitude < 0 ? 'W' : 'E'}`;
}
function parseCoordinates(text) {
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
    throw new Error('Vlož GPS ve formátu 48.8078519N, 16.6407364E. Šířka musí být od −90 do 90 a délka od −180 do 180.');
  }
  return { latitude, longitude };
}
export function initEditor(root, source, initialSlug) {
  let game = parseGame(source);
  const coordinateDrafts = new WeakMap();
  root.innerHTML = `<section class="editor"><div class="row between"><div><div class="eyebrow">Pro organizátora</div><h1>Editor bojovky</h1></div><a class="link" href="?game=${esc(initialSlug)}">Zpět do hry</a></div><p>Uprav stanoviště a stáhni hotový soubor. Pro zveřejnění ho vlož do složky games na serveru.</p><label>Název souboru (bez .yaml)<input id="slug" value="${esc(initialSlug)}" pattern="[a-z0-9-]+" required></label><div class="row"><label class="button secondary">Načíst YAML<input type="file" id="import" accept=".yaml,.yml" hidden></label><button id="export">Stáhnout YAML</button></div><p id="feedback" role="status"></p><div id="spacing" class="notice" hidden></div><form id="fields"></form><details><summary>Zdrojový YAML</summary><textarea class="yaml" id="yaml" aria-label="Zdrojový YAML" spellcheck="false"></textarea><button id="applyYaml" class="secondary">Použít YAML ve formuláři</button><p class="muted">Změny v tomto poli nejprve použij tlačítkem. Formulář a export pracují s použitými údaji.</p></details></section>`;
  const $ = s => root.querySelector(s);
  const feedback = (text,error = false) => { $('#feedback').textContent = text; $('#feedback').className = error ? 'notice' : 'status'; };
  const field = (label,key,value,type = 'text') => `<label>${label}<input data-key="${key}" type="${type}" ${type === 'number' ? 'step="any"' : ''} value="${esc(value)}"></label>`;
  // Consecutive stations whose arrival circles overlap can be unlocked from one spot.
  function checkSpacing() {
    const el = $('#spacing'), w = game.waypoints, r = x => x.arrivalRadiusM ?? game.arrivalRadiusM, issues = [];
    for (let i = 1; i < w.length; i++) { const d = distance(w[i - 1], w[i]); if (d < r(w[i - 1]) + r(w[i])) issues.push(`${i}. → ${i + 1}. jsou od sebe ${Math.round(d)} m (potřeba aspoň ${r(w[i - 1]) + r(w[i])} m)`); }
    el.hidden = !issues.length;
    el.textContent = issues.length ? `Stanoviště jsou moc blízko, půjdou odemknout z jednoho místa: ${issues.join('; ')}. Posuň body dál od sebe nebo zmenši poloměr.` : '';
  }
  function render() {
    $('#fields').innerHTML = `<div class="grid">${field(`Poloměr hry (${MIN_RADIUS}–${MAX_RADIUS} m)`,'arrivalRadiusM',game.arrivalRadiusM,'number')}<div><label><input data-key="showDistance" type="checkbox" ${game.showDistance !== false ? 'checked' : ''}> Ukazovat vzdálenost</label><label><input data-key="showTarget" type="checkbox" ${game.showTarget ? 'checked' : ''}> Ukazovat cílový bod na mapě</label></div></div>` + game.waypoints.map((w,i) => `<fieldset data-index="${i}"><legend>${i + 1}. ${esc(w.title || w.id)}</legend><div class="grid">${field('ID stanoviště','id',w.id)}${field('Název','title',w.title || '')}<label>GPS souřadnice<input data-key="coordinates" type="text" required spellcheck="false" placeholder="48.8078519N, 16.6407364E" aria-describedby="gps-help-${i}" value="${esc(coordinateDrafts.get(w) ?? formatCoordinates(w))}"><small id="gps-help-${i}">Vlož celý řádek z Mapy.com, např. 48.8078519N, 16.6407364E.</small></label>${field('Poloměr (prázdný = hodnota hry)','arrivalRadiusM',w.arrivalRadiusM ?? '', 'number')}<label>Typ<select data-key="type" ${i === 0 || i === game.waypoints.length - 1 ? 'disabled' : ''}>${['start','question','task','finish'].map(type => `<option value="${type}" ${w.type === type ? 'selected' : ''}>${({start:'Start',question:'Otázka',task:'Úkol',finish:'Cíl'})[type]}</option>`).join('')}</select></label></div><label>Text<textarea data-key="text">${esc(w.text)}</textarea></label><label>Nápověda (volitelná)<textarea data-key="hint">${esc(w.hint || '')}</textarea></label><div class="questionFields" ${w.type !== 'question' ? 'hidden' : ''}><label>Odpovědi (jedna na řádek)<textarea data-key="options">${esc((w.options || []).join('\n'))}</textarea></label>${field('Číslo správné odpovědi (od 1)','correctAnswer',(w.correctAnswer ?? 0) + 1,'number')}</div>${i > 0 && i < game.waypoints.length - 1 ? `<div class="row"><button type="button" class="secondary" data-action="up" ${i === 1 ? 'disabled' : ''}>Posunout výš</button><button type="button" class="secondary" data-action="down" ${i === game.waypoints.length - 2 ? 'disabled' : ''}>Posunout níž</button><button type="button" class="secondary" data-action="delete">Odebrat</button></div>` : ''}</fieldset>`).join('') + '<button type="button" id="add">Přidat stanoviště před cíl</button>';
    $('#yaml').value = dump(game, { lineWidth:100,noRefs:true }); checkSpacing();
    function updateCoordinates(el) {
      const target = game.waypoints[Number(el.closest('fieldset').dataset.index)];
      coordinateDrafts.set(target, el.value);
      try {
        Object.assign(target, parseCoordinates(el.value));
        el.setCustomValidity(''); el.removeAttribute('aria-invalid');
        { $('#yaml').value = dump(game,{lineWidth:100,noRefs:true}); checkSpacing(); }
      } catch (error) { el.setCustomValidity(error.message); el.setAttribute('aria-invalid','true'); }
    }
    $('#fields').querySelectorAll('[data-key="coordinates"]').forEach(updateCoordinates);
    $('#fields').oninput = e => { if (e.target.dataset.key === 'coordinates') updateCoordinates(e.target); };
    $('#fields').onchange = e => {
      const el = e.target, key = el.dataset.key;
      if (!key) return;
      if (key === 'coordinates') { updateCoordinates(el); return; }
      const fs = el.closest('fieldset'), target = fs ? game.waypoints[Number(fs.dataset.index)] : game;
      let value = el.type === 'checkbox' ? el.checked : el.type === 'number' ? (el.value === '' ? undefined : Number(el.value)) : el.value;
      if (key === 'options') value = el.value.split('\n');
      if (key === 'correctAnswer') value = Number(el.value) - 1;
      if (value === undefined) delete target[key]; else target[key] = value;
      if (key === 'type') { if (value === 'question') { target.options ??= ['Možnost A','Možnost B']; target.correctAnswer ??= 0; } render(); }
      else { $('#yaml').value = dump(game,{lineWidth:100,noRefs:true}); checkSpacing(); }
    };
    $('#fields').onsubmit = e => e.preventDefault();
    $('#add').onclick = () => { const last = game.waypoints.at(-1); let id = `bod-${game.waypoints.length}`; while (game.waypoints.some(w => w.id === id)) id += '-novy'; game.waypoints.splice(-1,0,{ id,type:'task',title:'Nové stanoviště',latitude:last.latitude,longitude:last.longitude,text:'Popiš úkol.' }); render(); };
    $('#fields').querySelectorAll('[data-action]').forEach(button => { button.onclick = () => { const i = Number(button.closest('fieldset').dataset.index); if (button.dataset.action === 'delete') { if (!confirm('Odebrat toto stanoviště?')) return; game.waypoints.splice(i,1); } else { const j = i + (button.dataset.action === 'up' ? -1 : 1); [game.waypoints[i],game.waypoints[j]] = [game.waypoints[j],game.waypoints[i]]; } render(); }; });
  }
  $('#applyYaml').onclick = () => { try { game = parseGame($('#yaml').value); render(); feedback('YAML byl načten do formuláře.'); } catch(e) { feedback(e.message,true); } };
  $('#import').onchange = async e => { const file = e.target.files[0]; if (!file) return; try { const next = parseGame(await file.text()); game = next; $('#slug').value = file.name.replace(/\.ya?ml$/i,''); render(); feedback('Soubor byl načten.'); } catch(e) { feedback(e.message,true); } };
  $('#export').onclick = () => { try { if (!$('#fields').reportValidity()) { feedback('Oprav neplatné GPS souřadnice před exportem.',true); return; } const name = $('#slug').value; if (!/^[a-z0-9-]+$/.test(name)) throw new Error('Název souboru smí obsahovat malá písmena a–z, čísla a pomlčky.'); const yaml = dump(game,{lineWidth:100,noRefs:true}); parseGame(yaml); const url = URL.createObjectURL(new Blob([yaml],{type:'application/yaml'})); const a = document.createElement('a'); a.href = url; a.download = `${name}.yaml`; a.click(); setTimeout(() => URL.revokeObjectURL(url),1000); feedback('Soubor je připravený ke stažení.'); } catch(e) { feedback(e.message,true); } };
  render();
}
