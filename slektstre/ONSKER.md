# Ønsker til databasen

Ingenting her er laget. Tobias må si ja først. Siden virker uten: `fortellinger()` i `js/api.js` gir tom liste i det ekte treet, og da vises verken meny eller lenker.

## Fortellinger

Kapitler på tvers av personene, vist på `#/fortellinger`. De kan ikke ligge i repoet, for det er offentlig.

**Tabellen `fortellinger`:** `id`, `nr`, `tittel`, `ingress`, `tekst`, `bilde_id` (et vedlegg), `bildefokus` (`topp`, `midt` eller `bunn`: delen som vises når forsidebildet beskjæres, tomt er `midt`), `steder text[]`, `fra`, `til`, `personer uuid[]`, `klar boolean` (av til admin har lest gjennom).

- Bare admin skriver. Medlemmer leser.
- `personer` må ha med alle teksten nevner, også dem uten lenke. Den styrer hvem som får lese.
- Teksten har samme skrivemåte som historiene på personsidene, med noter og `{{bilde: …}}`.

**Hvem ser hva.** Et medlem ser bare sin del av slekta. En fortelling er løpende tekst, så navn kan ikke skjules inne i den. Derfor må hele fortellingen vises eller skjules:

1. **Anbefalt:** et medlem ser en `klar` fortelling når *alle* i `personer` er i deres del (`personer <@ synlige_ider()`). Admin og de som ser alt, ser alle. Ingen får vite om noen de ellers ikke kan se.
2. Når *minst én* er i deres del (`personer && synlige_ider()`). Flere får lese mer, men de får også lese om folk utenfor sin del.

Med valg 1 kan en fortelling som går på tvers av to sider, bli synlig for få. Da kan admin slippe den løs for alle med et eget felt, `for_alle`, etter å ha sett at ingen levende er nevnt på en måte de ikke vil.

**Bildene** ligger alt hos personene, og reglene for vedlegg gjelder som før. Siden leter dem fram med `hentVedlegg` for dem som er med. Med mange på hver fortelling er det raskere med én henting på vedleggs-id.

**Oversikten** bør hente alt unntatt `tekst`, og teksten når noen åpner en fortelling. Da må søket i teksten gjøres i databasen, eller teksten hentes når noen begynner å søke.
