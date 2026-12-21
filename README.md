# GPS bojovka

Statická mobilní hra v češtině pro otevřený terén. Čistý JavaScript, Leaflet 1.9.4 a js-yaml 4.1.1 jsou uloženy lokálně v `web/vendor/` včetně licencí. Pro běh hry není potřeba build ani npm balíčky.

## Struktura

- `web/` – celý web (index.html, sw.js, src, games, vendor). Přesně tento obsah se nasazuje na GitHub Pages. V `web/src/` je herní logika (`core.js`), hra (`app.js`), mapový editor (`editor.js`) a logika rozpracované trasy pro editor (`draft.js`).
- `tests/` – jednotkové testy (`core.test.js`, `draft.test.js`) a prohlížečové testy hry (`browser.cjs`) a editoru (`editor-browser.cjs`).
- `docs/` – zadání, připomínky a jednorázová zadání (např. `zadani-mapovy-editor.md`).
- `.github/workflows/pages.yml` – testy a nasazení na GitHub Pages.

## Spuštění

Z kořene repozitáře:

```sh
npm start   # = python3 -m http.server 5173 --bind 127.0.0.1 --directory web
```

- Hra: http://localhost:5173/?game=lucni-stezka
- Simulace: http://localhost:5173/?game=lucni-stezka&dev=1
- Editor existující trasy: http://localhost:5173/?mode=edit&game=lucni-stezka
- Editor nové trasy: http://localhost:5173/?mode=edit

V simulaci klikni do mapy, přeskoč na aktuální bod nebo spusť chůzi rychlostí 5 km/h. Lze změnit přesnost, stáří a dostupnost polohy. Testovací průběh má vlastní úložiště. Ukázková trasa je na Letné; před použitím venku ověř souřadnice a přístupnost míst.

Pro mobil použij HTTPS: nasazenou verzi na GitHub Pages (viz níže), nebo dočasně tunel, například `cloudflared tunnel --url http://localhost:5173`. Samotná LAN adresa přes HTTP pro geolokaci nestačí. Pro skutečnou hru nepoužívej `dev=1`.

## Vlastní hra: mapový editor

Trasu vytvoříš v editoru přímo v mapě: nejdřív naklikáš stanoviště, potom doplníš jejich obsah. Na počítači je vedle mapy panel se seznamem a detailem bodu, na telefonu vysouvací spodní panel (tlačítko **Sbalit/Rozbalit**). Editor funguje i bez mapového podkladu a nepotřebuje GPS; poloha se zjišťuje jen po stisknutí **Moje poloha**.

1. Otevři `?mode=edit` (nová trasa), nebo `?mode=edit&game=nazev` (úprava existující). V editoru lze také **Načíst YAML** nebo začít **Novou trasu**.
2. Zapni **Přidávat body** a klepej do mapy. První bod je Start, další jsou Úkoly. Mimo tento režim klepnutí do mapy nic nevytváří; posun mapy ani klepnutí na značku bod nepřidají. Na telefonu se panel při přidávání sbalí, aby byla vidět mapa.
3. **Ukončit trasu** udělá z posledního bodu Cíl a přidávání vypne. Body přidané potom se vloží před Cíl.
4. Klepni na značku nebo položku seznamu a doplň **Typ** (Úkol/Otázka), **Název**, **Zadání**, u otázky odpovědi a správnou odpověď, případně nápovědu a vlastní poloměr. Rozepsané hodnoty zůstávají při přepínání bodů. Nedokončené body mají přerušovaný okraj a štítek „nedokončené“.
5. Polohu bodu změníš přetažením značky, nebo vložením souřadnic v detailu (desetinně `48.8078519, 16.6407364` nebo z Mapy.com `48.8078519N, 16.6407364E`). Bod jde přidat i podle souřadnic (**Přidat bod podle souřadnic**).
6. Pořadí prostředních bodů měníš šipkami ↑/↓ v seznamu nebo přetažením položky myší. Start zůstává první a Cíl poslední. ID bodů se při přečíslování nemění.
7. **Smazat bod** jde z detailu; hned potom můžeš **Vrátit smazání**. Po smazání Startu/Cíle editor nabídne nastavit první/poslední bod jako Start/Cíl; vyplněný bod se mění až po potvrzení.
8. Hotovou trasu dostaneš z editoru jedním z tlačítek níže. Každé nejdřív zkontroluje celou trasu; chyby se vypíšou jako odkazy na konkrétní bod a pole. Odkaz na hru je `?game=nazev`, kde `nazev` je **Název souboru**.

