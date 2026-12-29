# Ønsker til dataene

Alt virker uten disse feltene.

- **`apningId` på en smart enhet.** En dør- eller vindusføler vet hvilket rom den står i, men ikke hvilken åpning. Med `apningId` kan 3D tegne akkurat den døra eller det vinduet åpent. Nå står det på rommet.
- **`romId` og `pos` på sikringsskapet.** Skapet er beskrevet med ord («Kjellergangen»). 3D finner rommet ut fra ordene og setter skapet midt på nærmeste vegg. Med rom og sted kan det stå der det faktisk er, og strømveien starter riktig.
- **`godNatt` på et rom** (tatt i bruk, valgfritt). `false`: rommet er ikke med i «God natt» i 3D, så knappen rører ikke lysene der. `true`: rommet er med. Mangler feltet, er alle rom med unntatt utleiedelen (`del` er «Utleiedel», eller navnet har «utleie»). Settes med «Velg rom» i «God natt». Røyk og vann vises uansett.
