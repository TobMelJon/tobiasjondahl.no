/* Etasjen som arkitekttegning: vegger med tykkelse, gulv, dører, vinduer og mål. Leser S og gir SVG, og endrer ingenting.
   Bare det dataene sier, tegnes. Er slagretningen på en dør ikke satt, er buen stiplet. Arealer uten rom er skravert. */
(() => {
'use strict';
const SV = window.SV, { S, s, h, liste, nb2, stor } = SV;
const { cm, hjorner, vegger, inni, areal, paaVegg, naboer, innvendig } = SV.geo;
const M = 40;            /* tegneenheter per meter */
let lopenr = 0;
const tall = v => typeof v === 'number' && Number.isFinite(v);
const vei = (l, lukk = true) => 'M' + l.map(([x, y]) => `${+(x * M).toFixed(2)} ${+(y * M).toFixed(2)}`).join('L') + (lukk ? 'Z' : '');
const bygg = () => S.meta.bygg || {};
const ytter = () => bygg().yttervegg || 0.2, inner = () => bygg().innervegg || 0.1;
const omrissFor = e => { const o = (bygg().omriss || {})[e]; return Array.isArray(o) && o.length > 2 && o.every(p => Array.isArray(p) && tall(p[0]) && tall(p[1])) ? o : null; };

/* Gulvet følger navnet på rommet, på samme måte som i 3D: fliser i våtrom, bord i oppholdsrom */
const gulv = r => (r.etasje === 'Ute' ? 'dekke' : /bad|dusj|vask|toalett|\bwc\b|\bdo\b/i.test(r.navn || '') ? 'flis' : /bod|teknisk|garasje|gang|entr|vindfang|trapp|loft|kjeller(?!stue)/i.test(r.navn || '') ? 'rolig' : 'bord');
/* Hva rommet brukes til, lest av navnet. Fargekartet bruker det. */
const bruk = r => { const n = r.navn || ''; return r.etasje === 'Ute' ? 'ute' : /bad|dusj|vask|toalett|\bwc\b|\bdo\b/i.test(n) ? 'vat' : /kjøkken/i.test(n) ? 'kjokken' : /sove|soverom|gjest|barnerom/i.test(n) ? 'sov' : /kontor|arbeid|hobby|verksted/i.test(n) ? 'arbeid' : /gang|entr|vindfang|trapp|hall/i.test(n) ? 'gang' : /bod|teknisk|garasje|loft(?!stue)|kjeller(?!stue)|walk|garderobe/i.test(n) ? 'bod' : r.del === 'Utleiedel' ? 'utleie' : 'opphold'; };
const monstre = () => s('defs', null,
  s('pattern', { id: 'm-flis', width: 12, height: 12, patternUnits: 'userSpaceOnUse' }, s('path', { d: 'M0 0H12M0 0V12', class: 'm-strek' })),
  s('pattern', { id: 'm-bord', width: 72, height: 14, patternUnits: 'userSpaceOnUse' }, s('path', { d: 'M18 0H72V7H18ZM0 7H54V14H0Z', class: 'm-fyll' }), s('path', { d: 'M0 0H72M0 7H72M18 0V7M54 7V14', class: 'm-strek' })),
  s('pattern', { id: 'm-dekke', width: 6, height: 6, patternUnits: 'userSpaceOnUse' }, s('path', { d: 'M0 0V6', class: 'm-strek' })),
  s('pattern', { id: 'm-ukjent', width: 9, height: 9, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, s('path', { d: 'M0 0V9', class: 'm-skravur' })),
  /* akvarell: flekker der vannet har samlet seg. natt: lyset fra taklampa. */
  s('radialGradient', { id: 'm-dam' }, s('stop', { offset: '0', 'stop-color': 'var(--k-dam)', 'stop-opacity': 0.34 }), s('stop', { offset: '.8', 'stop-color': 'var(--k-dam)', 'stop-opacity': 0.1 }), s('stop', { offset: '1', 'stop-color': 'var(--k-dam)', 'stop-opacity': 0 })),
  s('pattern', { id: 'm-akv', width: 230, height: 190, patternUnits: 'userSpaceOnUse' }, [[62, 48, 60, 44], [170, 40, 52, 36], [118, 118, 70, 46], [48, 146, 44, 34], [186, 142, 40, 42]].map(([cx, cy, rx, ry]) => s('ellipse', { cx, cy, rx, ry, fill: 'url(#m-dam)' }))),
  s('radialGradient', { id: 'm-glod', r: '.72' }, s('stop', { offset: '0', 'stop-color': '#e0a14c', 'stop-opacity': 0.8 }), s('stop', { offset: '.45', 'stop-color': '#c47a2c', 'stop-opacity': 0.62 }), s('stop', { offset: '1', 'stop-color': '#a85a1c', 'stop-opacity': 0.34 })));

/* Akvarell: to strøk maling med hver sin ujevne kant, og en blyantstrek rundt. Ujevnheten følger stedet, så den ikke danser når kartet tegnes på nytt. */
const tilfeldig = (x, y, n) => { const v = Math.sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453; return v - Math.floor(v); };
function haand(q, n, inn, sving) {
  const p = [], hj = hjorner(q), snu = Math.sign(hj.reduce((s0, [x, y], i) => { const [x2, y2] = hj[(i + 1) % hj.length]; return s0 + x * y2 - x2 * y; }, 0)) || 1;
  hj.forEach(([x1, y1], j) => {
    const [x2, y2] = hj[(j + 1) % hj.length], l = Math.hypot(x2 - x1, y2 - y1) || 0.01, nx = -(y2 - y1) / l * snu, ny = (x2 - x1) / l * snu, m = Math.max(3, Math.round(l / 0.45));
    for (let i = 0; i < m; i++) { const u = (i + 0.2 + tilfeldig(x1, y1, n + i) * 0.6) / m, k = inn + tilfeldig(x1 + i, y1, n + 9) * sving; p.push([x1 + (x2 - x1) * u + nx * k, y1 + (y2 - y1) * u + ny * k]); }
  });
  const f = ([x, y]) => `${(x * M).toFixed(1)} ${(y * M).toFixed(1)}`, midt = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  return 'M' + f(midt(p.at(-1), p[0])) + p.map((a, i) => `Q${f(a)} ${f(midt(a, p[(i + 1) % p.length]))}`).join('') + 'Z';
}
const akvarell = q => [s('path', { d: haand(q, 1, 0, 0.07), class: 'p-akv b-' + bruk(q.r) }), s('path', { d: haand(q, 5, 0.1, 0.22), class: 'p-akv to b-' + bruk(q.r) }), s('path', { d: vei(hjorner(q)), class: 'p-akvflekk', fill: 'url(#m-akv)' }), s('path', { d: haand(q, 3, 0, 0.035), class: 'p-blyant' })];

/* Veggene som ligger under gulvene. os: rommene som er plassert */
function murer(etasje, os) {
  if (!os.length || etasje === 'Ute') return [];
  const om = omrissFor(etasje), inn = innvendig(etasje), alle = os.map(q => vei(hjorner(q))).join(''), g = [];
  if (om && inn) {
    const id = 'klipp-' + (++lopenr);
    g.push(s('clipPath', { id }, s('path', { d: vei(om) })), s('path', { d: vei(om), class: 'p-ukjent' }), s('path', { d: vei(om), class: 'p-ukjent skr' }),
      s('g', { 'clip-path': `url(#${id})` }, s('path', { d: alle, class: 'p-mur', 'stroke-width': 2 * Math.max(inner(), 0.05) * M }), s('path', { d: vei(om), class: 'p-mur', 'stroke-width': 2 * ytter() * M })));
  } else g.push(s('path', { d: alle, class: 'p-mur', 'stroke-width': 2 * ytter() * M }));
  /* mellom to rom fylles veggen helt, uansett hvor tykk den er */
  const rom = os.map(q => ({ etasje, plan: q })); let d = '';
  for (const n of naboer(rom)) {
    const v = vegger(rom[n.i].plan)[n.vi], w = vegger(rom[n.j].plan)[n.wi], a = (w.mx - v.mx) * v.nx + (w.my - v.my) * v.ny; if (a < 0.03) continue;
    const f = felles(v, w, 0), p = (t, k) => [-v.ny * t + v.nx * k, v.nx * t + v.ny * k], k = v.x1 * v.nx + v.y1 * v.ny;
    d += vei([p(f[0], k), p(f[1], k), p(f[1], k + a), p(f[0], k + a)]);
  }
  if (d) g.push(s('path', { d, class: 'p-murfyll' }));
  return g;
}
const felles = (v, w) => { const t = q => [[q.x1, q.y1], [q.x2, q.y2]].map(([x, y]) => x * -v.ny + y * v.nx).sort((a, b) => a - b), a = t(v), b = t(w); return [Math.max(a[0], b[0]), Math.min(a[1], b[1])]; };
/* Der to rom er tegnet kant i kant, legges innerveggen midt på kanten, oppå gulvene */
function delevegger(etasje, os) {
  if (etasje === 'Ute') return [];
  const rom = os.map(q => ({ etasje, plan: q })); let d = '';
  for (const n of naboer(rom)) {
    const v = vegger(rom[n.i].plan)[n.vi], w = vegger(rom[n.j].plan)[n.wi], a = (w.mx - v.mx) * v.nx + (w.my - v.my) * v.ny; if (a >= 0.03) continue;
    const f = felles(v, w), k = v.x1 * v.nx + v.y1 * v.ny + a / 2; d += vei([[-v.ny * f[0] + v.nx * k, v.nx * f[0] + v.ny * k], [-v.ny * f[1] + v.nx * k, v.nx * f[1] + v.ny * k]], false);
  }
  return d ? [s('path', { d, class: 'p-innervegg', 'stroke-width': inner() * M })] : [];
}

/* ---------- dører og vinduer ---------- */
/* Åpningen med faste retninger: u langs veggen (mot høyre eller nedover) og n på tvers. lo og hi er veggens to sider langs n. */
function bandet(a, os) {
  const snu = Math.abs(a.x2 - a.x1) > 1e-6 ? a.x2 < a.x1 : a.y2 < a.y1, [x1, y1, x2, y2] = snu ? [a.x2, a.y2, a.x1, a.y1] : [a.x1, a.y1, a.x2, a.y2];
  const l = Math.hypot(x2 - x1, y2 - y1) || 0.01, ux = (x2 - x1) / l, uy = (y2 - y1) / l, nx = -uy, ny = ux; let minus = null, pluss = null;
  for (const q of os) for (const v of vegger(q)) if (paaVegg(a, v)) { const c = (v.mx - x1) * nx + (v.my - y1) * ny; if (v.nx * nx + v.ny * ny > 0) { if (!minus) minus = { q, c }; } else if (!pluss) pluss = { q, c }; }
  let lo, hi;
  if (minus && pluss) { lo = Math.min(minus.c, pluss.c); hi = Math.max(minus.c, pluss.c); if (hi - lo < 0.03) { const m = (lo + hi) / 2; lo = m - inner() / 2; hi = m + inner() / 2; } }
  else if (minus || pluss) {
    const ut = minus ? 1 : -1, c = (minus || pluss).c, om = omrissFor(a.etasje), k = c + ut * (ytter() + 0.15), t = om && inni({ hjorner: om }, x1 + ux * l / 2 + nx * k, y1 + uy * l / 2 + ny * k) ? inner() : ytter();
    lo = Math.min(c, c + ut * t); hi = Math.max(c, c + ut * t);
  } else { lo = -inner() / 2; hi = inner() / 2; }
  return { x1, y1, l, lo, hi, minus: minus && minus.q, pluss: pluss && pluss.q, p: (t, k) => [x1 + ux * t + nx * k, y1 + uy * t + ny * k] };
}
const erGang = q => /gang|entr|vindfang|trapp|hall/i.test(q.r ? q.r.navn : '');
/* Hvilken vei døra slår. Er det ikke satt, vises det vanligste: inn i rommet, med hengslene mot nærmeste hjørne. */
function slag(a, b) {
  const sett = ['v', 'h'].includes(a.hengsel) && ['minus', 'pluss'].includes(a.slar); if (sett) return { hengsel: a.hengsel, slar: a.slar, sett };
  const side = !b.pluss ? 'minus' : !b.minus ? 'pluss' : erGang(b.minus) !== erGang(b.pluss) ? (erGang(b.minus) ? 'pluss' : 'minus') : areal(b.minus) >= areal(b.pluss) ? 'minus' : 'pluss';
  const q = b[side]; let hengsel = 'v';
  if (q) { const m = side === 'pluss' ? b.hi + 0.1 : b.lo - 0.1, fri = r => { let t = 0; while (t < 4 && inni(q, ...b.p(r < 0 ? -t : b.l + t, m))) t += 0.1; return t; }; hengsel = fri(1) < fri(-1) ? 'h' : 'v'; }
  return { hengsel, slar: side, sett: false };
}
const kode = a => (a.type === 'dør' ? 'dor' : a.type === 'vindu' ? 'vindu' : 'hull');
function apning(a, os, treff) {
  const b = bandet(a, os), { p, l, lo, hi } = b, k = [s('title', null, stor(a.type || 'åpning') + (a.notat ? ': ' + a.notat : ''))], e = 0.012;
  k.push(s('path', { d: vei([p(0, lo - e), p(l, lo - e), p(l, hi + e), p(0, hi + e)]), class: 'p-hull' }));
  if (a.type === 'vindu') k.push(s('path', { d: vei([p(0, lo), p(l, lo)], false) + vei([p(0, hi), p(l, hi)], false), class: 'p-karm' }), s('path', { d: vei([p(0, (lo + hi) / 2), p(l, (lo + hi) / 2)], false), class: 'p-glass' }));
  else if (a.type === 'dør') {
    const sl = slag(a, b), kant = sl.slar === 'pluss' ? hi : lo, ut = sl.slar === 'pluss' ? 1 : -1, blad = l >= 1.4 ? 2 : 1, br = l / blad; let d = '', bue = '';
    for (let i = 0; i < blad; i++) {
      const v = blad === 2 ? i === 0 : sl.hengsel === 'v', t0 = v ? 0 : l, t1 = v ? br : l - br, H = p(t0, kant), T = p(t0, kant + ut * br), E = p(t1, kant), sweep = (T[0] - H[0]) * (E[1] - H[1]) - (T[1] - H[1]) * (E[0] - H[0]) > 0 ? 1 : 0;
      d += vei([H, T], false); bue += `${vei([T], false)}A${br * M} ${br * M} 0 0 ${sweep} ${+(E[0] * M).toFixed(2)} ${+(E[1] * M).toFixed(2)}`;
    }
    k.push(s('path', { d: bue, class: 'p-slag' + (sl.sett ? '' : ' antatt') }), s('path', { d, class: 'p-blad' }));
  } else k.push(s('path', { d: vei([p(0, lo), p(l, lo)], false) + vei([p(0, hi), p(l, hi)], false), class: 'p-fri' }));
  if (treff) { const m = (lo + hi) / 2; k.push(s('path', { d: vei([p(0, m), p(l, m)], false), class: 'p-treff' })); }
  return s('g', { class: 'p-apning ' + kode(a), 'data-apning': a.id }, k);
}

/* ---------- mål ---------- */
/* F: tegneenheter per piksel. Mål som ikke får plass, utelates. */
/* minst: rom under så mange m² får ikke egne mål, for de ville havnet oppå navnet */
function maal(etasje, os, F, minst = 0) {
  const g = [], tekst = (x, y, t, loddrett, cls) => s('text', { x: x * M, y: y * M, class: 'p-maal ' + (cls || ''), 'text-anchor': 'middle', 'dominant-baseline': 'central', transform: loddrett || SV.kartSnudd ? `rotate(${loddrett ? -90 : 180} ${x * M} ${y * M})` : null }, t);
  for (const q of os) {
    if (minst && SV.geo.areal(q) < minst) continue;
    const vs = vegger(q), rett = !Array.isArray(q.hjorner), inn = 10 * F / M;
    vs.forEach((v, i) => {
      if (rett && i !== 0 && i !== 3) return; const loddrett = Math.abs(v.nx) > Math.abs(v.ny);
      const t = nb2(cm(v.l)); if (v.l * M / F < t.length * 7 + 14 || Math.min(q.b, q.d) * M / F < 44) return;
      g.push(tekst(v.mx - v.nx * inn, v.my - v.ny * inn, t, loddrett));
    });
  }
  const om = etasje === 'Ute' ? null : omrissFor(etasje), t = om || innvendig(etasje) ? 0 : ytter(), pk = om || os.flatMap(hjorner); if (!pk.length || etasje === 'Ute') return g;
  const xs = pk.map(p => p[0]), ys = pk.map(p => p[1]), kant = om ? 0 : innvendig(etasje) ? ytter() : t, x0 = Math.min(...xs) - kant, x1 = Math.max(...xs) + kant, y0 = Math.min(...ys) - kant, y1 = Math.max(...ys) + kant, u = 18 * F / M, tk = 4 * F / M;
  g.push(s('path', { d: vei([[x0, y0 - u], [x1, y0 - u]], false) + vei([[x0 - tk, y0 - u + tk], [x0 + tk, y0 - u - tk]], false) + vei([[x1 - tk, y0 - u + tk], [x1 + tk, y0 - u - tk]], false) + vei([[x0 - u, y0], [x0 - u, y1]], false) + vei([[x0 - u - tk, y0 + tk], [x0 - u + tk, y0 - tk]], false) + vei([[x0 - u - tk, y1 + tk], [x0 - u + tk, y1 - tk]], false), class: 'p-maallinje' }),
    tekst((x0 + x1) / 2, y0 - u - 9 * F / M, nb2(cm(x1 - x0)) + ' m', false, 'ytre'), tekst(x0 - u - 9 * F / M, (y0 + y1) / 2, nb2(cm(y1 - y0)) + ' m', true, 'ytre'));
  return g;
}

/* Lyset som faller inn gjennom vinduene: hvert vindu legges ned på gulvet langs solstrålene, og klippes mot rommet */
function sollys(os, apn, sol, forside) {
  const g = [], th = (sol.az - forside) * Math.PI / 180, mot = [-Math.sin(th), Math.cos(th)], tan = Math.tan(Math.max(sol.alt, 2) * Math.PI / 180);
  for (const a of apn) {
    if (a.type !== 'vindu' && !(a.type === 'dør' && Math.hypot(a.x2 - a.x1, a.y2 - a.y1) >= 1.4)) continue;
    const b = bandet(a, os); if (!!b.minus === !!b.pluss) continue;
    const q = b.minus || b.pluss, ut = b.minus ? 1 : -1, n = b.p(0, ut), o = b.p(0, 0), c = (n[0] - o[0]) * mot[0] + (n[1] - o[1]) * mot[1]; if (c < 0.03) continue;
    const kant = b.minus ? b.lo : b.hi, P = (t, z) => { const [x, y] = b.p(t, kant); return [x - mot[0] * z / tan, y - mot[1] * z / tan]; }, id = 'klipp-' + (++lopenr), bunn = tall(a.bunn) ? a.bunn : 0, topp = tall(a.topp) ? a.topp : 2.1;
    g.push(s('clipPath', { id }, s('path', { d: vei(hjorner(q)) })), s('path', { d: vei([P(0, bunn), P(b.l, bunn), P(b.l, topp), P(0, topp)]), 'clip-path': `url(#${id})`, class: 'p-lysflekk' }));
  }
  return g;
}
/* Merker som ligger så tett at de dekker hverandre, blir én bunt. Bare for visningen: ingenting flyttes. l: [{ x, y }], alt i samme mål som avstanden. */
SV.samle = (l, avstand) => {
  const ut = []; for (const t of l) { const b = ut.filter(o => o.ting.some(u => Math.hypot(u.x - t.x, u.y - t.y) < avstand)); if (!b.length) { ut.push({ ting: [t] }); continue; } b[0].ting.push(t); for (const o of b.slice(1)) { b[0].ting.push(...o.ting); ut.splice(ut.indexOf(o), 1); } }
  for (const o of ut) { o.x = o.ting.reduce((a, t) => a + t.x, 0) / o.ting.length; o.y = o.ting.reduce((a, t) => a + t.y, 0) / o.ting.length; } return ut;
};
SV.kart = { M, akvarell, vei, gulv, bruk, monstre, murer, delevegger, bandet, slag, apning, maal, sollys, omrissFor, ytter, inner };
})();
