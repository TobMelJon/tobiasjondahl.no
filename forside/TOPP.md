# Samme topp i Slektstre, Huset og på forsiden

To forslag, i `topp.css` og `topp.js`. De slås på med en parameter, og uten den er alt som før.

- `?topp=ny`: topplinjen fra forsiden, 52 px høy. Navnet til venstre, Slektstre, Huset og Kontakt til høyre, og en fargetråd under stedet man er på. Verktøyene står på raden under.
- `?topp=felles`: alt på én rad. Navnet, og stedet man er på som en liten meny.

Slektstre og kontaktsiden har det alt (kontaktsiden bare `felles`, for der er `ny` det samme som i dag). Navnet går alltid til forsiden, og parameteren følger med når man bytter sted.

## Det som trengs i Huset

1. Rett før `</body>` i `hus/index.html`:

   ```html
   <script src="../forside/topp.js"></script>
   ```

   Skriptet finner `.top` og `.brand` selv og henter stilarket. Det skjuler `.brand-name`, og gir topplinjen varmt papir (mørkt i mørk modus). Fanene, angreknappene og lagringsmerket er de samme.
2. For at ordet i Trekkspill skal bli stående mens siden bytter til Huset, etter `stil.css`:

   ```html
   <link rel="stylesheet" href="../forside/overgang.css">
   ```
3. Skal det virke uten nett, må `sw.js` også ta vare på `forside/topp.js`, `forside/topp.css`, `forside/overgang.css` og de to skriftene i `forside/skrift/`.

Punkt 1 er prøvd mot demohuset på 390, 1024 og 1440 px, lyst og mørkt. Fullskjerm, kartleggingen og 3D er ikke prøvd med ny topp: raden gjør toppen 52 px høyere på PC, så alt som regner med en fast høyde der, må sees på.
