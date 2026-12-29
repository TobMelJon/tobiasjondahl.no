# Varianter av 3D-huset

Alle er samme modell, bygget av de samme dataene. Lenkene virker i appen. Valget huskes på enheten når det gjøres i appen, ikke når det bare åpnes fra en lenke.

## Utseende

Utseende, årstid og eksempelmøbler velges i panelet «Utseende …» i verktøylinja. På telefon heter det «Valg», og der ligger også lagene, Smart og «Høyder og tak». Raden nederst har bare bevegelse, kurs, «Solkart» og «Valg».

«God natt», «Et døgn» og bildene bak veggen er skjult når `SV.AV` (hus/js/kjerne.js) inneholder `natt`, `dogn` og `prosjekt`. Lenkene åpner da vanlig 3D. `?vis=alt` viser alt igjen. Koden er beholdt.

![De fem utseendene på eksempelhuset](bilder/valg-utseende.webp)

Øverst: naturtro, hvit modell, strektegning. Nederst: blåkopi, kveld.

| Lenke | Hva som er annerledes |
|---|---|
| `/hus/?utseende=naturtro#3d` | Fargene og materialene fra dataene, dagslys, gress. |
| `/hus/?utseende=papp#3d` | Hvit arkitektmodell uten farger. Formen, rommene og skyggene er det eneste som synes. |
| `/hus/?utseende=strek#3d` | Mørke streker på hvitt papir, med svak kledning og takstein. |
| `/hus/?utseende=blakopi#3d` | Lyse streker på blått, som en gammel byggetegning. |
| `/hus/?utseende=kveld#3d` | Blå kveld. Det lyser varmt i vinduene og på gulvet i rommene. |

Mitt valg som standard er **naturtro**: det er det eneste der man kjenner igjen huset, og der gulvene skiller rommene. **Kveld** er den fineste å vise fram. **Strektegning** er best sammen med punktene, fordi kursfargene er de eneste fargene i bildet.

Kveld bruker lyspunktene som er lagt inn. Rom uten lyspunkt lyser også, litt svakere og litt ulikt fra rom til rom, så huset aldri står mørkt bare fordi data mangler.

## Måter å bevege seg på

![De tre måtene å bevege seg på](bilder/valg-bevegelse.webp)

Fra venstre: snu, kart, gå inne.

| Lenke | Hva som er annerledes |
|---|---|
| `/hus/?ferd=snu#3d` | Dra for å snu huset, knip for å zoome. |
| `/hus/?ferd=kart#3d` | Rett ned på én etasje, flatt som en plantegning. Dra flytter kartet. Skyveren vipper det til 3D. |
| `/hus/?ferd=gaa#3d` | Inne i øyehøyde. Trykk på gulvet eller et romnavn for å gå dit, dra for å se deg rundt. På PC virker også piltastene og WASD. Stikk, brytere og taklys med sted vises på veggen i riktig størrelse, med navn, kurs og høyde når den er lagt inn. |

De kan kombineres med utseendene, for eksempel `/hus/?ferd=gaa&utseende=kveld#3d`.

Mitt valg som standard er **snu**: man ser hele huset og kommer til alt. **Kart** er best på telefon når man leter etter et punkt, fordi ingenting står i veien. **Gå inne** er best for å kjenne seg igjen i et rom.

Har huset en innetrapp i dataene, står det «Opp til …» eller «Ned til …» ved den, og man går i trappa.

Når man går, brukes dørene i dataene. Mangler det en dør mellom to rom, flyttes man rett inn i rommet når man velger det i lista.

## Smart

Valget «Smart» legger smarthuset oppå modellen. Så lenge ingen Homey er koblet til, står det «Eksempel» ved tallene.

| Lenke | Hva den viser |
|---|---|
| `/hus/?smart=lys#3d` | Kveld. Bare rom med lys på lyser. Trykk på en lampe for å tenne eller slukke, eller på «Lys» når du går inne. |
| `/hus/?smart=varme#3d` | Rommene farges etter temperatur, med graden under navnet. |
| `/hus/?smart=strom#3d` | Rommet som bruker mest strøm nå, er tydeligst. |
| `/hus/?smart=apent#3d` | Rom med åpen dør eller åpent vindu, bevegelse, vann eller røyk. |
| `/hus/?smart=dogn#3d` | Et døgn i huset. Dra i tiden eller spill av: sola går som i dag, og lysene følger en vanlig hverdag. Alltid et eksempel, og rører aldri de ekte lysene. |

Er en Homey koblet til, styrer trykkene i «Lys» de ekte lysene. I utseendet «Kveld» uten Smart endres bare bildet.

### God natt

`/hus/?smart=natt#3d`. Runden før du legger deg: lys som er på inne, åpne vinduer og dører, og dører som ikke er låst. Rommene som er klare, er grønne. «Slukk lysene» slår av lysene inne. Utelyset får stå, og låsen må du ta selv. Uten Homey er det et eksempel, og det står der.

## Eksempelmøbler

