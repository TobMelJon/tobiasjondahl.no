// Pakker omrissene i en bokstaver-fil tettere, uten å miste noe. Kjøres én gang på filen fra bokstaver.py eller flere.py:
//   node pakk.mjs forside/bokstaver.js
// Hver verdi blir lagret som avstanden fra det man kan gjette ut fra punktet før og de andre vektene og breddene.
// De fleste avstandene er små og blir til ett tegn, og da klarer gzip resten. Pakkes ut i forside/skrift.js.
import { readFileSync, writeFileSync } from 'node:fs';
const fil = process.argv[2], s = readFileSync(fil, 'utf8'), gammel = /"tall":"([A-Za-z0-9+/=]+)"/.exec(s)[1], tegn = JSON.parse(s.slice(s.indexOf('{"'), s.lastIndexOf('}') + 1)).tegn;
const b = Buffer.from(gammel, 'base64'), T = Int16Array.from({ length: b.length / 2 }, (_, i) => b.readInt16LE(2 * i)), t1 = i => String.fromCharCode(i + 35 + (i >= 57)); // hopper over \
let ut = '';
for (const c in tegn) {
    const [o, , f] = tegn[c], n = 1 + 2 * f.length;
    for (let m = 0; m < 9; m++) for (let k = 0; k < n; k++) {
        const p = o + m * n + k, d = T[p] - gjett(T, p, n, m, k), v = d < 0 ? -2 * d - 1 : 2 * d;
        ut += v < 84 ? t1(v) : t1(84 + Math.floor((v - 84) / 8281)) + t1(Math.floor((v - 84) / 91) % 91) + t1((v - 84) % 91);
    }
}
function gjett(T, p, n, m, k) {
    const a = k > 2 ? 2 : 0, g = q => T[q] - (a ? T[q - a] : 0), i = Math.floor(m / 3), j = m % 3;
    return (a ? T[p - a] : 0) + (i ? g(p - 3 * n) : 0) + (j ? g(p - n) : 0) - (i && j ? g(p - 4 * n) : 0);
}
writeFileSync(fil, s.replace(`"tall":"${gammel}"`, () => `"pakket":${JSON.stringify(ut)}`));