| Tlačítko | Co udělá | Kde funguje |
| --- | --- | --- |
| **Stáhnout YAML** | Stáhne `nazev.yaml`, který ručně uložíš do `web/games/`, commitneš a pushneš. | všude |
| **Uložit do games** | Zapíše `nazev.yaml` přímo do vybrané složky. Poprvé vyber `web/games` v repozitáři; prohlížeč si ji zapamatuje (po restartu se jen zeptá na povolení), jinou zvolíš přes **Změnit složku**. Přepsání jiného existujícího souboru potvrzuješ. Na `npm start` je hra hned na `?game=nazev`; na Pages až po commitu a pushi. | Chrome/Edge na počítači (File System Access API); jinde se tlačítko neukáže |
| **Publikovat na GitHubu** | Otevře na GitHubu nový soubor `web/games/nazev.yaml` s obsahem trasy; stačí dát **Commit changes** a workflow hru za 1–2 min nasadí na https://tvio.github.io/bojovka/?game=nazev. U trasy otevřené z `?game=` místo toho otevře úpravu existujícího souboru a YAML vloží do schránky (Ctrl+A, Ctrl+V). Dlouhá trasa se do odkazu nevejde, pak se také vkládá ze schránky. Nepotřebuje token ani backend, jen přihlášení na GitHubu s právem zápisu. | všude, i z telefonu |
| **Hrát koncept** / **Koncept v simulaci** | Uloží trasu jen do tohoto prohlížeče a otevře ji v nové kartě na `?draft=nazev` (případně s `&dev=1`). Nic se nezveřejní. Průběh konceptu je oddělený od zveřejněné hry stejného jména; po úpravě v editoru tlačítko stiskni znovu. Koncept jde zpět do editoru přes `?mode=edit&draft=nazev`. | všude, i offline |

Cílový repozitář pro **Publikovat na GitHubu** je konstanta `GITHUB_REPO` ve `web/src/draft.js` (při forku ji změň). Rozpracovaný koncept editor jinak nikam neukládá; při zavření stránky s neexportovanými změnami prohlížeč varuje. Před nahrazením rozpracované trasy (nová trasa, import, použití YAML) se editor zeptá. Čára mezi body ukazuje jen pořadí, ne průchodnou cestu. **Zdrojový YAML** v pokročilých údajích lze upravit ručně; úpravy se projeví až tlačítkem **Použít YAML** a neplatný YAML koncept nezmění.

První bod musí mít typ `start`, poslední `finish`, prostřední `question` nebo `task`. Každý bod má jedinečné `id`, `latitude`, `longitude` a `text`; `title` a `hint` jsou volitelné. Otázka má pole `options` a jeden `correctAnswer` (index od nuly). Viz ukázkový soubor. `showDistance` (výchozí true) a `showTarget` (výchozí false) řídí nápovědu navigace.

### Poloměr a přesnost GPS

`arrivalRadiusM` je 5–30 m, výchozí 10, a jde ho přepsat u jednotlivého bodu.

- **Automatické odemčení:** hráč je od bodu nejvýš `arrivalRadiusM` metrů **a zároveň** telefon hlásí přesnost aspoň tak dobrou jako poloměr. Při poloměru 5 m tedy musí být přesnost ±5 m nebo lepší.
- **Tlačítko „Jsem na místě“:** objeví se po 30 s nepřetržitých měření do dvojnásobku poloměru, s přesností nejvýš dvojnásobek poloměru (max. ±20 m). Takový příchod se ve výsledcích počítá jako ruční.
- **Vzdálenost bodů:** sousední stanoviště musí být od sebe dál než součet jejich poloměrů, jinak jdou odemknout z jednoho místa. Editor na to upozorní. Prakticky volte rozestupy aspoň 20–30 m.

Orientačně: velká trasa v parku 15 m, malá trasa kolem domu 5–8 m. U zdí a pod stromy mívá telefon přesnost horší než ±10 m; pak pomůže tlačítko „Jsem na místě“ nebo poloměr zvětšit.

### Postup: nová hra kolem domu

