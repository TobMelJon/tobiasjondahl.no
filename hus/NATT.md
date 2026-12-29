# Begynn her

Fem ting å fylle ut først, i denne rekkefølgen. Trykkene er talt på telefon i eksempelhuset, uten selve skrivingen.

1. **Hvor vannet stenges.** Hjem → «Stopp vannet» → «Skriv det ned» → feltet «Stoppe vannet» → lagre. 4 trykk.
2. **Hvor sikringsskapene er.** Hjem → «Slå av strømmen» → «Skriv hvor» på skapet → velg rom → lagre. 5 trykk per skap. Rekkefølgen spiller ingen rolle: står det tekst i feltet «Slå av strømmen» også, vises begge deler.
3. **Prosjekt for rommet som bygges om, mens veggene er åpne.** Mer → Prosjekter → «Nytt prosjekt» → skriv navn → velg rom → lagre. 6 trykk. Ta så ett bilde per vegg med «Bilde av vegg», og skriv målene med en gang. Dette kan ikke tas igjen når veggen er lukket.
4. **Punktene uten plass i kartet.** Mer → Rom → «Start med …», og gå rundt med telefonen. 3 trykk for å komme i gang, så ett per punkt og ett per nytt rom.
5. **Hvilken sikring som tar hva.** El → «Sikringsrunden». Slå av én sikring om gangen og merk det som dør. Dette tar lengst tid, og kan deles opp. Trykkene er ikke talt.

# Nattarbeidet

- Ferdig: runde 1–70. Siste: en oppdatering som henger, gis opp etter ett minutt og prøves igjen.
- I arbeid: ingenting.
- Neste: bare rettelser.

## Ustabile tester

- **«Ny utgave» (uten-nett), hang én gang.** Ikke gjenskapt: 56 runder av de tre testene om oppdatering og 18 av hele filen, fire samtidig. Funnet på veien: hang nedlastingen av én fil, ventet service workeren uten tidsgrense, og appen ble aldri klar for bruk uten nett. Det er rettet i `sw.js` og har egen test. Det kan være årsaken, men er ikke bevist.
- **«Hvor er det: en ting …» (kart), feilet én gang av seks.** Ikke gjenskapt på over 150 enkeltkjøringer. Utelukket: full prosessor, prosessor strupet 6 og 12 ganger, siden tegnet på nytt til tilfeldige tider, og tegning forsinket opptil 500 ms. Testen er ikke endret. Feiler den igjen, ta vare på hele feilmeldingen: linjen den stoppet på er det som mangler.
- **«Uten nett og ved feil på serveren» (prosjekt), feilet én gang under letingen.** Feil i testen: den så etter merket før siden var tegnet på nytt. Rettet.
