/* Sol: hvor sola står, når den er oppe, og hvilke vegger den treffer.
   Alt regnes ut her på siden. Innstillingene ligger i meta/sol:
   { lat, lon, forside (kompassgrader forsiden vender mot), hinder: [8 høyder i grader, N NØ Ø SØ S SV V NV],
     horisont: { lat, lon, v: [høyder i grader, jevnt fordelt fra nord og med klokka], topper: [{ navn, az, v }], kilde } }
   horisont er fjellene rundt huset, regnet av et høydekart for det punktet. Flyttes huset på kartet, gjelder den ikke lenger. */
(() => {
'use strict';
const SV = window.SV;
const { S, ui, h, s, btn, rw, openForm, write, today, nb, stor } = SV;

const RAD = Math.PI / 180;
const STANDARD = { lat: 60.4, lon: 5.3 };
const HIMMEL = ['N', 'NØ', 'Ø', 'SØ', 'S', 'SV', 'V', 'NV'];
const HIMMELNAVN = ['nord', 'nordøst', 'øst', 'sørøst', 'sør', 'sørvest', 'vest', 'nordvest'];
const SIDER = ['Forsiden', 'Venstre side', 'Baksiden', 'Høyre side'];
const MND = ['jan', 'feb', 'mar', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'des'];

const st = ui.sol = { dato: today(), min: null, spill: 0 };

/* ---------- regning ---------- */
const norm = v => ((v % 360) + 360) % 360;
const himmel = az => HIMMEL[Math.round(norm(az) / 45) % 8];
const himmelnavn = az => HIMMELNAVN[Math.round(norm(az) / 45) % 8];

function innst() {
  const m = S.meta.sol || {};
  const tall = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  return {
    lat: tall(m.lat, STANDARD.lat), lon: tall(m.lon, STANDARD.lon), egen: typeof m.lat === 'number' && typeof m.lon === 'number',
    forside: typeof m.forside === 'number' ? norm(m.forside) : null,
    hinder: HIMMEL.map((_, i) => tall((m.hinder || [])[i], 0)), horisont: horisont(m)
  };
}
function horisont(m) {
  const h = m.horisont, ok = x => typeof x === 'number' && Number.isFinite(x);
  if (!h || !Array.isArray(h.v) || h.v.length < 8 || !h.v.every(ok)) return null;
  if (![h.lat, h.lon, m.lat, m.lon].every(ok) || Math.abs(h.lat - m.lat) > 0.003 || Math.abs(h.lon - m.lon) > 0.006) return null;
  return { v: h.v.map(x => Math.max(-3, Math.min(80, x))), topper: (Array.isArray(h.topper) ? h.topper : []).filter(t => t && t.navn && ok(t.az)), kilde: h.kilde || '' };
}
/* Deklinasjon (grader) og tidsjevning (minutter), etter NOAA. */
function bane(ms) {
  const T = (ms / 86400000 + 2440587.5 - 2451545) / 36525;
  const L0 = norm(280.46646 + T * (36000.76983 + 0.0003032 * T));
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(M * RAD) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * M * RAD) * (0.019993 - 0.000101 * T) + Math.sin(3 * M * RAD) * 0.000289;
  const om = 125.04 - 1934.136 * T;
  const lam = L0 + C - 0.00569 - 0.00478 * Math.sin(om * RAD);
  const eps = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(om * RAD);
  const dek = Math.asin(Math.sin(eps * RAD) * Math.sin(lam * RAD)) / RAD;
  const y = Math.pow(Math.tan(eps / 2 * RAD), 2);
  const tj = 4 / RAD * (y * Math.sin(2 * L0 * RAD) - 2 * e * Math.sin(M * RAD) + 4 * e * y * Math.sin(M * RAD) * Math.cos(2 * L0 * RAD)
    - 0.5 * y * y * Math.sin(4 * L0 * RAD) - 1.25 * e * e * Math.sin(2 * M * RAD));
  return { dek, tj };
}
/* Solas retning (az, 0 = nord, 90 = øst) og høyde over horisonten (alt) i grader. */
function pos(ms, lat, lon) {
  const { dek, tj } = bane(ms);
  const min = (ms / 60000) % 1440;
  const ha = (norm((min + tj + 4 * lon) / 4) - 180) * RAD;
  const f = lat * RAD, d = dek * RAD;
  const alt = Math.asin(Math.sin(f) * Math.sin(d) + Math.cos(f) * Math.cos(d) * Math.cos(ha)) / RAD;
  const az = norm(Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(f) - Math.tan(d) * Math.cos(f)) / RAD + 180);
  return { az, alt };
}
const osloFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Oslo', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
function osloDeler(ms) { const p = {}; for (const x of osloFmt.formatToParts(ms)) p[x.type] = Number(x.value); return p; }
function forskyvning(ms) { const p = osloDeler(ms); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(ms / 60000) * 60000; }
/* Klokkeslett i Norge (minutter etter midnatt på datoen) til tidspunkt. */
function fraVegg(iso, min) {
  const [y, m, d] = iso.split('-').map(Number);
  const u = Date.UTC(y, m - 1, d, 0, min);
  return u - forskyvning(u - forskyvning(u));
}
function minNaa() { const p = osloDeler(Date.now()); return p.hour * 60 + p.minute; }
function veggMin(ms) { const p = osloDeler(ms); return p.hour * 60 + p.minute; }
const kl = min => { const m = ((Math.round(min) % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
const varighet = min => { const m = Math.round(min); return Math.floor(m / 60) + ' t ' + (m % 60) + ' min'; };

/* Soloppgang, solnedgang og høyeste punkt for en dato. Uten hindringer. */
function tider(iso, lat, lon) {
  const [y, m, d] = iso.split('-').map(Number);
  const dag0 = Date.UTC(y, m - 1, d);
  const { dek, tj } = bane(dag0 + 43200000);
  const midt = 720 - 4 * lon - tj;
  const c = (Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * Math.sin(dek * RAD)) / (Math.cos(lat * RAD) * Math.cos(dek * RAD));
  const topp = dag0 + midt * 60000;
  const ut = { topp, toppAlt: 90 - Math.abs(lat - dek) };
  if (c > 1) return { ...ut, natt: true, lengde: 0 };
  if (c < -1) return { ...ut, midnattssol: true, lengde: 1440 };
  const halv = 4 * Math.acos(c) / RAD;
  return { ...ut, opp: topp - halv * 60000, ned: topp + halv * 60000, lengde: 2 * halv };
}
function flyttDato(iso, n) { const [y, m, d] = iso.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return t.toISOString().slice(0, 10); }
function dagNr(iso) { const [y, m, d] = iso.split('-').map(Number); return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86400000); }
function dagerIAar(y) { return (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)) / 86400000; }
/* Høyden i en retning, fra en liste som går jevnt rundt fra nord. */
function rundt(az, v) { const i = norm(az) / 360 * v.length, a = Math.floor(i) % v.length, t = i - Math.floor(i); return v[a] * (1 - t) + v[(a + 1) % v.length] * t; }
function skjul(az, inn) { return Math.max(rundt(az, inn.hinder), inn.horisont ? rundt(az, inn.horisont.v) : 0); }
function skjermet(inn) { return !!inn.horisont || inn.hinder.some(x => x > 0); }
function synlig(p, inn) { return p.alt > Math.max(-0.5, skjul(p.az, inn)); }
/* Hva sola står bak i en retning: navnet på toppen når den er kjent */
function bak(az, inn) {
  if (!inn.horisont || rundt(az, inn.hinder) > rundt(az, inn.horisont.v)) return inn.hinder.some(x => x > 0) ? 'en hindring' : 'fjellet';
  const t = inn.horisont.topper.map(x => [vinkel(az, x.az), x.navn]).sort((a, b) => a[0] - b[0])[0];
  return t && t[0] <= 12 ? t[1] : 'fjellet';
}
/* Når sola er over fjell og hindringer på en dato. opp og ned er første og siste gang, perioder er alle. */
function solPaa(iso, inn, steg = 1) {
  const t = tider(iso, inn.lat, inn.lon), ut = { himmel: t, perioder: [], lengde: 0 };
  if (t.natt) return ut;
  if (!skjermet(inn)) return { ...ut, perioder: t.opp ? [[t.opp, t.ned]] : [], opp: t.opp, ned: t.ned, lengde: t.lengde };
  const fra = t.opp || fraVegg(iso, 0), til = t.ned || fra + 86400000;
  let start = null;
  for (let ms = fra; ms <= til + steg * 60000; ms += steg * 60000) {
    const paa = ms <= til && synlig(pos(ms, inn.lat, inn.lon), inn);
    if (paa && start == null) start = ms;
    if (!paa && start != null) { ut.perioder.push([start, ms]); ut.lengde += (ms - start) / 60000; start = null; }
  }
  if (ut.perioder.length) { ut.opp = ut.perioder[0][0]; ut.ned = ut.perioder[ut.perioder.length - 1][1]; }
  return ut;
}
function vinkel(a, b) { const d = Math.abs(norm(a - b)); return d > 180 ? 360 - d : d; }

/* Når på døgnet hver av de fire veggene har sol. Hvert femte minutt. */
function veggsol(iso, inn) {
  const f = inn.forside == null ? 180 : inn.forside;
  const sider = SIDER.map((navn, i) => ({ navn, az: norm(f + i * 90), perioder: [], min: 0 }));
  const start = sider.map(() => null);
  for (let m = 0; m <= 1440; m += 5) {
    const p = m < 1440 ? pos(fraVegg(iso, m), inn.lat, inn.lon) : null;
    const sol = p && synlig(p, inn);
    sider.forEach((x, i) => {
      const paa = sol && vinkel(p.az, x.az) < 88;
      if (paa && start[i] == null) start[i] = m;
      if (!paa && start[i] != null) { x.perioder.push([start[i], m]); x.min += m - start[i]; start[i] = null; }
    });
  }
  return sider;
}
SV.sol = { innst, pos, tider, solPaa, skjermet, skjul, bak, fraVegg, minNaa, veggMin, kl, varighet, synlig, vinkel, norm, himmel, himmelnavn, forside: () => innst().forside };

/* ---------- visning ---------- */
const sideNavn = (x, inn) => inn.forside == null ? 'Vegg mot ' + himmelnavn(x.az) : x.navn + ' (' + himmel(x.az) + ')';

function vSol() {
  const inn = innst();
  if (st.min == null) st.min = Math.round(minNaa() / 10) * 10;
  const aar = Number(st.dato.slice(0, 4));
  const settDato = iso => { st.dato = iso; const i = SV.$('sol_dato'), r = SV.$('sol_dag'); if (i) i.value = iso; if (r) r.value = String(dagNr(iso)); oppdater(); };
  const settMin = m => { st.min = m; const r = SV.$('sol_kl'); if (r) r.value = String(m); oppdater(); };
  const snarvei = (navn, iso) => btn(navn, () => settDato(iso), 'mini');
  const ut = [
    h('div', { class: 'vhead' },
      h('div', null, h('h1', { text: 'Solforhold' }),
        h('p', { class: 'lede', text: 'Dra i dato og klokkeslett og se hvor sola står, hvilke vegger den treffer og hvor lenge.' })),
      rw(btn('Innstillinger', redigerSol)))
  ];
  if (inn.forside == null) ut.push(h('div', { class: 'banner sol-varsel' },
    h('p', { text: 'Husets retning er ikke lagt inn, så huset er tegnet rett mot sør. Soltidene stemmer uansett.' }),
    rw(btn('Sett retningen', redigerSol, 'mini'))));
  ut.push(
    h('section', { class: 'sheet sol-styr' },
      h('div', { class: 'sol-rad' },
        h('label', { for: 'sol_dag', text: 'Dato' }),
        h('input', { type: 'range', id: 'sol_dag', min: 0, max: dagerIAar(aar) - 1, step: 1, value: String(dagNr(st.dato)), oninput: e => { st.dato = flyttDato(aar + '-01-01', Number(e.target.value)); const i = SV.$('sol_dato'); if (i) i.value = st.dato; oppdater(); } }),
        h('input', { type: 'date', id: 'sol_dato', 'aria-label': 'Velg dato', value: st.dato, onchange: e => { if (e.target.value) { settDato(e.target.value); if (Number(e.target.value.slice(0, 4)) !== aar) { e.target.blur(); SV.render(); } } } })),
      h('div', { class: 'sol-rad' },
        h('label', { for: 'sol_kl', text: 'Klokka' }),
        h('input', { type: 'range', id: 'sol_kl', min: 0, max: 1430, step: 10, value: String(st.min), oninput: e => { st.min = Number(e.target.value); oppdater(); } }),
        h('output', { id: 'sol_kl_ut', for: 'sol_kl' })),
      h('div', { class: 'acts' },
        btn('Nå', () => { settDato(today()); settMin(Math.round(minNaa() / 10) * 10); }, 'mini'),
        snarvei('Vårjevndøgn', aar + '-03-20'), snarvei('Midtsommer', aar + '-06-21'), snarvei('Høstjevndøgn', aar + '-09-22'), snarvei('Vintersolverv', aar + '-12-21'),
        h('button', { type: 'button', class: 'btn mini', id: 'sol_spill', onclick: spill }, 'Spill av dagen'))),
    h('section', { class: 'sol-to' },
      h('div', { class: 'sheet sol-kompass', id: 'sol_kompass' }),
      h('div', { class: 'sol-hoyre', id: 'sol_tall' })),
    h('section', null, h('h2', { text: 'Når veggene har sol' }), h('div', { class: 'sheet', id: 'sol_vegger' })),
    h('section', null, h('h2', { text: 'Gjennom året' }),
      h('div', { class: 'sheet sol-aar' }, h('div', { id: 'sol_aar' }),
        h('p', { class: 'small dim', text: (skjermet(inn) ? 'Det sterke feltet er når sola når fram til huset. Det svake er når den er oppe, men bak fjell eller andre hindringer.' : 'Det lyse feltet er tiden sola er oppe.') + ' Alt er i norsk klokketid, og hoppene er sommertid. Trykk i figuren for å velge en dag.' }))),
    h('p', { class: 'small dim', text: (inn.egen ? `Regnet for ${nb2(inn.lat)}° N, ${nb2(inn.lon)}° Ø.` : `Regnet for Bergen (${nb2(inn.lat)}° N, ${nb2(inn.lon)}° Ø). Legger du inn nøyaktig posisjon, endrer tidene seg med under et par minutter.`)
      + (inn.horisont ? ` Fjellene rundt huset er med${inn.horisont.kilde ? ', etter ' + inn.horisont.kilde : ''}. Trær og hus tett på er ikke med. De kan legges inn under Innstillinger.` : inn.hinder.some(x => x > 0) ? ' Tidene tar hensyn til hindringene du har lagt inn.' : ' Fjell, trær og nabohus er ikke tatt med. Legg dem inn under Innstillinger.') }));
  queueMicrotask(() => { oppdater(true); });
  return ut;
}
const nb2 = v => String(Math.round(v * 1000) / 1000).replace('.', ',');

function oppdater(alt) {
  const k = SV.$('sol_kompass'); if (!k) return;
  const inn = innst(), p = pos(fraVegg(st.dato, st.min), inn.lat, inn.lon);
  SV.$('sol_kl_ut').textContent = kl(st.min);
  k.replaceChildren(kompass(inn, p));
  SV.$('sol_tall').replaceChildren(...tallene(inn, p));
  if (alt === true || st.tegnet !== st.dato) {
    st.tegnet = st.dato;
    st.vegger = veggsol(st.dato, inn);
    tegnAar();
  }
  SV.$('sol_vegger').replaceChildren(...veggrader(inn, p));
}
function spill() {
  if (st.spill) { clearInterval(st.spill); st.spill = 0; SV.$('sol_spill').textContent = 'Spill av dagen'; return; }
  const t = tider(st.dato, innst().lat, innst().lon);
  const fra = t.opp ? Math.floor(veggMin(t.opp) / 10) * 10 - 20 : 0, til = t.ned ? veggMin(t.ned) + 20 : 1430;
  st.min = Math.max(0, fra);
  SV.$('sol_spill').textContent = 'Stopp';
  st.spill = setInterval(() => {
    const r = SV.$('sol_kl');
    if (!r || st.min + 10 > Math.min(1430, til)) { clearInterval(st.spill); st.spill = 0; const b = SV.$('sol_spill'); if (b) b.textContent = 'Spill av dagen'; return; }
    st.min += 10; r.value = String(st.min); oppdater();
  }, 90);
}

function skrog(pkt) {
  const p = pkt.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const kryss = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const halv = l => { const u = []; for (const x of l) { while (u.length > 1 && kryss(u[u.length - 2], u[u.length - 1], x) <= 0) u.pop(); u.push(x); } u.pop(); return u; };
  return halv(p).concat(halv(p.reverse()));
}
function kompass(inn, p) {
  const C = 220, R = 176;
  const xy = (az, alt) => { const r = R * (1 - Math.max(alt, 0) / 90); return [C + r * Math.sin(az * RAD), C - r * Math.cos(az * RAD)]; };
  const bue = iso => { const d = []; for (let m = 0; m < 1440; m += 10) { const q = pos(fraVegg(iso, m), inn.lat, inn.lon); if (q.alt >= 0) d.push([m, ...xy(q.az, q.alt)]); } return d; };
  const linje = d => d.map((q, i) => (i ? 'L' : 'M') + q[1].toFixed(1) + ' ' + q[2].toFixed(1)).join('');
  const aar = st.dato.slice(0, 4);
  const g = [];
  g.push(s('circle', { cx: C, cy: C, r: R, class: 'k-himmel' }));
  for (const a of [30, 60]) g.push(s('circle', { cx: C, cy: C, r: R * (1 - a / 90), class: 'k-ring' }), s('text', { x: C + 4, y: C - R * (1 - a / 90) - 3, class: 'k-liten' }, a + '°'));
  if (skjermet(inn)) {
    const d = []; for (let a = 0; a < 360; a += 1) d.push(xy(a, skjul(a, inn)));
    const ring = d.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('') + 'Z';
    g.push(s('path', { d: `M${C - R} ${C}A${R} ${R} 0 1 0 ${C + R} ${C}A${R} ${R} 0 1 0 ${C - R} ${C}Z` + ring, 'fill-rule': 'evenodd', class: 'k-hinder' }));
  }
  for (const t of inn.horisont ? inn.horisont.topper : []) { const [x, y] = xy(t.az, skjul(t.az, inn)), v = x < C; g.push(s('text', { x: x + (v ? 7 : -7), y: y + 4, 'text-anchor': v ? 'start' : 'end', class: 'k-liten k-topp' }, t.navn)); }
  HIMMEL.forEach((n, i) => { const a = i * 45 * RAD, r = R + 20; g.push(s('text', { x: C + r * Math.sin(a), y: C - r * Math.cos(a) + 5, 'text-anchor': 'middle', class: i % 2 ? 'k-liten' : 'k-himmelretning' }, n)); });
  g.push(s('path', { d: linje(bue(aar + '-06-21')), class: 'k-ref' }), s('path', { d: linje(bue(aar + '-12-21')), class: 'k-ref' }));
  const dag = bue(st.dato);
  g.push(s('path', { d: linje(dag), class: 'k-bane' }));
  /* lavt på himmelen står klokkeslettet på innsiden, ellers treffer det himmelretningene */
  for (const [m, x, y] of dag) if (m % 180 === 0) {
    const inne = Math.hypot(x - C, y - C) > R - 46, v = (x < C) !== inne;
    g.push(s('circle', { cx: x, cy: y, r: 3, class: 'k-time' }), s('text', { x: x + (v ? -8 : 8), y: y + (inne && y > C ? -5 : 4), 'text-anchor': v ? 'end' : 'start', class: 'k-liten' }, kl(m)));
  }
  /* huset, sett ovenfra. Nederste kant er forsiden når forsiden vender mot sør. */
  const rot = (inn.forside == null ? 180 : inn.forside) - 180, c = Math.cos(rot * RAD), si = Math.sin(rot * RAD);
  const B = 46, D = 32, hj = [[-B, -D], [B, -D], [B, D], [-B, D]].map(([x, y]) => [C + x * c - y * si, C + x * si + y * c]);
  const oppe = synlig(p, inn);
  if (oppe && p.alt > 0.5) {
    const L = Math.min(96, 22 / Math.tan(p.alt * RAD)), dx = -L * Math.sin(p.az * RAD), dy = L * Math.cos(p.az * RAD);
    g.push(s('path', { d: 'M' + skrog(hj.concat(hj.map(q => [q[0] + dx, q[1] + dy]))).map(q => q.map(v => v.toFixed(1)).join(' ')).join('L') + 'Z', class: 'k-skygge' }));
  }
  g.push(s('path', { d: 'M' + hj.map(q => q.map(v => v.toFixed(1)).join(' ')).join('L') + 'Z', class: 'k-hus' }));
  const mv = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], m1 = mv(hj[0], hj[3]), m2 = mv(hj[1], hj[2]);
  g.push(s('path', { d: `M${m1.map(v => v.toFixed(1)).join(' ')}L${m2.map(v => v.toFixed(1)).join(' ')}`, class: 'k-mone' }));
  /* sidene i rekkefølge forside, venstre, bak, høyre (sett ovenfra med klokka fra forsiden) */
  const kanter = [[3, 2], [0, 3], [1, 0], [2, 1]];
  kanter.forEach(([a, b], i) => { if (oppe && vinkel(p.az, norm(180 + rot + i * 90)) < 88) g.push(s('path', { d: `M${hj[a].map(v => v.toFixed(1)).join(' ')}L${hj[b].map(v => v.toFixed(1)).join(' ')}`, class: 'k-sol' })); });
  if (inn.forside != null) { const q = mv(hj[3], hj[2]), r = 14; g.push(s('text', { x: q[0] + r * Math.sin(inn.forside * RAD), y: q[1] - r * Math.cos(inn.forside * RAD) + 4, 'text-anchor': 'middle', class: 'k-liten k-fram' }, 'foran')); }
  if (p.alt > -0.833) { const [x, y] = xy(p.az, p.alt); g.push(s('circle', { cx: x, cy: y, r: 19, class: 'k-glod' }), s('circle', { cx: x, cy: y, r: 11, class: 'k-solskive' + (oppe ? '' : ' skjult') })); }
  return s('svg', { viewBox: '0 0 440 440', role: 'img', 'aria-label': p.alt > 0 ? `Sola står i ${himmelnavn(p.az)}, ${Math.round(p.alt)} grader over horisonten` : 'Sola er under horisonten' }, g);
}
function tallene(inn, p) {
  const t = tider(st.dato, inn.lat, inn.lon), skj = skjermet(inn), H = skj ? solPaa(st.dato, inn) : null, i2 = tider(flyttDato(st.dato, -1), inn.lat, inn.lon);
  const endr = t.lengde - i2.lengde, sek = Math.round(Math.abs(endr) * 60);
  const oppe = synlig(p, inn), retning = ms => pos(ms, inn.lat, inn.lon).az;
  const status = p.alt < -0.833 ? (p.alt > -6 ? 'Skumring' : 'Mørkt ute') : !oppe ? SV.stor('bak ' + bak(p.az, inn)) : `I ${himmelnavn(p.az)}, ${nb(p.alt)}° opp`;
  const par = (navn, verdi, ekstra) => h('div', { class: 'tall' }, h('span', { text: navn }), h('b', { text: verdi }), ekstra ? h('small', { text: ekstra }) : null);
  return [
    h('div', { class: 'sheet tallark' },
      par('Sola kl. ' + kl(st.min), status, oppe && p.alt > 1 ? `5 m høy vegg kaster ${nb(Math.round(5 / Math.tan(p.alt * RAD) * 10) / 10)} m skygge` : null),
      ...(H && t.opp ? H.opp ? [
        par('Når huset', kl(veggMin(H.opp)), H.opp - t.opp > 90000 ? `over ${bak(retning(H.opp), inn)}. Sola står opp ${kl(veggMin(t.opp))}` : null),
        par('Forsvinner', kl(veggMin(H.ned)), t.ned - H.ned > 90000 ? `bak ${bak(retning(H.ned), inn)}. Sola går ned ${kl(veggMin(t.ned))}` : null),
        par('Sol på huset', varighet(H.lengde), H.perioder.length > 1 ? H.perioder.map(q => kl(veggMin(q[0])) + '–' + kl(veggMin(q[1]))).join(', ') : null)
      ] : [par('Sol på huset', 'Ingen', `Sola er oppe ${kl(veggMin(t.opp))}–${kl(veggMin(t.ned))}, men kommer ikke over fjellet`)] : [
        par('Opp', t.opp ? kl(veggMin(t.opp)) : '–'),
        par('Ned', t.ned ? kl(veggMin(t.ned)) : '–')]),
      par('Lengde på dagen', varighet(t.lengde), (endr >= 0 ? '+' : '−') + (sek >= 60 ? Math.floor(sek / 60) + ' min ' : '') + (sek % 60) + ' s fra dagen før'),
      par('Høyest', `${nb(t.toppAlt)}° kl. ${kl(veggMin(t.topp))}`))
  ];
}
function veggrader(inn, p) {
  const rader = (st.vegger || []).map(x => {
    const naa = synlig(p, inn) && vinkel(p.az, x.az) < 88;
    return h('div', { class: 'veggrad' },
      h('div', null, h('b', { text: sideNavn(x, inn) }), h('span', { class: 'meta', text: x.min ? varighet(x.min) + ' · ' + x.perioder.map(q => kl(q[0]) + '–' + kl(q[1])).join(', ') : 'Ingen sol denne dagen' })),
      h('div', { class: 'dogn', role: 'img', 'aria-label': x.perioder.map(q => 'sol fra ' + kl(q[0]) + ' til ' + kl(q[1])).join(', ') || 'ingen sol' },
        x.perioder.map(q => h('i', { class: naa ? 'naa' : '', style: `left:${(q[0] / 14.4).toFixed(2)}%;width:${((q[1] - q[0]) / 14.4).toFixed(2)}%` })),
        h('u', { style: `left:${(st.min / 14.4).toFixed(2)}%` })));
  });
  rader.push(h('div', { class: 'veggrad akse', 'aria-hidden': 'true' }, h('span'), h('div', { class: 'dogn-akse' }, [0, 6, 12, 18, 24].map(x => h('span', { style: `left:${x / 24 * 100}%`, text: String(x).padStart(2, '0') })))));
  return rader;
}
/* Året regnes én gang per plassering, ikke hver gang datoen dras. */
const aarMinne = { nokkel: '', dager: null };
function aarSol(aar, inn) {
  const n = JSON.stringify([aar, inn]);
  if (aarMinne.nokkel !== n) { aarMinne.nokkel = n; aarMinne.dager = Array.from({ length: dagerIAar(aar) }, (_, d) => solPaa(flyttDato(aar + '-01-01', d), inn, 4).perioder.map(q => q.map(veggMin))); }
  return aarMinne.dager;
}
function tegnAar() {
  const el = SV.$('sol_aar'); if (!el) return;
  const W = Math.max(280, el.clientWidth || 640), H = 230, v = 30, b = 22, o = 8, inn = innst();
  const aar = Number(st.dato.slice(0, 4)), n = dagerIAar(aar);
  const X = d => v + d / (n - 1) * (W - v - 8), Y = m => o + m / 1440 * (H - o - b);
  const oppL = [], nedL = [];
  let lengst = null, kortest = null;
  for (let d = 0; d < n; d += 1) {
    const iso = flyttDato(aar + '-01-01', d), t = tider(iso, inn.lat, inn.lon);
    if (!lengst || t.lengde > lengst.l) lengst = { l: t.lengde, iso };
    if (!kortest || t.lengde < kortest.l) kortest = { l: t.lengde, iso };
    if (!t.opp) continue;
    oppL.push(X(d).toFixed(1) + ' ' + Y(veggMin(t.opp)).toFixed(1)); nedL.push(X(d).toFixed(1) + ' ' + Y(veggMin(t.ned)).toFixed(1));
  }
  const g = [s('rect', { x: v, y: o, width: W - v - 8, height: H - o - b, class: 'a-natt' }),
    s('path', { d: 'M' + oppL.concat(nedL.reverse()).join('L') + 'Z', class: 'a-dag' + (skjermet(inn) ? ' a-bak' : '') })];
  if (skjermet(inn)) { const b2 = ((W - v - 8) / (n - 1) + 0.4).toFixed(2); g.push(s('path', { class: 'a-dag', d: aarSol(aar, inn).map((l, d) => l.map(q => `M${(X(d) - b2 / 2).toFixed(1)} ${Y(q[0]).toFixed(1)}h${b2}V${Y(q[1]).toFixed(1)}h-${b2}z`).join('')).join('') })); }
  for (const t of [6, 12, 18]) g.push(s('line', { x1: v, x2: W - 8, y1: Y(t * 60), y2: Y(t * 60), class: 'a-linje' }));
  for (const t of [0, 6, 12, 18, 24]) g.push(s('text', { x: v - 6, y: Y(t * 60) + 4, 'text-anchor': 'end', class: 'a-tekst' }, String(t).padStart(2, '0')));
  MND.forEach((m, i) => { if (W < 480 && i % 2) return; g.push(s('text', { x: X(dagNr(`${aar}-${String(i + 1).padStart(2, '0')}-15`)), y: H - 5, 'text-anchor': 'middle', class: 'a-tekst' }, m)); });
  const x = X(dagNr(st.dato));
  g.push(s('line', { x1: x, x2: x, y1: o, y2: H - b, class: 'a-naa' }));
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': `Soloppgang og solnedgang gjennom ${aar}. Lengste dag ${varighet(lengst.l)}, korteste ${varighet(kortest.l)}.` }, g);
  svg.addEventListener('click', e => {
    const r = svg.getBoundingClientRect(), d = Math.round(((e.clientX - r.left) / r.width * W - v) / (W - v - 8) * (n - 1));
    st.dato = flyttDato(aar + '-01-01', Math.max(0, Math.min(n - 1, d)));
    SV.$('sol_dato').value = st.dato; SV.$('sol_dag').value = String(dagNr(st.dato)); oppdater();
  });
  const dm = iso => Number(iso.slice(8)) + '. ' + MND[Number(iso.slice(5, 7)) - 1];
  el.replaceChildren(h('p', { class: 'small' }, 'Lengste dag ', h('b', { text: varighet(lengst.l) }), ` (${dm(lengst.iso)}), korteste `, h('b', { text: varighet(kortest.l) }), ` (${dm(kortest.iso)}).`), svg);
}
let tegneTid = 0;
window.addEventListener('resize', () => { clearTimeout(tegneTid); tegneTid = setTimeout(tegnAar, 120); });

