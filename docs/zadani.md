# Zadání – GPS bojovka

> Šablona zadání. Vyplň jednotlivé sekce, nepotřebné smaž.

---

## 1. Přehled a cíl
Pro děti a přátelé málá aplikace na bojovku pro zábava
V přírodě, musí to dosáhnout na GPS souřadnice.
První verze je určena pro otevřený terén mimo les. Cílem je ověřit základní průběh hry; podporu lesa a ladění pro zhoršený příjem odkládáme na později.

## 2. Glosář pojmů
- **Bojovka / hra** – Hra pro mobilní zařizení, která bude kombinovat chození a znalostní kvíz / úkoly.
- Obdoba vylepování otázek na stromy, ale bez papíru.
- **Stanoviště (waypoint)** – Místo , kde se zobrazí úkol nebo otázka po shodě souřadnic.
- **Nápověda** - pomocná informace pro nalezení waypoinu, stejně jako v geocashing
- **Trasa (route)** – Soustava GPS souřadnic od startu k cíli, na každé souřadnici úkol/otázka
- **Hráč / tým** – sleduje šipku  v aplikaci na mobilu
- **Kurzor / šipka / kompas** – ukazuje směrem k dalšímu waypointu
- **Dotaz/úkol** - zobrazí se v aplikaci po nalezení stanoviště. Po zodpovězení nebo kliknutí na provedeno(úkol) směruje šipka na další waypoint.
- 

## 3. Uživatelské role
- Hráč – hraje bojovku
- (Fáze 1) Organizátor - připravuje otázky,úkoly, nápovědy a GPS, které uloží do file s šablonou, například yaml.
- (Fáze 2) Organizátor – sleduje výsledky, může zadat jednoduchým způsobem novou bojovku

## 4. Hlavní scénář použití (happy path)
1. Hráč otevře appku, povolí přístup k poloze.
2. Mapa se vycentruje na aktuální polohu.
3. Kurzor ukazuje směr k dalšímu stanovišti + vzdálenost.
4. Po dosažení stanoviště (výchozí poloměr 10 m, pravidla v sekci 5.2) se zobrazí otázka nebo úkol.
5. Hráč odpoví. Alterativně klikne na úkol splněn.
6. Kurzor přepne na další stanoviště.
7. Po posledním stanovišti se zobrazí shrnutí / skóre a celkové vyhodnocení.

## 5. Funkční požadavky

### 5.1 Mapa
- Podkladová mapa (OpenStreetMap), zoom, posun, centrování na hráče.
- Zobrazení: aktuální poloha, (ne)zobrazení cílového bodu, projitá stanoviště.

### 5.2 Geolokace a navigační kurzor
- Poloha přes `navigator.geolocation.watchPosition` s nastavením `enableHighAccuracy: true`, `maximumAge: 0`, `timeout: 15000` (časy v milisekundách). První parametr žádá nejlepší dostupnou přesnost, nezaručuje GPS. Druhý zakazuje převzetí staré polohy z cache při požadavku. Třetí omezuje čekání na získání polohy, není interval aktualizací. Četnost callbacků určuje zařízení/prohlížeč.
- API vyžaduje souhlas hráče a secure context (v provozu HTTPS, při vývoji lze localhost). Při ukončení hry zrušit sledování přes `clearWatch`.
- Trvale zobrazovat odhad přesnosti `coords.accuracy` v metrech a stáří polohy. Přesnost je poloměr nejistoty s 95% úrovní spolehlivosti podle API, nikoli záruka skutečné odchylky. Nelze z ní určit, zda poloha pochází z GPS nebo sítě.
- Asi bych zobrazoval jen kompas , směr a dle vzdálenosti blízkost sílou šipky. POkud bude v zadání bojovky také vzádlenost, tak vzdálenost.
- Orientace kurzoru: vůči severu vs. vůči natočení telefonu (kompas). Oboje s přepínačem.
- Aktualizace 2026-12-22 po testu venku: děti nedokážou držet telefon na sever, proto se s natočením telefonu otáčí i mapa (výchozí režim, když je dostupný kompas). Přepínač nabízí i mapu se severem nahoře; volba se pamatuje. Splněno.

