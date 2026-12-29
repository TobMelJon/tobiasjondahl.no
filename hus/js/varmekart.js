/* Varmekart: en egen visning av etasjekartet. Rommene fylles av celler som lyser etter hvor mye det er der, og cellene stopper ved veggene.
   Cellene regnes ut og tegnes én gang i et lerret, som så bare flyttes med kartet. Veggene, navnene og trykkene er plan.js sine.
   Alt kommer fra dataene. Punkter uten fast plass spres jevnt i rommet. Et lag uten data tegnes ikke, det sier hva som mangler. */
(() => {
'use strict';
const SV = window.SV, { S, h, btn, rw, liste, clone, nb, write, ui } = SV, M = SV.kart.M;
const NOKKEL = 'hus.varme', SPREDNING = 0.6, FLATE = 2 * Math.PI * SPREDNING ** 2, TRINN = 64;
const st = { paa: false, lag: '', form: 'seks' };
try { Object.assign(st, JSON.parse(localStorage.getItem(NOKKEL)) || {}); } catch { /* da gjelder valget til siden lukkes */ }
const husk = () => { try { localStorage.setItem(NOKKEL, JSON.stringify(st)); } catch { /* privat vindu */ } };

/* ---------- hva varmen viser ---------- */
const klem = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), tall = x => typeof x === 'number' && Number.isFinite(x);
const fmtW = w => (w >= 1000 ? nb(Math.round(w / 100) / 10) + ' kW' : nb(Math.round(w)) + ' W');
const antall = (n, en, fl) => `${n} ${n === 1 ? en : fl}`;
const erUttak = p => p.type === 'Stikkontakt' || p.type === 'Lys';
const nettverdi = dbm => klem((dbm + 90) / 50, 0.06);
const strek = l => l.reduce((a, [, w]) => a + w, 0);
/* Fra [punkt, vekt] til rommets varme: de med fast plass gløder der de er, resten deles på hele gulvet */
const iRom = l => ({ pkt: l.map(([p, w]) => [SV.sted(p), w]).filter(x => x[0]).map(([s, w]) => [s.x, s.y, w]), jevn: strek(l.filter(([p]) => !SV.sted(p))) });
const perRom = l => { const m = new Map(); for (const x of l) if (S.rom[x[0].romId]) { if (!m.has(x[0].romId)) m.set(x[0].romId, []); m.get(x[0].romId).push(x); } return m; };
const LAG = {
  naa: { navn: 'Strøm nå', farger: ['#33210a', '#a65a0d', '#ffb02e', '#fff2cc'], bare: () => !!SV.smartStrom && SV.smartStrom.kan(),
    lag: () => {
      const l = SV.smartStrom.les().map(e => { const p = S.punkter[e.punkt]; return [{ ...(p || {}), id: e.punkt || e.id, romId: (p && p.romId) || e.rom }, e.watt]; }), rom = new Map();
      for (const [id, x] of perRom(l)) { const w = strek(x); if (w > 0) rom.set(id, { ...iRom(x), tekst: fmtW(w), lang: fmtW(w) + ' nå' }); }
      return { rom, maks: 2000, rot: true, merker: ['0', '500 W', '2 kW'], tekst: SV.smartEksempel() ? 'Det apparatene bruker nå. Tallene er oppdiktet.' : 'Det apparatene bruker nå, fra Homey.', tom: 'Ingen apparater i Homey melder strøm i et rom nå.', til: ['Til Smart', () => SV.go('smart')] };
    } },
  strom: { navn: 'Strøm', farger: ['#33210a', '#a65a0d', '#ffb02e', '#fff2cc'],
    lag: () => {
      const el = liste('punkter').filter(p => SV.erEl(p.type) && S.rom[p.romId]), l = el.filter(p => tall(p.watt) && p.watt > 0), rom = new Map();
      for (const [id, x] of perRom(l.map(p => [p, p.watt]))) rom.set(id, { ...iRom(x), tekst: fmtW(strek(x)), lang: fmtW(strek(x)) + ' påstemplet' });
      const mangler = el.length - l.length;
      return { rom, maks: 4000, rot: true, merker: ['0', '1 kW', '4 kW'], tekst: `Påstemplet effekt.${mangler ? ` ${l.length} av ${el.length} punkter har watt.` : ''}`, tom: el.length ? 'Ingen punkter har watt ennå.' : 'Ingen punkter er lagt inn ennå.', til: el.length ? ['Legg inn watt', leggWatt] : nyttPunkt(), mer: mangler > 0 };
    } },
  punkter: { navn: 'Punkter', farger: ['#06282a', '#0d7d74', '#2fd6b9', '#c4fbec'],
    lag: () => {
      const l = liste('punkter').filter(p => erUttak(p) && S.rom[p.romId]), rom = new Map();
      for (const [id, x] of perRom(l.map(p => [p, 1]))) { const lys = x.filter(([p]) => p.type === 'Lys').length, uttak = x.length - lys; rom.set(id, { ...iRom(x), tekst: String(x.length), lang: [uttak ? antall(uttak, 'uttak', 'uttak') : '', lys ? `${lys} lys` : ''].filter(Boolean).join(' og ') }); }
      return { rom, maks: 4, rot: true, merker: ['Få', '', 'Tett'], tekst: 'Uttak og lys. Tallet er hvor mange rommet har.', tom: 'Ingen uttak eller lys er lagt inn ennå.', til: nyttPunkt() };
    } },
  nett: { navn: 'Nett', farger: ['#0b2136', '#14618f', '#45b4f0', '#bfe8ff'],
    lag: () => {
      const rom = new Map(); for (const r of liste('rom')) { const m = SV.nett.sisteFor(r.id); if (m && tall(m.dbm)) rom.set(r.id, { fast: nettverdi(m.dbm), tekst: `${nb(m.dbm)} dBm`, lang: `${nb(m.dbm)} dBm, ${SV.nett.signal(m.dbm).tekst}` }); }
      return { rom, merker: ['Svakt', '', 'Godt'], tekst: 'Siste måling i hvert rom. Nærmere null er bedre.', tom: 'Nettet er ikke målt i noe rom ennå.', til: ['Ny måling', () => SV.nett.nyMaling()] };
    } },
  sol: { navn: 'Sol', farger: ['#2d220b', '#94700f', '#ffd23c', '#fff2b0'],
    lag: () => {
      const inn = SV.sol.innst(), rom = new Map(), t = inn.forside == null ? null : solTimer(inn);
      if (t) for (const [id, min] of t) rom.set(id, { fast: klem(min / 480), tekst: min ? timer(min) : 'ingen sol', lang: min ? `${timer(min)} med sol på vinduene` : 'ingen sol på vinduene' });
      return { rom, merker: ['0', '4 timer', '8 timer'], tekst: 'Så lenge sola treffer et vindu i rommet i dag, om det er klart.', tom: inn.forside == null ? 'Husets retning er ikke lagt inn ennå.' : 'Ingen vinduer er lagt inn ennå.', til: inn.forside == null ? ['Sett retningen', () => SV.go('sol')] : SV.tegner() ? ['Tegn vinduer', () => SV.planRediger()] : null };
    } },
  saker: { navn: 'Saker og frister', farger: ['#35101f', '#a92362', '#ff6fa8', '#ffc6dc'],
    lag: () => {
      const rom = new Map(), legg = (id, v, k) => { if (!S.rom[id]) return; const o = rom.get(id) || { fast: 0, saker: 0, frister: 0 }; o.fast = Math.max(o.fast, v); o[k]++; rom.set(id, o); };
      for (const x of liste('saker')) if (x.status !== 'løst') legg(x.romId, { kritisk: 1, høy: 0.82, middels: 0.6 }[x.alvor] || 0.42, 'saker');
      for (const o of SV.oppgaver()) if (o.f && !o.forslag && o.f.niva !== 'senere') legg(o.romId, o.f.niva === 'forfalt' ? 0.82 : 0.5, 'frister');
      for (const o of rom.values()) { o.lang = [o.saker ? antall(o.saker, 'åpen sak', 'åpne saker') : '', o.frister ? antall(o.frister, 'frist nå', 'frister nå') : ''].filter(Boolean).join(' og '); o.tekst = [o.saker ? antall(o.saker, 'sak', 'saker') : '', o.frister ? antall(o.frister, 'frist', 'frister') : ''].filter(Boolean).join(', '); }
      return { rom, merker: ['Kan vente', '', 'Haster'], tekst: 'Åpne saker, og frister som er nær eller gått ut.', tom: 'Ingen åpne saker eller frister er knyttet til et rom.', til: ['Ny sak', () => SV.redigerSak()] };
    } }
};
const nyttPunkt = () => ['Legg inn en stikkontakt', () => SV.settNytt('Stikkontakt', ui.plan.valgt || '')];
const timer = m => (m < 60 ? `${m} min` : `${nb(Math.round(m / 30) / 2)} t`);
/* Minutter i dag der sola treffer minst ett vindu i rommet, etter husets retning og hindringene som er lagt inn */
let solMinne = null;
function solTimer(inn) {
  const dag = SV.today(), n = dag + SV.dataNr; if (solMinne && solMinne.n === n) return solMinne.m;
  const m = new Map(), sol = []; for (let t = 0; t < 1440; t += 10) { const p = SV.sol.pos(SV.sol.fraVegg(dag, t), inn.lat, inn.lon); if (SV.sol.synlig(p, inn)) sol.push(p.az); }
  for (const r of liste('rom')) {
    if (!SV.geo.harPlan(r)) continue; const vegger = SV.geo.vegger(r.plan), az = new Set();
    for (const a of liste('apninger')) if (a.type === 'vindu' && a.etasje === r.etasje) for (const v of vegger) if (SV.geo.paaVegg(a, v)) az.add(SV.sol.norm(inn.forside + Math.atan2(-v.nx, v.ny) * 180 / Math.PI));
    if (az.size) m.set(r.id, sol.filter(x => [...az].some(y => SV.sol.vinkel(x, y) < 88)).length * 10);
  }
  solMinne = { n, m }; return m;
}
/* Rett til å legge inn: de som vanligvis bruker mest, først */
function leggWatt() {
  const rang = ['Apparat', 'Varme', 'Lys', 'Stikkontakt', 'Bryter'], l = liste('punkter').filter(p => SV.erEl(p.type) && p.type !== 'Bryter' && S.rom[p.romId] && !tall(p.watt)).sort((a, b) => rang.indexOf(a.type) - rang.indexOf(b.type) || SV.navnSort(a, b)).slice(0, 8);
  SV.openForm({ title: 'Legg inn watt', values: {}, fields: l.map((p, i) => ({ key: 'w' + i, label: `${p.navn || p.type}, ${S.rom[p.romId].navn || 'rom uten navn'}`, type: 'number', half: true, hint: i ? '' : 'Tallet står på merkeskiltet. Hopp over det du ikke vet.' })),
    onSave: v => { let n = 0; l.forEach((p, i) => { const w = v['w' + i]; if (tall(w) && w >= 0 && S.punkter[p.id]) { write('punkter', p.id, { ...clone(S.punkter[p.id]), watt: w }); n++; } }); if (n) SV.toast(`${antall(n, 'punkt har', 'punkter har')} fått watt.`); } });
}

/* ---------- tilstand ---------- */
let minne = null;
const finnes = k => LAG[k] && (!LAG[k].bare || LAG[k].bare());
const nokkel = () => [SV.dataNr, st.lag, st.lag === 'naa' ? SV.smartNr || 0 : '', st.lag === 'sol' ? SV.today() : ''].join();
function data() { if (!finnes(st.lag)) st.lag = forste(); const n = nokkel(); if (!minne || minne.n !== n) minne = { n, ...LAG[st.lag].lag() }; return minne; }
const forste = () => Object.keys(LAG).filter(finnes).find(k => LAG[k].lag().rom.size) || 'punkter';
/* Slått på, og kartet brukes ikke til noe annet akkurat nå */
const ledig = p => !p.rediger && !p.settPkt && !p.kurs;
const paa = () => st.paa && ledig(ui.plan) && data().rom.size > 0;
const vis = k => { if (k) st.lag = k; else if (!st.lag) st.lag = forste(); st.paa = true; husk(); };

/* ---------- cellene ---------- */
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const skala = l => { const c = l.map(hex); return Array.from({ length: TRINN }, (_, i) => { const t = i / (TRINN - 1) * (c.length - 1), k = Math.min(c.length - 2, Math.floor(t)), f = t - k; return `rgb(${c[k].map((x, j) => Math.round(x + (c[k + 1][j] - x) * f)).join()})`; }); };
const TOM = '#1b2023', SIDE = 0.26, bilde = document.createElement('canvas'), glod = document.createElement('canvas'); let tegnet = '', ramme = null;
/* 0–1 et sted i rommet. Roten av tallet, så små ting også synes ved siden av store. */
function styrke(r, d, areal) { if (!r) return () => 0; if (r.fast != null) return () => r.fast; const j = r.jevn / Math.max(1, areal) * FLATE; return (x, y) => { let w = j; for (const p of r.pkt) w += p[2] * Math.exp(-((x - p[0]) ** 2 + (y - p[1]) ** 2) / (2 * SPREDNING ** 2)); return Math.sqrt(klem(w / d.maks)); }; }
/* Cellene i ett rom, uten å tegne noe. q er rommet med plan (som i plan.js), r er rommets varme. Meter, som på arket.
   inne: midten ligger i rommet. De andre stikker inn over kanten og må klippes. verdi er null der det ikke er noe. */
function romceller(q, r, d, form) {
  const seks = form !== 'ruter', dx = SIDE, dy = seks ? SIDE * Math.sqrt(3) / 2 : SIDE, v = styrke(r, d, SV.geo.areal(q)), ut = [];
  for (let j = Math.floor(q.y / dy); j <= Math.ceil((q.y + q.d) / dy); j++) for (let i = Math.floor(q.x / dx) - 1; i <= Math.ceil((q.x + q.b) / dx); i++) {
    const x = (i + (seks && j % 2 ? 0.5 : 0)) * dx, y = j * dy, s = v(x, y); ut.push({ x, y, rom: q.r.id, verdi: s < 0.05 ? null : s, inne: SV.geo.inni(q, x, y) });
  }
  return ut;
}
/* Det samme varmekartet for andre som tegner huset, som 3D. rom kan byttes med egne verdier, og kant tar med cellene som må klippes. Tåler at laget mangler data: da er celler tom, og tom og knapp sier hva som skal stå. */
function celler(etasje, { lag: k = st.lag || forste(), form = st.form, rom: egne, kant } = {}) {
  if (!finnes(k)) k = forste(); const d = LAG[k].lag(); if (egne) d.rom = egne; const har = d.rom.size > 0, flater = liste('rom').filter(r => r.etasje === etasje && SV.geo.harPlan(r)).map(r => ({ r, ...r.plan }));
  return { lag: k, navn: LAG[k].navn, form, r: storrelse(form), celler: har ? flater.flatMap(q => romceller(q, d.rom.get(q.r.id), d, form)).filter(c => kant || c.inne) : [],
    rom: new Map([...d.rom].map(([id, o]) => [id, { tekst: o.tekst, lang: o.lang }])), merker: d.merker, tekst: d.tekst, tom: har ? '' : d.tom, knapp: har ? null : d.til };
}
/* Fargen for en verdi 0–1. null er en slukket celle. */
const farge = (v, k = st.lag) => (v == null ? TOM : (skalaer[k] = skalaer[k] || skala(LAG[k].farger))[Math.round(klem(v) * (TRINN - 1))]), skalaer = {};
/* Formen på én celle, klar til å fylles. f: { form, r } */
function celle(c, { x, y }, { form, r }) { c.beginPath(); if (form === 'ruter') c.rect(x - r, y - r, 2 * r, 2 * r); else for (let a = 0; a < 6; a++) c[a ? 'lineTo' : 'moveTo'](x + r * Math.sin(a * Math.PI / 3), y + r * Math.cos(a * Math.PI / 3)); }
const storrelse = form => (form === 'ruter' ? SIDE * 0.44 : SIDE / Math.sqrt(3) * 0.9);
function lag(flater, n, tetthet) {
  const g = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }; for (const q of flater) for (const [x, y] of SV.geo.hjorner(q)) { g.x0 = Math.min(g.x0, x); g.y0 = Math.min(g.y0, y); g.x1 = Math.max(g.x1, x); g.y1 = Math.max(g.y1, y); }
  g.x0 -= 0.5; g.y0 -= 0.5; g.x1 += 0.5; g.y1 += 0.5; const B = g.x1 - g.x0, D = g.y1 - g.y0, P = Math.min(tetthet, Math.sqrt(5e6 / (B * D))); ramme = { ...g };
  bilde.width = Math.ceil(B * P); bilde.height = Math.ceil(D * P); const c = bilde.getContext('2d'), d = data(), form = { form: st.form, r: storrelse(st.form) };
  c.setTransform(P, 0, 0, P, -g.x0 * P, -g.y0 * P);
  for (const q of flater) {
    const h_ = SV.geo.hjorner(q); c.save(); c.beginPath(); h_.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y)); c.closePath(); c.clip();
    for (const { x, y, verdi } of romceller(q, d.rom.get(q.r.id), d, st.form)) {
      c.fillStyle = farge(verdi); celle(c, { x, y }, form);
      c.fill();
    }
    /* punktene som har fast plass, som små hvite prikker */
    const r = d.rom.get(q.r.id); if (r && r.pkt) { c.fillStyle = '#fff'; for (const [x, y] of r.pkt) { c.beginPath(); c.arc(x, y, 0.055, 0, 7); c.fill(); } }
    c.restore();
  }
  /* et uskarpt lite bilde lagt oppå gir gløden */
  glod.width = Math.max(1, Math.round(B * 5)); glod.height = Math.max(1, Math.round(D * 5)); const u = glod.getContext('2d'); u.imageSmoothingQuality = 'high'; u.drawImage(bilde, 0, 0, glod.width, glod.height);
  tegnet = n;
}
/* Legger bildet der kartet er. Kalles for hver bevegelse, så her regnes ingenting ut. kam: { x, y, w, h, ppm, snudd } */
function tegn(l, flater, kam) {
  const D = Math.min(2, window.devicePixelRatio || 1), W = Math.round(kam.w * D), H = Math.round(kam.h * D); if (l.width !== W || l.height !== H) { l.width = W; l.height = H; }
  const c = l.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H); if (flater) { if (!flater.length) { tegnet = ''; ramme = null; } else { const t = Math.round(kam.ppm * D * 10) / 10, n = [nokkel(), st.form, t, flater.map(q => [q.r.id, q.x, q.y, q.b, q.d].join())].join('|'); if (n !== tegnet) lag(flater, n, t); } }
  if (!ramme) return; const p = kam.ppm * D; c.translate(W / 2, H / 2); if (kam.snudd) c.rotate(Math.PI / 2); c.scale(p, p); c.translate(-kam.x, -kam.y);
  const a = [ramme.x0, ramme.y0, ramme.x1 - ramme.x0, ramme.y1 - ramme.y0]; c.drawImage(bilde, ...a); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.28; c.drawImage(glod, ...a); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
}

