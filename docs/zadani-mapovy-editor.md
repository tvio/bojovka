# Mapový editor bojovky – zadání pro Claude

Stav: **implementováno 2026-12-20**, ověřeno automatickými testy lokálně (viz sekce 9). Test na skutečném telefonu a veřejné nasazení zatím neproběhly.

Implementuj editor, ve kterém organizátor nejprve nakliká stanoviště na mapě a potom doplní jejich obsah. Řiď se `CLAUDE.md`, nejprve prověř aktuální kód a testy. Zachovej české rozhraní, současný formát YAML a fungování hry. Změny připrav a ověř lokálně. Veřejné nasazení není součástí tohoto zadání.

## 1. Rozsah a současný stav

- Editor je v `web/src/editor.js`, vstup přes `?mode=edit`. Používá formulář, import a export YAML. Mapa ve hře již používá lokální Leaflet.
- Použij stávající Leaflet a mapový podklad. Zachovej atribuci zdroje mapy a relativní cesty pro GitHub Pages.
- Hlavní plochou editoru bude mapa. Na počítači zobraz vedle ní seznam stanovišť a detail vybraného bodu. Na telefonu použij vysouvací spodní panel s možností sbalení, aby šlo dál pracovat s mapou.
- Samostatné modální okno používej jen pro krátká potvrzení, pokud jsou potřeba. Opakované vyplňování bodů probíhá v panelu.
- Součástí první verze jsou přidání, přesun, smazání, změna pořadí, úprava obsahu, validace a YAML import/export. Výpočet pěších tras, vyhledávání adres, backend a Android odlož.

## 2. Založení a načtení trasy

- Zachovej otevření existující hry přes `?mode=edit&game=...` i import YAML. Po načtení zobraz všechny body a přizpůsob mapu jejich rozsahu.
- Přidej akci „Nová trasa“, která otevře prázdný koncept bez předvyplněných stanovišť. Před nahrazením neexportované práce vyžádej potvrzení. Totéž platí pro import a aplikování zdrojového YAML.
- Prázdná trasa nevyžaduje oprávnění k poloze. Nabídni „Moje poloha“ (od 2026-12-22 „Sledovat polohu“ s průběžným sledováním a tlačítky Bod sem / Přesunout sem), které o oprávnění požádá až po stisknutí. Zamítnutí nesmí blokovat ruční práci s mapou ani zadání souřadnic.
- Při založení nové trasy zachovej aktuální výřez mapy. Při prvním otevření bez bodů zvol rozumný výchozí výřez, který lze běžně posouvat a přibližovat.

## 3. Přidávání bodů

- Přidej zřetelně přepínatelný režim „Přidávat body“. Mimo tento režim kliknutí do mapy nic nevytváří.
- První kliknutí v prázdné trase vytvoří Start. Další kliknutí přidávají Úkoly. Každý bod dostane stabilní jedinečné ID. Pořadí zobrazuj od 1, ID při přečíslování neměň.
- Přidání bodu nesmí vyžadovat okamžité vyplnění formuláře. Uživatel může nejprve naklikat celou trasu. Prázdné zadání viditelně označ jako nedokončené, nevkládej zástupný text vydávaný za hotový úkol.
- Akce „Ukončit trasu“ označí poslední bod jako Cíl a vypne přidávání. Musí existovat alespoň dva body. Pokud poslední bod již obsahuje otázku nebo vyplněný úkol, změnu typu potvrď a zabraň tiché ztrátě obsahu.
- Pokud trasa již má Cíl, nově přidané běžné stanoviště vlož před něj. Pořadí, spojnice a seznam se hned aktualizují.
- Kliknutí na značku, ovládací prvek ani dokončení tažení mapy nebo značky nesmí omylem přidat další bod. Ověř i dotykové ovládání.
- Zachovej možnost přidání bodu pomocí ručně vložených souřadnic, například při nedostupném mapovém podkladu nebo ovládání klávesnicí.

