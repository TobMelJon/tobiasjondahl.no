# Valg

Alt under bruker de samme dataene. Et valg huskes på enheten (`hus.valg2.*`; det nye navnet gjorde at alle enheter begynte på de nye standardene én gang), og kan byttes med «Flere» og «Tegnemåte» i kartet eller under Innstillinger. Legg `?demo&` foran for å se det i eksempelhuset, for eksempel `/hus/?demo&kart=flat#plan`.

## Tegnemåte i kartet

| Lenke | Hva som er annerledes |
|---|---|
| `/hus/?kart=arkitekt#plan` | Mørke vegger, lyse og rolige gulv, dørslag. Symbolene og kursfargene er lettest å lese her. |
| `/hus/?kart=illustrert#plan` | Tregulv, fliser og skygge langs veggene, med grønt utenfor. Ingen møbler, for dem finnes det ikke data om. |
| `/hus/?kart=flat#plan` | Fargen viser bruken: opphold, kjøkken, våtrom, soverom, arbeid, gang, bod, utleie og ute. Den leses av romnavnet. |
| `/hus/?kart=blaakopi#plan` | Hvite streker på blått, også knappene oppå kartet. |
| `/hus/?kart=akvarell#plan` | Myke farger etter hva rommet brukes til, ujevne malte kanter og blyantstrek. |
| `/hus/?kart=natt#plan` | Mørkt kart der rom med lys på gløder. Uten Homey gløder ingenting i det ekte huset. I eksempelhuset er lysene oppdiktet, og det står på siden. |

**Valgt: Arkitekt** (29.12.2026).

## Varmekart

«Varmekart» under «Flere» på Plan. Kartflaten blir mørk, og rommene fylles av celler som lyser etter hvor mye det er der. Resten av appen beholder fargene sine. Valgene huskes på enheten (`hus.varme`).

| Lenke | Hva den viser |
|---|---|
| `/hus/?varme=strom#plan` | Påstemplet effekt (watt) per punkt. |
| `/hus/?varme=naa#plan` | Det apparatene bruker nå, fra Homey. Finnes ikke i det ekte huset før Homey er koblet til. I eksempelhuset er tallene oppdiktet, og det står der. |
| `/hus/?varme=punkter#plan` | Hvor tett det er med uttak og lys. |
| `/hus/?varme=nett#plan` | Siste måling i hvert rom, i dBm. |
| `/hus/?varme=sol#plan` | Hvor lenge sola treffer et vindu i rommet i dag, om det er klart. Regnes av retningen på huset, vinduene og hindringene som er lagt inn. |
| `/hus/?varme=saker#plan` | Åpne saker, og frister som er nær eller gått ut. |
| `/hus/?varme=ruter#plan` | Ruter i stedet for sekskanter. `?varme=seks` bytter tilbake. |

**Valgt: med, med sekskanter fra start** (29.12.2026). Et lag uten data viser det vanlige kartet, én setning om hva som mangler, og en knapp for å legge det inn.

## Å legge inn punkter

Gjelder knappen «Sett ut punkter» på et rom.

| Lenke | Hva som er annerledes |
|---|---|
| `/hus/?punkt=rom#plan` | Ett rom fyller skjermen. Trykk på stedet, velg type, gå til neste rom. |
| `/hus/?punkt=kart#plan` | Samme trykk, men i selve kartet. Kursen du velger, følger med til de neste punktene. Velger du typen først, er hvert trykk et ferdig punkt, og kartet blir dobbelt så stort. |
| `/hus/?punkt=liste#plan` | Tell opp med pluss og minus, uten å plassere noe. Punktene settes på plass senere. |

**Valgt: Rett i kartet** (29.12.2026). De andre finnes fortsatt under Innstillinger.

## Tegne planen selv

| Lenke | Hva som er annerledes |
|---|---|
| `/hus/?tegne=av#plan` | Verktøyene for rom, dører, vinduer, mål, høyder og bilde er skjult. Knappen heter «Flytt ting», og der flyttes punkter og nettutstyr. Hva en vegg er laget av, velges under «Vegger» i rommet på kartet. |
| `/hus/?tegne=paa#plan` | Alle tegneverktøyene vises, og knappen heter «Rediger plan». |

**Valgt: av** (29.12.2026). Ingenting er slettet, og dataene er de samme. Koden spør `SV.tegner()`.

## Farger i appen

| Lenke | Hva som er annerledes |
|---|---|
| `/hus/?farge=blaa` | Kjølig grå og blå. |
| `/hus/?farge=skog` | Grønn og dempet. |
| `/hus/?farge=leire` | Varm bunn og teglrødt. |

**Valgt: Leire** (29.12.2026). Rødt og gult er flyttet litt i Leire, så «haster» og «obs» ikke forveksles med teglrødt på knapper.

## Annet som kan velges

- **Snudd kart:** på telefon snus et bredt hus av seg selv. Knappen med den runde pila i søkeraden snur det tilbake, og valget huskes.
- **Lag i kartet:** El, Rør, Nett og Saker ligger over kartet. Sol, Mål, møbler, Smart, Annet, varmekartet og tegnemåten ligger bak «Flere». Et lag som er slått på der, vises også på raden.
- **Eksempelmøbler på kartet:** `/hus/?mobler=1#plan`, eller «Møbler» under «Flere». De samme møblene som i 3D, sett rett ovenfra. De er ikke fra dataene. De er av fra start siden 29.12.2026, og knappen slår dem på.
- **Siden «Smart»:** https://tobiasjondahl.no/hus/#smart
- **Sikringsrunden:** https://tobiasjondahl.no/hus/#kurser/runde (test én kurs om gangen med telefonen)
- **Bilder fra runden:** https://tobiasjondahl.no/hus/#bilder
- **Strømmen i dag:** https://tobiasjondahl.no/hus/#smart
- **Årshjul:** https://tobiasjondahl.no/hus/#vedlikehold
- **Vann og avløp:** https://tobiasjondahl.no/hus/#vann (bereder, stoppekraner og sluk med alder og neste kontroll)

## Skjult

Disse ble valgt bort 29.12.2026: Prosjekter, God natt, Hvor er det?, Kveld, Husboka, QR-lapper, Kursfortegnelse, Et døgn i 3D og Skriv ut plan. De er borte fra menyer, knapper og søk, og gamle lenker går til Hjem. Ingenting er slettet.

**Slå på igjen:** stryk ordet i listen `AV` øverst i `hus/js/kjerne.js` (`prosjekt`, `natt`, `hvor`, `kveld`, `husboka`, `lapper`, `fortegnelse`, `dogn`, `utskrift`). For å se alt en gang: `/hus/?demo&vis=alt`. En lapp som alt henger på veggen, åpner fortsatt rommet sitt. Arket til håndverkeren er ikke skjult, for det hører til en sak eller et rom.
