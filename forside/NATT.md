# Målt på hjemmesiden, natt til 29. desember 2026

Telefonstørrelse (390 × 844), 1,6 Mbit/s, 150 ms forsinkelse og en prosessor som er bremset fire ganger. Lokal HTTP/2-tjener med gzip. Ikke målt på ekte telefon.

| Side | Hentet før | Hentet etter | Største innhold synlig før | etter | Hopp i siden |
|---|---|---|---|---|---|
| Forsiden | 107 kB | 80 kB | 1,31 s | 1,17 s | 0 |
| Kontakt | 109 kB | 82 kB | 0,73 s | 0,73 s | 0 |
| 404 | 101 kB | 73 kB | 0,84 s | 0,85 s | 0 |

- Omrissene av bokstavene er pakket tettere uten tap: 56 til 27 kB på alle sidene, og 194 til 56 kB for de sjeldne tegnene i kontaktskjemaet. Alle 225 243 tallene er sammenlignet, og ingen er endret.
- Første bilde på forsiden er tegnet i nettleseren. Det finnes ingen bildefil å vente på.
- Vår egen kode bruker lite tid: under 50 ms per funksjon de første 3,5 sekundene, også med bremset prosessor. Resten er tegningen på skjermkortet, som ikke kan måles riktig her.
- Slektstre: prøvde å hente alle skriptene samtidig. Innloggingen ble klar 0,28 s før, men det første på skjermen kom 0,9 s senere. Derfor ikke tatt i bruk.
- Prøvd på nytt etter endringen på forsiden, Kontakt og 404: tastatur, 200 % zoom (640 × 400), redusert bevegelse og uten WebGL. Ingenting går utenfor siden, og alt kan leses.
- Ro: 38 sekunder uten aktivitet gir 0 tegninger på 2 sekunder på forsiden og Kontakt (444 og 623 mens siden lever). 404 går til ro først etter 45 sekunder. Det er lest i koden, ikke målt.
- Rettet: i menyen var ringen rundt lenken man står på med tastaturet nesten usynlig og klippet i kantene. Nå er det en tykk strek under.