1. `npm start`, otevři http://localhost:5173/?mode=edit a dej **Moje poloha** (nebo mapu posuň ručně).
2. V **Nastavení hry** dej poloměr 5–8 m, zapni **Přidávat body** a naklikej trasu s rozestupy aspoň 20–30 m. Pak **Ukončit trasu**.
3. Doplň obsah bodů, do **Název souboru** napiš např. `barak` a vyzkoušej trasu tlačítkem **Koncept v simulaci**.
4. Dej **Uložit do games** (poprvé vyber složku `web/games`), commitni a pushni. Bez repozitáře po ruce dej **Publikovat na GitHubu** a na GitHubu **Commit changes**. Po doběhnutí workflow je hra na https://tvio.github.io/bojovka/?game=barak.

Čas začíná potvrzením startu a končí potvrzením cíle. Hodnocení se zobrazí až na konci. Průběh je v localStorage, oddělený podle hry, obsahu trasy a režimu. Změna trasy zahájí nový průběh; starý se nepřiřadí k jiným otázkám. Odemykání funguje jen ve viditelné aplikaci a s novým měřením po návratu. Aplikace se podle dostupnosti pokouší udržet obrazovku rozsvícenou.

**Příklad YAML struktury** (`web/games/barak.yaml`):
```yaml
arrivalRadiusM: 8
showDistance: true
showTarget: false
waypoints:
  - id: start-barak
    type: start
    title: Start
    latitude: 50.1234567
    longitude: 14.5678901
    text: "Vítej na trase kolem baráky!"
    hint: "Start je u baráky."
  - id: otazka-1
    type: question
    title: Která strana?
    latitude: 50.1235000
    longitude: 14.5680000
    text: "Kudy jdeš?"
    options:
      - Vlevo
      - Vpravo
      - Přímo
    correctAnswer: 1
    hint: "Podívej se na zem."
  - id: ukol-1
    type: task
    title: Fyzická úloha
    latitude: 50.1236000
    longitude: 14.5681000
    text: "Skákej 10x na jedné noze."
  - id: finish-barak
    type: finish
    title: Konec!
    latitude: 50.1237000
    longitude: 14.5682000
    text: "Gratuluji, zvládl jsi to!"
```

## Offline

Service worker uloží aplikaci a načtené trasy po prvním úspěšném online načtení. Počkej na jeho instalaci před odpojením; při prvním otevření bez internetu není co načíst. Otázky a navigace fungují i bez mapy. Veřejné OSM dlaždice se hromadně nestahují ani neukládají přes service worker: [podmínky OSM](https://operations.osmfoundation.org/policies/tiles/) přednačítání pro offline použití nepovolují. Offline mapové balíčky vyžadují jiný zdroj a jsou odložené.

Service worker bere soubory aplikace i trasy přednostně ze serveru (síť napřed, cache jako záloha). Bez internetu, nebo když server neodpoví do 4 s, použije uloženou verzi. Po změně kódu nebo trasy proto stačí obyčejné obnovení stránky, a to na localhostu i na telefonu po nasazení. Zavírat záložky ani dělat Ctrl+Shift+R není potřeba. Nová verze `web/sw.js` převezme řízení hned. Verzi cache v `web/sw.js` stačí zvýšit při změně seznamu souborů nebo samotného service workeru; staré cache se pak smažou.

Již otevřená stránka nový kód sama nenačte, ten se použije až při dalším načtení. Rozehraný průběh zůstává uložený.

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
npm run test:browser     # hra (simulace, offline, výsledky, GPS s emulovanou polohou) a mapový editor
```

Prohlížečové testy jsou `tests/browser.cjs` (hra) a `tests/editor-browser.cjs` (editor; mapové dlaždice blokuje, takže nezávisí na OSM). Použijí Chrome z `CHROME_PATH`, jinak `/opt/google/chrome/chrome`, jinak prohlížeč stažený Playwrightem (`npx playwright install chromium`). Proměnnou `BASE_URL` jde test pustit proti nasazení v podsložce, např. `BASE_URL=http://localhost:5174/bojovka/` (server nad adresářem, ve kterém je kopie `web/` pod názvem `bojovka/`).

Před hrou zbývá reálný průchod na Android Chrome a iOS Safari: přesnost polohy, oprávnění kompasu a chování při zamčení. Les, fotografie a týmový backend jsou mimo první verzi. Výsledky i čas jsou klientské a rodinná hra nebrání podvádění.
