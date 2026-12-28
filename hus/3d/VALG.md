# Varianter av 3D-huset

Alle er samme modell, bygget av de samme dataene. Lenkene virker i appen. Valget huskes på enheten når det gjøres i appen, ikke når det bare åpnes fra en lenke.

## Utseende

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
| `/hus/?ferd=gaa#3d` | Inne i øyehøyde. Trykk på gulvet eller et romnavn for å gå dit, dra for å se deg rundt. På PC virker også piltastene og WASD. |

De kan kombineres med utseendene, for eksempel `/hus/?ferd=gaa&utseende=kveld#3d`.

Mitt valg som standard er **snu**: man ser hele huset og kommer til alt. **Kart** er best på telefon når man leter etter et punkt, fordi ingenting står i veien. **Gå inne** er best for å kjenne seg igjen i et rom.

Har huset en innetrapp i dataene, står det «Opp til …» eller «Ned til …» ved den, og man går i trappa.

Når man går, brukes dørene i dataene. Mangler det en dør mellom to rom, flyttes man rett inn i rommet når man velger det i lista.
