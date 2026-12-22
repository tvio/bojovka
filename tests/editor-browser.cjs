// Browser test of the map editor. Public map tiles are blocked, so the test never depends on OSM.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const BASE = new URL(process.env.BASE_URL || 'http://localhost:5173/');
const url = query => new URL(query, BASE).href;
const DEFAULT_CHROME = '/opt/google/chrome/chrome';
const executablePath = process.env.CHROME_PATH || (fs.existsSync(DEFAULT_CHROME) ? DEFAULT_CHROME : undefined);
const source = fs.readFileSync(path.join(__dirname, '../web/games/lucni-stezka.yaml'), 'utf8');

(async () => {
  const { parseGame } = await import(pathToFileURL(path.join(__dirname, '../web/src/core.js')).href);
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  const errors = [], dialogs = [];
  let acceptDialogs = true;
  async function open(query, options = {}) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true, ...options });
    await ctx.route(/tile\.openstreetmap\.org/, route => route.abort());
    await ctx.addInitScript(() => {
      window.__geoCalls = 0;
      const g = navigator.geolocation;
      if (g) for (const k of ['getCurrentPosition', 'watchPosition']) { const orig = g[k].bind(g); g[k] = (...a) => { window.__geoCalls++; return orig(...a); }; }
    });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', d => { dialogs.push(d.message()); if (d.type() === 'beforeunload' || acceptDialogs) d.accept(); else d.dismiss(); });
    await page.goto(url(`admin/${query}`)); // the editor belongs to the organizer app
    await page.locator('#emap.leaflet-container').waitFor();
    return { ctx, page };
  }
  const clickMap = async (page, fx, fy) => { const b = await page.locator('#emap').boundingBox(); await page.mouse.click(b.x + b.width * fx, b.y + b.height * fy); };
  const types = page => page.locator('#list li .me-item strong').allInnerTexts();
  const listTitles = page => page.locator('#list li .me-item').allInnerTexts();
  const item = (page, n) => page.locator('#list li .me-item').nth(n - 1);
  const field = (page, name) => page.locator(`#detail [data-field="${name}"]`);
  async function exportYaml(page) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#export').click()]);
    return { name: download.suggestedFilename(), game: parseGame(fs.readFileSync(await download.path(), 'utf8')) };
  }
  const coords = async page => (await field(page, 'coordinates').inputValue());

  try {
    // 1) New route: add mode, start/tasks/finish, content, validation, coordinates, marker drag, export.
    {
      const { ctx, page } = await open('?mode=edit');
      assert.equal(await page.locator('#list li').count(), 0);
      assert.equal(await page.locator('#summary').innerText(), 'Prázdná trasa');
      assert.ok(await page.locator('#mapNotice').isVisible(), 'unavailable tiles are reported');
      await page.locator('#addMode').click();
      assert.equal(await page.locator('#addMode').getAttribute('aria-pressed'), 'false');
      await clickMap(page, .3, .5);
      assert.equal(await page.locator('#list li').count(), 0, 'no point outside add mode');
      await page.locator('#addMode').click();
      for (const [x, y] of [[.2, .75], [.35, .55], [.5, .45], [.65, .35]]) await clickMap(page, x, y);
      assert.deepEqual(await types(page), ['Start', 'Úkol', 'Úkol', 'Úkol']);
      assert.equal(await page.locator('.me-pin.incomplete').count(), 4);
      const b = await page.locator('#emap').boundingBox();
      await page.mouse.move(b.x + b.width * .5, b.y + b.height * .8); await page.mouse.down();
      await page.mouse.move(b.x + b.width * .6, b.y + b.height * .85, { steps: 8 }); await page.mouse.up();
      assert.equal(await page.locator('#list li').count(), 4, 'dragging the map adds nothing');
      await page.locator('.leaflet-marker-icon').nth(1).click();
      assert.equal(await page.locator('#list li').count(), 4, 'clicking a marker adds nothing');
      assert.equal(await page.locator('#detail h2').innerText(), '2. Úkol');
      await page.locator('.leaflet-marker-icon').nth(2).focus(); await page.keyboard.press('Enter');
      assert.equal(await page.locator('#detail h2').innerText(), '3. Úkol', 'markers work from the keyboard');
      await page.locator('#finishRoute').click();
      assert.deepEqual(await types(page), ['Start', 'Úkol', 'Úkol', 'Cíl']);
      assert.equal(await page.locator('#addMode').getAttribute('aria-pressed'), 'false');
      await clickMap(page, .8, .6);
      assert.equal(await page.locator('#list li').count(), 4);

      await item(page, 1).click(); await field(page, 'text').fill('Vítej na startu');
      await item(page, 2).click(); await field(page, 'type').selectOption('question');
      await field(page, 'title').fill('Otázka A'); await field(page, 'text').fill('Ano, nebo ne?');
      await field(page, 'option-0').fill('Ano'); await field(page, 'option-1').fill('Ne');
      await page.locator('#detail [data-field="correctAnswer"][value="1"]').check();
      await item(page, 3).click(); await item(page, 2).click();
      assert.equal(await field(page, 'title').inputValue(), 'Otázka A', 'typed values survive switching points');
      assert.equal(await field(page, 'option-1').inputValue(), 'Ne');
      assert.ok(await page.locator('#detail [data-field="correctAnswer"][value="1"]').isChecked());
      await item(page, 4).click(); await field(page, 'text').fill('Konec');

      await page.locator('#export').click();
      assert.ok(await page.locator('#errors').isVisible());
      assert.match(await page.locator('#errors').innerText(), /Stanoviště 3: chybí zadání\./);
      await page.locator('#errors [data-err-field="text"]').click();
      assert.equal(await page.locator('#detail h2').innerText(), '3. Úkol');
      assert.equal(await page.evaluate(() => document.activeElement.dataset.field), 'text', 'error link focuses the field');
      await field(page, 'text').fill('Udělej tři dřepy');
      assert.equal(await page.locator('#errors').isVisible(), false, 'errors update while fixing');

      const markerBefore = await page.locator('.leaflet-marker-icon').nth(2).getAttribute('style');
      await field(page, 'coordinates').fill('abc');
      assert.equal(await field(page, 'coordinates').getAttribute('aria-invalid'), 'true');
      assert.equal(await page.locator('.leaflet-marker-icon').nth(2).getAttribute('style'), markerBefore, 'invalid input keeps the point');
      await page.locator('#export').click();
      assert.match(await page.locator('#errors').innerText(), /Stanoviště 3: neplatné souřadnice\./);
      await field(page, 'coordinates').fill('50.1N, 14.4E');
      assert.notEqual(await page.locator('.leaflet-marker-icon').nth(2).getAttribute('style'), markerBefore, 'typed coordinates move the marker');

      await item(page, 4).click();
      const before = await coords(page);
      const pin = await page.locator('.leaflet-marker-icon').nth(3).boundingBox();
      await page.mouse.move(pin.x + pin.width / 2, pin.y + pin.height / 2); await page.mouse.down();
      await page.mouse.move(pin.x + pin.width / 2 + 70, pin.y + pin.height / 2 + 40, { steps: 10 }); await page.mouse.up();
      const after = await coords(page);
      assert.notEqual(after, before, 'dragging a marker updates the coordinates');
      assert.equal(await page.locator('#list li').count(), 4);

      const { name, game } = await exportYaml(page);
      assert.equal(name, 'nova-trasa.yaml');
      assert.deepEqual(game.waypoints.map(w => w.type), ['start', 'question', 'task', 'finish']);
      assert.deepEqual(game.waypoints.map(w => w.id), ['start', 'bod-2', 'bod-3', 'bod-4']);
      assert.deepEqual([game.waypoints[1].options, game.waypoints[1].correctAnswer], [['Ano', 'Ne'], 1]);
      assert.deepEqual([game.waypoints[2].latitude, game.waypoints[2].longitude], [50.1, 14.4]);
      const [lat, lon] = after.match(/[\d.]+/g).map(Number);
      assert.deepEqual([game.waypoints[3].latitude, game.waypoints[3].longitude], [lat, lon], 'dragged position is exported');
      await page.screenshot({ path: path.join(process.env.SCREENSHOT_DIR || '/tmp', 'bojovka-editor-desktop.png') });
      await ctx.close();
    }

    // 2) Existing route: reorder, delete/undo, start/finish assignment, spacing, YAML, import.
    {
      const { ctx, page } = await open('?mode=edit&game=lucni-stezka');
      const original = parseGame(source);
      assert.deepEqual(await types(page), ['Start', 'Otázka', 'Úkol', 'Cíl']);
      assert.equal(await page.locator('#list li').nth(0).locator('[data-move]').count(), 0, 'start cannot be moved');
      await page.locator('#list li').nth(1).locator('[data-move="1"]').click();
      let { game } = await exportYaml(page);
      assert.deepEqual(game.waypoints.map(w => w.id), ['start', 'rozhlizeni', 'svetove-strany', 'cil']);
      assert.deepEqual(game.waypoints[2].options, original.waypoints[1].options);
      await page.locator('#list li').nth(2).dragTo(page.locator('#list li').nth(1));
      ({ game } = await exportYaml(page));
      assert.deepEqual(game, original, 'drag and drop in the list restores the order');

      await item(page, 2).click(); await page.locator('#deletePoint').click();
      assert.equal(await page.locator('#list li').count(), 3);
      await page.locator('#undoDelete').click();
      ({ game } = await exportYaml(page));
      assert.deepEqual(game, original, 'undo restores the whole point at its place');

      await item(page, 1).click(); await page.locator('#deletePoint').click();
      assert.match(await page.locator('#warnings').innerText(), /Trasa nemá Start/);
      acceptDialogs = false; dialogs.length = 0;
      await page.locator('[data-assign="start"]').click();
      acceptDialogs = true;
      assert.equal(dialogs.length, 1, 'filled question needs confirmation before becoming Start');
      assert.deepEqual(await types(page), ['Otázka', 'Úkol', 'Cíl']);
      await page.locator('#export').click();
      assert.match(await page.locator('#errors').innerText(), /první bod musí být Start/);
      await page.locator('#undoDelete').click();
      assert.deepEqual(await types(page), ['Start', 'Otázka', 'Úkol', 'Cíl']);

      await item(page, 2).click(); const second = await coords(page);
      await item(page, 3).click(); const third = await coords(page);
      const [lat2, lon2] = second.match(/[\d.]+/g).map(Number);
      await field(page, 'coordinates').fill(`${lat2 + 0.00005}, ${lon2}`);
      assert.match(await page.locator('#spacing').innerText(), /2\. → 3\./);
      await field(page, 'coordinates').fill(third);
      assert.equal(await page.locator('#spacing').count(), 0, 'spacing warning disappears');

      await page.locator('#yamlBox summary').click();
      await page.locator('#yaml').fill(source.replace('Malý průzkumník', 'Z YAML'));
      await item(page, 1).click(); await field(page, 'title').fill('Nový start');
      assert.match(await page.locator('#yaml').inputValue(), /Z YAML/, 'unapplied YAML is not overwritten');
      assert.ok(await page.locator('#yamlPending').isVisible());
      await page.locator('#export').click();
      assert.match(await page.locator('#feedback').innerText(), /nepoužité úpravy/);
      const yamlDraft = await page.locator('#yaml').inputValue();
      await page.locator('#yaml').fill('waypoints: [');
      await page.locator('#applyYaml').click();
      assert.match(await page.locator('#feedback').innerText(), /koncept zůstal beze změny/);
      assert.equal(await page.locator('#list li').count(), 4);
      await page.locator('#yaml').fill(yamlDraft); await page.locator('#applyYaml').click();
      assert.match(await listTitles(page).then(t => t.join('|')), /Z YAML/);
      await page.locator('#yaml').fill('x: 1'); await page.locator('#discardYaml').click();
      assert.doesNotMatch(await page.locator('#yaml').inputValue(), /^x: 1/);

      await page.locator('#import').setInputFiles({ name: 'spatny.yaml', mimeType: 'application/yaml', buffer: Buffer.from('arrivalRadiusM: 8\nwaypoints: []') });
      await page.waitForFunction(() => /nejde načíst/.test(document.querySelector('#feedback').textContent));
      assert.equal(await page.locator('#list li').count(), 4);
      const imported = source.replace('showTarget: false', 'showTarget: true').replace('    hint: Start ukázkové trasy je na Letné.', '    hint: Start ukázkové trasy je na Letné.\n    arrivalRadiusM: 5');
      dialogs.length = 0;
      await page.locator('#import').setInputFiles({ name: 'import-test.yaml', mimeType: 'application/yaml', buffer: Buffer.from(imported) });
      await page.waitForFunction(() => document.querySelector('#slug').value === 'import-test');
      assert.equal(dialogs.length, 1, 'import over unexported work asks first');
      assert.equal(await page.locator('#slug').inputValue(), 'import-test');
      let name; ({ name, game } = await exportYaml(page));
      assert.equal(name, 'import-test.yaml');
      assert.deepEqual(game, parseGame(imported), 'import/export keeps settings and fields');
      await page.evaluate(async () => { await navigator.serviceWorker.ready; });
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      await ctx.setOffline(true); await page.reload();
      await page.locator('#list li').first().waitFor();
      assert.equal(await page.locator('#list li').count(), 4, 'editor opens offline from the service worker cache');
      await ctx.setOffline(false);
      await ctx.close();
    }

    // 2b) Field editing: the organizer walks the route, sees their position and adds or moves stations where they stand.
    {
      const here = { latitude: 50.09655, longitude: 14.42085, accuracy: 6 };
      const { ctx, page } = await open('?mode=edit&game=lucni-stezka', { permissions: ['geolocation'], geolocation: { latitude: 50.09, longitude: 14.41, accuracy: 50 } });
      assert.equal(await page.locator('#addHere').isHidden(), true, 'no position, no Bod sem');
      await page.locator('#locate').click();
      await ctx.setGeolocation(here); // a fresh fix: emulated positions keep the time they were set, so the first one is stale
      await page.waitForFunction(() => /Poloha ±6 m/.test(document.querySelector('#locate').textContent));
      assert.equal(await page.locator('#locate').getAttribute('aria-pressed'), 'true');
      await page.locator('#addHere').click();
      assert.deepEqual(await types(page), ['Start', 'Otázka', 'Úkol', 'Úkol', 'Cíl'], 'new station before the finish');
      assert.equal(await coords(page), '50.09655N, 14.42085E');
      await field(page, 'text').fill('Nový bod na skutečné cestě');
      await item(page, 3).click();
      const moved = { latitude: 50.0968, longitude: 14.4214, accuracy: 4 };
      await ctx.setGeolocation(moved);
      await page.waitForFunction(() => /Poloha ±4 m/.test(document.querySelector('#locate').textContent));
      await page.locator('#moveHere').click();
      assert.equal(await coords(page), '50.0968N, 14.4214E');
      const { game } = await exportYaml(page);
      assert.deepEqual(game.waypoints.map(w => w.id), ['start', 'svetove-strany', 'rozhlizeni', 'bod-5', 'cil']);
      assert.deepEqual([game.waypoints[2].latitude, game.waypoints[2].longitude], [50.0968, 14.4214], 'existing id kept, only moved');
      // Imprecise fix asks first; refusing places nothing.
      acceptDialogs = false;
      await ctx.setGeolocation({ ...moved, accuracy: 35 });
      await page.waitForFunction(() => /Poloha ±35 m/.test(document.querySelector('#locate').textContent));
      await page.locator('#addHere').click();
      assert.match(dialogs.at(-1), /nepřesná \(±35 m\)/);
      assert.equal((await types(page)).length, 5);
      acceptDialogs = true;
      await page.locator('#locate').click();
      assert.equal(await page.locator('#locate').innerText(), '◎ Sledovat polohu');
      assert.equal(await page.locator('#addHere').isHidden(), true);
      await ctx.close();
    }

    // 3) Phone: no GPS needed, denied location, touch, single point, empty route, bottom sheet.
    {
      const { ctx, page } = await open('?mode=edit', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      assert.equal(await page.evaluate(() => window.__geoCalls), 0, 'opening the editor does not ask for location');
      assert.equal(await page.locator('#panelBody').isVisible(), false, 'add mode on a phone keeps the sheet collapsed');
      await page.locator('#locate').click();
      await page.waitForFunction(() => /povolena|nepodařilo|HTTPS/.test(document.querySelector('#feedback').textContent));
      const b = await page.locator('#emap').boundingBox();
      await page.touchscreen.tap(b.x + b.width * .3, b.y + b.height * .6);
      assert.deepEqual(await types(page), ['Start'], 'tap adds a point after denied location');
      const cdp = await ctx.newCDPSession(page);
      const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
      await touch('touchStart', b.x + b.width * .5, b.y + b.height * .5);
      for (let i = 1; i <= 8; i++) await touch('touchMove', b.x + b.width * .5 + i * 8, b.y + b.height * .5 + i * 4);
      await touch('touchEnd');
      await page.waitForTimeout(400);
      assert.equal(await page.locator('#list li').count(), 1, 'touch panning adds nothing');
      await page.locator('#finishRoute').click();
      assert.match(await page.locator('#feedback').textContent(), /aspoň dva body/);
      await page.locator('#togglePanel').click();
      await page.locator('#export').click();
      assert.match(await page.locator('#errors').innerText(), /Start a Cíl/);
      await page.locator('#togglePanel').click();
      await page.touchscreen.tap(b.x + b.width * .7, b.y + b.height * .3);
      assert.equal(await page.locator('#list li').count(), 2);
      await page.locator('#finishRoute').click();
      assert.ok(await page.locator('#panelBody').isVisible(), 'finishing the route opens the sheet for content');
      assert.deepEqual(await types(page), ['Start', 'Cíl']);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'no horizontal overflow at 390 px');
      await page.screenshot({ path: path.join(process.env.SCREENSHOT_DIR || '/tmp', 'bojovka-editor-mobile.png') });
      const mapBefore = (await page.locator('#emap').boundingBox()).height;
      await page.locator('#togglePanel').click();
      assert.equal(await page.locator('#panelBody').isVisible(), false);
      await page.waitForTimeout(200);
      assert.ok((await page.locator('#emap').boundingBox()).height > mapBefore, 'collapsed sheet gives the map more room');
      await page.locator('.leaflet-marker-icon').nth(0).tap();
      assert.ok(await page.locator('#panelBody').isVisible(), 'tapping a marker opens the detail');
      await page.locator('#deletePoint').click(); await item(page, 1).click(); await page.locator('#deletePoint').click();
      assert.equal(await page.locator('#list li').count(), 0);
      dialogs.length = 0; await page.locator('#newRoute').click();
      assert.equal(dialogs.length, 1, 'new route over unexported work asks first');
      await ctx.close();
    }

    // 4) Save into the games folder, publish via GitHub, play the draft without publishing.
    {
      const { ctx, page } = await open('?mode=edit&game=lucni-stezka', { permissions: ['clipboard-read', 'clipboard-write'] });
      await ctx.route(/github\.com/, route => route.abort());
      // The real folder picker needs a human; the origin-private file system gives a real, storable directory handle.
      await ctx.addInitScript(() => {
        window.__pickerCalls = 0;
        window.showDirectoryPicker = async () => { window.__pickerCalls++; return (await navigator.storage.getDirectory()).getDirectoryHandle('games', { create: true }); };
        const open = window.open;
        window.open = (u, ...rest) => String(u).startsWith('https://github.com/') ? (window.__opened = String(u), null) : open.call(window, u, ...rest);
      });
      await page.reload(); await page.locator('#list li').first().waitFor();
      const original = parseGame(source);
      const readSaved = name => page.evaluate(async n => (await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('games')).getFileHandle(n)).getFile()).text(), name);
      const setSlug = async value => { await page.locator('#slug').fill(value); };
      assert.ok(await page.locator('#saveDir').isVisible(), 'save button shown where the folder API exists');
      assert.equal(await page.locator('#dirInfo').isVisible(), false);
      await setSlug('test-ulozeni'); await page.locator('#saveDir').click();
      await page.waitForFunction(() => /Uloženo do games\/test-ulozeni\.yaml/.test(document.querySelector('#feedback').textContent));
      assert.deepEqual(parseGame(await readSaved('test-ulozeni.yaml')), original, 'saved file is the validated route');
      assert.equal(await page.locator('#feedback a').getAttribute('href'), '?game=test-ulozeni');
      assert.equal(await page.locator('#dirName').innerText(), 'games');
      await item(page, 1).click(); await field(page, 'title').fill('Druhé uložení');
      dialogs.length = 0; await page.locator('#saveDir').click();
      await page.waitForFunction(() => /Uloženo/.test(document.querySelector('#feedback').textContent) && !/neuloženo/.test(document.querySelector('#summary').textContent));
      assert.equal(dialogs.length, 0, 'saving the same file again does not ask');
      assert.equal(parseGame(await readSaved('test-ulozeni.yaml')).waypoints[0].title, 'Druhé uložení');

      await page.reload(); await page.locator('#list li').first().waitFor();
      await page.waitForFunction(() => !document.querySelector('#dirInfo').hidden);
      await setSlug('test-ulozeni');
      acceptDialogs = false; dialogs.length = 0;
      await page.locator('#saveDir').click();
      await page.waitForFunction(() => /beze změny/.test(document.querySelector('#feedback').textContent));
      acceptDialogs = true;
      assert.equal(dialogs.length, 1, 'overwriting another file asks first');
      assert.equal(parseGame(await readSaved('test-ulozeni.yaml')).waypoints[0].title, 'Druhé uložení', 'declined overwrite keeps the file');
      assert.equal(await page.evaluate(() => window.__pickerCalls), 0, 'the folder is remembered across reloads');
      await page.evaluate(async () => (await navigator.storage.getDirectory()).removeEntry('games', { recursive: true }));

      // An existing file must be pasted on GitHub: a dialog explains it before GitHub opens.
      await setSlug('lucni-stezka'); await page.locator('#publish').click();
      await page.locator('#pasteDialog[open]').waitFor();
      assert.equal(await page.evaluate(() => window.__opened), undefined, 'GitHub opens only from the dialog');
      assert.match(await page.locator('#pasteWhy').innerText(), /existující soubor web\/games\/lucni-stezka.yaml/);
      assert.match(await page.locator('#pasteStep').innerText(), /Vybrat vše → Vložit.*Ctrl\+A, Ctrl\+V/);
      assert.match(await page.locator('#pasteClip').innerText(), /zkopírovaná ve schránce/);
      assert.deepEqual(parseGame(await page.evaluate(() => navigator.clipboard.readText())), original, 'YAML is in the clipboard for pasting');
      assert.deepEqual(parseGame(await page.locator('#pasteText').inputValue()), original, 'manual copy fallback holds the same YAML');
      await page.evaluate(() => navigator.clipboard.writeText('něco jiného'));
      await page.getByRole('button', { name: 'Otevřít GitHub' }).click();
      await page.waitForFunction(() => window.__opened);
      let opened = await page.evaluate(() => window.__opened);
      assert.equal(opened, 'https://github.com/tvio/bojovka/edit/main/web/games/lucni-stezka.yaml', 'the loaded game is edited on GitHub');
      assert.deepEqual(parseGame(await page.evaluate(() => navigator.clipboard.readText())), original, 'opening GitHub copies the route again');
      assert.equal(await page.locator('#pasteDialog').evaluate(el => el.open), false);
      await setSlug('rybnik'); await page.evaluate(() => { window.__opened = null; }); await page.locator('#publish').click();
      await page.waitForFunction(() => window.__opened);
      opened = new URL(await page.evaluate(() => window.__opened));
      assert.equal(opened.pathname, '/tvio/bojovka/new/main/web/games');
      assert.equal(opened.searchParams.get('filename'), 'rybnik.yaml');
      assert.deepEqual(parseGame(opened.searchParams.get('value')), original, 'a new game is prefilled in the GitHub URL');
      assert.match(await page.locator('#feedback').innerText(), /tvio\.github\.io\/bojovka\/hra\/\?game=rybnik/);
      // A route too long for a link (like a story-heavy game) opens an empty file and is pasted via the dialog.
      await item(page, 1).click(); await field(page, 'text').fill('Dlouhý příběh s háčky a čárkami. '.repeat(120));
      await setSlug('dlouha-trasa'); await page.evaluate(() => { window.__opened = null; }); await page.locator('#publish').click();
      await page.locator('#pasteDialog[open]').waitFor();
      assert.match(await page.locator('#pasteWhy').innerText(), /moc dlouhá.*prázdný soubor web\/games\/dlouha-trasa.yaml/);
      await page.getByRole('button', { name: 'Otevřít GitHub' }).click();
      await page.waitForFunction(() => window.__opened);
      opened = new URL(await page.evaluate(() => window.__opened));
      assert.equal(opened.searchParams.get('filename'), 'dlouha-trasa.yaml'); assert.equal(opened.searchParams.has('value'), false);
      assert.match(parseGame(await page.evaluate(() => navigator.clipboard.readText())).waypoints[0].text, /^Dlouhý příběh/);
      await page.locator('#publish').click(); await page.locator('#pasteDialog[open]').waitFor();
      await page.getByRole('button', { name: 'Zrušit' }).click();
      assert.equal(await page.locator('#pasteDialog').evaluate(el => el.open), false);

      await setSlug('koncept-test'); await item(page, 1).click(); await field(page, 'title').fill('Koncept start');
      let [popup] = await Promise.all([ctx.waitForEvent('page'), page.locator('#playDraft').click()]);
      await popup.waitForLoadState();
      assert.equal(new URL(popup.url()).search, '?draft=koncept-test');
      await popup.locator('#progress').waitFor();
      assert.match(await popup.locator('#progress').innerText(), /KONCEPT/);
      assert.equal(await popup.locator('#target').innerText(), 'Koncept start', 'the draft plays the unpublished content');
      await popup.close();
      [popup] = await Promise.all([ctx.waitForEvent('page'), page.locator('#playDraftDev').click()]);
      popup.on('pageerror', e => errors.push(e.message));
      await popup.locator('#teleport').click();
      await popup.getByRole('button', { name: 'Vyrazit na cestu' }).click();
      const keys = await popup.evaluate(() => Object.keys(localStorage));
      assert.ok(keys.includes('progress:mock:draft:koncept-test'), 'draft progress has its own key');
      assert.equal(keys.some(k => k.startsWith('progress:mock:koncept-test')), false, 'draft progress never mixes with the published game');
      assert.equal(keys.includes('route:koncept-test'), false, 'a draft is never stored as a published route');
      await popup.goto(url('admin/?mode=edit&draft=koncept-test'));
      await popup.locator('#list li').first().waitFor();
      assert.match(await popup.locator('#list li').first().innerText(), /Koncept start/, 'the draft opens in the editor');
      assert.match(await popup.locator('.me-section a.link').innerText(), /Zpět do konceptu koncept-test/);
      await popup.goto(url('hra/?draft=neexistuje'));
      assert.match(await popup.locator('.errorpage').innerText(), /v tomto prohlížeči není/);
      await popup.close();

      await page.locator('#newRoute').click();
      const pages = ctx.pages().length;
      await page.locator('#playDraft').click();
      assert.ok(await page.locator('#errors').isVisible(), 'an incomplete draft cannot be played');
      assert.equal(ctx.pages().length, pages);
      await ctx.close();
    }

    assert.deepEqual(errors, []);
    console.log(`PASS (${BASE.href}) editor: add mode, start/tasks/finish, marker click/drag/keyboard, detail drafts, validation links, coordinates, reorder (buttons + drag), delete/undo, start assignment, spacing, YAML guard, import/export round trip, offline reload, field editing (follow position, Bod sem, Přesunout sem), phone touch/sheet, denied location, save to games folder, GitHub publish links + paste dialog for long routes, draft play, no JS errors`);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
