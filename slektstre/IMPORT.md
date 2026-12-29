# Importblokk for slektstreet (versjon 1)

Funn fra slektsgransking kan legges inn i treet i én operasjon. Den som graver, lager en
**importblokk** i formatet under. En admin limer den inn under **Admin → Importer funn**.

En enklere vei: på [tobiasjondahl.no/slektstre/oppskrift](https://tobiasjondahl.no/slektstre/oppskrift/) ligger en
ferdig tekst (`oppskrift/oppskrift.txt`) å gi til Claude eller ChatGPT, og et felt som sjekker blokken.
Endres formatet her, må teksten der endres også.

Ingenting lagres før admin har sett gjennom forhåndsvisningen og trykket «Legg inn». Alt går
gjennom de samme kontrollene som når man redigerer for hånd, og havner i endringsloggen.

## Kort fortalt

```json
{
  "slektsimport": 1,
  "merknad": "Hva dette gjelder, vises øverst i forhåndsvisningen",
  "personer": [
    { "ref": "kari", "fornavn": "Kari", "etternavn": "Hansen", "fodenavn": "Nordmann",
      "kjonn": "k", "fodt": "3. mai 1945", "fodested": "Voss",
      "historie": "Konfirmert i Voss kirke høsten 1960.",
      "kilder": ["Lokalavisa 20.09.1960, s. 4 (https://www.nb.no/...)"] },
    { "ref": "ola", "fornavn": "Ola", "etternavn": "Nordmann", "kjonn": "m", "fodt": "ca. 1915", "erDod": true },
    { "ref": "per", "finn": "Per Hansen f. 1940" }
  ],
  "koblinger": [
    { "type": "forelder", "forelder": "ola", "barn": "kari", "kilde": "Folketellingen 1950" },
    { "type": "partner", "a": "per", "b": "kari", "variant": "gift", "start": "1965", "kilde": "Vigselsprotokoll" }
  ],
  "vedlegg": [
    { "person": "kari", "ogsa": ["per"], "type": "avis", "tekst": "Bryllupsannonse", "dato": "1965",
      "kilde": "Lokalavisa 12.06.1965, s. 7", "lenke": "https://www.nb.no/items/..." }
  ]
}
```

Blokken kan gjerne stå i en kodeblokk med tekst rundt. Siden finner selv det som står mellom
første `{` og siste `}`.

## Personer

Alle som nevnes i en kobling, må være med i `personer`, også de som allerede finnes i treet.

| Felt | Hva | Eksempel |
| --- | --- | --- |
| `ref` | Et kort navn som koblingene bruker. Må være unikt i blokken. | `"farmor"` |
| `fornavn`, `mellomnavn`, `etternavn` | Navnet slik personen het (etternavn etter giftemål). | `"Kari"` |
| `fodenavn` | Etternavnet personen ble født med, hvis det er et annet. | `"Nordmann"` |
| `andreNavn` | Kallenavn, andre skrivemåter. | `"Kari Nordmand"` |
| `kjonn` | `m`, `k` eller `a` (også `mann`/`kvinne`). | `"k"` |
| `fodt`, `dod` | Dato, så nøyaktig som kjent (se under). | `"ca. 1850"` |
| `erDod` | `true` hvis personen er død, men datoen er ukjent. Vet dere ikke om personen lever, la feltet være og skriv «Vi vet ikke om Randi lever i dag.» i `historie`. Da viser siden «Ukjent» i stedet for alder. | `true` |
| `fodested`, `dodssted`, `bosted` | Sted. | `"Voss"` |
| `yrke`, `hobbyer` | Fritekst. | `"Snekker"` |
| `historie` | Tekst til personsiden. **Legges til** etter det som står der fra før. Kan bruke `## Overskrift` for en ny seksjon. | |
| `kilder` | Liste med kilder, én per opplysning eller dokument. Nye kilder **legges til**. | `["Folketellingen 1910"]` |
| `finn` | Hjelp til å finne personen i treet når navnet i funnet er et annet: navn og gjerne fødselsår. | `"Kari Hansen f. 1945"` |
| `id` | Personens id i treet, hvis den er kjent (fra adressen til personsiden). | |
| `rett` | Bytt ut eller fjern tekst som allerede står på personen i treet (se under). Bare for personer som finnes. | |

Felt som ikke er kjent, utelates. Felt som ikke står i tabellen, blir ikke lagt inn (siden sier fra).

### Farsnavn og gårdsnavn

- **Bare farsnavn:** farsnavnet er etternavnet. `"fornavn": "Kari", "etternavn": "Olsdotter"`.
- **Farsnavn og gårdsnavn:** farsnavnet er mellomnavn og gårdsnavnet etternavn.
  `"fornavn": "Ola", "mellomnavn": "Hansen", "etternavn": "Nordmann"`.
- Står farsnavnet som mellomnavn og etternavnet er tomt, tilbyr importsiden å flytte det
  (se under). Det er lett å rette, men best å skrive det riktig fra start.

### Datoer

Skriv datoer som man ville skrevet dem på siden:

- `14. mars 1952`, `14.03.1952` eller `1952-03-14`
- `mars 1952`, `1952`
- `ca. 1850`, `1850?` (usikkert), `1880-årene`, `1800-tallet`
- `før 1900`, `etter 1850`, `mellom 1850 og 1860`

### Rette tekst som står i treet (`rett`)

Med `rett` kan en blokk rydde i det som allerede står på en person: fjerne et arbeidsnotat fra
historien, ta bort en forklaring i et stedsnavn eller rette en skrivefeil. Personen må finnes i
treet, så bruk `finn` eller `id`. Hver retting sier hvilket felt, hvilken tekst som står der nå
(`fra`, nøyaktig, med mellomrom), og hva den skal byttes med (`til`). Uten `til` fjernes teksten.

```json
{ "ref": "kari", "finn": "Kari Nordmann 1920",
  "rett": [
    { "felt": "historie", "fra": "Tillegg desember 2026: ", "til": "" },
    { "felt": "historie", "fra": "lærer", "til": "lærerinne" },
    { "felt": "dodssted", "fra": " (bosted ved dødsfall)" },
    { "felt": "kilder", "fra": "Arbeidsnotat: sjekk bygdeboka" }
  ] }
```

- Felt som kan rettes: `fornavn`, `mellomnavn`, `etternavn`, `fodenavn`, `andreNavn`, `fodested`,
  `dodssted`, `bosted`, `yrke`, `hobbyer`, `historie` og `kilder`. Datoer rettes med de vanlige feltene.
- Står teksten flere steder i feltet, byttes alle ut.
- Etterpå ryddes doble mellomrom, mellomrom foran punktum og komma, tomme parenteser og tomme linjer.
  Blir feltet tomt, tømmes det i treet. I `kilder` forsvinner en kilde som fjernes helt.
- Rettingene gjøres først, så legges eventuell ny `historie` og nye `kilder` til etter.
- En person med bare `rett` som ikke finnes i treet, hoppes over (den blir aldri en ny person).

## Koblinger

| Felt | Forelder | Partner |
| --- | --- | --- |
| `type` | `"forelder"` | `"partner"` |
| hvem | `forelder` og `barn` (ref) | `a` og `b` (ref) |
| `variant` | `biologisk` (standard), `adoptiv`, `ste`, `foster` | `gift` (standard), `forlovet`, `samboer`, `kjaerester`, `partner` |
| `sikkerhet` | `sikker` (standard) eller `usikker` | `sikker` eller `usikker` |
| `start`, `slutt` | | Dato |
| `avsluttet` | | `skilt`, `separert` eller `brudd` (ikke når en av dem døde) |
| `kilde`, `merknad` | Fritekst | Fritekst |

## Vedlegg

Bilder, avisutklipp og dokumenter som hører til en person. De vises under *Bilder og dokumenter* på
personsiden.

| Felt | Hva | Eksempel |
| --- | --- | --- |
| `person` | Hvem vedlegget hører til (ref fra `personer`). | `"kari"` |
| `ogsa` | Andre det også handler om (ref). Vedlegget vises hos dem også. Liste eller én ref. | `["per"]` |
| `type` | `bilde`, `avis` (avisutklipp, annonse) eller `dokument` (brev, attest, protokoll). Standard er `dokument`. | `"avis"` |
| `tekst` | Kort tekst: hva det er, hvem som er med. | `"Bryllupsannonse"` |
| `dato` | Når bildet er tatt eller avisen kom ut. | `"20. september 1960"` |
| `kilde` | Hvor det er funnet. | `"Lokalavisa 20.09.1960, s. 4"` |
| `lenke` | Siden der det kan leses eller ses (`https://…`). | `"https://www.nb.no/items/..."` |
| `fil` | Direkte adresse til selve bildet eller PDF-en (`https://…/bilde.jpg`). | |

- Et vedlegg trenger `lenke` eller `fil` (eller begge).
- `fil` må peke rett på et bilde (JPG, PNG …) eller en PDF, ikke på en nettside som viser det. Siden
  prøver å hente fila og lagre en kopi. Går ikke det (mange nettsteder stenger for det), lagres
  adressen som lenke i stedet, og det står i oppsummeringen. Da kan bildet lastes opp for hånd senere.
- Uten `fil` lagres bare lenken. Det holder ofte for avisutklipp i Nettbiblioteket.
- Et vedlegg med samme adresse (`lenke`, eller `fil` hvis det ikke er noen lenke) hos samme person
  legges ikke inn på nytt.
- Vedlegg hos en person som hoppes over eller ikke er valgt ennå, venter til personen er valgt.

## Hva som skjer når blokken limes inn

- **Importen velger aldri selv når den er i tvil.** En person kobles til noen i treet av seg selv bare
  når treffet er sikkert:
  - `id` eller `finn` peker på personen, eller
  - fullt navn er likt og fødselsåret er det samme, eller
  - fødselsdatoen er lik helt ned på dagen og navnet ligner.

  Ligner noen i treet uten at det er sikkert (for eksempel bare fornavn og år, likt navn uten
  fødselsår, eller to like sikre treff), blir kortet merket og «Legg inn» er låst til admin har valgt
  personen, «Legg til som ny person» eller «Hopp over». Kortet viser det importen vet om personen
  (født, død, foreldre, partner) ved siden av den eller de som ligner i treet.
  Har begge et farsnavn (som mellomnavn eller etternavn) som ikke ligner, og ingen annet felles
  etternavn, er det trolig to personer. Kari Olsdotter og Karin Hansdotter (begge f. 1850) blir aldri
  slått sammen av seg selv; admin blir spurt, og kortet sier at farsnavnet er ulikt.
- **Alt kan rettes før det lagres:** «Rediger» på en person viser alle de vanlige feltene, også de
  blokken ikke har med (for eksempel etternavn, bosted, historie og kilder). Det som rettes eller
  fylles ut, krysses av og merkes «Rettet av deg». Et felt som tømmes, blir ikke med (boksen er låst
  til noe er skrevet). Et tomt felt som allerede har en verdi i treet, beholder den verdien.
  «Død» kan krysses av uten dato: da lagres det at personen er død, og datoen kan fylles inn senere.
- **Farsnavn som mellomnavn:** har noen i blokken farsnavnet (for eksempel «Olsdotter») som mellomnavn
  og tomt etternavn, viser siden en melding med knappen «Flytt farsnavnet til etternavn». Den flytter
  det for alle disse på én gang, og kan angres. Hver enkelt kan også rettes med «Rediger».
- **Tomme felt fylles ut** og er krysset av.
- **En mer nøyaktig dato** (1945 → 3. mai 1945) er krysset av.
- **Felt som er annerledes enn i treet nå**, vises side om side og er *ikke* krysset av.
- **Historie og kilder** legges til etter det som står der fra før. Det som allerede står der, legges ikke til igjen.
- **Rettinger (`rett`)** vises med teksten rundt, det som strykes og det som kommer i stedet, og er
  krysset av. Står teksten ikke der lenger (allerede rettet for hånd), vises det, og ingenting skjer.
- **Koblinger som finnes**, legges ikke inn på nytt, men tomme felt (dato, kilde) fylles ut.
- **Vedlegg** står i en egen liste og er krysset av. Vedlegg som allerede ligger hos personen, står som
  «Finnes allerede».
- **«Ukjent»:** Har barnet allerede to foreldre, og den ene er «Ukjent» med samme kjønn som den nye forelderen,
  byttes «Ukjent» ut. Koblingene til «Ukjent» flyttes over, og «Ukjent» havner i papirkurven.
- Koblinger som ikke kan stemme (tre biologiske foreldre, noen som blir sin egen forfar), vises med forklaring og legges ikke inn.
- Den samme blokken kan limes inn flere ganger. Det som allerede er lagt inn, dukker ikke opp igjen.

## Råd til den som graver

- Ta bare med det som har en kilde, og skriv kilden i `kilder` (gjerne med lenke).
- Bruk `"sikkerhet": "usikker"` på koblinger som er sannsynlige, men ikke bevist, og skriv hvorfor i `merknad`.
- Ta med fødselsår når det er kjent. Det gjør det mye lettere å kjenne igjen personen i treet.
- Står personen bare med farsnavn (Kari Olsdotter), skriv det i `etternavn`, ikke `mellomnavn`.
- Bruk `finn` (navn og fødselsår) for personer som allerede står i treet. Da kobles de av seg selv;
  ellers blir admin spurt hvis navnet ligner, men ikke er helt likt.
- Har du funnet et bilde eller et avisutklipp, ta det med i `vedlegg` med `kilde` og `lenke`. Bruk
  `fil` bare når du har en direkte adresse til bildet eller PDF-en.
- Ett funn per blokk (en person eller en familie) er lettere å se gjennom enn alt på én gang.
- `historie` er tekst til personsiden, om personen. Arbeidsnotater hører ikke hjemme der: hva som
  ikke er funnet, når noe ble lagt til («Tillegg …:»), hvordan personen er i slekt med én bestemt
  person (det regner siden ut selv), eller påminnelser om publisering og samtykke. Det samme gjelder
  forklaringer i stedsfelt som «(bosted ved dødsfall)»; skriv det heller i historien hvis det trengs.
- Om levende personer: ta bare med det familien selv ville ført inn.
