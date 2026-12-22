# Pravidla práce na GPS bojovce

Komunikuj česky. Cílem je spolehlivá mobilní hra, kterou lze průběžně zkoušet venku. Dokonči zadanou změnu včetně ověření a potřebné dokumentace.

## Samostatná práce

- Nejdřív přečti `git status`, relevantní kód a testy. Respektuj rozpracované změny uživatele a dalších agentů. Nepřepisuj je ani nevracej bez zadání.
- Pro orientaci použij `README.md`. Požadavky ověř v `docs/zadani.md` a souvisejících připomínkách. Starší jednorázová zadání mohou být už splněná. Ověř skutečný stav kódu a nevydávej plánovanou funkci za hotovou.
- Běžná implementační rozhodnutí a opravy v rozsahu úkolu dělej samostatně. Na větší úkol si připrav krátký plán a průběžně oznamuj podstatné výsledky.
- Ptej se při nejasnosti, která zásadně mění chování hry, rozsah práce nebo riziko ztráty dat. Technické detaily, které lze zjistit v projektu nebo ověřit testem, vyřeš sám.
- Nalezené chyby způsobené změnou nebo přímo související s úkolem oprav před dokončením. Nesouvisející závady popiš s místem a dopadem. Rozsáhlé opravy mimo zadání nejprve navrhni.
- Commit, push a veřejné nasazení prováděj podle autorizace uživatele. Již udělené oprávnění nevyžaduj znovu. Push do `main` spouští testy a nasazení na Pages.

## Práce bez průběžného potvrzování

- Zadání vývojového úkolu zahrnuje souhlas s potřebným čtením a úpravami projektových souborů, aktualizací dokumentace, lokální diagnostikou, spouštěním testů a opravami v rozsahu úkolu. Na tyto kroky se znovu neptej, ani když uživatel není u počítače.
- Samostatně používej nástroje pro hledání a čtení kódu (například `rg`, `cat` nebo `sed`), lokální kontrolní skripty v Node.js či Pythonu a nedestruktivní kontroly Gitu. Rozhoduj podle účinku konkrétního příkazu. Úprava přes `sed` podléhá stejnému rozsahu zadání jako úprava editorem.
- Souhlas zahrnuje instalaci závislostí deklarovaných projektem a potřebného prohlížeče pro Playwright, spuštění lokálního serveru na loopback adrese, testovacího prohlížeče, pořizování testovacích screenshotů a dočasných souborů. Nepovažuj jej za souhlas s libovolnou globální instalací nebo změnami jiných projektů.
- Při selhání diagnostikuj příčinu, proveď opravu a příslušné ověření zopakuj. Pokud potřebuješ rozhodnutí uživatele, dokonči mezitím všechny nezávislé části úkolu. Nepřerušuj práci jen kvůli volitelnému detailu, pro který existuje rozumná výchozí volba. Volbu stručně uveď při předání.
- Nadále respektuj oprávnění pro zveřejnění a destruktivní operace. Mazání uživatelských dat, zahazování cizích změn nebo zásadní změna rozsahu vyžadují odpovídající zadání.
- Tato pravidla vyjadřují souhlas uživatele s prací, ale nemění technické oprávnění nástrojů Claude Code. Pokud příkaz blokuje permission dialog, neptej se navíc stejnou otázkou v chatu. Neobcházej blokaci jiným nástrojem. Uveď konkrétní příkaz a potřebné oprávnění, až je zásah uživatele skutečně nutný.
- Pro práci s omezením rutinních dialogů lze spustit Claude Code pomocí `claude --permission-mode auto`, případně `claude --continue --permission-mode auto` pro pokračování posledního chatu. Dostupnost režimu závisí i na účtu a nastavení. Režim nechává příkazy posuzovat automaticky a nezaručuje schválení každého kroku. Samotné `acceptEdits` povoluje úpravy souborů, ale neřeší všechny shellové příkazy. Trvalá oprávnění konkrétních příkazů se spravují přes `/permissions`.

## Implementace

