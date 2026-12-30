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
| `meta/sol` | lat, lon, forside (kompassgrader forsiden vender mot), hinder (8 høyder i grader: N NØ Ø SØ S SV V NV), horisont (fjellene rundt, valgfritt: lat og lon den er regnet for, v med høyder i grader jevnt fordelt fra nord og med klokka, topper med navn, az og v, og kilde) |
| `meta/bygg` | **ny**, se under |
| `meta/gjore` | liste (det som skal gjøres i huset, i rekkefølge: id, tekst, notat, mot (side i appen, for eksempel `#kartlegg`, valgfritt), gjort (dato, bare når den er krysset av)), oppdatert |
| `meta/foring-<id>` | ledninger og rør, én rad per strekning, se under |
| `skap` | navn, nett, hovedsikring, jfb, plassering, romId (rommet skapet står i, valgfritt), notat, sort |
| `kurser` | skapId, nr, navn, ampere, kar, tverrsnitt, jord (ja, nei, ukjent), status (antatt, bekreftet, planlagt), notat, testet (dato, valgfritt), iRunden (valgfritt) |
| `rom` | navn, etasje, del (Hoveddel, Utleiedel), notat, plan, kartlagt (dato når kartleggingsrunden er ferdig i rommet, ellers null), homey (liste med id-er, valgfritt), godNatt (om «God natt» i 3D skal slukke lysene der, valgfritt), mobler (møbler som er flyttet eller tatt bort, valgfritt, se `3d/README.md`), veggtyper (valgfritt, se Bygget) |
| `punkter` | navn, romId, type, kursId, bekreftet, watt, notat, pos, uteplassId, testet (dato, valgfritt), homey (id til enheten i Homey, valgfritt), montert (årstall, valgfritt), bak (valgfritt, se `pos` lenger nede), styrer (hva en bryter slår av og på, liste med punkt-id, valgfritt) |
| `apninger` | **ny**, dører og vinduer, se under |
| `uteplasser` | **ny**, terrasser, carport og trapper ute, se under |
| `saker` | tittel, system, alvor, status, romId, symptom, nesteSteg, hypoteser, logg, opprettet, oppdatert, kursId (valgfritt), ikkeKurs (liste med kurser saken ikke gjelder, valgfritt) |
| `vedlikehold` | tittel, kategori, romId, antall, enhet, maaned, notat, historikk, engang, forslag, punktId (det jobben gjelder, valgfritt) |
| `plan` | bilde å tegne etter, per etasje |
| `nett` | navn, type, forelderId, kobling, romId, merke, status, notat, sort, pos, uteplassId, bak (valgfritt) |
| `nettmal` | dato, tid, sted, romId, dbm, node, kanal, ping, tap, ned, opp, notat, pos (hvor i rommet det ble målt, `{ x, y }` som andel 0–1, valgfritt), pingTil (`nettsiden` når pingen er målt av siden selv, ellers er den til ruteren) |
| `dokumenter` | tittel, kategori, dato, romId, sakId, punktId, nettId, fil, filtype, storrelse, lenke, notat, prosjektId, fase (før, åpen, etter), flate (de tre siste er valgfrie) |

Etasjene heter `Kjeller / sokkel`, `1. etasje`, `2. etasje`, `Loft`, `Ute` og `Ikke plassert`.

## Koordinater

Alle mål er i meter. På arket går **x mot høyre** og **y nedover**. Nederste kant av arket er husets **forside**.
Alle etasjer deler samme origo, så et rom i 2. etasje med samme x og y ligger rett over rommet i sokkelen.
Høyder regnes fra gulvet i den nederste etasjen, som er 0.
Origo er husets ytre hjørne øverst til venstre på arket. Terrasser og carport kan ha negative mål.
Rommene er innvendige mål. Det første rommet i hjørnet starter derfor på x = `yttervegg`, ikke 0.

## Rom: `rom.plan`

`{ x, y, b, d, malt, hoyde?, hjorner? }`

- `x`, `y`: øverste venstre hjørne. `b`, `d`: bredde og dybde.
- `malt`: `true` når målene er tatt på stedet, ellers er de omtrentlige.
- `hoyde`: takhøyde i rommet. Mangler den, brukes høyden på etasjen.
- `hjorner`: liste av `[x, y]` for rom som ikke er rektangler. `x, y, b, d` er da rammen rundt.

