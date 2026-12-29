# Ønsker om nye felt

Siden virker uten disse. Radene er JSON, så ingen tabell må endres. Feltene er valgfrie, og gamle rader er gyldige som de er.

- `apninger/<id>.hengsel`: `'v'` eller `'h'`. Hvilken ende av åpningen døra henger i: venstre/øvre eller høyre/nedre på arket.
- `apninger/<id>.slar`: `'minus'` eller `'pluss'`. Hvilken side døra slår til: opp/venstre eller ned/høyre på arket.
  Mangler de, tegnes slaget stiplet, fordi det er antatt.

## Sikringsrunden

`punkter/<id>.testet` og `kurser/<id>.testet`: dagen det ble testet, som `2026-12-29`. Skrives av `js/runde.js` og vises bare når raden også er bekreftet. Mangler den, står det «testet» uten dato. Svarene underveis ligger bare på enheten, i localStorage `hus.runde`.

`saker/<id>.kursId`: kursen saken gjelder. Valgfritt. Mangler den, leses kursen ut av teksten i saken («kurs 7»), navnene på punktene eller rommet. Med en åpen el-sak på kursen ber runden aldri om at den slås på.

`saker/<id>.ikkeKurs`: liste med id-er til kurser noen har sagt at saken ikke gjelder. Valgfritt.

`kurser/<id>.iRunden`: `true` når en kurs som ellers holdes utenfor (overspenningsvern, reserve), skal telles likevel.

## Rommet til sikringsskapet

`skap/<id>.romId`: rommet skapet står i. Valgfritt. Mangler det, leses rommet ut av `plassering` som før. 3D bruker det til tråden fra skapet.

## Planen for smarthuset

Siden «Smart» lagrer det Tobias merker, i raden `meta/smart`: `{ valg: { '<rom-id>:<slag>': 'vil' | 'bestilt' | 'paa' } }`. Det er en ny rad i en samling som finnes, og krever ingen endring i databasen. Den lages først når noe merkes.

## Kobling til Homey

Valgfritt felt `homey` på et punkt (én id) eller et rom (en liste med id-er), med id-en til enheten i Homey. Det ligger i JSON og krever ingen endring i databasen. Siden virker uten. Feltet leses av `js/smart.js` og skrives av `js/enheter.js`. Adressen og nøkkelen til Homey lagres aldri der.

## Prosjekter

En ny rad per prosjekt i en samling som finnes, `meta/prosjekt-<id>`: `{ navn, romIder, notat, status: 'pågår' | 'ferdig', liste: [{ id, tekst, fag, gjort }], opprettet, oppdatert }`. Ingen tabell må endres. Raden lages først når noen lager et prosjekt.

Valgfrie felt på `dokumenter/<id>`: `prosjektId` (id-en til raden i meta), `fase` (`'før'`, `'åpen'` eller `'etter'`; åpen er bildene fra før veggen ble lukket) og `flate` (`'Mot forsiden'`, `'Mot baksiden'`, `'Venstre vegg'`, `'Høyre vegg'`, `'Gulv'`, `'Tak'`, sett på plantegningen). Hva som ligger bak og målene står i `notat`, som finnes fra før.

## Vann og avløp

`punkter/<id>.montert`: årstallet utstyret ble montert, som tall. Valgfritt. `vedlikehold/<id>.punktId`: punktet jobben gjelder. Valgfritt. Begge ligger i JSON og krever ingen endring i databasen.