- Zachovej jednoduchou statickou aplikaci v čistém JavaScriptu. Novou závislost, framework, backend nebo build krok přidávej, jen když řeší konkrétní požadavek. Budoucí Android sám o sobě není důvod k přestavbě aplikace.
- Sdílenou herní logiku drž v `web/src/core.js` bez závislosti na DOM a zařízení. UI a přístup k prohlížeči patří do příslušných modulů. Opakovanou logiku sjednoť, ale nevytvářej abstrakce pro hypotetické použití.
- Oprav příčinu chyby. Nepotlačuj výjimky ani nevypínej validaci, aby test pouze prošel. Očekávané výpadky GPS, sítě a úložiště ošetři srozumitelným stavem pro hráče.
- U časovačů, listenerů a asynchronních callbacků zvaž dokončení hry, výměnu DOM, skrytou stránku a návrat do aplikace. Ukončená obrazovka nesmí dostávat neplatné aktualizace.
- U dat z YAML a úložiště zachovej validaci. Texty tras bezpečně vykresluj bez možnosti vložení spustitelného HTML.
- Piš čitelné funkce a názvy. Neprováděj plošné formátování, přejmenování ani refaktoring nesouvisející se změnou. Komentáře vysvětlují důvod neobvyklého řešení.

## Co zachovat

- `web/` je celý publikovaný web. `tests/` obsahuje testy a `docs/` dokumentaci. Závislosti ve `web/vendor/` mají přiložené licence.
- URL a načítání souborů musí fungovat lokálně na `/` i na GitHub Pages pod `/bojovka/`. Nepřidávej pevné absolutní cesty od kořene hostitele. Cesta `/web/` nepatří do veřejných URL.
- Režim `dev=1` používá simulaci. Běžný režim používá geolokaci prohlížeče. Průběh zůstává oddělený podle hry a režimu (změněno 2026-12-22, dříve i podle obsahu trasy). Ukládá `id` stanovišť a po úpravě trasy se přenese podle nich (`rebaseState` v `core.js`): splněné zůstává, nová stanoviště za hráčem se přeskočí, otevřená úloha zůstane otevřená, pokud bod existuje. Koncept spuštěný z editoru (`?draft=`) má vlastní uloženou trasu i průběh a nesmí se míchat se zveřejněnou hrou stejného jména.
- Bez explicitního požadavku neměň pravidla GPS. Výchozí poloměr je 10 m, povolený rozsah 5–30 m (sdílené konstanty v `web/src/core.js`, změněno 2026-12-20 po testu kolem domu). Automatické odemčení vyžaduje vzdálenost i přesnost nejvýše poloměr, stáří měření nejvýše 10 s. Ruční příchod vyžaduje 30 s kvalitních průběžných měření do dvojnásobku poloměru s přesností nejvýše dvojnásobek poloměru (max. 20 m). Po návratu do viditelné aplikace je potřeba nové měření.
- Zachovej obnovení rozehrané hry i dokončených výsledků. Změnu formátu uložených dat řeš kompatibilně nebo řízeným ošetřením starých dat.
- `web/hra/` (hráč) a `web/admin/` (správa tras) jsou dvě instalovatelné aplikace s vlastními manifesty v oddělených složkách; jejich rozsahy (`scope`) se nesmí překrývat. `web/index.html` a `web/admin.html` jen přesměrují starší adresy; hráčská část nemá odkaz do editoru. Seznam tras `web/games/index.json` se generuje (`scripts/games-index.mjs` v `npm start` a ve workflow) a necommituje se.
- Service worker bere soubory nejdřív ze sítě a cache používá jako zálohu, takže obsah nové verze se načte i bez změny verze cache. Nový soubor potřebný offline přidej do `FILES` a při změně `FILES` nebo samotného `web/sw.js` zvyš verzi cache. Samotná změna obsahu trasy verzi cache nevyžaduje.
- Offline hra musí fungovat po předchozím načtení i bez mapy. Veřejné OSM dlaždice hromadně nepřednačítej. První spuštění bez sítě nemůže počítat s existující cache.
- Android, Capacitor a týmový backend jsou výhled. Přidávej je až podle konkrétního zadání. Při výběru Android závislostí zohledni plánované vydání přes F-Droid a ověř jejich licence i závislosti na proprietárních službách. Licenci projektu volí uživatel.