Et rom uten `plan` er ikke plassert. Det skal vises som «ikke plassert», aldri gjettes inn i huset.

## Ledninger og rør: `meta/foring-<id>`

`{ slag, etasje, punkter, kursId?, ligger?, sikkerhet?, kilde?, dato?, bilder?, notat?, fra?, til?, start?, slutt? }`

- `slag`: `kabel`, `kaldt vann`, `varmt vann`, `avløp`, `gulvvarme` eller `nettkabel`. `kursId` gjelder kabel og elektrisk gulvvarme.
- `punkter`: veien som `[[x, y], …]` i meter på arket, minst to. Én rad gjelder én etasje.
- `ligger`: `vegg`, `tak`, `gulv`, `under gulvet` eller `utenpå`. Mangler den, står det «Vet ikke».
- `sikkerhet`: `sett` gir hel strek. Alt annet, også når feltet mangler, er antatt og gir stiplet strek.
- `kilde`: hvordan vi vet det, som en kort setning. `dato`: når det ble sett. `bilder`: id-er i `dokumenter`.
- `fra`, `til`: id-en til et punkt eller nettutstyr. Står det i samme etasje, flytter den enden av streken seg med det.
- `start`, `slutt`: `opp` eller `ned` når første eller siste ende går til en annen etasje. Fortsettelsen er en egen rad i den etasjen, med samme slag og kurs og en ende under 40 cm unna. Da kan man følge den videre.

En rad med ukjent `slag` eller for få punkter tegnes ikke, men blir liggende. Det som ikke er lagt inn, er ukjent, aldri tomt.

## Bygget: `meta/bygg`

```json
{
  "etasjer": [
    { "navn": "Kjeller / sokkel", "gulv": 0, "hoyde": 2.4 },
    { "navn": "2. etasje", "gulv": 2.7, "hoyde": 2.4 }
  ],
  "yttervegg": 0.2,
  "innervegg": 0.1,
  "omriss": { "2. etasje": [[0, 0], [12, 0], [12, 7.5], [6, 7.5], [6, 7], [0, 7]] },
  "tak": { "form": "sal", "mone": "x", "vinkel": 22, "utstikk": 0.5, "farge": "#5b4a3f" },
  "fasade": { "Kjeller / sokkel": { "type": "mur", "farge": "#ececea" }, "2. etasje": { "type": "panel", "farge": "#8a5a44", "gavl": { "type": "kledning", "farge": "#ececea" } } },
  "pipe": { "x": 12.2, "y": 3.6, "b": 0.6, "d": 0.6, "topp": 7.4, "farge": "#ececea" },
  "terreng": { "farge": "#6f8f5a", "hoyder": [0, 0, 1.2, 0.6] },
  "malt": false
}
```

- `omriss`: ytterkanten av etasjen, altså utsiden av ytterveggen. Mangler den, regnes den ut fra rommene.
- `veggtype` og `ytterveggtype`: valgfrie, `{ "1. etasje": "gips" }`. Det vanlige i etasjen: `gips`, `trepanel`, `flis`, `mur` eller `betong`. `dekketype`: `{ "2. etasje": "tre" }`, dekket under den etasjen, `tre` eller `betong`.
- `rom/<id>.veggtyper`: `{ "<nabo-id>": "betong" }`, unntaket for veggen mellom to rom. Den ligger alltid på rommet med den id-en som kommer først i alfabetet, så veggen har ett svar. Brukes til å regne ut wifi, se `NETT.md`.
- `fasade.type`: `mur`, `panel` (stående), `kledning` (liggende) eller `ukjent`.
- `fasade[etasje].gavl`: valgfri `{ type, farge }` for trekanten under taket, når den har en annen kledning enn veggen under. Settes på øverste etasje.
- `pipe.x`, `pipe.y` er øverste venstre hjørne, som for rom. `pipe.topp` er høyden over gulvet i nederste etasje. Pipa kan stå utenfor veggen.
- `terreng.hoyder`: bakken ved husets fire hjørner, i samme rekkefølge som arket: øverst til venstre, øverst til høyre, nederst til høyre, nederst til venstre. Det er hjørnene i rammen rundt hele huset. Lenger ut flater bakken ut.