## 4. Zobrazení, výběr a přesun

- Značka má čitelné pořadové číslo a rozlišený typ. Použij vedle barev také text nebo symboly. Start a Cíl musí být snadno rozeznatelné.
- Body spoj jednoduchou čárou podle pořadí. V rozhraní krátce vysvětli, že čára ukazuje pořadí stanovišť a nezaručuje průchodnou cestu.
- Kliknutí na značku nebo položku seznamu otevře detail stejného bodu. Výběr je zvýrazněný v mapě i seznamu. Při výběru ze seznamu zajisti viditelnost bodu na mapě.
- Značky lze přetahovat. Po přesunu aktualizuj souřadnice, spojnice, případné kruhy dosahu a upozornění na příliš blízká stanoviště.
- Změna souřadnic v detailu naopak přesune značku. Neplatný rozepsaný vstup nesmí vymazat bod ani nepozorovaně exportovat staré souřadnice.
- Zachovej stávající upozornění na překryv dosahů sousedních stanovišť. Jde o varování, které samo neblokuje export.
- Přepnutí bodu ani změna rozložení panelu nesmí ztratit právě rozepsané hodnoty. Při změně rozměrů mapy správně aktualizuj Leaflet.

## 5. Detail, pořadí a mazání

- Detail obsahuje pořadí, typ, název, zadání, nápovědu, souřadnice a volitelný poloměr. ID může být v pokročilých údajích. Souřadnice nadále přijímají desetinný zápis i formát s N/S/E/W používaný při kopírování z Mapy.com.
- Pro Otázku nabídni editaci odpovědí a výběr správné odpovědi. V YAML zachovej index `correctAnswer` od nuly.
- Pořadí prostředních bodů lze měnit přetažením v seznamu. Doplň tlačítka pro posun nahoru a dolů použitelná na mobilu i klávesnicí. Start zůstává první a Cíl poslední.
- U prostředních bodů lze přepínat Úkol/Otázka. Start lze přiřadit pouze prvnímu bodu, Cíl pouze poslednímu, přičemž každý může být v trase nejvýše jednou. Nedovol tiché přepsání vyplněných údajů při změně typu.
- Vybraný bod lze smazat z detailu otevřeného přímo z mapy i ze seznamu. Po smazání oprav pořadí a výběr. Nabídni alespoň jednokrokové „Vrátit smazání“, které obnoví celý bod na původním místě včetně ID a odpovědí.
- Smazat lze i Start a Cíl. V takovém případě nech koncept neúplný a nabídni explicitní přiřazení chybějícího typu prvnímu nebo poslednímu zbývajícímu bodu. Automaticky nepřeváděj vyplněnou otázku na Start nebo Cíl.

## 6. Koncept, validace a export

- Editor musí umět pracovat s prázdnou trasou, jediným bodem, chybějícím cílem a nevyplněnými texty. Odděl rozpracovaný stav editoru od validované hry. Kvůli konceptům neoslabuj `parseGame` ani validaci při spuštění hry.
- Zachovej nastavení hry `arrivalRadiusM`, `showDistance`, `showTarget` a všechna podporovaná pole stanovišť. Při importu a následném exportu nesmí zmizet údaje, které už editor podporoval.
- Zachovej název exportovaného souboru, import a pokročilou editaci zdrojového YAML s výslovným aplikováním změn. Neplatný import nebo YAML nesmí nahradit dosavadní koncept. Nepoužité úpravy zdrojového YAML nesmí být při další práci tiše přepsány.
- Před exportem zkontroluj celou trasu, včetně bodů, které právě nejsou otevřené. Zobraz seznam konkrétních chyb s odkazy na příslušný bod a pole. Neúplný koncept nelze exportovat jako hratelnou trasu.
- Vygenerovaný YAML musí projít současnou herní validací a jít znovu importovat se stejným pořadím, obsahem, typy, souřadnicemi a nastavením.
- Export stále znamená stažení souboru. V UI jasně uveď, že zveřejnění vyžaduje uložení do `web/games/` a nasazení projektu. *(Aktualizace 2026-12-21: stažení zůstalo, přibylo uložení do složky, publikace přes GitHub a hraní konceptu, viz sekce 10.)*
- Automatické ukládání konceptu přes reload není požadavkem této verze. Nevyvolávej dojem, že je práce trvale uložená. Pro neexportované změny použij dostupné varování před opuštěním stránky. Změny v panelu musí přežít běžné přepínání bodů.