## Dokumentace

- Součástí každé změny je kontrola a aktualizace všech relevantních projektových Markdown souborů. Platí to pro `README.md`, dokumentaci v `docs/`, tento `CLAUDE.md` i dokumenty vytvořené v budoucnu, bez ohledu na jejich název nebo umístění.
- Vyhledej dokumenty, které popisují dotčenou funkčnost, příkazy, konfiguraci nebo architekturu, i dokumenty, ze kterých při práci čerpáš. Oprav v nich změnou zneplatněné informace, příklady, cesty a odkazy. Dokumenty bez dopadu změny není třeba upravovat.
- Dokumentace musí odpovídat ověřenému stavu. U plánů a zadání rozliš splněné, zbývající a odložené body. Historická rozhodnutí zachovej s kontextem a případnou aktualizací. Požadavky nepřepisuj jen proto, aby odpovídaly chybné nebo neúplné implementaci.
- Aktualizaci dokumentace dokonči ve stejném úkolu jako změnu kódu. V závěrečném předání stručně uveď, které dokumenty byly aktualizované.

## Testování a dokončení

- Každou novou nebo změněnou funkčnost pokryj testem odpovídajícím jejímu chování. U opravy chyby doplň regresní test, pokud ji lze automatizovaně reprodukovat. Pokud možno nejprve ukaž selhání testu před opravou a potom jeho úspěch.
- Testuj výsledky a hraniční nebo chybové stavy. Nekopíruj do testu samotnou implementaci. Existující očekávání měň pouze při záměrné změně požadavku a vysvětli ji. Nevynechávej selhávající testy kvůli úspěšnému běhu.
- Čistou logiku ověřuj jednotkovými testy. UI, editor, úložiště, navigaci a service worker ověřuj i v prohlížeči. U změn vzhledu zkontroluj mobilní rozměry a skutečné vykreslení.
- Oprava překlepu nebo dokumentace nepotřebuje nový automatizovaný test. Ověř správnost popsaného chování, odkazů a příkazů. Pokud automatizace nedává smysl, uveď konkrétní ruční ověření a jeho výsledek.
- Z kořene spusť `npm test` po změně kódu. Po změně webové aplikace spusť také `npm run test:browser` nad běžícím serverem `npm start` (spouští `tests/browser.cjs` pro hru a `tests/editor-browser.cjs` pro mapový editor).
- Testy vyžadují Node.js 22+ a Playwright z `package.json`. Podle stavu závislostí použij `npm ci` s platným lockfilem nebo `npm install`. Prohlížečový test respektuje `CHROME_PATH`, jinak hledá systémový Chrome nebo Chromium stažené přes `npx playwright install chromium`.
- Při změnách cest, nasazení nebo service workeru ověř také podsložku pomocí `BASE_URL=http://localhost:5174/bojovka/ npm run test:browser`. Server na portu 5174 musí obsluhovat dočasný adresář obsahující kopii `web/` pod názvem `bojovka/`.
- Při změnách GPS ověř také běžný režim bez `dev=1` s emulací geolokace v prohlížeči. Rozliš automatizovanou emulaci a skutečnou zkoušku na telefonu. Přesnost přijímače, kompas a zamykání telefonu vyžadují test v terénu.
- Selhání testu diagnostikuj a oprav. Rozliš závadu aplikace, testu a prostředí. Pokud test nelze spustit, popiš konkrétní překážku a zbývající ověření. Neoznačuj neprovedený test za úspěšný.
- Před předáním projdi vlastní diff, zkontroluj `git diff --check`, odstraň své dočasné artefakty a aktualizuj dokumentaci dotčenou změnou. Ukonči pouze procesy, které jsi sám spustil.
- Závěrem stručně napiš, co funguje nově, jaké testy skutečně prošly a co zbývá nebo má známé omezení. Tvrzení o úspěšném nasazení dolož výsledkem workflow nebo kontrolou nasazené stránky.
