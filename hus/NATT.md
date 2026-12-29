# Begynn her

Fem ting å fylle ut først, i denne rekkefølgen. Trykkene er talt på telefon i eksempelhuset, uten selve skrivingen.

1. **Hvor vannet stenges.** Hjem → «Stopp vannet» → «Skriv det ned» → feltet «Stoppe vannet» → lagre. 4 trykk.
2. **Hvor sikringsskapene er.** Hjem → «Slå av strømmen» → «Skriv hvor» på skapet → velg rom → lagre. 5 trykk per skap. Rekkefølgen spiller ingen rolle: står det tekst i feltet «Slå av strømmen» også, vises begge deler.
3. **Bilder av veggene i rommet som bygges om, mens de er åpne.** Plan → trykk på rommet → «Ta bilde». Skriv målene med en gang. Dette kan ikke tas igjen når veggen er lukket.
4. **Punktene uten plass i kartet.** Mer → Rom → «Start med …», og gå rundt med telefonen. 3 trykk for å komme i gang, så ett per punkt og ett per nytt rom.
5. **Hvilken sikring som tar hva.** El → «Sikringsrunden». Slå av én sikring om gangen og merk det som dør. Dette tar lengst tid, og kan deles opp. Trykkene er ikke talt.

# Nattarbeidet

- Ferdig: runde 1–70, og 29.12.2026: nye standarder (Leire, rett i kartet, møbler på) og det som ble valgt bort, er skjult (`SV.AV`).
- Ferdig 29.12.2026: varmekart på Plan (`js/varmekart.js`). Ikke lagt på Hjem: siden ville blitt tyngre, og i et hus uten data ville det stått tomt der.
- Ferdig 29.12.2026: kart over dekningen på Nett (`js/nettkart.js`).
- Ferdig 29.12.2026: kartet er lyst, med ett varmt/kaldt felt over hele etasjen og bølger ut fra wifi-punktene. Målinger regnes mot noden de var koblet til (`node` mot `merke`).
- Ferdig 29.12.2026: veggmaterialer, flere målesteder per rom og målerunde på telefon (`NETT.md`).
- Ferdig 29.12.2026: målerunden tester ping og nedlasting selv, og tar imot signal i prosent.
- Ferdig 29.12.2026: merkene i Kartlegg og prikken i målerunden kan dras, og kartet i Kartlegg kan flyttes og zoomes.
- Ferdig 29.12.2026: dører og vinduer i «Rediger plan» kan trykkes på, og lista og kartet lyser opp det samme.
- Ferdig 29.12.2026: flere ting på samme sted blir ett merke med antall, med liste, høyde, over og under (`js/samlet.js`). Stikket bak ovnen har feltet `bak`.
- Ferdig 29.12.2026: møbler flyttes, dreies og tas bort i «Rediger plan» (`rom.mobler`).
- Ferdig 29.12.2026: «Tegne planen selv» i Innstillinger, av fra start. Av skjuler tegneverktøyene, og «Rediger plan» heter «Flytt ting». Møblene er av på kartet fra start.
- Ferdig 29.12.2026: ledninger og rør som streker på planen, bryter viser lampen, og «Skal jeg bore her?» (`js/foring.js`).
- Ferdig 29.12.2026: fire lag på Plan og resten bak «Flere», 3D under Mer, og «Hva vi vet om huset» på Hjem.
- Neste: bare rettelser.

## Ustabile tester

- **«Ny utgave» (uten-nett), hang én gang.** Ikke gjenskapt: 56 runder av de tre testene om oppdatering og 18 av hele filen, fire samtidig. Funnet på veien: hang nedlastingen av én fil, ventet service workeren uten tidsgrense, og appen ble aldri klar for bruk uten nett. Det er rettet i `sw.js` og har egen test. Det kan være årsaken, men er ikke bevist.
- **«Hvor er det: en ting …» (kart), feilet én gang av seks.** Ikke gjenskapt på over 150 enkeltkjøringer. Utelukket: full prosessor, prosessor strupet 6 og 12 ganger, siden tegnet på nytt til tilfeldige tider, og tegning forsinket opptil 500 ms. Testen er ikke endret. Feiler den igjen, ta vare på hele feilmeldingen: linjen den stoppet på er det som mangler.
- **«Uten nett og ved feil på serveren» (prosjekt), feilet én gang under letingen.** Feil i testen: den så etter merket før siden var tegnet på nytt. Rettet.