## 7. Implementační poznámky

- Udržuj jediný stav editoru, ze kterého vycházejí mapa, seznam, panel a export. Výběr vázej na stabilní identitu bodu, aby změna pořadí neupravila jiný bod.
- Nevytvářej druhou nezávislou implementaci herních pravidel. Limity a výchozí hodnoty čerpej ze sdílených konstant.
- Při přípravě zadání byly v `web/src/core.js` hodnoty `MIN_RADIUS = 5`, `MAX_RADIUS = 30`, `DEFAULT_RADIUS = 10`. `CLAUDE.md` ještě uváděl starší limity 10–30 m a výchozí hodnotu 15 m. Prověř aktuální zadání a historii, slaď dokumentaci se schváleným chováním a nevracej novější implementaci jen kvůli zastaralému popisu.
- Nové moduly potřebné pro offline provoz přidej do cache a zvyš verzi service workeru. Ověř běh pod `/bojovka/`.
- Nedostupnost mapových dlaždic nesmí zabránit editaci obsahu, souřadnic, importu ani exportu. Nevynucuj GPS pro editor.

## 8. Ověření a předání

Doplň automatizované testy změněného chování a uprav existující testy editoru na nové ovládání. Zachovej pokrytí dosavadních funkcí i celé hry.

- [x] Založení prázdné trasy, naklikání Startu, dvou mezibodů a Cíle, doplnění obsahu a validní export.
- [x] Režim přidávání funguje, běžné klikání a tažení nevytváří nechtěné body.
- [x] Přetažení bodu a ruční změna souřadnic se shodně promítnou do mapy i exportu.
- [x] Přepínání detailů zachová rozepsané hodnoty. Export odhalí i neplatný údaj v jiném bodu.
- [x] Změna pořadí zachová ID, otázky a správné odpovědi. Smazání a vrácení obnoví celý bod i pořadí.
- [x] Smazání Startu/Cíle, jediný bod a prázdná trasa nezpůsobí chybu. Dokončení vyžaduje platný Start a Cíl.
- [x] Import a export zachovají podporovaná data. Neplatný import a nepoužité úpravy YAML nezničí koncept.
- [x] Nedostupná mapa a zamítnutá poloha neblokují editaci. Upozornění na blízké body se aktualizuje.
- [x] Desktop a mobil kolem šířky 390 px jsou použitelné, bez vodorovného přetékání. Zkontroluj vykreslení a přístupnost ovládání klávesnicí.
- [x] Projdou `npm test` a `npm run test:browser`, včetně regresí hry a ověření pod `/bojovka/`. Mapové testy nesmějí záviset na dostupnosti veřejných dlaždic.
- [x] Aktualizuj `README.md`, související projektová MD a stav tohoto zadání podle skutečného výsledku. Uživatelský návod musí popisovat nové ovládání.

Při předání popiš hotové funkce, skutečně provedené testy a zbývající omezení. Přilož náhled editoru na počítači a mobilu.

## 9. Výsledek implementace (2026-12-20)

