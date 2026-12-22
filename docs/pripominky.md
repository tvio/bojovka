# Připomínky k zadání – GPS bojovka

> Analýza k [zadani.md](zadani.md), stav k 2026-09-09.
> Legenda: **[!]** blokující rozhodnutí · **[?]** otevřená otázka · **[i]** informace / fakt do zadání · **[✓]** už zapracováno v zadání

---

## 1. Infrastruktura: VPS není potřeba

**[✓]** Zapracováno v sekci 7 zadání (ř. 79–81).

Původní předpoklad („musím mít VPS a hooky na push, jinak nejde testovat") neplatil. Důvod:

**[i] Geolokace nevyžaduje HTTPS, vyžaduje „secure context" — a `http://localhost` i `http://127.0.0.1` se za secure context považují.** Lokální vývoj tedy funguje bez jakékoli infrastruktury.

Tři vrstvy, každá řeší jinou potřebu:

| Vrstva | Řešení | Infrastruktura |
|---|---|---|
| Vývoj na PC | `localhost` + DevTools Sensors | žádná |
| Test na reálném mobilu | cloudflared tunel / Chrome port forwarding | žádná |
| Ostrý provoz pro rodinu | Cloudflare Pages / GitHub Pages / Netlify | žádná (statická SPA) |

**Test na mobilu — dvě varianty:**
- `http://192.168.1.x:5173` z LAN **nefunguje** (IP adresa v LAN není secure context).
- **Chrome port forwarding**: telefon přes USB, na PC `chrome://inspect` → Port forwarding → `5173 → localhost:5173`. Telefon stránku vidí doslova jako `http://localhost:5173`. Nejčistší varianta pro Android.
- **Tunel**: `cloudflared tunnel --url http://localhost:5173` → okamžitě veřejná `https://neco.trycloudflare.com`. Bez účtu, bez domény. Funguje i na cizím zařízení a na iPhonu.

**VPS má smysl až ve Fázi 2**, a i tam se mu dá vyhnout (Supabase, Cloudflare Workers + D1). Doména `hay.cz` se na Pages nasměruje DNS záznamem, zůstává použitelná.

---

## 2. Testování bez chození ven: jde to

**[✓]** Mock GPS provider zapracován v sekci 7 zadání (ř. 82).

**Chrome DevTools → Sensors** (Ctrl+Shift+P → „Show Sensors"): vlastní zeměpisná šířka/délka a zvlášť **Orientation** s alpha/beta/gamma (= kompas). Pokryje ~90 % vývoje. Slabina: poloha je statická, pohyb se klikáním simuluje bídně.

**Proto je nejdůležitější investicí vlastní mock GPS provider** — dev režim nahrazující `navigator.geolocation.watchPosition`. Ovládání: klik do mapy = „teleportuj mě sem", tlačítko „jdi po trase" = interpolace pohybu rychlostí 5 km/h. Umožní testovat i scénáře, které venku nenasimuluješ: skok mimo trasu, ztrátu signálu, špatnou přesnost, přeskočení waypointu.

**Zbylé možnosti podle váhy:**
- **Android emulátor** (Android Studio) → Extended controls → Location → **načte GPX/KML a přehraje trasu** zadanou rychlostí. Nejvěrnější simulace pohybu, ale těžkotonážní.
- **Fake GPS appka na reálném telefonu** — Vývojářská nastavení → „Vybrat aplikaci pro simulaci polohy". Otestuje celý reálný řetězec včetně prohlížeče.
- **Zahrada / blok domů** — trasa s waypointy 20 m od sebe. Na finální ověření přesnosti se jedné procházce nevyhneš, ale bude jedna, ne dvacet.

---

## 3. Přesnost GPS a poloměr X

Odpověď na otevřenou otázku v zadání (ř. 124).

| Prostředí | Typická přesnost |
|---|---|
| Otevřené nebe, moderní telefon (dvoufrekvenční L1+L5) | 1–3 m |
| Otevřené nebe, běžný telefon | 3–5 m |
| Řídký les, alej | 8–15 m |
| Hustý jehličnatý les, údolí, skály | 15–40 m + drift |
| Wi-Fi vypnutá, jen mobilní síť | klidně 1000 m+ |

Tři konkrétní návrhová rozhodnutí, která z toho plynou:

1. **[i] `enableHighAccuracy: true` je povinné.** Bez něj dostaneš síťovou polohu (poslední řádek tabulky) a bojovka nefunguje vůbec.
2. **[i] `position.coords.accuracy` je poloměr 95% jistoty v metrech — používej ho.** Místo pevného poloměru X počítej `efektivní_poloměr = max(X_ze_zadání, accuracy)`. V lese se zóna sama zvětší, na poli zůstane přísná. Pozice s `accuracy > 50 m` rovnou zahazuj — to jsou ty síťové.
3. **[!] Poloměr X: 15 m les, 10 m otevřený terén, nikdy pod 10 m.** *(Aktualizace 2026-12-20: po testu kolem domu uživatel povolil 5–30 m; menší poloměr je vyvážen požadavkem na přesnost GPS nejvýše rovnou poloměru.)* A vždy přidej ruční únik: je-li hráč blíž než ~2× poloměr déle než 30 s, nabídni tlačítko „jsem na místě". Bez toho dítě v lese uvízne a hra skončí vztekem.

**[!] Ke ztrátě signálu pod stromy** (zadání ř. 46): úplná ztráta je dnes vzácná, mnohem častější je **tichá nepřesnost** — souřadnice přicházejí, ale jsou o 30 m vedle. Scénář „po X sekundách bez GPS napiš vrať se pro signál" proto doplnit o druhý stav: **trvalý indikátor přesnosti v rohu obrazovky** („signál slabý, ±35 m"). Hráč pak ví, proč se šipka motá.

---

## 4. Kritické: admin GUI nemůže zapsat YAML soubor

**[!] Jediné místo, kde se Fáze 1 „frontend only" opravdu tříští.** Prohlížeč bez backendu nemá jak uložit soubor na server, odkud ho pak hráč načte. Týká se sekce 5.3 zadání.

Varianty:

| Varianta | Funguje | Poznámka |
|---|---|---|
| **File System Access API** (`showSaveFilePicker`) | jen Chrome/Edge desktop | **Konflikt se zadáním ř. 77**, které chce admin i ve Firefoxu |
| **Export ke stažení + ruční commit do repa** | všude | ← doporučeno; Fáze 1 zůstane opravdu statická |
| **Odložit editor do Fáze 2** | — | v Fázi 1 psát YAML rukou v editoru |

*Aktualizace 2026-12-21:* stažení zůstává jako cesta, která funguje všude. Navíc editor umí zapsat soubor do `web/games/` přes File System Access API (Chrome/Edge na počítači) a otevřít na GitHubu předvyplněný commit nového souboru (všude, bez backendu). Podrobnosti v `zadani-mapovy-editor.md`, sekce 10.

**[?] Navazující nezodpovězená otázka: jak se hráč dostane ke konkrétní bojovce?** V zadání chybí. Nabízí se URL `hay.cz/#/hra/lesni-stezka` + QR kód, který organizátor pošle nebo vytiskne na start.

---

## 5. Rozpory a mezery v zadání

- **[!] Typ otázky „foto" (ř. 55) vs. Fáze 1 bez backendu** — fotka nemá kam jít. Buď ji držet v IndexedDB a ukázat ve vyhodnocení, nebo typ „foto" odsunout do Fáze 2.
- **[!] Rozpor ř. 67 vs. ř. 93** — jednou „databáze prohlížeče", podruhé localStorage. Rozhodnout: **localStorage stačí** (stav hry je pár kB JSONu), IndexedDB je potřeba jen kvůli fotkám. Pokud fotky odložíš, odlož i IndexedDB.
- **[?] Nápověda** je v glosáři (ř. 15), ale chybí ve funkčních požadavcích. Kdy se zobrazuje — hned / na tlačítko / až po 5 minutách hledání? U geocachingu na vyžádání; doporučuji totéž, případně s penalizací v hodnocení.
- **[i] YAML v prohlížeči** znamená přibalit parser (`js-yaml`, ~30 kB). Za pohodlné psaní víceřádkových českých textů to stojí — JSON by na to byl mizerný. **YAML ponechat.**
- **[!] Chybí sekce 11 (chybové stavy) a 12 (kritéria přijetí)**, číslování skáče 10 → 13. Sekce 8, 9 a „Fáze 1 – rozsah" (ř. 98) jsou pořád nevyplněná šablona — právě tam patří rozhodnutí z tohoto dokumentu.
- **[i] Drobnost:** na ř. 85 zadání zůstala viset osiřelá věta „Zbylé možnosti podle váhy:" bez navazujícího seznamu (zbytek zůstal tady v sekci 2).

---

## 6. Co překvapí až v terénu

- **[!] Zhasne obrazovka.** Při chůzi se telefon uspí a `watchPosition` se na pozadí v Chrome pro Android zaškrtí nebo úplně zastaví. Řešení: `navigator.wakeLock` (Screen Wake Lock API) po dobu hry. **A do zadání napsat explicitně, že detekce dosažení waypointu probíhá jen při zapnuté obrazovce** — „dej to do kapsy a ono to pípne" fungovat nebude. *(Stav 2026-12-22: při příchodu zvuk a vibrace jen při rozsvícené obrazovce; sledování se zhasnutou obrazovkou až v Android aplikaci s foreground service.)*
- **[i] Kompas se na platformách liší.** Android Chrome: `deviceorientationabsolute` (bez `absolute` alpha ujíždí). iOS Safari: `webkitCompassHeading` a navíc **vyžaduje `DeviceOrientationEvent.requestPermission()` z uživatelského gesta**. Data z magnetometru silně šumí → potřebují vyhlazení (klouzavý průměr). Magnetická deklinace v ČR ~5° — pro bojovku zanedbatelné, ignorovat. *(Stav 2026-12-22: implementováno v `screenHeading`/`smoothAngle` v `core.js`, kompasem se otáčí i mapa. Novější Chrome má `requestPermission` také, proto hra nabídne klepnutí, dokud nepřijdou data.)*
- **[?] iOS není v podporovaných zařízeních** (ř. 77), ale první kamarád s iPhonem to shodí. Doporučuji s ním počítat.
- **[i] Fallback kompasu:** `position.coords.heading` z GPS je přesnější, ale jen za pohybu — když hráč stojí a otáčí se, je `null`. Magnetometr je tedy nutný, ale za chůze se vyplatí přepnout na GPS heading.
- **[!] Podvádění** (v zadání chybí): ve frontend-only verzi si kdokoli s DevTools waypointy přeskočí. Pro dětskou bojovku naprosto v pořádku — **jen to napsat do zadání jako vědomě přijaté riziko**, ať se k tomu není potřeba vracet.
- **[i] Čas start→cíl** (ř. 62) se měří hodinami klienta, které jdou přenastavit. Fáze 1: přijmout. Fáze 2: časy razítkuje server.

---

## 7. Fáze 2 – jeden skrytý skok ve složitosti

**[!] Řádky 105–106 zadání** („kdo první odpoví, ukončí waypoint všem") **nejsou ukládání výsledků do DB, ale živá synchronizace mezi zařízeními.** Jiná kategorie práce než CRUD backend.

Levná verze: klient se každých ~5 s doptá serveru na stav týmu. Pro bojovku úplně dostačující, WebSockety nejsou potřeba.

Dvě věcné otázky k tomu pravidlu:
- **[?]** Členové týmu můžou být fyzicky rozptýlení → někdo dostane „jdi na další waypoint", aniž na ten současný došel. Předpokládám, že je to záměr (tým se rozdělí a hledá), ale potvrdit.
- **[?]** Z ř. 56 plyne, že se do hodnocení započítá jen ta jedna první odpověď — ostatní nemají šanci odpovědět vůbec. Záměr?

---

## 8. Doporučené pořadí práce

1. **Vyplnit rozsah Fáze 1** (zadání ř. 98) a rozhodnout tři věci: admin editor (export ke stažení), fotky (odložit), úložiště (localStorage).
2. Postavit kostru na `localhost` — Leaflet + OSM dlaždice + `watchPosition` + **mock GPS provider**.
3. Šipku a detekci zóny odladit celou na mocku.
4. Teprve pak jedna procházka po okolí s pěti waypointy — kvůli reálné přesnosti a chování pod stromy.
5. Cloudflare Pages, až bude co ukazovat.
