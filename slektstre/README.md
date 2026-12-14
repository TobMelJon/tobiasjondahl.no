# Slektstre

Et illustrert og interaktivt slektstre. Åpne `index.html` i nettleseren (eller via en lokal server).

## Slik legger du til eller endrer personer

All data ligger i `data.js`. Hver person ser slik ut:

```js
{ id: "farfar", navn: "Ola Nordmann", kjonn: "m", fodt: "1940", dod: "2015",
  sted: "Arna", far: "farfarsfar", mor: "farfarsmor",
  bilde: "../images/farfar.jpg",
  historie: "Første avsnitt.\n\nAndre avsnitt." }
```

- `far` og `mor` peker på `id`-en til foreldrene. Det er slik treet bygges.
- Søsken (samme far eller mor som deg) dukker automatisk opp ved siden av deg.
- Barn (der `far` eller `mor` er `"tobias"`) vokser ut som røtter under bakken.
- Bilder legges i `images/` og pekes på med `../images/filnavn.jpg`.

## Bruk

- Trykk på en person for å lese mer. Linjen ned til deg lyser opp.
- Dra for å flytte, scroll eller knip for å zoome. `+`, `-` og `0` virker også på tastaturet.
- Lenker direkte til en person: `slektstre/#farfar`.
