# Valg

Alt under bruker de samme dataene. Et valg huskes på enheten, og kan byttes med «Tegnemåte» i kartet eller under Innstillinger. Legg `?demo&` foran for å se det i eksempelhuset, for eksempel `/hus/?demo&kart=flat#plan`.

## Tegnemåte i kartet

| Lenke | Hva som er annerledes |
|---|---|
| `/hus/?kart=arkitekt#plan` | Mørke vegger, lyse og rolige gulv, dørslag. Symbolene og kursfargene er lettest å lese her. |
| `/hus/?kart=illustrert#plan` | Tregulv, fliser og skygge langs veggene, med grønt utenfor. Ingen møbler, for dem finnes det ikke data om. |
| `/hus/?kart=flat#plan` | Fargen viser bruken: opphold, kjøkken, våtrom, soverom, arbeid, gang, bod, utleie og ute. Den leses av romnavnet. |
| `/hus/?kart=blaakopi#plan` | Hvite streker på blått, også knappene oppå kartet. |
| `/hus/?kart=akvarell#plan` | Myke farger etter hva rommet brukes til, ujevne malte kanter og blyantstrek. |
| `/hus/?kart=natt#plan` | Mørkt kart der rom med lys på gløder. Uten Homey gløder ingenting i det ekte huset. I eksempelhuset er lysene oppdiktet, og det står på siden. |

**Jeg ville valgt Arkitekt** til daglig, fordi kursfargene ikke konkurrerer med gulvet. Illustrert er finest å vise fram.

## Å legge inn punkter

Gjelder knappen «Sett ut punkter» på et rom.

| Lenke | Hva som er annerledes |
|---|---|
| `/hus/?punkt=rom#plan` | Ett rom fyller skjermen. Trykk på stedet, velg type, gå til neste rom. |
| `/hus/?punkt=kart#plan` | Samme trykk, men i selve kartet. Kursen du velger, følger med til de neste punktene. Velger du typen først, er hvert trykk et ferdig punkt, og kartet blir dobbelt så stort. |
| `/hus/?punkt=liste#plan` | Tell opp med pluss og minus, uten å plassere noe. Punktene settes på plass senere. |

**Jeg ville valgt Rom for rom** når plasseringen skal bli riktig, og Rask liste når du bare vil få med alt.

## Farger i appen

| Lenke | Hva som er annerledes |
|---|---|
| `/hus/?farge=blaa` | Kjølig grå og blå. |
| `/hus/?farge=skog` | Grønn og dempet. |
| `/hus/?farge=leire` | Varm bunn og teglrødt. |

**Jeg ville valgt Blå**, fordi grønt og rødt allerede betyr «i orden» og «haster» i appen.

## Annet som kan velges

- **Snudd kart:** på telefon snus et bredt hus av seg selv. Knappen med den runde pila i søkeraden snur det tilbake, og valget huskes.
- **Lag i kartet:** El, Vann, Nett, Sol, Saker, Mål og Smart slås av og på over kartet.
- **Eksempelmøbler på kartet:** `/hus/?mobler=1#plan`, eller knappen «Møbler» over kartet. De samme møblene som i 3D, sett rett ovenfra. De er ikke fra dataene, og er av til du slår dem på.
- **Siden «Smart»:** https://tobiasjondahl.no/hus/#smart
- **Skriv ut plan:** https://tobiasjondahl.no/hus/#utskrift
- **Kveld:** https://tobiasjondahl.no/hus/#smart/kveld
- **Husboka:** https://tobiasjondahl.no/hus/#husboka
- **Lapper med QR-kode:** https://tobiasjondahl.no/hus/#lapper, små til stikk og sikringer: https://tobiasjondahl.no/hus/#lapper/smaa, kursfortegnelse til skapet: https://tobiasjondahl.no/hus/#lapper/skap
- **Sikringsrunden:** https://tobiasjondahl.no/hus/#kurser/runde (test én kurs om gangen med telefonen)
- **Bilder fra runden:** https://tobiasjondahl.no/hus/#bilder
- **Strømmen i dag:** https://tobiasjondahl.no/hus/#smart
- **Hvor er det:** søkefeltet i https://tobiasjondahl.no/hus/#plan
- **Årshjul:** https://tobiasjondahl.no/hus/#vedlikehold
- **Prosjekter:** https://tobiasjondahl.no/hus/#prosjekt (bilder før veggen lukkes, huskeliste til håndverkerne)
- **Vann og avløp:** https://tobiasjondahl.no/hus/#vann (bereder, stoppekraner og sluk med alder og neste kontroll)
