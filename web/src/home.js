// Home screens: the player picks a route to play (index.html), the organizer picks one to edit (admin.html).
import { parseGame, validGamesIndex } from './core.js';
import { draftStorageKey } from './draft.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const stations = n => `${n} ${n >= 5 ? 'stanovišť' : 'stanoviště'}`;

function storedKeys(prefix) {
  try { return Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter(key => key?.startsWith(prefix)); }
  catch { return []; }
}
// Routes saved in this browser (route:<slug> after playing, draft-route:<slug> from the editor), with a readable title.
function storedRoutes(prefix) {
  return storedKeys(prefix).map(key => {
    const slug = key.slice(prefix.length);
    if (!/^[a-z0-9-]+$/.test(slug)) return null;
    try { const g = parseGame(localStorage.getItem(key)); return { slug, title: g.title?.trim() || slug, stations: g.waypoints.length }; }
    catch { return null; }
  }).filter(Boolean).sort((a, b) => a.title.localeCompare(b.title, 'cs'));
}

async function publishedGames() {
  try {
    const res = await fetch(new URL('../games/index.json', import.meta.url), { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    if (!validGamesIndex(data)) throw new Error('invalid');
    return { games: data.games, offline: false };
  } catch {
    // Without the list (offline on first visit, or a server without the generated file) offer routes played before.
    return { games: storedRoutes('route:'), offline: true };
  }
}

function gameList(games, links) {
  return `<ul class="games">${games.map(g => `<li><div class="game"><div><strong>${esc(g.title)}</strong><small>${stations(g.stations)}${g.title !== g.slug ? ` · ${esc(g.slug)}` : ''}</small></div><div class="game-links">${links(g)}</div></div></li>`).join('')}</ul>`;
}
const link = (href, label, secondary = false) => `<a class="button${secondary ? ' secondary' : ''}" href="${href}">${label}</a>`;
const q = slug => encodeURIComponent(slug);

export async function showHome(root, area) {
  const { games, offline } = await publishedGames();
  const offlineNote = offline ? `<p class="notice">Seznam tras se nepodařilo načíst${games.length ? '. Níže jsou trasy uložené v tomto zařízení' : ''}. Zkontroluj připojení a obnov stránku.</p>` : '';
  if (area === 'admin') {
    const drafts = storedRoutes(draftStorageKey(''));
    root.innerHTML = `<section class="home admin"><img class="home-logo" src="./icons/bojovka-admin.svg" alt="" width="96" height="96">
      <h1>Správa tras</h1><p>Vyber trasu, kterou chceš upravit. Změny zveřejníš v editoru tlačítkem <strong>Publikovat na GitHubu</strong>, hráčům se projeví po nasazení a obnovení stránky.</p>
      <p>${link('?mode=edit', '+ Nová trasa')}</p>
      <h2>Zveřejněné trasy</h2>${offlineNote}${games.length ? gameList(games, g => link(`?mode=edit&game=${q(g.slug)}`, 'Upravit') + link(`?game=${q(g.slug)}&dev=1`, 'Simulace', true)) : '<p class="muted">Žádná zveřejněná trasa.</p>'}
      ${drafts.length ? `<h2>Koncepty v tomto prohlížeči</h2><p class="muted">Uložené tlačítkem Hrát koncept, nejsou zveřejněné.</p>${gameList(drafts, g => link(`?mode=edit&draft=${q(g.slug)}`, 'Upravit') + link(`?draft=${q(g.slug)}&dev=1`, 'Simulace', true))}` : ''}
      <p class="muted"><a class="link" href="./">Hráčská část</a></p></section>`;
    return;
  }
  root.innerHTML = `<section class="home"><img class="home-logo" src="./icons/bojovka.svg" alt="" width="96" height="96">
    <h1>Vítej v Bojovce</h1><p>Vyber si bojovku. Na trase tě povede šipka, na každém stanovišti tě čeká úkol nebo otázka.</p>
    ${offlineNote}${games.length ? gameList(games, g => link(`?game=${q(g.slug)}`, 'Hrát')) : '<p class="muted">Zatím tu není žádná bojovka.</p>'}</section>`;
}
