# Huset: felles datamodell

Husappen (`hus/`) og 3D-visningen (`hus/3d/`) leser de samme dataene. Denne fila er avtalen mellom dem.
Endres den, må begge delene endres samtidig.

Koden er offentlig. Ekte data om huset (adresse, mål, kurser, nett, saker, bilder) skal aldri ligge i dette repoet.
Alt i `demo-data.js` er et oppdiktet eksempelhus.

## Samlinger

Hver samling er et oppslag `{ id: rad }`. Tall lagres som tall. Ukjent er `null` eller tom tekst.

| Samling | Felt |
| --- | --- |
| `meta/hus` | navn, farge, fakta |
| `meta/nod` | hovedkran, hovedbryter, slukkere, nettselskap, rorlegger, elektriker, forsikring |
| `meta/sol` | lat, lon, forside (kompassgrader forsiden vender mot), hinder (8 høyder i grader: N NØ Ø SØ S SV V NV) |
| `meta/bygg` | **ny**, se under |
| `skap` | navn, nett, hovedsikring, jfb, plassering, notat, sort |
| `kurser` | skapId, nr, navn, ampere, kar, tverrsnitt, jord (ja, nei, ukjent), status (antatt, bekreftet, planlagt), notat |
| `rom` | navn, etasje, del (Hoveddel, Utleiedel), notat, plan |
| `punkter` | navn, romId, type, kursId, bekreftet, watt, notat, pos |
| `apninger` | **ny**, dører og vinduer, se under |
| `saker` | tittel, system, alvor, status, romId, symptom, nesteSteg, hypoteser, logg, opprettet, oppdatert |
| `vedlikehold` | tittel, kategori, romId, antall, enhet, maaned, notat, historikk, engang, forslag |
| `plan` | bilde å tegne etter, per etasje |
| `nett` | navn, type, forelderId, kobling, romId, merke, status, notat, sort, pos |
| `nettmal` | dato, tid, sted, romId, dbm, node, kanal, ping, tap, ned, opp, notat |
| `dokumenter` | tittel, kategori, dato, romId, sakId, fil, filtype, storrelse, lenke, notat |

Etasjene heter `Kjeller / sokkel`, `1. etasje`, `2. etasje`, `Loft`, `Ute` og `Ikke plassert`.

## Koordinater

Alle mål er i meter. På arket går **x mot høyre** og **y nedover**. Nederste kant av arket er husets **forside**.
Alle etasjer deler samme origo, så et rom i 2. etasje med samme x og y ligger rett over rommet i sokkelen.
Høyder regnes fra gulvet i den nederste etasjen, som er 0.

## Rom: `rom.plan`

`{ x, y, b, d, malt, hoyde?, hjorner? }`

- `x`, `y`: øverste venstre hjørne. `b`, `d`: bredde og dybde.
- `malt`: `true` når målene er tatt på stedet, ellers er de omtrentlige.
- `hoyde`: takhøyde i rommet. Mangler den, brukes høyden på etasjen.
- `hjorner`: liste av `[x, y]` for rom som ikke er rektangler. `x, y, b, d` er da rammen rundt.

Et rom uten `plan` er ikke plassert. Det skal vises som «ikke plassert», aldri gjettes inn i huset.

## Bygget: `meta/bygg`

```json
{
  "etasjer": [
    { "navn": "Kjeller / sokkel", "gulv": 0, "hoyde": 2.4 },
    { "navn": "2. etasje", "gulv": 2.7, "hoyde": 2.4 }
  ],
  "yttervegg": 0.2,
  "innervegg": 0.1,
  "tak": { "form": "sal", "mone": "x", "vinkel": 22, "utstikk": 0.5 },
  "malt": false
}
```

- `tak.form`: `sal`, `valm`, `pult`, `flat` eller `ukjent`. `tak.mone`: `x` når mønet går langs forsiden, ellers `y`.
- Alt er valgfritt. Mangler noe, bruker visningen en nøytral standard og sier at det er anslått.

## Åpninger: `apninger/<id>`

`{ etasje, type, x1, y1, x2, y2, bunn, topp, notat }`

- `type`: `dør`, `vindu` eller `åpning`.
- `x1, y1` til `x2, y2` er strekningen langs veggen på arket. `bunn` og `topp` er høyde over gulvet i etasjen.

## Punkter og nettutstyr: `pos`

`{ x, y, z? }`. `x` og `y` går fra 0 til 1 innenfor rommet. `z` er høyde over gulvet i meter.
Mangler `z`, brukes: Stikkontakt 0,3 · Bryter 1,1 · Lys i taket · alt annet 0,8.
Mangler hele `pos`, er punktet ikke plassert. Vis det i rommet, men tydelig som «plassering ikke satt».

## 3D-modulen

`hus/3d/hus3d.js` er en ES-modul. Husappen laster den først når noen åpner 3D-visningen.

```js
import { lagHus3d } from './3d/hus3d.js';

const hus = lagHus3d(element, {
  data,                       // { meta, rom, punkter, kurser, nett, nettmal, saker, apninger }
  onVelg: ({ type, id }) => {} // type: 'rom', 'punkt' eller 'nett'. null når ingenting er valgt
});
hus.oppdater(data);
hus.settEtasje('2. etasje');  // null viser hele huset
hus.settLag({ el: true, nett: false, saker: false, tak: true, sol: false });
hus.settKurs(kursId);         // fremhev alt på én kurs, null viser alle
hus.velg({ type, id });
hus.stopp();                  // rydder opp helt
```

Modulen endrer aldri data selv. Den kjenner verken til innlogging eller lagring.