function redigerSol() {
  const m = S.meta.sol || {}, inn = innst();
  const v = { forside: m.forside, lat: m.lat, lon: m.lon };
  HIMMEL.forEach((_, i) => { v['h' + i] = inn.hinder[i] || null; });
  openForm({
    title: 'Innstillinger for sol', values: v,
    fields: [
      { key: 'forside', label: 'Retningen forsiden vender mot (kompassgrader)', type: 'number', hint: 'Stå med ryggen mot forsiden, hold telefonen flatt og les av kompasset. 180 er rett sør, 270 er rett vest. Forsiden er også nederste kant på plantegningen.' },
      { key: 'lat', label: 'Breddegrad', type: 'number', half: true, hint: 'Valgfritt. For eksempel 59,9.' },
      { key: 'lon', label: 'Lengdegrad', type: 'number', half: true, hint: 'Valgfritt. For eksempel 10,8.' },
      ...HIMMEL.map((n, i) => ({ key: 'h' + i, label: 'Hindring mot ' + HIMMELNAVN[i] + ' (grader)', type: 'number', half: true, hint: i === 0 ? 'Høyden på fjell, trær eller hus sett fra tomta. En knyttneve på strak arm er omtrent 10 grader.' : undefined }))],
    onSave: x => write('meta', 'sol', {
      ...SV.clone(m),
      forside: x.forside == null ? null : norm(x.forside), lat: x.lat, lon: x.lon,
      hinder: HIMMEL.map((_, i) => Math.max(0, Math.min(80, x['h' + i] || 0))), oppdatert: today()
    })
  });
}

