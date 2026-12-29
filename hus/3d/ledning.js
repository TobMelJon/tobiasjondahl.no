/* «Følg kursen»: en tenkt vei fra sikringsskapet til hvert punkt på kursen. Dataene sier ikke hvor kablene ligger, så veien er
   antatt: opp til taket, langs veggretningene og ned til punktet, om nærmeste punkt på samme kurs. Derfor er den alltid stiplet. */

/* skap: { x, z, y, i } eller null. punkter: [{ x, z, y, i }]. tak: høyden ledningen går i per etasje.
   Svaret er stykker [{ a: [x, y, z], b, d, i }], der d er avstanden fra skapet til a, og i er etasjen. */
export function kursvei(skap, punkter, tak) {
  const ut = [], legg = (a, b, d, i) => { const L = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]); if (L > 0.01) ut.push({ a, b, d, i, L }); return d + L; };
  for (const i of [...new Set(punkter.map(p => p.i))].sort((a, b) => a - b)) {
    const rest = punkter.filter(p => p.i === i), h = tak[i]; let d0 = 0, start = null;
    if (skap) {
      /* stigeren følger skapet opp eller ned gjennom etasjene */
      let y = skap.y; const steg = i >= skap.i ? 1 : -1; for (let k = skap.i; ; k += steg) { if (tak[k] != null) { d0 = legg([skap.x, y, skap.z], [skap.x, tak[k], skap.z], d0, k); y = tak[k]; } if (k === i) break; }
      start = { x: skap.x, z: skap.z, d: d0 };
    } else { const p = rest.shift(); start = { x: p.x, z: p.z, d: 0 }; if (rest.length) legg([p.x, h, p.z], [p.x, p.y, p.z], 0, i); }
    const nett = [start];
    while (rest.length) {
      let best = null; for (const n of nett) rest.forEach((p, k) => { const l = Math.abs(p.x - n.x) + Math.abs(p.z - n.z); if (!best || l < best.l) best = { l, n, k }; });
      const p = rest.splice(best.k, 1)[0], n = best.n, langs = Math.abs(p.x - n.x) >= Math.abs(p.z - n.z), hj = langs ? [p.x, h, n.z] : [n.x, h, p.z];
      let d = legg([n.x, h, n.z], hj, n.d, i); d = legg(hj, [p.x, h, p.z], d, i); legg([p.x, h, p.z], [p.x, p.y, p.z], d, i); nett.push({ x: p.x, z: p.z, d });
    }
  }
  /* to punkter kan dele en strekning. Den tegnes én gang. */
  const sett = new Set(); return ut.filter(s => { const n = [s.a, s.b].map(q => q.map(v => v.toFixed(2)).join()).sort().join('|'); if (sett.has(n)) return false; sett.add(n); return true; });
}
/* Deler stykkene i streker, de nærmest skapet først, så tråden kan vokse fram */
export function streker(stykker, strek = 0.2, hull = 0.13) {
  const ut = []; for (const s of stykker) for (let t = 0; t < s.L; t += strek + hull) { const u = t / s.L, v = Math.min(1, (t + strek) / s.L), p = k => s.a.map((q, j) => q + (s.b[j] - q) * k); ut.push({ a: p(u), b: p(v), d: s.d + t, i: s.i }); }
  return ut.sort((a, b) => a.d - b.d);
}
