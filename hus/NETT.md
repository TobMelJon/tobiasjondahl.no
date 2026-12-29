# Slik regnes wifi-dekningen

Koden er `js/nettkart.js`. Tallene for vegger og dekker står bare i `js/vegg.js`.

1. Styrken fra en node er −40 dBm på 1 m, og faller med 24 · log10(avstanden i meter).
2. For hver vegg og hvert dekke på veien trekkes dempingen under fra. Går veien gjennom en dør eller en åpning, teller den i stedet for veggen.
3. Den beste noden gjelder på hvert sted.
4. Feltet rettes etter målingene. Der det er målt, viser kartet det som er målt.
5. Med minst seks målinger tilpasses dempingen av hvert materiale. Det som er lite målt, blir stående nær tallet i tabellen.

## Demping, 5 GHz

Alle tallene er omtrentlige. Det er lagt på litt for stendere, isolasjon og plater, som ikke er med i utregningen.

| Hva | Brukt (dB) | Utregnet for selve materialet |
| --- | --- | --- |
| Gips | 3 | 1,6 for to plater på 13 mm |
| Trepanel | 4 | 1,3 for to lag på 15 mm |
| Flis (våtrom) | 6 | Ikke funnet noen kilde. Satt mellom gips og mur. |
| Mur | 8 | 3,8 for 11 cm, 7,5 for 25 cm |
| Betong | 20 | 20 for 15 cm, 26 for 20 cm |
| Vegg, ikke valgt | 4 | Som før materialene kom |
| Dekke av tre | 10 | 2,6 for 7 cm tre. Resten er plater, lydisolasjon og skrått gjennomløp, anslått. |
| Dekke av betong | 25 | 26 for 20 cm |
| Dekke, ikke valgt | 13 | Som før materialene kom |
| Dør | 2 | Anslått. Vi vet ikke om den er åpen. |
| Åpning | 0 | |

Utregningen bruker materialverdiene i ITU-R P.2040, lest 29.12.2026 fra kildekoden til Sionna RT 2.2.1 (NVIDIA), som gjengir tabellen. Selve anbefalingen fikk vi ikke åpnet. Målinger av ekte murvegger spriker mye: [arxiv.org/abs/2412.08752](https://arxiv.org/pdf/2412.08752) melder 13 til 27 dB for betong.

## Testen i målerunden

`js/nettest.js` måler mot `nettest/ping.txt` og `nettest/last.bin` (4 MB tilfeldige tall) på samme nettsted.

- Ping: midterste av ni svar. Et tiende, det første, teller ikke. Det er tiden for en hel henting, så tallet er litt høyere enn vanlig ping. `pingTil: 'nettsiden'` skiller det fra ping til ruteren, som har egne grenser for bra og dårlig.
- Ned: fire strømmer, i fem sekunder eller til 80 MB. Den første biten regnes ikke med. 20 steder blir høyst rundt 1,6 GB.
- Adressene er faste, og `no-store` holder nettleserens mellomlager utenfor. En ny adresse hver gang kunne ha tvunget GitHub til å hente filen lenger borte, og da blir pingen for høy.
- Opp kan ikke måles, for GitHub Pages tar ikke imot noe.

## Prosent fra Windows

dBm = prosent / 2 − 100. Microsoft oppgir at 100 er −50 dBm, og at tallene imellom regnes jevnt ([WLAN_ASSOCIATION_ATTRIBUTES](https://learn.microsoft.com/en-us/windows/win32/api/wlanapi/ns-wlanapi-wlan_association_attributes)). At 0 er −100 dBm, fikk vi ikke bekreftet i søket. Vi fant heller ingen kilde på at nyere Windows viser Rssi i `netsh`, så appen sier «står det også Rssi der».

## Hvor man leser dBm

Sjekket 29.12.2026 med nettsøk. Sidene selv lot seg ikke åpne herfra, så ordlyden i appene er ikke bekreftet.

- Android: [WiFiman](https://play.google.com/store/apps/details?id=com.ubnt.usurvey) oppgir at den viser signalstyrke og BSSID.
- iPhone: AirPort Utility fra Apple har en Wi-Fi Scanner som slås på under Innstillinger. Den viser RSSI og BSSID ([Intuitibits](https://www.intuitibits.com/2017/11/02/import-results-airport-utility/)).
- Google Home: vi fant ingen side som sier at appen viser dBm. Derfor nevnes den ikke i appen.