#### Dosažení stanoviště ve verzi 1 (otevřený terén)
- Pevný poloměr `arrivalRadiusM` má výchozí hodnotu **10 m**. V YAML jej lze nastavit pro celou hru a přepsat u stanoviště v rozmezí **5–30 m** (malá trasa kolem domu 5–8 m, park 15 m). Změněno 2026-12-20 po testu kolem domu: s 15 m a přesností 20 m šly všechny blízké body odemknout z jednoho místa. Poloměr se podle nepřesnosti automaticky nezvětšuje. Stejná pravidla platí pro start a cíl.
- Vzdálenost `d` počítat v metrech mezi polohou hráče a stanovištěm (např. haversinovou formulí), bez nadmořské výšky. Souřadnice jsou WGS84, šířka/délka ve stupních.
- Pro příchod přijímat pouze platné souřadnice s konečnou hodnotou `0 < accuracy <= 20 m` a stářím nejvýše **10 s** podle `position.timestamp`. Odemknout pouze aktuální stanoviště při `d <= arrivalRadiusM` a zároveň `accuracy <= arrivalRadiusM`. Ruční pomoc vyžaduje `d <= 2 × arrivalRadiusM` a `accuracy <= min(20, 2 × arrivalRadiusM)`. Toto je herní tolerance, nikoli důkaz skutečné vzdálenosti; první verze přijímá možnost drobného předčasného odemčení vlivem chyby polohy.
- Odemčený úkol zůstane dostupný i po vzdálení nebo výpadku. Na další stanoviště přejít až po odpovědi/potvrzení; odemčení i odpověď ukládat do stavu hry.
- Ruční pomoc: pokud vyhovující polohy ukazují nepřetržitě alespoň **30 s** vzdálenost `d <= 2 * arrivalRadiusM`, nabídnout „Jsem na místě“. Čekání začíná prvním vyhovujícím měřením, mezi měřeními smí být nejvýše 10 s. Vzdálení, horší přesnost nebo zastarání resetuje čekání a skryje tlačítko. Podmínky ověřit i při kliknutí. Potvrzení odemkne aktuální stanoviště a uloží se jako ruční příchod. Pro rodinnou hru přijímáme možnost zneužití této pomoci.
- Přesnost nad 20 m: zobrazit „Poloha je nepřesná, přesuň se na otevřenější místo“, polohu používat jen orientačně a neodemknout nové stanoviště ani ruční pomoc. Už otevřený úkol lze dokončit.

#### Nedostupná poloha a kompas
- Po **10 s** bez nové polohy označit poslední údaj jako zastaralý a zablokovat příchod. Po **30 s** zobrazit „Nedaří se určit aktuální polohu. Zkontroluj oprávnění a určování polohy, případně se přesuň na otevřenější místo.“ Časy měřit od posledního měření, před prvním měřením od zahájení sledování. Výpadek internetu sám o sobě neznamená výpadek polohy.
- `PERMISSION_DENIED`: vysvětlit povolení polohy v prohlížeči/systému a nabídnout opakování po změně oprávnění. `POSITION_UNAVAILABLE` a `TIMEOUT`: zobrazit stav a ponechat sledování aktivní, bez smyčky nových požadavků. Chybějící API nebo nezabezpečenou stránku vysvětlit samostatně. Stáří polohy hlídat nezávisle na chybových callbackách.
- Odemykání funguje pouze ve viditelné aplikaci. Při skrytí resetovat čekání na ruční pomoc, při návratu vyžadovat nové měření. Na sledování při zamčeném telefonu nespoléhat.
- `coords.heading` označuje směr pohybu, nikoli natočení telefonu, a může být nedostupný. Režim vůči natočení telefonu použít jen s dostupným kompasem a potřebným oprávněním; jinak použít režim vůči severu s jasným označením. Chybějící kompas neblokuje příchod.

