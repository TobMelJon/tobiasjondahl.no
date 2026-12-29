/* Solkartet: hvor mange timer sol hver del av tomta og uteplassene får i løpet av en dag. Regnet av solbanen, retningen på huset,
   hindringene i dataene og skyggen fra huset selv. Trær og naboer er ikke i dataene, og derfor ikke med. */
import { BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, ShapeUtils, SRGBColorSpace, Vector2, DoubleSide } from './vendor/three.js';
import { dagsbane, synlig } from './sol3d.js';
import { inni, takHoyde, utvid } from './modell.js';
export const SOLDAGER = [['', 'Nå'], ['dag', 'I dag'], ['mars', 'Mars'], ['juni', 'Juni'], ['des', 'Des.']];
const MND = { mars: 2, juni: 5, des: 11 }, TRINN = ['#2f3f63', '#5b5f86', '#b0705c', '#ea9f4e', '#ffe28a'];
export const soldag = (d, naa) => (d in MND ? Date.UTC(new Date(naa).getUTCFullYear(), MND[d], 21, 11) : naa);
export const solskala = `linear-gradient(90deg,${TRINN.join(',')})`;

/* Huset som høyder i et rutenett: massivt opp til murkrona, og et tynt lag der taket eller en balkong stikker ut. */
export function hoyder(H, rute = 0.2) {
  const flater = H.etasjer.flatMap(e => e.omriss.map(o => ({ p: o.ytre, topp: e.gulv + e.H }))), T = H.tak && H.tak.plan ? H.tak : null, skall = T ? T.skall.map(p => utvid(p, T.utstikk)) : [], hoye = H.uteplasser.filter(u => !u.inne && u.form && u.hoyde > 1.2);
  const alle = [...flater.map(f => f.p), ...skall, ...hoye.map(u => u.form)].flat(); if (!alle.length) return null;
  const x0 = Math.min(...alle.map(q => q[0])) - rute, y0 = Math.min(...alle.map(q => q[1])) - rute, n = Math.ceil((Math.max(...alle.map(q => q[0])) - x0) / rute) + 2, m = Math.ceil((Math.max(...alle.map(q => q[1])) - y0) / rute) + 2;
  const fast = new Float32Array(n * m).fill(-99), lav = new Float32Array(n * m).fill(99), hoy = new Float32Array(n * m).fill(-99); let maks = -99;
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * rute, y = y0 + (j + 0.5) * rute, k = j * n + i; for (const f of flater) if (f.topp > fast[k] && inni(f.p, x, y)) fast[k] = f.topp;
    if (skall.some(p => inni(p, x, y))) { const t = takHoyde(T, x, y); if (fast[k] > -99) fast[k] = Math.max(fast[k], t + T.tykk); else { lav[k] = t - 0.1; hoy[k] = t + T.tykk; } }
    if (fast[k] === -99 && hoy[k] === -99) for (const u of hoye) if (inni(u.form, x, y)) { lav[k] = u.hoyde - 0.25; hoy[k] = u.hoyde - 0.03; }
    maks = Math.max(maks, fast[k], hoy[k]);
  }
  return { x0, y0, n, m, rute, fast, lav, hoy, maks };
}
/* Er det skygge i punktet? r er retningen mot sola. */
export function skygge(F, x, y, z, r) {
  if (!F || r[1] <= 0.02) return !F ? false : true; const L = Math.hypot(r[0], r[2]), slutt = (F.maks - z) / r[1]; if (slutt <= 0) return false; let a = 0.05, b = slutt; const x1 = F.x0 + F.n * F.rute, y1 = F.y0 + F.m * F.rute;
  for (const [p, d, u, v] of [[x, r[0], F.x0, x1], [y, r[2], F.y0, y1]]) { if (Math.abs(d) < 1e-6) { if (p < u || p > v) return false; continue; } let s = (u - p) / d, t = (v - p) / d; if (s > t) [s, t] = [t, s]; a = Math.max(a, s); b = Math.min(b, t); }
  const steg = F.rute * 0.9 / Math.max(L, 0.35); for (let t = a + steg * 0.5; t < b; t += steg) { const i = Math.floor((x + r[0] * t - F.x0) / F.rute), j = Math.floor((y + r[2] * t - F.y0) / F.rute); if (i < 0 || j < 0 || i >= F.n || j >= F.m) continue; const k = j * F.n + i, h = z + r[1] * t; if (h < F.fast[k] || (h > F.lav[k] && h < F.hoy[k])) return true; }
  return false;
}
/* Retningene mot sola gjennom dagen, én for hvert tiende minutt den er oppe */
export function solretninger(ms, inn) {
  return dagsbane(ms, inn.lat, inn.lon).slice(0, 144).filter(q => q.alt > 1.2 && synlig(q, inn)).map(q => { const a = (q.az - inn.forside) * Math.PI / 180, h = q.alt * Math.PI / 180, c = Math.cos(h); return [-Math.sin(a) * c, Math.sin(h), Math.cos(a) * c]; });
}
export const tid = t => { const m = Math.round(t * 6) * 10; return m < 60 ? `${m} min` : `${Math.floor(m / 60)} t${m % 60 ? ` ${m % 60} min` : ''}`; };

