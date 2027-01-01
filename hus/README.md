# Huset

En journal for huset: el, nett, saker, vedlikehold, plantegning og 3D. Vanlig HTML, CSS og JavaScript uten byggesteg.
`/hus/?demo` viser et oppdiktet hus og lagrer bare i nettleseren. Uten `?demo` må du logge inn og stå på husets egen tilgangsliste.

Repoet er offentlig. Ekte opplysninger om huset hører bare hjemme i databasen, aldri her.

- `DATAMODELL.md`: hvordan dataene ser ut.
- `supabase/hus.sql`: tabeller, tilgang, logg og angring. Kan kjøres flere ganger. Første eier legges inn nederst. Den som står på tilgangslista, får lage bruker også når sperren for nye brukere er på (steg 3 i `slektstre/README.md`).
- `js/lager.js` og `js/flett.js`: kø, fletting og spørsmål når to har endret det samme. `js/api-demo.js` og `js/api-supabase.js` har samme grensesnitt.
- `sw.js`: åpner appen uten nett. Nett først, bare `/hus/`, bare appens egne filer. **Nye filer må inn i lista der.** Skal den fjernes, må `sw.js` byttes ut med en som avregistrerer seg selv, ikke bare slettes.
- `js/angre.js`: angre og gjør om på alle sidene. Hvert trykk er ett steg, og angringen er en vanlig endring gjennom laget. Pilene gjelder det siste som ble gjort, i ti minutter, og spør først når det ble gjort på en annen side.
- `js/plan.js`: etasjekartet: kamera, søk, ark, lag og redigering. `js/kart.js` tegner vegger, dører, vinduer, gulv og mål. `js/symboler.js` har symbolene og kursfargene.
- `js/kopi.js`: en kopi av radene per bruker, så huset kan vises uten nett. Slettes ved utlogging og når tilgangen er borte.
- `js/import.js`: hent inn en kopi. Ingenting lagres før du har sett hva som kommer.
- `js/kartlegg.js`: kartleggingsrunden på mobil. Bilder tatt uten nett ligger i en kø i `js/filer.js` til de er sendt.
- `js/smart.js`: smarthuset, delt av kartet, 3D og forslagene. Viser oppdiktede enheter til en Homey er koblet til på enheten. Se `HOMEY.md`.
- `js/smartside.js`: siden «Smart», laget «Smart» i kartet og oppsettet av Homey.
- `js/hjembilde.js`: bildet på Hjem, tatt av 3D-modellen og lagret på enheten.
- `js/utskrift.js`: «Skriv ut plan», ett ark per etasje i A4 eller A3 og riktig målestokk.
- `js/handverker.js`: «Ark til håndverker» for en sak eller et rom. Ingenting lagres.
- `js/husbok.js`: Husboka (#husboka), hele huset som ett dokument til utskrift.
- `js/lapper.js`: lapper med QR-kode (#lapper), og adressene i kodene (#lapp/…). `js/qr.js` lager koden.
- `js/bilder.js`: Bilder fra runden (#bilder), mange bilder på en gang og sortering på rom og punkt etterpå.
- `js/sak.js`: Siden om én sak: ett steg om gangen, logg, og måling, notat og bilde på ett trykk.
- `js/prosjekt.js`: Ombygging: bilder før veggen lukkes, huskeliste til håndverkerne, før og etter, papirer. Lagres i `meta/prosjekt-<id>`.
- `js/gjore.js`: «Å gjøre» på Hjem, en fri liste man krysser av. Lagres i `meta/gjore`.
- `js/vann.js`: Bereder, stoppekraner, sluk og kraner med alder og neste kontroll.
- `js/kurssak.js`: Hvilke åpne el-saker som gjelder en kurs, og kurser der ingenting dør (overspenningsvern, reserve). Brukes av sikringsrunden.
- `js/enheter.js`: Enheter i Homey koblet til punkter og rom, med forslag ut fra navnet. Skriver bare id-en.
- `js/runde.js`: Sikringsrunden (#kurser/runde), én kurs om gangen: slå av, trykk på det som døde, se over, lagre. Svarene underveis ligger på enheten.
- `js/hvor.js`: «Hvor er det?» i søket i kartet. En ting er et punkt av typen Annet.
- `js/aarshjul.js`: årshjulet i Vedlikehold.
- `js/mobler.js`: laget «Eksempelmøbler» på kartet. Plassene kommer fra `3d/mobler.js`, symbolene tegnes her.
- Skjulte deler står i listen `AV` øverst i `js/kjerne.js` (`SV.paa('navn')`). Se «Skjult» i `VALG.md`.
- `js/samlet.js`: flere ting på samme sted, med liste, høyde, over og under.
- `js/foring.js`: ledninger og rør som streker på planen, hva en bryter styrer, og «Skal jeg bore her?».
- `js/vegg.js`: hva vegger og dekker er laget av, og hvor mye de demper. Se `NETT.md`.
- `js/nettest.js`: måler ping og nedlasting mot filene i `nettest/`. De skal ikke inn i `sw.js`.
- `js/malerunde.js`: målerunden for telefon, `#nett/runde`.
- `js/nettkart.js`: kartet på Nett. Ett felt fra varmt til kaldt, regnet ut fra avstand og vegger og rettet med målingene, og bølger ut fra wifi-punktene.
- `js/varmekart.js`: varmekartet på Plan. Hva hvert lag viser, cellene og forklaringen.
- `js/valg.js`: tegnemåte, farger og måten punkter legges inn på. Se `VALG.md`.
- `js/punkter.js`: punkter rett i kartet, og den raske lista.
- `js/geometri.js`: vegger, hjørner og areal. `js/malestokk.js` retter tegningen etter ett mål, og `js/ute.js` tegner uteplassene.
- `js/tre-d.js`: laster `3d/hus3d.js` først når 3D åpnes.

## Teste

Krever Node, Playwright med Chromium og en lokal Postgres. Ingen av testene snakker med det ekte prosjektet.

    node hus/test/lager.test.mjs
    node hus/test/db.test.mjs
    node hus/test/nettleser.test.mjs
    node hus/test/runde2.test.mjs
    node hus/test/runde3.test.mjs
    node hus/test/runde4.test.mjs
    node hus/test/uten-nett.test.mjs
    node hus/test/varmekart.test.mjs
    node hus/test/nettkart.test.mjs
    node hus/test/malerunde.test.mjs
    node hus/test/nettest.test.mjs
    node hus/test/dra.test.mjs
    node hus/test/tegne.test.mjs
    node hus/test/foring.test.mjs
    node hus/test/vises.test.mjs
    node hus/test/apninger.test.mjs
    node hus/test/samlet.test.mjs
    node hus/test/mobler.test.mjs