SV.views.sol = vSol;
SV.eksport.push(D => {
  const inn = innst(), t = tider(today(), inn.lat, inn.lon);
  const L = ['## Solforhold', `Posisjon: ${nb2(inn.lat)}° N, ${nb2(inn.lon)}° Ø${inn.egen ? '' : ' (omtrentlig, Bergen)'}.`,
    inn.forside == null ? 'Husets retning er ikke lagt inn.' : `Forsiden vender mot ${himmelnavn(inn.forside)} (${Math.round(inn.forside)}°).`];
  if (t.opp) L.push(`I dag: sol opp ${kl(veggMin(t.opp))}, ned ${kl(veggMin(t.ned))}, dagslengde ${varighet(t.lengde)}.`);
  const hi = inn.hinder.map((x, i) => x ? HIMMELNAVN[i] + ' ' + x + '°' : '').filter(Boolean);
  if (inn.horisont) { const H = solPaa(today(), inn); L.push(`Fjellene rundt er med${inn.horisont.topper.length ? ' (' + inn.horisont.topper.map(x => `${x.navn} ${Math.round(skjul(x.az, inn))}° mot ${himmelnavn(x.az)}`).join(', ') + ')' : ''}. ` + (H.opp ? `I dag når sola huset ${kl(veggMin(H.opp))}–${kl(veggMin(H.ned))}, ${varighet(H.lengde)}.` : 'I dag når ikke sola fram.')); }
  if (hi.length) L.push('Hindringer: ' + hi.join(', ') + '.');
  return L;
});
})();