/* Fargelegger bakken og uteplassene. Svaret har gruppa som skal inn i huset, timene for en flate og det meste som er mulig den dagen. */
export function lagSolkart(H, T, terreng, ms, inn) {
  const F = hoyder(H), dager = solretninger(ms, inn), R = T.ramme, rute = 0.4, n = Math.ceil((R.x1 - R.x0) / rute), m = Math.ceil((R.y1 - R.y0) / rute), ute = [...H.uteplasser.filter(u => !u.inne && u.form && Number.isFinite(u.hoyde)), ...H.ute.filter(r => r.form && r.flate == null).map(r => ({ form: r.form, hoyde: Math.max(...r.form.map(q => terreng(...q))) + 0.09 }))], v = new Float32Array(n * m), gitt = new Map();
  const timer = (x, y, z) => dager.reduce((a, r) => a + (skygge(F, x, y, z, r) ? 0 : 1), 0) / 6;
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const x = R.x0 + (i + 0.5) * (R.x1 - R.x0) / n, y = R.y0 + (j + 0.5) * (R.y1 - R.y0) / m, u = ute.find(q => inni(q.form, x, y)), t = timer(x, y, u ? u.hoyde + 0.1 : terreng(x, y) + 0.1); v[j * n + i] = t; }
  const maks = dager.length / 6, c = document.createElement('canvas'); c.width = n; c.height = m; const g = c.getContext('2d'), b = g.createImageData(n, m), trinn = TRINN.map(f => new Color(f).convertLinearToSRGB());
  /* lysest der det er sol hele dagen */
  for (let k = 0; k < v.length; k++) { const s = Math.min(1, v[k] / Math.max(maks, 0.1)) * (trinn.length - 1), i = Math.min(trinn.length - 2, Math.floor(s)), f = trinn[i].clone().lerp(trinn[i + 1], s - i); b.data.set([f.r * 255, f.g * 255, f.b * 255, 255], k * 4); }
  g.putImageData(b, 0, 0); const kart = new CanvasTexture(c); kart.colorSpace = SRGBColorSpace; kart.generateMipmaps = false; kart.minFilter = kart.magFilter;
  const mat = new MeshBasicMaterial({ map: kart, transparent: true, opacity: 0.84, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), gruppe = new Group(), rydd = [kart, mat], bakke = new Mesh(T.bakken.geometry, mat);
  /* flatene som ligger høyere enn bakken, i ett */
  const p = [], uv = []; for (const u of ute) for (const t of ShapeUtils.triangulateShape(u.form.map(q => new Vector2(q[0], q[1])), [])) for (const i of t) { const q = u.form[i]; p.push(q[0], u.hoyde + 0.03, q[1]); uv.push((q[0] - R.x0) / (R.x1 - R.x0), 1 - (q[1] - R.y0) / (R.y1 - R.y0)); }
  gruppe.add(bakke); if (p.length) { const geo = new BufferGeometry(); geo.setAttribute('position', new Float32BufferAttribute(p, 3)); geo.setAttribute('uv', new Float32BufferAttribute(uv, 2)); rydd.push(geo); gruppe.add(new Mesh(geo, mat)); }
  for (const x of gruppe.children) { x.renderOrder = 1; x.raycast = () => {}; }
  /* snittet for en flate, for eksempel en terrasse */
  const timerFor = form => { if (!gitt.has(form)) { let s = 0, a = 0; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) if (inni(form, R.x0 + (i + 0.5) * (R.x1 - R.x0) / n, R.y0 + (j + 0.5) * (R.y1 - R.y0) / m)) { s += v[j * n + i]; a++; } gitt.set(form, a ? s / a : null); } return gitt.get(form); };
  return { gruppe, rydd, maks, timerFor };
}
export function solbryter(velg) {
  const el = (n, k, t) => { const e = document.createElement(n); if (k) e.className = k; if (t) e.textContent = t; return e; }, felt = el('div', 'h3d-solkart'), rad = el('div'), skala = el('p'), strek = el('i'), slutt = el('span'); strek.style.background = solskala;
  const kn = SOLDAGER.map(([v, t]) => { const b = el('button', '', t); b.type = 'button'; b.dataset.v = v; b.addEventListener('click', () => velg(v)); return b; }); rad.append(...kn); skala.append(el('span', '', '0 t'), strek, slutt); felt.append(rad, skala); felt.setAttribute('role', 'group'); felt.setAttribute('aria-label', 'Solkart'); felt.hidden = true;
  return { felt, vis(v, maks) { for (const b of kn) b.setAttribute('aria-pressed', String(b.dataset.v === v)); skala.hidden = !v; slutt.textContent = maks ? tid(maks) : ''; } };
}
