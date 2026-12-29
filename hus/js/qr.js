// QR-kode (ISO/IEC 18004) laget her på enheten: byte-modus, feilretting M, versjon 1–10 (inntil 213 tegn). Gir en matrise med 0 og 1.
/* per versjon: feilrettingsord per blokk, og blokkene som [antall, dataord] */
const V = [null, [10, [1, 16]], [16, [1, 28]], [26, [1, 44]], [18, [2, 32]], [24, [2, 43]], [16, [4, 27]], [18, [4, 31]], [22, [2, 38], [2, 39]], [22, [3, 36], [2, 37]], [26, [4, 43], [1, 44]]];
const JUSTER = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const EXP = new Uint8Array(512), LOG = new Uint8Array(256); { let x = 1; for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; } for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]; }
const gange = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
function rest(data, n) {
  let g = [1]; for (let i = 0; i < n; i++) { const ny = new Array(g.length + 1).fill(0); g.forEach((c, j) => { ny[j] ^= c; ny[j + 1] ^= gange(c, EXP[i]); }); g = ny; }
  const r = [...data, ...new Array(n).fill(0)]; for (let i = 0; i < data.length; i++) { const k = r[i]; if (k) g.forEach((c, j) => { r[i + j] ^= gange(c, k); }); } return r.slice(data.length);
}
const bch = (v, poly, n) => { let r = v << n; const l = 32 - Math.clz32(poly); while (32 - Math.clz32(r) >= l) r ^= poly << (32 - Math.clz32(r) - l); return (v << n) | r; };
const MASKER = [(r, k) => (r + k) % 2 === 0, (r) => r % 2 === 0, (r, k) => k % 3 === 0, (r, k) => (r + k) % 3 === 0, (r, k) => (Math.floor(r / 2) + Math.floor(k / 3)) % 2 === 0, (r, k) => (r * k) % 2 + (r * k) % 3 === 0, (r, k) => ((r * k) % 2 + (r * k) % 3) % 2 === 0, (r, k) => ((r + k) % 2 + (r * k) % 3) % 2 === 0];
function straff(m) {
  const n = m.length; let p = 0, sum = 0; const linje = (f) => { let l = 1; for (let i = 1; i <= n; i++) { if (i < n && f(i) === f(i - 1)) l++; else { if (l >= 5) p += l - 2; l = 1; } } for (let i = 0; i + 7 <= n; i++) if ([1, 0, 1, 1, 1, 0, 1].every((b, j) => f(i + j) === b)) { const tom = (a, b) => { for (let j = a; j < b; j++) if (j >= 0 && j < n && f(j)) return false; return true; }; if (tom(i - 4, i) || tom(i + 7, i + 11)) p += 40; } };
  for (let i = 0; i < n; i++) { linje((j) => m[i][j]); linje((j) => m[j][i]); for (let j = 0; j < n; j++) { sum += m[i][j]; if (i && j && m[i][j] === m[i - 1][j] && m[i][j] === m[i][j - 1] && m[i][j] === m[i - 1][j - 1]) p += 3; } }
  return p + Math.floor(Math.abs(sum / (n * n) * 100 - 50) / 5) * 10;
}
export function qr(tekst) {
  const b = [...new TextEncoder().encode(tekst)], v = V.findIndex((x, i) => i && x.slice(1).reduce((a, [n, d]) => a + n * d, 0) * 8 >= 4 + (i > 9 ? 16 : 8) + b.length * 8); if (v < 1) throw new Error('For lang tekst til QR-kode');
  const [ec, ...bl] = V[v], plass = bl.reduce((a, [n, d]) => a + n * d, 0), bits = [], legg = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push((x >> i) & 1); };
  legg(4, 4); legg(b.length, v > 9 ? 16 : 8); b.forEach((x) => legg(x, 8)); for (let i = 0; i < 4 && bits.length < plass * 8; i++) bits.push(0); while (bits.length % 8) bits.push(0);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2)); for (let i = 0; data.length < plass; i++) data.push(i % 2 ? 0x11 : 0xec);
  /* blokkene flettes i hverandre, først data og så feilretting */
  const blokker = []; let k = 0; for (const [n, d] of bl) for (let i = 0; i < n; i++) { blokker.push(data.slice(k, k + d)); k += d; } const rette = blokker.map((x) => rest(x, ec)), ord = [];
  for (let i = 0; i < Math.max(...blokker.map((x) => x.length)); i++) for (const x of blokker) if (i < x.length) ord.push(x[i]); for (let i = 0; i < ec; i++) for (const x of rette) ord.push(x[i]);
  const n = 17 + 4 * v, m = Array.from({ length: n }, () => new Array(n).fill(0)), fast = Array.from({ length: n }, () => new Array(n).fill(false)), sett = (r, c, x) => { if (r >= 0 && c >= 0 && r < n && c < n) { m[r][c] = x ? 1 : 0; fast[r][c] = true; } };
  for (let i = 0; i < n; i++) { sett(6, i, i % 2 === 0); sett(i, 6, i % 2 === 0); }
  for (const [r0, c0] of [[3, 3], [3, n - 4], [n - 4, 3]]) for (let r = -4; r <= 4; r++) for (let c = -4; c <= 4; c++) { const d = Math.max(Math.abs(r), Math.abs(c)); sett(r0 + r, c0 + c, d !== 2 && d !== 4); }
  const j = JUSTER[v]; for (const r0 of j) for (const c0 of j) if (!((r0 === 6 && c0 === 6) || (r0 === 6 && c0 === j.at(-1)) || (c0 === 6 && r0 === j.at(-1)))) for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) sett(r0 + r, c0 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
  const format = (mk) => { const f = bch(mk, 0x537, 10) ^ 0x5412, bit = (i) => (f >> i) & 1; for (let i = 0; i <= 5; i++) sett(i, 8, bit(i)); sett(7, 8, bit(6)); sett(8, 8, bit(7)); sett(8, 7, bit(8)); for (let i = 9; i < 15; i++) sett(8, 14 - i, bit(i)); for (let i = 0; i < 8; i++) sett(8, n - 1 - i, bit(i)); for (let i = 8; i < 15; i++) sett(n - 15 + i, 8, bit(i)); sett(n - 8, 8, 1); };
  format(0); if (v >= 7) { const f = bch(v, 0x1f25, 12); for (let i = 0; i < 18; i++) { const x = (f >> i) & 1, a = Math.floor(i / 3), c = n - 11 + i % 3; sett(a, c, x); sett(c, a, x); } }
  let i = 0; for (let c = n - 1; c > 0; c -= 2) { if (c === 6) c--; for (let t = 0; t < n; t++) for (const d of [0, 1]) { const opp = ((c + 1) & 2) === 0, r = opp ? n - 1 - t : t; if (!fast[r][c - d]) { m[r][c - d] = i < ord.length * 8 ? (ord[i >> 3] >> (7 - (i & 7))) & 1 : 0; i++; } } }
  let best = null; for (let mk = 0; mk < 8; mk++) { const vend = () => { for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!fast[r][c] && MASKER[mk](r, c)) m[r][c] ^= 1; }; vend(); format(mk); const p = straff(m); if (!best || p < best.p) best = { p, m: m.map((r) => [...r]) }; vend(); }
  return best.m;
}
