# Bibliotekene til den gamle nettsiden

Den gamle nettsiden hentet disse to bibliotekene fra andre nettsteder hver gang noen åpnet den.
Nå ligger de her, så ingen andre enn oss kan bytte dem ut. Filene er hentet uendret fra npm.

| Fil | Bibliotek | Versjon | Lisens | sha256 |
| --- | --- | --- | --- | --- |
| `p5.min.js` | [p5](https://www.npmjs.com/package/p5), `lib/p5.min.js` | 1.4.0 | LGPL-2.1, se `p5-LISENS.txt` | `10cd93ab7811ce2c8cca0666ae3e205bab8c7128f9b7acfe0ded3e78d4b27d63` |
| `panzoom.min.js` | [@panzoom/panzoom](https://www.npmjs.com/package/@panzoom/panzoom), `dist/panzoom.min.js` | 4.6.2 | MIT, se `panzoom-LISENS.txt` | `3ce354ef7b493efb62a4d4acaaf86fa2d6027eb629857a4e144041de1a112c1e` |

Kildekoden til begge ligger i npm-pakkene over. Skal en av dem byttes, hent fila fra npm på nytt og oppdater tabellen.
`forside/test/fremmede.test.mjs` passer på at ingen side på nettstedet henter skript eller stilark fra andre nettsteder.
