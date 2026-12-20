# GPS bojovka

Statická mobilní hra v češtině pro otevřený terén. Čistý JavaScript, Leaflet 1.9.4 a js-yaml 4.1.1 jsou uloženy lokálně v `web/vendor/` včetně licencí. Pro běh hry není potřeba build ani npm balíčky.

## Struktura

- `web/` – celý web (index.html, sw.js, src, games, vendor). Přesně tento obsah se nasazuje na GitHub Pages.
- `tests/` – jednotkové testy (`core.test.js`) a prohlížečový test (`browser.cjs`).
- `docs/` – zadání a připomínky.
- `.github/workflows/pages.yml` – testy a nasazení na GitHub Pages.

## Spuštění

Z kořene repozitáře:

```sh
npm start   # = python3 -m http.server 5173 --bind 127.0.0.1 --directory web
```

- Hra: http://localhost:5173/?game=lucni-stezka
- Simulace: http://localhost:5173/?game=lucni-stezka&dev=1
- Editor: http://localhost:5173/?mode=edit&game=lucni-stezka

V simulaci klikni do mapy, přeskoč na aktuální bod nebo spusť chůzi rychlostí 5 km/h. Lze změnit přesnost, stáří a dostupnost polohy. Testovací průběh má vlastní úložiště. Ukázková trasa je na Letné; před použitím venku ověř souřadnice a přístupnost míst.

Pro mobil použij HTTPS: nasazenou verzi na GitHub Pages (viz níže), nebo dočasně tunel, například `cloudflared tunnel --url http://localhost:5173`. Samotná LAN adresa přes HTTP pro geolokaci nestačí. Pro skutečnou hru nepoužívej `dev=1`.

## Vlastní hra

Editor podporuje formulář stanovišť, import, přidávání, řazení a export YAML; exportovaný soubor ulož do `web/games/nazev-hry.yaml`, commitni a pushni do `main` – workflow ho nasadí. Odkaz je `?game=nazev-hry`. Název hry vychází z názvu souboru. Zdrojový YAML v editoru nejprve aplikuj tlačítkem. Editor neukládá změny na server ani automaticky při zavření.

GPS souřadnice v editoru vlož do jediného pole jako `48.8078519N, 16.6407364E` z Mapy.com. Podporuje také S/W a dvojici desetinných čísel `48.8078519, 16.6407364`. V YAML se ukládají jako samostatná čísla `latitude` a `longitude`.

První bod musí mít typ `start`, poslední `finish`, prostřední `question` nebo `task`. Každý bod má jedinečné `id`, `latitude`, `longitude` a `text`; `title` a `hint` jsou volitelné. Otázka má pole `options` a jeden `correctAnswer` (index od nuly). Viz ukázkový soubor. `arrivalRadiusM` je 10–30 m, výchozí 15, přepisovatelný u bodu. `showDistance` (výchozí true) a `showTarget` (výchozí false) řídí nápovědu navigace.

Čas začíná potvrzením startu a končí potvrzením cíle. Hodnocení se zobrazí až na konci. Průběh je v localStorage, oddělený podle hry, obsahu trasy a režimu. Změna trasy zahájí nový průběh; starý se nepřiřadí k jiným otázkám. Odemykání funguje jen ve viditelné aplikaci a s novým měřením po návratu. Aplikace se podle dostupnosti pokouší udržet obrazovku rozsvícenou.

## Offline

Service worker uloží aplikaci a načtené trasy po prvním úspěšném online načtení. Počkej na jeho instalaci před odpojením; při prvním otevření bez internetu není co načíst. Otázky a navigace fungují i bez mapy. Veřejné OSM dlaždice se hromadně nestahují ani neukládají přes service worker: [podmínky OSM](https://operations.osmfoundation.org/policies/tiles/) přednačítání pro offline použití nepovolují. Offline mapové balíčky vyžadují jiný zdroj a jsou odložené.

Po změně souborů aplikace (`web/src`, `web/vendor`, `web/index.html`) zvyš verzi cache v `web/sw.js`; nová verze se aktivuje po uzavření starých záložek. Trasy v `web/games/` se při online načtení stahují vždy znovu, verzi cache kvůli nim měnit nemusíš.

## Nasazení na GitHub Pages

Workflow `.github/workflows/pages.yml` se spouští při pushi do `main` nebo ručně (Actions → GitHub Pages → Run workflow). Nejdřív proběhnou jednotkové i prohlížečové testy, teprve potom se jako Pages artefakt nahraje obsah `web/` a nasadí se.

První nasazení:

1. V repozitáři na GitHubu zvol **Settings → Pages → Build and deployment → Source → GitHub Actions**.
2. Pushni `main` (nebo spusť workflow ručně).
3. Po doběhnutí je adresa v detailu běhu u úlohy `deploy` a v prostředí `github-pages`.

| Režim | URL |
| --- | --- |
| Hra s GPS | https://tvio.github.io/bojovka/?game=lucni-stezka |
| Simulace | https://tvio.github.io/bojovka/?game=lucni-stezka&dev=1 |
| Editor | https://tvio.github.io/bojovka/?mode=edit&game=lucni-stezka |

Web běží v podsložce `/bojovka/`; všechny cesty jsou relativní, takže funguje lokálně na `/` i na Pages. Čisté adresy `/bojovka/nazev` zatím nejsou nakonfigurované; podporovaná varianta používá query parametry.

## Ověření

S Node.js 22+ z kořene repozitáře:

```sh
npm test                 # jednotkové testy (GPS hranice, ruční příchod, validace YAML, pořadí, obnovení, skóre)
npm install              # jednou: Playwright pro prohlížečový test
npm start &              # server na http://localhost:5173
npm run test:browser     # simulace, offline obnovení, výsledky, editor, skutečný GPS režim s emulovanou polohou
```

Prohlížečový test použije Chrome z `CHROME_PATH`, jinak `/opt/google/chrome/chrome`, jinak prohlížeč stažený Playwrightem (`npx playwright install chromium`). Proměnnou `BASE_URL` jde test pustit proti nasazení v podsložce, např. `BASE_URL=http://localhost:5174/bojovka/` (server nad adresářem, ve kterém je kopie `web/` pod názvem `bojovka/`).

Před hrou zbývá reálný průchod na Android Chrome a iOS Safari: přesnost polohy, oprávnění kompasu a chování při zamčení. Les, fotografie a týmový backend jsou mimo první verzi. Výsledky i čas jsou klientské a rodinná hra nebrání podvádění.