`/hus/?mobler=1#3d` eller knappen «Eksempelmøbler». Hvert rom får vanlige møbler etter navnet, lagt der det er plass og klar av dører og trapp. De er ikke fra dataene og er av som standard.

## Årstider

`/hus/?aarstid=vaar#3d`, `sommer`, `host`, `vinter`, eller `naa` som følger datoen. Bakken får blomster, løv eller snø, og taket får snø om vinteren. Gjelder Naturtro og Kveld. «Vanlig» er standard.

## Startbildet

Huset ses nå fra bakken, i øyehøyde og litt på skrå. Dra nedover for å se det ovenfra. «Nullstill visning» går tilbake til bakken.

## Smart med hele huset framme

- [Varme](https://tobiasjondahl.no/hus/?smart=varme#3d), [Strøm](https://tobiasjondahl.no/hus/?smart=strom#3d) og [Åpent](https://tobiasjondahl.no/hus/?smart=apent#3d): huset deles opp, så alle etasjene viser farge med en gang. Slår du av «Del opp», løftes bare taket. På PC står etasjene på rad når det gir større rom, og alle rom over 4 m² har navn.
- [Lys](https://tobiasjondahl.no/hus/?smart=lys#3d): alltid kveld, også når «Sol» står på. Taket er på.
- «Av» setter huset tilbake slik det var.

## Snitt

[Snitt gjennom huset](https://tobiasjondahl.no/hus/?ferd=snitt#3d): huset er skåret opp som et dukkehus, så alle etasjene synes samtidig med navn på rommene. Dra skyveren for å flytte snittet innover, fra gavlen eller fra langsiden. Virker sammen med Varme, Lys, Et døgn, alle utseendene og [eksempelmøbler](https://tobiasjondahl.no/hus/?ferd=snitt&mobler=1#3d).

## Følg kursen

[Kurs 3 tent](https://tobiasjondahl.no/hus/?kurs=3#3d), [i snittet](https://tobiasjondahl.no/hus/?kurs=3&ferd=snitt#3d): velg en kurs, så vokser en lysende tråd fra sikringsskapet til hvert punkt. Tråden er stiplet fordi veien er antatt: opp til taket, langs veggene og ned til punktet. Det står i visningen. Veggene og taket blir gjennomsiktige med streker, så tråden og punktene synes gjennom hele huset, og hvert punkt har navn. Tallet i adressen er kursnummeret. Ligger alle punktene i én etasje, åpnes den. Er bare rommet kjent, står punktet i rommet som en hul prikk, og med «Sett dem på plass» trykker du i rommet der hvert punkt er, ett om gangen. Det kan angres. Vet vi ikke hvilket rom skapet står i, sier visningen det, med en knapp til skapene.

## Varmekart på gulvene

[Strøm](https://tobiasjondahl.no/hus/?varmekart=strom#3d), [Punkter](https://tobiasjondahl.no/hus/?varmekart=punkter#3d), [i kartet](https://tobiasjondahl.no/hus/?varmekart=punkter&ferd=kart#3d), [i snittet](https://tobiasjondahl.no/hus/?varmekart=strom&ferd=snitt#3d): samme celler, lag og farger som varmekartet på Plan, lagt på gulvene i 3D. Velges i «Varmekart», på telefon under «Valg». Mangler laget data, blir gulvene som før, og en linje sier hva som må legges inn. Velges Smart eller en kurs, slås varmekartet av.

## Solkart

[Solkart i juni](https://tobiasjondahl.no/hus/?solkart=juni#3d), [i mars](https://tobiasjondahl.no/hus/?solkart=mars#3d): tomta og terrassen farges etter hvor mange timer sol de får den dagen, med timene skrevet på terrassen. Trykk «Solkart», så vises dagen i dag. Velg Mars, Juni eller Des. for resten av året. Regnet av solbanen, retningen på huset, hindringene i dataene og skyggen fra huset selv. Trær og naboer er ikke med, og det står.

## Rundtur

[Vis meg huset](https://tobiasjondahl.no/hus/?tur=1#3d): fra bakken, rundt hjørnet, taket av, ned gjennom etasjene, inn i stua og kjøkkenet og ut igjen til kveldslys, på omtrent et halvt minutt. Den er finest med Eksempelmøbler på: [med møbler](https://tobiasjondahl.no/hus/?tur=1&mobler=1#3d). Knappen står også i startbildet. Trykk i huset for å stoppe der du er. Er bevegelse slått av på enheten, blir det stillbilder du blar i. Den virker også i Kveld og med Eksempelmøbler på.

## Lagre bilde

Knappen «Lagre bilde» ligger nederst i «Utseende …». Den lagrer visningen som PNG, omtrent 4000 punkter på den lengste siden på PC, med navn og uten knapper. På telefon åpnes delearket. Er noe et eksempel eller antatt, står det nederst i bildet.

## Bak veggen

Har et rom bilder med fase «åpen», vises et lite kamera på veggen, gulvet eller taket de hører til. Åpne etasjen, eller gå inn i rommet, og trykk på det. Ett bilde åpnes med målene, flere vises samlet. Uten slike bilder er alt som før.
