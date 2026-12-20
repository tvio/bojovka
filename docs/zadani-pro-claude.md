# GPS bojovka – příprava na GitHub Pages a pozdější Android

Chci si bojovku vyzkoušet venku na telefonu. Uprav projekt tak, aby se dal z GitHubu nasadit přes HTTPS a abych vedle webu mohl časem přidat Android aplikaci. Teď řeš jen přesun souborů, nasazovací workflow, opravu známé chyby a testy. Změny připrav lokálně. Push a zapnutí Pages nech na mně.

## 1. Odděl web od zbytku projektu

Přesuň soubory do této struktury. Obsah `web/` bude zároveň finální podobou webu pro GitHub Pages. Stačí jedna kopie souborů, bez bundleru a bez generování `dist/`.

```text
bojovka/
├── .github/workflows/pages.yml
├── web/
│   ├── index.html
│   ├── sw.js
│   ├── src/
│   ├── games/
│   └── vendor/                 # včetně licencí knihoven
├── docs/
│   ├── zadani.md
│   ├── pripominky.md
│   └── zadani-pro-claude.md
├── tests/
│   ├── core.test.js
│   └── browser.cjs
├── package.json
└── README.md
```

- V `tests/core.test.js` uprav import herní logiky i cestu k ukázkové trase. Zkontroluj také odkazy v dokumentaci a případné další odkazy na původní umístění.
- Uprav `npm start`, aby z kořene repozitáře spouštěl `python3 -m http.server 5173 --bind 127.0.0.1 --directory web`. Zachovej dosavadní lokální URL.
- Zachovej relativní cesty ke skriptům, stylům, trasám a service workeru. Lokálně poběží hra na `/`, na Pages pod `/bojovka/`. V adrese hry se nikde nemá objevit `/web/`.
- Zkontroluj rozsah service workeru a seznam souborů pro offline režim. Po úpravě aplikace zvyš verzi cache v `web/sw.js`. Zachovej oddělený průběh simulace a skutečné hry.

## 2. Oprav chybu po dokončení hry

V Chrome se při návratu připojení po dohrání objevuje `TypeError: Cannot set properties of null (setting 'textContent')`. Reprodukuje ji stávající `tests/browser.cjs` při přechodu z offline režimu zpět online po obnovení výsledků.

V `src/app.js` funkce `finish()` nahradí herní obrazovku výsledky. Tím zmizí prvek `#offline`, ale obsluha událostí `online`, `offline` a případně `tileerror` může dál volat funkci `offline()`. Ošetři tyto případy. Během hry musí varování o chybějící mapě dál fungovat.

V testu po návratu online ověř, že skóre zůstalo viditelné a nevznikla chyba stránky. Zachovej kontrolu `pageerror`.

## 3. Připrav GitHub Actions

Vytvoř `.github/workflows/pages.yml` pro push do `main` a ruční spuštění přes `workflow_dispatch`.

1. Spusť jednotkové testy na Node.js 22 nebo novějším. Pro prohlížečový test zajisti Playwright, kompatibilní Chrome nebo Chromium a lokální server. Současný `package.json` Playwright nedeklaruje a test má výchozí cestu k Chromu na Linuxu. Podle potřeby využij `CHROME_PATH`.
2. Teprve po úspěšných testech nahraj jako artefakt Pages samotný obsah `web/`. Použij oficiální akce GitHub Pages a vystav výstupní URL nasazení.
3. Použij prostředí `github-pages`. Oprávnění pro nasazení `pages: write` a `id-token: write` přiděl jen úloze, která je potřebuje. Zabraň souběžnému nasazování více verzí.

Do README doplň postup pro lokální spuštění, testy, uložení exportované trasy do `web/games/` a první nasazení. V nastavení repozitáře bude potřeba zvolit **Settings → Pages → Build and deployment → Source → GitHub Actions**.

## 4. Jak poznám, že je hotovo

- [ ] Z kořene projektu fungují `npm start` a `npm test`. Projde všech šest dosavadních testů i případné nové.
- [ ] Projde `node tests/browser.cjs` včetně offline obnovení, výsledků, editoru a kontroly chyb JavaScriptu.
- [ ] Ověř i nasazení v podsložce. Lokálně můžeš v dočasném adresáři vytvořit `bojovka/`, zkopírovat do ní obsah `web/` a spustit server nad dočasným adresářem. Zkontroluj načtení trasy, registraci service workeru a offline obnovení pod `/bojovka/`.
- [ ] Ověř běžný režim bez `dev=1` pomocí geolokace emulované prohlížečem. Po načtení stránky pošli nové měření a projdi postupně všechny čtyři body až ke skóre 1/1.
- [ ] Na závěr vypiš změněné soubory, výsledky testů a kroky, které zbývají před první procházkou. Rozliš lokální ověření, skutečné nasazení a test na telefonu.

Po zapnutí Pages očekávám tyto adresy.

| Režim | URL |
| --- | --- |
| Hra s GPS | https://tvio.github.io/bojovka/?game=lucni-stezka |
| Simulace | https://tvio.github.io/bojovka/?game=lucni-stezka&dev=1 |
| Editor | https://tvio.github.io/bojovka/?mode=edit&game=lucni-stezka |

Ukázková trasa je na Letné. Pro test jinde si v editoru připravím vlastní trasu. Na telefonu zbývá ověřit přesnost GPS, kompas a návrat po zamčení displeje. Offline mapa není garantovaná.

## 5. Výhled pro Android a F-Droid

Tuhle část zatím neimplementuj. Až přijde na Android, zvaž Capacitor s `webDir: 'web'` a samostatným projektem v `android/`. Herní logika zůstane společná. Podle potřeby pak odděl přístup ke GPS, kompasu, udržení rozsvíceného displeje a úložišti. Adresáře `android/` a `backend/` zatím nezakládej.

Pro případné vydání přes F-Droid bude potřeba zvolit svobodnou licenci projektu, prověřit licence závislostí a ověřit sestavení ze zdrojů bez proprietárních služeb. U GPS pluginu prověř i nepřímé závislosti na Google Play Services. Volbu licence nech na mně.

### Odkazy

- [GitHub Pages – volba zdroje publikování](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
- [Capacitor – konfigurace webDir](https://capacitorjs.com/docs/config)
- [F-Droid – podmínky zařazení aplikace](https://f-droid.org/en/docs/Inclusion_Policy/)