/* ---------- knappene og forklaringen ---------- */
const bryter = (tekst, valgt, fn, cls, mer) => h('button', { type: 'button', class: 'lagknapp ' + (cls || ''), 'aria-pressed': String(valgt), onclick: fn, ...mer }, tekst, cls === 'varmeknapp' && valgt ? ikon('M6 6l12 12M18 6L6 18') : null);
const ikon = d => SV.s('svg', { viewBox: '0 0 24 24', class: 'ik', 'aria-hidden': 'true' }, SV.s('path', { d }));
const knapp = () => bryter('Varmekart', st.paa, () => { if (st.paa) { st.paa = false; husk(); } else vis(); SV.render(); }, 'varmeknapp', { id: 'varmekart' });
const rad = () => [knapp(), formknapp(), ...Object.keys(LAG).filter(finnes).map(k => bryter(LAG[k].navn, st.lag === k, () => { vis(k); SV.render(); }, 'varmelag', { id: 'varme_' + k, style: `--vf:${LAG[k].farger[2]}` }))];
const slaaPaa = () => { vis(); SV.render(); };
/* Viser mønsteret du bytter til */
const formknapp = () => h('button', { type: 'button', class: 'lagknapp varmeform', id: 'varme_form', 'aria-label': st.form === 'ruter' ? 'Bytt til sekskanter' : 'Bytt til ruter', title: st.form === 'ruter' ? 'Sekskanter' : 'Ruter', onclick: () => { st.form = st.form === 'ruter' ? 'seks' : 'ruter'; husk(); SV.render(); } }, ikon(st.form === 'ruter' ? 'M12 3l7.800 4.500v9L12 21l-7.800-4.500v-9z' : 'M4 4h6.500v6.500H4zM13.500 4H20v6.500h-6.500zM4 13.500h6.500V20H4zM13.500 13.500H20V20h-6.500z'));
function forklaring() {
  const d = data(); if (!d.rom.size) return h('div', { class: 'varme-tekst tom', role: 'status' }, h('p', { text: d.tom }), d.til ? rw(btn(d.til[0], d.til[1], 'primary mini')) : null);
  const spredt = [...d.rom.entries()].some(([id, r]) => r.jevn > 0 && S.rom[id].etasje === ui.plan.etasje), her = [...d.rom.keys()].some(id => S.rom[id].etasje === ui.plan.etasje);
  return h('div', { class: 'varme-tekst', role: 'group', 'aria-label': 'Hva fargene betyr' }, h('div', { class: 'varme-skala', 'aria-hidden': 'true' }, h('i', { style: `background:linear-gradient(90deg,${LAG[st.lag].farger.join()})` }), h('div', null, d.merker.map(t => h('span', { text: t })))),
    h('p', null, her ? d.tekst : `Ingenting i denne etasjen. ${d.tekst}`, spredt ? ' Uten fast plass er de spredt jevnt i rommet.' : '', d.mer ? [' ', rw(h('button', { type: 'button', class: 'lenkeknapp', onclick: d.til[1] }, d.til[0]))] : null));
}
SV.varme = { SIDE, celle, nettverdi, celler, farge, lagene: () => Object.keys(LAG).filter(finnes).map(k => [k, LAG[k].navn]), navn: () => LAG[st.lag].navn, paa, ledig: () => st.paa && ledig(ui.plan), tegn, rad, knapp, slaaPaa, forklaring, nokkel: () => nokkel() + st.form, rom: id => data().rom.get(id), smart: () => st.paa && st.lag === 'naa', vis, st, _: { LAG, styrke, data } };
/* ?varme=strom i adressen åpner det rett */
const q = new URLSearchParams(location.search).get('varme'); if (q) { st.paa = true; st.lag = LAG[q] ? q : st.lag; if (q === 'ruter' || q === 'seks') st.form = q; }
})();
