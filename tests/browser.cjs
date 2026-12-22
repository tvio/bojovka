const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
// BASE_URL lets the same test run against a subfolder deployment, e.g. http://localhost:5174/bojovka/
const BASE = new URL(process.env.BASE_URL || 'http://localhost:5173/');
const url = query => new URL(query, BASE).href;
const DEFAULT_CHROME = '/opt/google/chrome/chrome';
const executablePath = process.env.CHROME_PATH || (fs.existsSync(DEFAULT_CHROME) ? DEFAULT_CHROME : undefined);
(async () => {
  const browser = await chromium.launch({executablePath,headless:true,args:['--no-sandbox']});
  try {
    const context = await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
    // Arrival signal spy: vibration pattern and synthesized tones.
    await context.addInitScript(() => {
      window.signals = { vibrate:[], tones:0 };
      navigator.vibrate = pattern => { window.signals.vibrate.push(pattern); return true; };
      const create = AudioContext.prototype.createOscillator;
      AudioContext.prototype.createOscillator = function () { window.signals.tones++; return create.call(this); };
    });
    const page = await context.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(url('hra/?game=lucni-stezka&dev=1'));
    await page.locator('#teleport').waitFor();
    await page.locator('#mockAccuracy').fill('21'); await page.locator('#teleport').click();
    assert.equal(await page.locator('#station').evaluate(el => el.open),false);
    assert.deepEqual(await page.evaluate(() => window.signals),{ vibrate:[], tones:0 },'no signal without arrival');
    await page.locator('#mockAccuracy').fill('8'); await page.locator('#teleport').click();
    await page.locator('#station[open]').waitFor();
    assert.deepEqual(await page.evaluate(() => window.signals),{ vibrate:[[300,120,300]], tones:3 },'arrival vibrates and chimes');
    assert.equal(await page.locator('.top h1').innerText(),'Luční stezka');
    await page.getByRole('button',{name:'Vyrazit na cestu'}).click();
    await page.locator('#teleport').click();
    // A reached station cannot be dismissed by mistake: no cancel button, Escape and close() keep it open.
    await page.locator('#station[open]').waitFor();
    assert.equal(await page.locator('#station button').evaluateAll(els => els.map(el => el.textContent).join('|')),'Odeslat odpověď');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#station').evaluate(el => el.open),true,'Escape does not close the station');
    await page.locator('#station').evaluate(el => el.close());
    await page.waitForFunction(() => document.querySelector('#station').open);
    await page.getByLabel('Na východě',{exact:true}).check();
    await page.reload();
    await page.getByLabel('Na východě',{exact:true}).check();
    await page.getByRole('button',{name:'Odeslat odpověď'}).click();
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await context.setOffline(true); await page.reload();
    await page.waitForFunction(() => /Mapa může chybět/.test(document.querySelector('#offline')?.textContent));
    await page.locator('#teleport').click();
    await page.getByRole('button',{name:'Úkol splněn'}).click();
    await page.locator('#teleport').click();
    await page.getByRole('button',{name:'Dokončit a vyhodnotit'}).click();
    assert.equal(await page.locator('.score').innerText(),'1 / 1');
    await page.reload(); await page.locator('.score').waitFor();
    assert.equal(await page.locator('.score').innerText(),'1 / 1');
    await context.setOffline(false);
    await page.waitForFunction(() => navigator.onLine);
    await page.waitForTimeout(300);
    assert.equal(await page.locator('.score').isVisible(),true);
    assert.equal(await page.locator('.score').innerText(),'1 / 1');
    assert.deepEqual(errors,[]);
    await page.goto(url('hra/?game=lucni-stezka&dev=1'));
    await page.evaluate(() => localStorage.clear()); await page.reload();
    await page.locator('#teleport').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
    // Map controls are a compact row inside the header card, not large buttons over the map.
    const controls = await page.locator('.top .mapbar button:visible').evaluateAll(els => els.map(el => { const r = el.getBoundingClientRect(); return { id:el.id, h:r.height, w:r.width, top:r.top }; }));
    assert.deepEqual(controls.map(c => c.id),['center','orientation','zoomOut','zoomIn']);
    assert.ok(controls.every(c => c.h <= 34 && c.top === controls[0].top), `small buttons in one row ${JSON.stringify(controls)}`);
    assert.ok(await page.locator('.top').evaluate(el => el.getBoundingClientRect().bottom) <= 200, 'header card leaves the map visible');
    assert.equal(await page.locator('.leaflet-control-zoom').count(),0);
    const zoom = await page.evaluate(() => document.querySelector('.leaflet-tile-container')?.style.transform);
    await page.locator('#zoomOut').click(); await page.waitForTimeout(400);
    assert.notEqual(await page.evaluate(() => document.querySelector('.leaflet-tile-container')?.style.transform),zoom,'zoom button changes the map');
    assert.equal(await page.locator('#retry').isHidden(),true,'no location retry in simulation');
    await page.screenshot({path:'/tmp/bojovka-mobile.png'});
    assert.deepEqual(errors,[]);
    await context.close();

    // Real mode (no dev=1) driven by browser-emulated geolocation.
    const waypoints = [[50.0960,14.4200],[50.0964,14.4206],[50.0967,14.4212],[50.0970,14.4218]];
    const gpsContext = await browser.newContext({viewport:{width:390,height:844},permissions:['geolocation'],geolocation:{latitude:50.0900,longitude:14.4100,accuracy:5}});
    const real = await gpsContext.newPage(); real.on('pageerror', e => errors.push(e.message));
    await real.goto(url('hra/?game=lucni-stezka'));
    await real.locator('#status').waitFor();
    assert.equal(await real.locator('#manual').isHidden(),true);
    const moveTo = async ([latitude,longitude]) => { await gpsContext.setGeolocation({latitude,longitude,accuracy:5}); await real.locator('#station[open]').waitFor(); };
    await moveTo(waypoints[0]); await real.getByRole('button',{name:'Vyrazit na cestu'}).click();
    assert.equal(await real.locator('#retry').isHidden(),true,'retry only appears when location fails');
    await moveTo(waypoints[1]); await real.getByLabel('Na východě',{exact:true}).check(); await real.getByRole('button',{name:'Odeslat odpověď'}).click();
    await moveTo(waypoints[2]); await real.getByRole('button',{name:'Úkol splněn'}).click();
    await moveTo(waypoints[3]); await real.getByRole('button',{name:'Dokončit a vyhodnotit'}).click();
    assert.equal(await real.locator('.score').innerText(),'1 / 1');
    await gpsContext.close();

    // Denied location shows the retry button in the header.
    const deniedContext = await browser.newContext({viewport:{width:390,height:844}});
    const denied = await deniedContext.newPage(); denied.on('pageerror', e => errors.push(e.message));
    await denied.goto(url('hra/?game=lucni-stezka'));
    await denied.locator('.top #retry').waitFor();
    assert.match(await denied.locator('#status').innerText(),/Povol polohu/);
    await deniedContext.close();

    // Map turns with the phone compass (synthetic orientation events), drag and tap still follow the finger.
    const compassContext = await browser.newContext({viewport:{width:390,height:844}});
    const turn = await compassContext.newPage(); turn.on('pageerror', e => errors.push(e.message));
    await turn.goto(url('hra/?game=lucni-stezka&dev=1'));
    await turn.locator('#teleport').waitFor();
    // Browsers with DeviceOrientationEvent.requestPermission (iOS Safari, newer Chrome) first invite a tap.
    assert.match(await turn.locator('#orientation').innerText(),/^(Zapnout kompas|Bez kompasu)$/);
    await turn.locator('#orientation').click();
    await turn.waitForFunction(() => document.querySelector('#orientation').textContent === 'Bez kompasu'); // granted, but no compass data here
    await turn.locator('#compassNote').waitFor(); // the tap explains why nothing turned
    assert.match(await turn.locator('#compassNote').innerText(),/Simulace GPS zapni Kompas/);
    assert.equal(await turn.locator('#map').evaluate(el => el.style.transform),'');
    const face = deg => turn.evaluate(deg => { for (let i = 0; i < 40; i++) dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute',{alpha:(360 - deg) % 360,beta:0,gamma:0,absolute:true})); }, deg);
    await face(90); // phone top points east
    await turn.waitForFunction(() => document.querySelector('#map').style.transform === 'rotate(-90deg)');
    assert.equal(await turn.locator('#orientation').innerText(),'Mapa: telefon');
    assert.equal(await turn.locator('#orientation').getAttribute('aria-pressed'),'true');
    const side = await turn.locator('#map').evaluate(el => el.getBoundingClientRect().width);
    assert.ok(side >= Math.hypot(390,844) - 1, `rotated map covers the screen diagonal (${side})`);
    // Start point is due north of the simulated player: with the phone facing east the arrow points left.
    await turn.waitForFunction(() => /rotate\(-9\d/.test(document.querySelector('#arrow').style.transform));
    assert.equal(await turn.locator('.compass').evaluate(el => el.style.getPropertyValue('--heading')),'90');
    for (const control of ['#zoomIn','.leaflet-control-attribution']) assert.equal(await turn.locator(control).evaluate(el => !el.closest('#map')),true, `${control} does not rotate`);
    const player = () => turn.locator('path[stroke="white"]').evaluate(el => { const r = el.getBoundingClientRect(); return { x:r.x + r.width / 2, y:r.y + r.height / 2 }; });
    await turn.locator('.dev summary').click(); // collapse the simulation panel so the finger lands on the map
    const before = await player();
    await turn.mouse.move(200,560); await turn.mouse.down(); await turn.mouse.move(250,580,{steps:5}); await turn.mouse.move(300,600,{steps:5}); await turn.waitForTimeout(150); await turn.mouse.up(); // pause: no inertia after release
    await turn.waitForTimeout(400);
    const dragged = await player();
    assert.ok(Math.abs(dragged.x - before.x - 100) < 6 && Math.abs(dragged.y - before.y - 40) < 6, `rotated map follows the finger ${JSON.stringify({before,dragged})}`);
    await turn.mouse.click(120,620); await turn.waitForTimeout(200);
    const tapped = await player();
    assert.ok(Math.abs(tapped.x - 120) < 4 && Math.abs(tapped.y - 620) < 4, `tap in rotated map moves simulated player there ${JSON.stringify(tapped)}`);
    await turn.locator('#orientation').click();
    assert.equal(await turn.locator('#orientation').innerText(),'Mapa: sever');
    await turn.waitForFunction(() => document.querySelector('#map').style.transform === '' && !document.querySelector('#map').classList.contains('rotating'));
    await turn.reload(); await turn.locator('#teleport').waitFor(); await face(90);
    await turn.waitForTimeout(200);
    assert.equal(await turn.locator('#orientation').innerText(),'Mapa: sever', 'north-up choice survives reload');
    assert.equal(await turn.locator('#map').evaluate(el => el.style.transform),'');
    await turn.locator('#orientation').click();
    await turn.waitForFunction(() => document.querySelector('#map').style.transform === 'rotate(-90deg)');
    assert.equal(await turn.locator('#compassNote').isHidden(),true);
    // Simulated compass in the dev panel turns the map without a magnetometer.
    await turn.locator('#mockCompass').check(); await turn.locator('#mockHeading').fill('180');
    await turn.waitForFunction(() => document.querySelector('#map').style.transform === 'rotate(-180deg)');
    assert.equal(await turn.locator('#mockHeadingValue').innerText(),'180°');
    await turn.waitForTimeout(1500); await turn.screenshot({path:'/tmp/bojovka-rotated.png'});
    await compassContext.close();

    // Route edited by the organizer during the game: the player is offered the new version and keeps the progress.
    const editContext = await browser.newContext({viewport:{width:390,height:844}});
    const edit = await editContext.newPage(); edit.on('pageerror', e => errors.push(e.message));
    const sample = fs.readFileSync(require('node:path').join(__dirname,'../web/games/lucni-stezka.yaml'),'utf8');
    await edit.goto(url('hra/')); await edit.evaluate(yaml => localStorage.setItem('draft-route:upravy', yaml), sample);
    await edit.goto(url('hra/?draft=upravy&dev=1')); await edit.locator('#teleport').waitFor();
    await edit.locator('#teleport').click(); await edit.getByRole('button',{name:'Vyrazit na cestu'}).click();
    await edit.locator('#teleport').click(); await edit.getByLabel('Na východě',{exact:true}).check(); await edit.getByRole('button',{name:'Odeslat odpověď'}).click();
    await edit.waitForFunction(() => /Stanoviště 3 z 4/.test(document.querySelector('#progress').textContent));
    assert.equal(await edit.locator('#routeUpdate').isHidden(),true);
    // Organizer inserts a station behind the player (between start and the answered question) and moves the current one.
    const changed = sample.replace('  - id: svetove-strany', '  - id: pridany\n    type: task\n    latitude: 50.0962\n    longitude: 14.4203\n    text: Nový bod\n  - id: svetove-strany').replace('latitude: 50.0967','latitude: 50.0968');
    assert.notEqual(changed,sample);
    await edit.evaluate(yaml => { localStorage.setItem('draft-route:upravy', yaml); document.dispatchEvent(new Event('visibilitychange')); }, changed);
    await edit.locator('#routeUpdate').waitFor();
    await edit.getByRole('button',{name:'Načíst novou verzi'}).click();
    await edit.waitForFunction(() => /Stanoviště 4 z 5/.test(document.querySelector('#progress')?.textContent));
    assert.match(await edit.locator('.top p.notice').innerText(),/Trasa byla upravena. Tvůj postup zůstal zachovaný, jedno stanoviště za tebou se přeskočí/);
    await edit.locator('#teleport').click(); await edit.getByRole('button',{name:'Úkol splněn'}).click();
    await edit.locator('#teleport').click(); await edit.getByRole('button',{name:'Dokončit a vyhodnotit'}).click();
    assert.equal(await edit.locator('.score').innerText(),'1 / 1','answer kept across the edit');
    assert.match(await edit.locator('.summary').innerText(),/Přeskočená stanoviště: 1/);
    await editContext.close();

    // Home screens and installable manifests: player (hra/) and organizer (admin/).
    const homeContext = await browser.newContext({viewport:{width:390,height:844}});
    const home = await homeContext.newPage(); home.on('pageerror', e => errors.push(e.message));
    await home.goto(url('hra/'));
    await home.getByRole('heading',{name:'Vítej v Bojovce'}).waitFor();
    const playerGames = await home.locator('.game strong').allInnerTexts();
    assert.ok(playerGames.includes('Luční stezka'), JSON.stringify(playerGames));
    assert.equal(await home.getByRole('link',{name:/Upravit|Správa/}).count(),0,'player home has no editing entry');
    // Each app has its own folder and manifest scope; the scopes must not contain each other, otherwise
    // the browser treats the organizer pages as part of the installed player app.
    const scopes = [];
    for (const [page, icon] of [['hra/','bojovka'],['admin/','bojovka-admin']]) {
      const manifestName = `${page}manifest.webmanifest`;
      await home.goto(url(page));
      const href = await home.locator('link[rel=manifest]').getAttribute('href');
      assert.equal(href,'./manifest.webmanifest');
      const manifest = await home.evaluate(async href => (await fetch(href)).json(), href);
      assert.equal(manifest.display,'standalone'); assert.equal(new URL(manifest.start_url, url(manifestName)).href,url(page));
      scopes.push(new URL(manifest.scope, url(manifestName)).href);
      for (const size of ['192x192','512x512']) {
        const entry = manifest.icons.find(i => i.sizes === size); assert.ok(entry?.src.includes(`${icon}-${size.split('x')[0]}.png`), `${manifestName} ${size}`);
        const dims = await home.evaluate(async src => { const img = new Image(); img.src = src; await img.decode(); return `${img.naturalWidth}x${img.naturalHeight}`; }, new URL(entry.src, url(manifestName)).href);
        assert.equal(dims,size,`${entry.src} has the declared size`);
      }
    }
    assert.deepEqual(scopes,[url('hra/'),url('admin/')]);
    assert.ok(!scopes[0].startsWith(scopes[1]) && !scopes[1].startsWith(scopes[0]),`separate scopes ${scopes}`);
    await home.getByRole('heading',{name:'Správa tras'}).waitFor();
    await home.locator('.game',{hasText:'Luční stezka'}).getByRole('link',{name:'Upravit'}).click();
    await home.locator('#slug').waitFor({state:'attached'});
    assert.equal(await home.locator('#slug').inputValue(),'lucni-stezka');
    assert.equal(await home.locator('[data-setting=title]').inputValue(),'Luční stezka');
    await home.getByRole('link',{name:'← Trasy'}).click();
    await home.getByRole('heading',{name:'Správa tras'}).waitFor();
    // Offline: both home screens come from the service worker cache, the list from the last fetched index.json.
    await home.evaluate(async () => { await navigator.serviceWorker.ready; });
    await home.reload(); await home.waitForFunction(() => !!navigator.serviceWorker.controller);
    await home.locator('.games').waitFor();
    await homeContext.setOffline(true);
    await home.reload(); await home.getByRole('heading',{name:'Správa tras'}).waitFor();
    assert.ok((await home.locator('.game strong').allInnerTexts()).includes('Luční stezka'),'admin list offline');
    await home.goto(url('hra/')); await home.getByRole('heading',{name:'Vítej v Bojovce'}).waitFor();
    await home.locator('.game',{hasText:'Luční stezka'}).getByRole('link',{name:'Hrát'}).click();
    await home.locator('#status').waitFor();
    assert.equal(await home.locator('.top h1').innerText(),'Luční stezka');
    await homeContext.close();

    // Old addresses keep working: the root forwards to the player app (editing to the organizer app), admin.html to admin/.
    const redirectContext = await browser.newContext({viewport:{width:390,height:844}});
    const old = await redirectContext.newPage(); old.on('pageerror', e => errors.push(e.message));
    for (const [from, to] of [['?game=lucni-stezka&dev=1','hra/?game=lucni-stezka&dev=1'],['','hra/'],['?mode=edit&game=lucni-stezka','admin/?mode=edit&game=lucni-stezka'],['admin.html','admin/'],['admin.html?mode=edit','admin/?mode=edit']]) {
      await old.goto(url(from),{waitUntil:'commit'});
      await old.waitForURL(url(to));
    }
    await old.locator('#emap.leaflet-container').waitFor();
    await redirectContext.close();

    assert.deepEqual(errors,[]);
    console.log(`PASS (${BASE.href}): accuracy gate, full game, modal restore, offline reload, score restore, online after finish, mobile width, compact header controls, real GPS mode, denied location retry, compass-rotated map, arrival sound+vibration, player/admin home + manifests + offline, route edit keeps progress, separate app scopes + old address redirects, no JS errors`);
  } finally { await browser.close(); }
})().catch(e => {console.error(e);process.exitCode=1;});