- Kód: `web/src/draft.js` (rozpracovaná trasa bez DOM: přidání, pořadí, typy, mazání/vrácení, validace, převod do YAML), `web/src/editor.js` (mapový editor), styly v `web/src/style.css`, `?mode=edit` bez `game` otevře prázdnou trasu (`web/src/app.js`), `draft.js` přidán do cache service workeru (verze v6). `parseGame` ani herní validace se neměnily.
- Testy: `tests/draft.test.js` (jednotkové) a `tests/editor-browser.cjs` (prohlížeč; veřejné dlaždice blokuje). Prošly lokálně na `/` i pod `/bojovka/`, spolu s `npm test` a regresí hry `tests/browser.cjs`.
- Ověřeno v prohlížeči: přidávání jen v režimu přidávání, posun mapy myší i dotykem a klik na značku nic nepřidají, ovládání značky klávesou Enter, přetažení značky a ruční souřadnice se promítnou do exportu, neplatné souřadnice zablokují export, rozepsané hodnoty přežijí přepínání, chyby exportu odkazují na bod a pole, pořadí šipkami i přetažením v seznamu, smazání a vrácení, potvrzení při změně vyplněného bodu na Start, upozornění na blízké body, ochrana nepoužitého YAML, neplatný a platný import, otevření editoru offline, mobil 390 px bez vodorovného přetékání, sbalení spodního panelu, zamítnutá poloha.
- Omezení a zbývá:
  - Přetahování položek seznamu funguje myší; na dotykových zařízeních se pořadí mění šipkami ↑/↓.
  - Přetažení značky prstem nebylo automaticky testováno (testováno myší); dotykem je ověřeno přidání bodu a posun mapy.
  - Chybí zkouška na skutečném telefonu a s čtečkou obrazovky. Testy běží bez mapového podkladu; vzhled se skutečnými dlaždicemi je potřeba zkontrolovat ručně.
  - Rozpracovaná trasa se neukládá přes obnovení stránky (není požadavek této verze); prohlížeč jen varuje před opuštěním s neexportovanými změnami.

## 10. Rozšíření: uložení, publikace a hraní konceptu (2026-12-21)

Zadání uživatele: místo stahování do Downloads ukládat trasu rovnou do `web/games/`, umět ji zveřejnit i z nasazené verze na GitHub Pages a vyzkoušet koncept bez zveřejnění. Zvolená řešení drží aplikaci statickou (bez backendu, tokenů a nových závislostí).

- [x] **Uložit do games**: File System Access API, složka se pamatuje v IndexedDB (`bojovka-editor`). Jen Chrome/Edge na počítači, jinde je tlačítko skryté. Přepsání cizího existujícího souboru a složka jiného názvu než `games` vyžadují potvrzení.
- [x] **Publikovat na GitHubu**: odkaz na webový editor GitHubu (`/new/main/web/games?filename=…&value=…`) s předvyplněným obsahem. U trasy otevřené z `?game=` odkaz na úpravu existujícího souboru a YAML ve schránce. Delší odkaz než 8000 znaků obsah nenese, vkládá se ze schránky. Commit spustí stávající workflow.
- [x] **Hrát koncept** / **Koncept v simulaci**: validovaná trasa v `localStorage` pod `draft-route:<slug>`, hra na `?draft=<slug>`. Průběh má klíč `progress:<režim>:draft:<slug>` (do 2026-12-22 s otiskem trasy na konci), takže se nemíchá se zveřejněnou hrou. Editor konceptu je na `?mode=edit&draft=<slug>`.
- Všechny cesty používají stejnou validaci jako export; neúplnou trasu nejde uložit, publikovat ani hrát.
- Testy: `tests/draft.test.js` (odkazy na GitHub, klíč konceptu), `tests/editor-browser.cjs` sekce 4 (zápis do složky přes OPFS místo skutečného výběru složky, zapamatování po reloadu, potvrzení přepsání, odkaz na GitHub a schránka, hraní konceptu v obou režimech, chybějící koncept, neúplný koncept). Prošlo na `/` i `/bojovka/`.
- Ručně ověřit: skutečný dialog výběru složky v Chrome a zápis do repozitáře; že GitHub po přihlášení opravdu předvyplní obsah z parametru `value` a commit spustí nasazení. Automatické testy GitHub neotevírají.