Význam parametrů a přesnosti vychází ze [specifikace W3C Geolocation](https://www.w3.org/TR/geolocation/). Číselné limity hry jsou návrhová rozhodnutí pro první verzi, která ověříme na zkušební trase mimo les.

### 5.3 Admin část
- GUI pro admin část bude editovat yaml soubor.
-   Yaml soubor nahraju ve fazi 1 rucne na server nebo commitem. Program se o to nestara, jen edituje soubor.
-  Každá bojovka bude mít vlastní soubor.
-  Bojovka bude mít název podle yaml souboru.
-  Přepínání hraní a editace bojovek pomocí URI


### 5.4 Otázky a odpovědi
- Typy otázek: výběr z možností / výběr z odpovědí / úkol / foto. s otázkou a výběr z odpovědí. Foto až ve fázi 2.
- Vyhodnocení: při odpovědi žádné, až na konci bojovky. Úkol se nevyhodnocuje, jen potvrdí splnění.
- Nápověda se zobrazuje až na vyžádání pro daný waypoint. V zadání být nemusí. Pokud nebude v zadání, tak klient napíše, nápověda není k dispozici, snaž se víc.
- vzdy jedna spravna mostnost odpovedi, odpoved odeslani je konecna.

### 5.5 Průběh hry a stav
- Pořadí stanovišť pevné
- Uchování rozehrané hry (obnovení po zavření prohlížeče).
- Ukončení hry a závěrečná obrazovka po projití poslendí waypointu cíl. Každá bojovku musí mít start a cíl
- Bojovka bude ukazovat celkový čas měřený od startu a cílu
- Waypoint start a cíl bude mít jen info text. Cíl samo také ještě vyhodnocení.

### 5.6 Zdroj dat o trase (fáze 1)
- Yaml soubory
- Stav trasy ukládat do localstorage, aby to bylo pojištěné proti zavření prohlážeče atp.
- Trvalý indikátor přesnosti v rohu obrazovky („signál slabý, ±35 m"). Hráč pak ví, proč se šipka motá.


## 6. Uživatelské rozhraní
- Interface bude vzdy mapa, vlevo dole sipka v krizi V Z S J.
- Doplněno 2026-12-22 po testu venku: velká tlačítka vpravo nahoře zakrývala mapu. Ovládání mapy (poloha, otáčení, zoom, opakování polohy jen při chybě) je proto malý řádek tlačítek v horní kartě s názvem trasy, časem a počtem stanovišť. Splněno.
- Majitel mobilu bude oznacen vylnenym kruhem uprostred mapy v miste GPS kde stoji, stejne jak to maji mapy.com v mobilni aplikaci nebo jine mapy.
- ~~Mapa ukazuje vzdy na sever, netoci se.~~ Změněno 2026-12-22 po testu venku: mapa se otáčí podle natočení telefonu, sever nahoře zůstává jako volba přepínače a jako záloha bez kompasu.
- V pravo dole vzdalenost od waypoint vzdalenost ke stanoviste: pocet metru
- Pri dosazeni waypoinut modal s otazkou, na pozadi stale mapa.
- Doplněno 2026-12-22 po testu venku: okno dosaženého stanoviště nejde zavřít (žádné tlačítko Zpět/storno, Esc ani tlačítko Zpět na Androidu). Hráč po omylném zavření odcházel v domnění, že bod splnil. Okno zmizí až po odeslání odpovědi nebo potvrzení úkolu. Splněno.
- Seznam obrazovek: mapa a vyhodnocení pro hráče, úvod/star je waypoint. Pro organizátora editační obrazovka.
- Doplněno 2026-12-22: hráčská úvodní obrazovka „Vítej v Bojovce“ s výběrem bojovky a oddělená správa tras (`admin/`, vlastní ikona) s výběrem trasy k úpravě. Hráčská část odkaz na editor nenabízí. Při automatickém příchodu na stanoviště zvuk a vibrace (jen při rozsvícené obrazovce). Splněno. Úprava trasy za chůze: editor sleduje polohu správce a nabízí **＋ Bod sem** a **Přesunout sem**, mazání a přetahování zůstává; zveřejnění přes GitHub. Průběh hráčů se po úpravě přenese podle `id` stanovišť (rozhodnuto 2026-12-22: otevřená úloha přesunutého bodu zůstane otevřená, nový bod za hráčem se přeskočí) a rozehraná hra nabídne novou verzi trasy. Splněno.
- Cílové zařízení (mobil na výšku). Úkoly a otázky jako modal, vyhodnconí přes celou obrazvku. Start a cíl stejný modal.
- po načtení hry lze trasu dokončit bez internetu, otázky se načtou předem a při nedostupné mapě zůstane šipka.
- mapa se idealne stahne pri stazeni hry v okoli bojovky, aby byla hra chranena proti vypadku internetu v miste bojovky.
- Jazyk Česky
- barvy nejsou důležité, dominuje mapa, modal a vyhodnocení bílej, modrá tlačítka třeba.

## 7. Nefunkční požadavky
- Podporované prohlížeče a OS jsou Android Chrome, Mac OS Chrome a nativní prohlížeč. Pro admin část PC Firefox a Chrome. 
- Výkon a spotřeba baterie je irelevatní.
- Vývoj na PC, lze simulovat v DevTools
- Test na mobilu pomocí tunelu cloudflareed tunnel  https://neco.trycloudflare.com
- Ostré řešení pomocí GitHub Pages / Cloudflare Pages / Netlify. Push do main → za minutu nasazeno. U Cloudflare/Netlify je to nulová konfigurace, u GitHub Pages jeden ~20řádkový workflow. hay.cz lze nasměrovat DNS záznamem, doména zůstane.
-  mock GPS provider — dev režim, který nahradí navigator.geolocation.watchPosition vlastní implementací. Ovládání: klikneš do mapy = „teleportuj mě sem", nebo tlačítko „jdi po trase" které interpoluje pohyb mezi waypointy rychlostí 5 km/h. Tohle uděláš za hodinu a ušetří ti to desítky výletů ven. Zároveň ti umožní testovat i nemožné scénáře — skok mimo trasu, ztrátu signálu, špatnou přesnost.
- Na bojovku se hrac dostane pomoci URL a nazvy bojovky, ktery pro fazi 1 bude stejny jako yaml soubor narpiklad hay.cz/bojovka/lesni-stezka

## 8. Technické řešení
- Frontend: čistý JavaScript (ES moduly), Leaflet 1.9.4, lokálně přibalený js-yaml 4.1.1. Statická aplikace bez buildu.
- Použitá API prohlížeče (Geolocation, DeviceOrientation).
- Spuštění: `npm start` (tj. `python3 -m http.server 5173 --bind 127.0.0.1 --directory web`). Web je v `web/`: zdrojové soubory v `web/src/`, trasy v `web/games/`, lokální knihovny v `web/vendor/`. Podrobnosti v README.md.
- Úvodní obrazovky (2026-12-22): `hra/` je výběr bojovky pro hráče, `admin/` správa tras pro organizátora; každá má vlastní manifest a ikonu ve vlastní složce, takže jdou nainstalovat jako dvě aplikace. (První verze měla `./` a `admin.html` se společným rozsahem a Chrome je spojil do jedné aplikace; staré adresy přesměrují.) Seznam tras je `games/index.json`, generovaný skriptem `scripts/games-index.mjs` při `npm start` a nasazení (Pages neumí vypsat složku). Trasa může mít nepovinný název `title`.
- První implementace používá přenositelné odkazy `?game=nazev-souboru`, editor `?mode=edit&game=nazev-souboru` (nová trasa `?mode=edit`; mapový editor viz `docs/zadani-mapovy-editor.md`), simulace `?game=nazev-souboru&dev=1`. Čisté URL cesty vyžadují pozdější konfiguraci hostingu.
- Offline aplikaci a načtené otázky ukládá service worker. Hromadné stahování veřejných OSM dlaždic není povoleno jejich podmínkami; offline mapový balíček z jiného zdroje odkládáme, při výpadku zůstává šipka.
- Faze 2 Postgres, Python, FastAPI
- Podpora Android a iOS, tzn. chrome a safari

## 9. Datový model
- (Faze 1), start, cil,  stanoviště, otázka, odpověď, průběh hry, hráč.
- (Fáze 1) uložení v localStorage.
- YAML: volitelné číselné `arrivalRadiusM` na úrovni hry (výchozí 10) i stanoviště (přebírá hodnotu hry). Povolený rozsah 5–30 m; editor upozorní, když jsou sousední stanoviště blíž než součet jejich poloměrů; neplatnou hodnotu odmítnout s vysvětlením. Ostatní GPS limity ze sekce 5.2 jsou konstanty aplikace.

Příklad části YAML (ostatní údaje vynechány):

```yaml
arrivalRadiusM: 15
waypoints:
  - id: start
    latitude: 50.0755
    longitude: 14.4378
  - id: louka
    latitude: 50.0760
    longitude: 14.4385
    arrivalRadiusM: 20
```

## 10. Fáze projektu

### Fáze 1 – Frontend only
- Rozsah: hra nad YAML, mapa orientovaná na sever (od 2026-12-22 otáčená podle kompasu, sever jako volba), navigace a příchod dle sekce 5.2, otázky/úkoly, závěrečné skóre a čas, obnovení průběhu, editor s importem/exportem a simulace GPS.
- Kritéria: projít celou ukázkovou trasu v simulaci, obnovit otevřenou otázku po reloadu, dokončit načtenou hru bez internetu, validovat/exportovat YAML a ověřit krátkou trasu na Android Chrome a iOS Safari. Terénní ověření na telefonech zůstává samostatným krokem.

### Fáze 2 – Backend a databáze
- Ukládání výsledků, identifikace hráče/týmu.
- Kdokoliv bude mít možnost založit tým.
- Bude možné vstoupit do týmu.
- Tým bude mít společné výsledky.
- Kdo první v týmu dá odpověd na otázku, tak ukonční všem ostatním dáný waypoint v jakémkoliv stavu.
- Po ukočnení otázky kýmkoliv jako první  jsou všichni směřování na další waypoint.
- V cíli musí všichni v týmu potvrdit, že jsou v cíli.
- Tým vidí žebříčky po ukočnení bojovky online.
- Solo nepůjde jít bez týmu. I když budu sám, musím zvolit tým, případně mi nabídne předpřipravený název.
- API mezi frontendem a backendem.
- Správa tras (editace stanovišť a otázek).
- Přehled výsledků / žebříček.
  klient se každých ~5 s doptá DB serveru na stav týmu. Pro bojovku úplně dostačující, WebSockety nejsou potřeba.

### Fáze 3+ – Nápady do budoucna
- Podpora tras v lese: ověření přesnosti v terénu a případné přizpůsobování poloměru. Není podmínkou dokončení verze 1.

## 11. Testování
- Jak testovat bez chození ven (simulace polohy).
- Testovací trasa v otevřeném terénu mimo les. Základní logiku ověřit v DevTools a mock GPS provideru, reálnou použitelnost následně krátkým průchodem na Android Chrome a iOS Safari.
- Mock musí umět měnit souřadnice, `accuracy`, timestamp a chyby API. Při poloměru 15 m a přesnosti 10 m se stanoviště ve vzdálenosti 15 m odemkne, ve vzdálenosti 16 m ne. Přesnost nad 20 m nebo poloha starší než 10 s příchod nepovolí.
- Ověřit ruční pomoc po 30 s do vzdálenosti 30 m při poloměru 15 m, reset při vzdálení/nepřesnosti/zastarání, výpadek aktualizací na 10/30 s, zamítnuté oprávnění, chybějící kompas a návrat ze zamčené obrazovky. Odemknout lze jen aktuální stanoviště; otevřený úkol musí přežít výpadek i obnovení stránky.
- Simulace ověří logiku, nikoli skutečnou přesnost telefonu. Polohu stanovišť a poloměry ověřit před první hrou venku; ladění pro les je odloženo.

## 12. Otevřené otázky a rozhodnutí
- | Otázka | Varianty | Rozhodnutí |
- Nevím jeslti zobrazování vzdálenosti není moc velká nápověda, bojovka nebude zas tak na velkém prostoru. Vzdálenost bych dal jako volbu v iniciaci bojovky.
- Rozhodnuto: první verze mimo les, pevný výchozí poloměr 15 m a pravidla GPS podle sekce 5.2. Les a adaptivní poloměr později. Aktualizace 2026-12-20: výchozí poloměr 10 m, rozsah 5–30 m a přesnost svázaná s poloměrem (viz sekce 5.2); příklady s poloměrem 15 m níže dál platí pro trasu s explicitním poloměrem 15 m.
- Rozhodnuto: DevTools a mock GPS provider pro vývoj bez chození; ověření reálné přesnosti krátkou zkušební trasou podle sekce 11.