- `tak.form`: `sal`, `valm`, `pult`, `flat` eller `ukjent`. `tak.mone`: `x` når mønet går langs forsiden, ellers `y`.
- Alt er valgfritt. Mangler noe, bruker visningen en nøytral standard og sier at det er anslått.

## Åpninger: `apninger/<id>`

`{ etasje, type, x1, y1, x2, y2, bunn, topp, farge, notat }`

- `type`: `dør`, `vindu` eller `åpning`.
- `x1, y1` til `x2, y2` er strekningen langs veggen på arket. `bunn` og `topp` er høyde over gulvet i etasjen.
- `farge`: valgfri, for dører. Uten den er ytterdører hvite. En bred dør er en glassdør, og da får karmen fargen.

## Ute: `uteplasser/<id>`

`{ navn, type, hoyde, hjorner, rekkverk, stolper, farge, rekkverkFarge, stolpeFarge, notat }`

- `type`: `terrasse`, `carport`, `platting` eller `trapp`.
- `hjorner`: liste av `[x, y]` rundt flaten. `hoyde`: overflaten i meter over gulvet i nederste etasje.
- `rekkverk`: liste av strekninger `{ fra: [x, y], til: [x, y], hoyde, tett, farge }`. `tett: true` er levegg.
- `farge` er dekket. `rekkverkFarge` og `stolpeFarge` er valgfrie, og er ellers som dekket. `farge` på en del av rekkverket gjelder bare den.
- `stolper`: liste av `[x, y]`. En carport under en terrasse har bare stolper og gulv, og ikke eget tak. `hoyde` er da gulvet i carporten.
- En `trapp` har `fra: [x, y, z]`, `til: [x, y, z]` og `bredde`. Trapper inne bruker det samme, med `rom` satt til rommet.
  Tegn rekkverket på terrassen helt fram. Åpningen der trappa går ned, lages av visningen når toppen av trappa ligger ved kanten.

## Punkter og nettutstyr: `pos`

`{ x, y, z? }`. `x` og `y` går fra 0 til 1 innenfor rommet. `z` er høyde over gulvet i meter.
Mangler `z`, brukes: Stikkontakt 0,3 · Bryter 1,1 · Lys i taket · alt annet 0,8.
Med `uteplassId` på punktet eller nettutstyret gjelder `x` og `y` rammen rundt den uteplassen, og `z` er høyde over flaten på den. Lys uten `z` vises 2,35 m over flaten. Det brukes for punkter i et rom på `Ute` som ikke har egen `plan`. Finnes ikke uteplassen lenger, er punktet ikke plassert.
`bak` er id-en til det punktet eller nettutstyret som tingen står bak, for eksempel stikket bak ovnen. Det brukes bare til teksten og rekkefølgen i lista over ting på samme sted. Finnes ikke id-en lenger, eller står de ikke på samme sted, ses det bort fra.
Mangler hele `pos`, er punktet ikke plassert. Vis det i rommet, men tydelig som «plassering ikke satt».

## 3D-modulen

`hus/3d/hus3d.js` er en ES-modul. Husappen laster den først når noen åpner 3D-visningen.

```js
import { lagHus3d } from './3d/hus3d.js';

const hus = lagHus3d(element, {
  data,                       // { meta, rom, punkter, kurser, nett, nettmal, saker, apninger, uteplasser }
  onVelg: ({ type, id }) => {} // type: 'rom', 'punkt' eller 'nett'. null når ingenting er valgt
});
hus.oppdater(data);
hus.settEtasje('2. etasje');  // null viser hele huset
hus.settLag({ el: true, nett: false, saker: false, tak: true, sol: false, spreng: false }); // spreng: løft etasjene fra hverandre
hus.settKurs(kursId);         // fremhev alt på én kurs, null viser alle
hus.velg({ type, id });
hus.stopp();                  // rydder opp helt
```

Modulen endrer aldri data selv. Den kjenner verken til innlogging eller lagring.
