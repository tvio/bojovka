# GPS bojovka

Statická mobilní hra v češtině pro otevřený terén. Čistý JavaScript, Leaflet 1.9.4 a js-yaml 4.1.1 jsou uloženy lokálně v `vendor/` včetně licencí. Build ani instalace npm balíčků nejsou potřeba.

## Spuštění

```sh
python3 -m http.server 5173 --bind 127.0.0.1
```

- Hra: http://localhost:5173/?game=lucni-stezka
- Simulace: http://localhost:5173/?game=lucni-stezka&dev=1
- Editor: http://localhost:5173/?mode=edit&game=lucni-stezka

V simulaci klikni do mapy, přeskoč na aktuální bod nebo spusť chůzi rychlostí 5 km/h. Lze změnit přesnost, stáří a dostupnost polohy. Testovací průběh má vlastní úložiště. Ukázková trasa je na Letné; před použitím venku ověř souřadnice a přístupnost míst.

Pro mobil použij HTTPS, například `cloudflared tunnel --url http://localhost:5173`. Samotná LAN adresa přes HTTP pro geolokaci nestačí. Pro skutečnou hru nepoužívej `dev=1`.

## Vlastní hra

Editor podporuje formulář stanovišť, import, přidávání, řazení a export YAML; exportovaný soubor ručně vlož do `games/nazev-hry.yaml`. Odkaz je `?game=nazev-hry`. Název hry vychází z názvu souboru. Zdrojový YAML v editoru nejprve aplikuj tlačítkem. Editor neukládá změny na server ani automaticky při zavření.

GPS souřadnice v editoru vlož do jediného pole jako `48.8078519N, 16.6407364E` z Mapy.com. Podporuje také S/W a dvojici desetinných čísel `48.8078519, 16.6407364`. V YAML se ukládají jako samostatná čísla `latitude` a `longitude`.

První bod musí mít typ `start`, poslední `finish`, prostřední `question` nebo `task`. Každý bod má jedinečné `id`, `latitude`, `longitude` a `text`; `title` a `hint` jsou volitelné. Otázka má pole `options` a jeden `correctAnswer` (index od nuly). Viz ukázkový soubor. `arrivalRadiusM` je 10–30 m, výchozí 15, přepisovatelný u bodu. `showDistance` (výchozí true) a `showTarget` (výchozí false) řídí nápovědu navigace.

Čas začíná potvrzením startu a končí potvrzením cíle. Hodnocení se zobrazí až na konci. Průběh je v localStorage, oddělený podle hry, obsahu trasy a režimu. Změna trasy zahájí nový průběh; starý se nepřiřadí k jiným otázkám. Odemykání funguje jen ve viditelné aplikaci a s novým měřením po návratu. Aplikace se podle dostupnosti pokouší udržet obrazovku rozsvícenou.

## Offline a nasazení

Service worker uloží aplikaci a načtené trasy po prvním úspěšném online načtení. Počkej na jeho instalaci před odpojením; při prvním otevření bez internetu není co načíst. Otázky a navigace fungují i bez mapy. Veřejné OSM dlaždice se hromadně nestahují ani neukládají přes service worker: [podmínky OSM](https://operations.osmfoundation.org/policies/tiles/) přednačítání pro offline použití nepovolují. Offline mapové balíčky vyžadují jiný zdroj a jsou odložené.

Na statický hosting nahraj celý projekt (pro běh stačí index.html, src, vendor, games a sw.js). Není potřeba backend ani build. Parametrické odkazy fungují i v podsložce na GitHub Pages. Čisté adresy `/bojovka/nazev` zatím nejsou nakonfigurované; podporovaná varianta používá query parametry. Po změně souborů aplikace zvýš verzi cache v `sw.js`; nová verze se aktivuje po uzavření starých záložek.

## Ověření

S Node.js 22+: `npm test` nebo `node --test tests/*.test.js`. Testy ověřují GPS hranice, ruční příchod, validaci YAML, pořadí stanovišť, obnovení a skóre. Prohlížečové testy jsou v `tests/browser.cjs` a vyžadují Playwright a běžící server; spouštějí se příkazem `node tests/browser.cjs`.

Před hrou zbývá reálný průchod na Android Chrome a iOS Safari: přesnost polohy, oprávnění kompasu a chování při zamčení. Les, fotografie a týmový backend jsou mimo první verzi. Výsledky i čas jsou klientské a rodinná hra nebrání podvádění.
