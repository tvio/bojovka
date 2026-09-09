# Zadání – GPS bojovka

> Šablona zadání. Vyplň jednotlivé sekce, nepotřebné smaž.

---

## 1. Přehled a cíl
Pro děti a přátelé málá aplikace na bojovku pro zábava
V přírodě, musí to dosáhnout na GPS souřadnice.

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
4. Po dosažení stanoviště (poloměr X m) se zobrazí otázka nebo úkol.
5. Hráč odpoví. Alterativně klikne na úkol splněn.
6. Kurzor přepne na další stanoviště.
7. Po posledním stanovišti se zobrazí shrnutí / skóre a celkové vyhodnocení.

## 5. Funkční požadavky

### 5.1 Mapa
- Podkladová mapa (OpenStreetMap), zoom, posun, centrování na hráče.
- Zobrazení: aktuální poloha, (ne)zobrazení cílového bodu, projitá stanoviště.

### 5.2 Geolokace a navigační kurzor
- Zdroj polohy, četnost aktualizace, přesnost.
- Asi bych zobrazoval jen kompas , směr a dle vzdálenosti blízkost sílou šipky. POkud bude v zadání bojovky také vzádlenost, tak vzdálenost.
- Orientace kurzoru: vůči severu vs. vůči natočení telefonu (kompas). Oboje s přepínačem.
- Chování při slabém/chybějícím signálu. Zřejmě po X sekundách nemám GPS souřadnice napsat vrať se na místo se signálem. Zde není GPS signál a nedá se pokračovat v bojovce.

### 5.3 Admin část
 - GUI pro admin část bude editovat yaml soubor.
-  Každá bojovka bude mít vlastní soubor.
-  Bojovka bude mít název podle yaml souboru.
-  Přepínání hraní a editace bojovek pomocí URI

### 5.4 Otázky a odpovědi
- Typy otázek: výběr z možností / výběr z odpovědí / úkol / foto. s otázkou a výběr z odpovědí.
- Vyhodnocení: při odpovědi žádné, až na konci bojovky. Úkol se nevyhodnocuje, jen potvrdí splnění.

### 5.5 Průběh hry a stav
- Pořadí stanovišť pevné
- Uchování rozehrané hry (obnovení po zavření prohlížeče).
- Ukončení hry a závěrečná obrazovka po projití poslendí waypointu cíl. Každá bojovku musí mít start a cíl
- Bojovka bude ukazovat celkový čas měřený od startu a cílu
- Waypoint start a cíl bude mít jen info text. Cíl samo také ještě vyhodnocení.

### 5.6 Zdroj dat o trase (fáze 1)
- Yaml soubory
- Stav trasy ukládat do databáze prohlížeče, aby to bylo pojištěné proti zavření prohlážeče atp.

## 6. Uživatelské rozhraní
- Seznam obrazovek: mapa a vyhodnocení pro hráče, úvod/star je waypoint. Pro organizátora editační obrazovka.
- Cílové zařízení (mobil na výšku). Úkoly a otázky jako modal, vyhodnconí přes celou obrazvku. Start a cíl stejný modal.
- Chování offline posáno výše.
- Jazyk Česky
- barvy nejsou důležité, dominuje mapa, modal a vyhodnocení bílej, modrá tlačítka třeba.

## 7. Nefunkční požadavky
- Podporované prohlížeče a OS jsou Android Chrome, Mac OS Chrome a nativní prohlížeč. Pro admin část PC Firefox a Chrome. 
- Výkon a spotřeba baterie je irelevatní.
- Vývoj na PC, lze simulovat v DevTools
- Test na mobilu pomocí tunelu cloudflareed tunnel  https://neco.trycloudflare.com
- Ostré řešení pomocí GitHub Pages / Cloudflare Pages / Netlify. Push do main → za minutu nasazeno. U Cloudflare/Netlify je to nulová konfigurace, u GitHub Pages jeden ~20řádkový workflow. hay.cz lze nasměrovat DNS záznamem, doména zůstane.
-  mock GPS provider — dev režim, který nahradí navigator.geolocation.watchPosition vlastní implementací. Ovládání: klikneš do mapy = „teleportuj mě sem", nebo tlačítko „jdi po trase" které interpoluje pohyb mezi waypointy rychlostí 5 km/h. Tohle uděláš za hodinu a ušetří ti to desítky výletů ven. Zároveň ti umožní testovat i nemožné scénáře — skok mimo trasu, ztrátu signálu, špatnou přesnost.


Zbylé možnosti podle váhy:
## 8. Technické řešení
- Frontend: framework / čistý JS, mapová knihovna.
- Použitá API prohlížeče (Geolocation, DeviceOrientation).
- Struktura projektu, build a spuštění.

## 9. Datový model
- (Faze 1), start, cil,  stanoviště, otázka, odpověď, průběh hry, hráč.
- (Fáze 1) uložení v paměti / localStorage.

## 10. Fáze projektu

### Fáze 1 – Frontend only
- Rozsah, výstup, kritéria hotovo.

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

### Fáze 3+ – Nápady do budoucna
- …

## 13. Testování
- Jak testovat bez chození ven (simulace polohy).
- Testovací trasa a scénáře.

## 14. Otevřené otázky a rozhodnutí
- | Otázka | Varianty | Rozhodnutí |
- Nevím jeslti zobrazování vzdálenosti není moc velká nápověda, bojovka nebude zas tak na velkém prostoru. Vzdálenost bych dal jako volbu v iniciaci bojovky.
- Nevím kolik má být poloměr X pro zobrazení otázky. Jaká je přesnost dnešních mobilů. Co se bude dít v problémových pasážích jako sada stromů. Jak moc velké krytí stromy může být , aby nedošlo ke ztrátě GPS nebo velké nepřesnoti.
- Da se nejak testovat bez chozeni ven?