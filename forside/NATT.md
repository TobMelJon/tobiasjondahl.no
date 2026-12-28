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
- Prøvd med tastatur, 200 % zoom, redusert bevegelse, uten JavaScript, uten WebGL og med tvungne farger. Forsiden står stille etter 30 sekunder uten aktivitet.
