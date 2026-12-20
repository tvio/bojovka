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
    const page = await context.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(url('?game=lucni-stezka&dev=1'));
    await page.locator('#teleport').waitFor();
    await page.locator('#mockAccuracy').fill('21'); await page.locator('#teleport').click();
    assert.equal(await page.locator('#station').evaluate(el => el.open),false);
    await page.locator('#mockAccuracy').fill('8'); await page.locator('#teleport').click();
    await page.getByRole('button',{name:'Vyrazit na cestu'}).click();
    await page.locator('#teleport').click();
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
    await page.goto(url('?game=lucni-stezka&dev=1'));
    await page.evaluate(() => localStorage.clear()); await page.reload();
    await page.locator('#teleport').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
    await page.screenshot({path:'/tmp/bojovka-mobile.png'});
    assert.deepEqual(errors,[]);
    await context.close();

    // Real mode (no dev=1) driven by browser-emulated geolocation.
    const waypoints = [[50.0960,14.4200],[50.0964,14.4206],[50.0967,14.4212],[50.0970,14.4218]];
    const gpsContext = await browser.newContext({viewport:{width:390,height:844},permissions:['geolocation'],geolocation:{latitude:50.0900,longitude:14.4100,accuracy:5}});
    const real = await gpsContext.newPage(); real.on('pageerror', e => errors.push(e.message));
    await real.goto(url('?game=lucni-stezka'));
    await real.locator('#status').waitFor();
    assert.equal(await real.locator('#manual').isHidden(),true);
    const moveTo = async ([latitude,longitude]) => { await gpsContext.setGeolocation({latitude,longitude,accuracy:5}); await real.locator('#station[open]').waitFor(); };
    await moveTo(waypoints[0]); await real.getByRole('button',{name:'Vyrazit na cestu'}).click();
    await moveTo(waypoints[1]); await real.getByLabel('Na východě',{exact:true}).check(); await real.getByRole('button',{name:'Odeslat odpověď'}).click();
    await moveTo(waypoints[2]); await real.getByRole('button',{name:'Úkol splněn'}).click();
    await moveTo(waypoints[3]); await real.getByRole('button',{name:'Dokončit a vyhodnotit'}).click();
    assert.equal(await real.locator('.score').innerText(),'1 / 1');
    await gpsContext.close();

    assert.deepEqual(errors,[]);
    console.log(`PASS (${BASE.href}): accuracy gate, full game, modal restore, offline reload, score restore, online after finish, mobile width, real GPS mode, no JS errors`);
  } finally { await browser.close(); }
})().catch(e => {console.error(e);process.exitCode=1;});
