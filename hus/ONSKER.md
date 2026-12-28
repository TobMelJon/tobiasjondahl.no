# Ønsker om nye felt

Siden virker uten disse. Radene er JSON, så ingen tabell må endres. Feltene er valgfrie, og gamle rader er gyldige som de er.

- `apninger/<id>.hengsel`: `'v'` eller `'h'`. Hvilken ende av åpningen døra henger i: venstre/øvre eller høyre/nedre på arket.
- `apninger/<id>.slar`: `'minus'` eller `'pluss'`. Hvilken side døra slår til: opp/venstre eller ned/høyre på arket.
  Mangler de, tegnes slaget stiplet, fordi det er antatt.

## Planen for smarthuset

Siden «Smart» lagrer det Tobias merker, i raden `meta/smart`: `{ valg: { '<rom-id>:<slag>': 'vil' | 'bestilt' | 'paa' } }`. Det er en ny rad i en samling som finnes, og krever ingen endring i databasen. Den lages først når noe merkes.

## Kobling til Homey

Valgfritt felt `homey` på et punkt eller rom, med id-en til enheten i Homey. Det ligger i JSON og krever ingen endring i databasen. Siden virker uten. Feltet leses av `js/smart.js`, men ingenting skriver det ennå.
