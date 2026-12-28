# Huset

En journal for huset: el, nett, saker, vedlikehold, plantegning og 3D. Vanlig HTML, CSS og JavaScript uten byggesteg.
`/hus/?demo` viser et oppdiktet hus og lagrer bare i nettleseren. Uten `?demo` må du logge inn og stå på husets egen tilgangsliste.

Repoet er offentlig. Ekte opplysninger om huset hører bare hjemme i databasen, aldri her.

- `DATAMODELL.md`: hvordan dataene ser ut.
- `supabase/hus.sql`: tabeller, tilgang, logg og angring. Kan kjøres flere ganger. Første eier legges inn nederst.
- `js/lager.js` og `js/flett.js`: kø, fletting og spørsmål når to har endret det samme. `js/api-demo.js` og `js/api-supabase.js` har samme grensesnitt.
- `js/import.js`: hent inn en kopi. Ingenting lagres før du har sett hva som kommer.
- `js/kartlegg.js`: kartleggingsrunden på mobil. Bilder tatt uten nett ligger i en kø i `js/filer.js` til de er sendt.
- `js/geometri.js`: vegger, hjørner og areal. `js/malestokk.js` retter tegningen etter ett mål, og `js/ute.js` tegner uteplassene.
- `js/tre-d.js`: laster `3d/hus3d.js` først når 3D åpnes.

## Teste

Krever Node, Playwright med Chromium og en lokal Postgres. Ingen av testene snakker med det ekte prosjektet.

    node hus/test/lager.test.mjs
    node hus/test/db.test.mjs
    node hus/test/nettleser.test.mjs
    node hus/test/runde2.test.mjs
    node hus/test/runde3.test.mjs
