/* Kartet øverst på Nett: ett felt av celler fra varmt (sterkt signal) til kaldt (svakt) over hele etasjen, og bølger ut fra hvert wifi-punkt.
   Feltet er regnet ut fra avstand, vegger og dekker, og rettet så et målt rom viser det som er målt. Målt og regnet står alltid med hver sin tekst.
   Veggene er fra kart.js, som på Plan. Feltet og bølgene er små rastere som skaleres opp, og ligger under veggene og skriften. */
(() => {
'use strict';
const SV = window.SV, { S, ui, h, s, btn, rw, liste, nb } = SV, { hjorner, inni, areal, harPlan } = SV.geo, M = SV.kart.M;
const st = ui.nettkart = { etasje: '', valgt: null };
const tall = v => typeof v === 'number' && Number.isFinite(v), dbmTekst = v => `${nb(v)} dBm`, kort = e => (e === 'Kjeller / sokkel' ? 'Sokkel' : e), erNode = n => n.type === 'Ruter' || n.type === 'Wifi-node';
const tegnet = e => liste('rom').filter(r => r.etasje === e && harPlan(r)).map(r => ({ r, ...r.plan }));
const etasjer = () => SV.ETASJER.filter(e => e !== 'Ikke plassert' && tegnet(e).length && (e !== 'Ute' || liste('nett').some(n => (S.rom[n.romId] || {}).etasje === 'Ute') || liste('nettmal').some(m => (S.rom[m.romId] || {}).etasje === 'Ute')));

/* ---------- regnestykket ---------- */
/* Signalet faller med avstanden, og litt til for hver vegg og hvert dekke på veien, etter hva de er laget av (vegg.js). */
const NOK = 3, TILPASS = 6, GROVT = 7, RUTE = 0.1, NAER = 0.8, REKKER = 4, HULL = { 1: 'dor', 2: 'apning' };
function midt(q) {
  let b = null; for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) { const x = q.x + q.b * i / 12, y = q.y + q.d * j / 12; if (!inni(q, x, y)) continue; const a = Math.hypot((x - q.x) / q.b - 0.5, (y - q.y) / q.d - 0.5); if (!b || a < b.a) b = { x, y, a }; }
  return b || { x: q.x + q.b / 2, y: q.y + q.d / 2 };
}
const gulv = e => { const x = ((S.meta.bygg || {}).etasjer || []).find(y => y.navn === e); return x && tall(x.gulv) ? x.gulv : SV.ETASJER.filter(y => y !== 'Ute').indexOf(e) * 2.6; };
/* Hvilket rom hver rute på 10 cm ligger i, og hvor det er dør eller åpning i veggen, så det signalet går gjennom kan telles fort */
function romrute(os, e) {
  const p = os.flatMap(hjorner), x0 = Math.min(...p.map(q => q[0])), y0 = Math.min(...p.map(q => q[1])), n = Math.ceil((Math.max(...p.map(q => q[0])) - x0) / RUTE) + 1, m = Math.ceil((Math.max(...p.map(q => q[1])) - y0) / RUTE) + 1, d = new Uint16Array(n * m), hull = new Uint8Array(n * m);
  os.forEach((q, k) => { const i0 = Math.floor((q.x - x0) / RUTE), j0 = Math.floor((q.y - y0) / RUTE); for (let j = j0; j <= j0 + q.d / RUTE + 1 && j < m; j++) for (let i = i0; i <= i0 + q.b / RUTE + 1 && i < n; i++) if (!d[j * n + i] && inni(q, x0 + (i + 0.5) * RUTE, y0 + (j + 0.5) * RUTE)) d[j * n + i] = k + 1; });
  for (const a of liste('apninger')) {
    if (a.etasje !== e || a.type === 'vindu' || ![a.x1, a.y1, a.x2, a.y2].every(tall)) continue; const b = SV.kart.bandet(a, os), k = a.type === 'dør' ? 1 : 2;
    for (let u = 0; u <= b.l; u += RUTE / 2) for (let v = b.lo - RUTE; v <= b.hi + RUTE; v += RUTE / 2) { const [x, y] = b.p(u, v), i = Math.floor((x - x0) / RUTE), j = Math.floor((y - y0) / RUTE); if (i >= 0 && j >= 0 && i < n && j < m) hull[j * n + i] = k; }
  }
  const ved = (l, x, y) => { const i = Math.floor((x - x0) / RUTE), j = Math.floor((y - y0) / RUTE); return i < 0 || j < 0 || i >= n || j >= m ? 0 : l[j * n + i]; }, K = os.length + 1;
  /* hva veggen mellom to rom er laget av */
  const mellom = Array(K * K).fill('vegg'); os.forEach((q, i) => os.forEach((r, j) => { mellom[(i + 1) * K + j + 1] = SV.vegg.type(q.r.id, r.r.id) || 'vegg'; }));
  return { rom: (x, y) => ved(d, x, y), hull: (x, y) => ved(hull, x, y), mellom: (a, b) => mellom[a * K + b], ytter: SV.vegg.ytter(e) };
}
/* Kaller tell(hva) for hver vegg på veien. Er det en dør eller åpning der strålen går, teller den i stedet. */
function gjennom(a, x1, y1, g, tell) {
  const n = Math.ceil(Math.hypot(x1 - a.x, y1 - a.y) / RUTE) || 1; let sist = 0, aapent = 0, luft = 0;
  for (let i = 0; i <= n; i++) {
    const x = a.x + (x1 - a.x) * i / n, y = a.y + (y1 - a.y) * i / n, q = g.rom(x, y), o = g.hull(x, y);
    if (!q) { luft++; if (o > aapent) aapent = o; continue; }
    if (sist && sist !== q) { const hva = HULL[Math.max(aapent, o)]; if (hva) tell(hva); else if (g.ytter && luft * RUTE > 0.8) { tell(g.ytter); tell(g.ytter); } else tell(g.mellom(sist, q)); }
    sist = q; aapent = o; luft = 0;
  }
}
/* Noden en måling var koblet til. Feltet er de siste tegnene i MAC-adressen, som også står i «merke» på enheten. */
const rens = v => String(v || '').toLowerCase().replace(/[^a-z0-9]/g, '');
function nodeFor(m, noder) {
  const k = rens(m.node); if (k.length < 3) return null; const like = n => rens(n.n.navn) === k || String(n.n.merke || '').split(/[\s,;()]+/).map(rens).some(d => d.length > 2 && (d.endsWith(k) || k.endsWith(d)));
  const l = noder.filter(like); return l.length === 1 ? l[0] : null;
}
/* Målingene som gjelder i et rom: alle med eget sted, men bare den nyeste der det er målt flere ganger. En måling uten sted regnes midt i rommet, og gjelder til det er målt på nytt. */
const naar = m => (m.dato || '') + ' ' + (m.tid || '');
function gjelder(q) {
  const ut = []; for (const m of liste('nettmal').filter(m => m.romId === q.r.id && tall(m.dbm)).sort((a, b) => (naar(b) > naar(a) ? 1 : naar(b) < naar(a) ? -1 : 0))) {
    const fast = SV.geo.harPos(m), p = fast ? { x: q.x + m.pos.x * q.b, y: q.y + m.pos.y * q.d } : midt(q); if (fast ? ut.some(o => o.fast && Math.hypot(o.x - p.x, o.y - p.y) < 0.7) : ut.length) continue;
    ut.push({ id: q.r.id, mal: m.id, e: q.r.etasje, dbm: m.dbm, m, fast, naer: fast ? 0.3 : NAER, ...p });
  }
  return ut;
}
/* Rette dempingen etter målingene: minste kvadraters vei mellom målingene og tallene i vegg.js. Det som er lite målt, blir stående nær tallet sitt. */
function tilpass(l, noder) {
  const db = { ...SV.vegg.DB }; if (l.length < TILPASS) return db;
  const typer = [...new Set(l.flatMap(m => Object.keys(m.gang.get(m.node).ant)))].filter(k => k !== 'dor' && k !== 'apning'), N = 1 + noder.length + typer.length, A = Array.from({ length: N }, () => new Float64Array(N + 1));
  for (const m of l) { const g = m.gang.get(m.node), r = [1, ...noder.map(n => +(n === m.node)), ...typer.map(k => -(g.ant[k] || 0))], y = m.dbm - styrke(g, db); for (let i = 0; i < N; i++) { for (let j = 0; j < N; j++) A[i][j] += r[i] * r[j]; A[i][N] += r[i] * y; } }
  for (let i = 0; i < N; i++) A[i][i] += i === 0 ? 0.01 : i <= noder.length ? 0.7 : 1.5;
  for (let i = 0; i < N; i++) { let p = i; for (let j = i + 1; j < N; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j; [A[i], A[p]] = [A[p], A[i]]; for (let j = 0; j < N; j++) if (j !== i) { const f = A[j][i] / A[i][i]; for (let k = i; k <= N; k++) A[j][k] -= f * A[i][k]; } }
  typer.forEach((k, i) => { const v = 1 + noder.length + i; db[k] = Math.max(0.5, Math.min(40, db[k] + A[v][N] / A[v][v])); }); return db;
}
const styrke = (g, db) => { let v = g.luft; for (const k in g.ant) v -= g.ant[k] * db[k]; return v; };
let minne = null;
function modell() {
  if (minne && minne.nr === SV.dataNr) return minne; const rom = {}, rute = {}, z = {}, alle = etasjer().filter(e => e !== 'Ute'), snitt = l => l.reduce((a, x) => a + x, 0) / l.length;
  for (const e of alle) { rom[e] = tegnet(e); rute[e] = romrute(rom[e], e); z[e] = gulv(e); }
  /* en node uten fast plass regnes fra midten av rommet sitt */
  const noder = liste('nett').filter(erNode).map(n => { const q = alle.flatMap(e => rom[e]).find(o => o.r.id === n.romId), p = q && SV.sted(n); return q ? { n, id: n.id, e: q.r.etasje, ...(p || midt(q)), omtrent: !p, flytt: 0 } : null; }).filter(Boolean);
  const dekker = (a, b) => { const [i, j] = [alle.indexOf(a), alle.indexOf(b)].sort((x, y) => x - y); return alle.slice(i + 1, j + 1).map(e => { const d = SV.vegg.dekke(e); return d ? 'dekke-' + d : 'dekke'; }); }, imellom = Object.fromEntries(alle.map(a => [a, Object.fromEntries(alle.map(b => [b, dekker(a, b)]))]));
  const luft = (n, e, x, y) => -40 - 24 * Math.log10(Math.max(1, Math.hypot(n.x - x, n.y - y, z[n.e] - z[e])));
  const raa = (n, e, x, y, db) => { let v = luft(n, e, x, y); for (const k of imellom[n.e][e]) v -= db[k]; gjennom(n, x, y, rute[e], k => { v -= db[k]; }); return v; };
  const telt = (n, e, x, y) => { const ant = {}, en = k => { ant[k] = (ant[k] || 0) + 1; }; imellom[n.e][e].forEach(en); gjennom(n, x, y, rute[e], en); return { luft: luft(n, e, x, y), ant }; };
  const malt = alle.flatMap(e => rom[e].flatMap(gjelder)), foer = SV.vegg.DB;
  for (const m of malt) { m.gang = new Map(noder.map(o => [o, telt(o, m.e, m.x, m.y)])); m.node = nodeFor(m.m, noder) || noder.reduce((a, o) => (!a || styrke(m.gang.get(o), foer) > styrke(m.gang.get(a), foer) ? o : a), null); }
  /* først flyttes hver node så den passer med målingene som var koblet til den, så rettes resten rundt hvert målt rom */
  const lag = l => {
    const db = noder.length ? tilpass(l, noder) : foer, raaV = (m, n) => styrke(m.gang.get(n), db), avvik = m => m.dbm - raaV(m, m.node), felles = l.length ? snitt(l.map(avvik)) : 0, flytt = new Map(noder.map(n => { const o = l.filter(m => m.node === n).map(avvik); return [n, (o.reduce((a, x) => a + x, 0) + felles) / (o.length + 1)]; }));
    const rett = l.map(m => ({ ...m, r: m.dbm - Math.max(...noder.map(n => raaV(m, n) + flytt.get(n))) }));
    const verdi = (e, x, y, best) => { let sum = 0, vekt = 1 / REKKER ** 2; let naermest = null; for (const m of rett) { const a = Math.hypot(m.x - x, m.y - y, 3 * (z[m.e] - z[e])), d = a - m.naer; if (d <= 0) { if (!naermest || a < naermest.a) naermest = { a, dbm: m.dbm }; continue; } const w = 1 / (d * d); sum += w * m.r; vekt += w; } if (naermest) return naermest.dbm; return Math.max(-100, Math.min(-30, best + sum / vekt)); };
    return { flytt, verdi, db, ved: m => verdi(m.e, m.x, m.y, Math.max(...noder.map(n => raaV(m, n) + flytt.get(n)))) };
  };
  const har = !!(noder.length && malt.length), hel = lag(noder.length ? malt : []); for (const n of noder) n.flytt = hel.flytt.get(n);
  /* prøven: hvert målt rom regnes ut fra de andre */
  const bom = har && malt.length >= NOK ? snitt(malt.map(m => Math.abs(m.dbm - lag(malt.filter(o => o !== m)).ved(m)))) : null, niva = (n, e, x, y) => raa(n, e, x, y, hel.db) + n.flytt, verdi = (e, x, y) => hel.verdi(e, x, y, Math.max(...noder.map(n => niva(n, e, x, y))));
  const tallet = new Map(); if (har) for (const e of alle) for (const q of rom[e]) if (!malt.some(m => m.id === q.r.id)) { const m = midt(q); tallet.set(q.r.id, Math.round(verdi(e, m.x, m.y) / 5) * 5); }
  return (minne = { nr: SV.dataNr, har, noder, malt, bom, grovt: har && (bom == null || bom > GROVT), rom: tallet, niva, verdi, etasjer: alle, tegnet: rom, db: hel.db, tilpasset: har && malt.length >= TILPASS ? malt.length : 0, demping: (a, b, e) => { let v = 0; gjennom(a, b.x, b.y, rute[e], k => { v += hel.db[k]; }); return v; } });
}

/* ---------- feltet og bølgene ---------- */
const STERK = -45, SVAK = -85, RUTER = 9000;
const hex = f => [1, 3, 5].map(i => parseInt(f.slice(i, i + 2), 16)), farger = () => { const c = getComputedStyle(document.documentElement); return [1, 2, 3, 4, 5].map(i => hex(c.getPropertyValue('--nk-' + i).trim())); };
const farge = (dbm, f) => { const u = Math.max(0, Math.min(1, (dbm - SVAK) / (STERK - SVAK))) * 4, i = Math.min(3, Math.floor(u)); return f[i].map((c, k) => c + (f[i + 1][k] - c) * (u - i)); };
const lerretet = (n, m) => { const l = document.createElement('canvas'); l.width = n; l.height = m; return l; };
/* Rutene ligger i bildet slik det vises, og TIL gir stedet i meter. */
function raster(W, H, p) { const cm = Math.max(0.12, Math.sqrt(W * H / p / p / RUTER)); return { n: Math.max(8, Math.round(W / p / cm)), m: Math.max(8, Math.round(H / p / cm)) }; }
const mykt = (v, n, m) => { for (let k = 0; k < 7; k++) for (const [a, b, da, db] of [[m, n, n, 1], [n, m, 1, n]]) for (let j = 0; j < a; j++) { let f = v[j * da]; for (let i = 0; i < b; i++) { const c = j * da + i * db, her = v[c]; v[c] = (f + 2 * her + v[i < b - 1 ? c + db : c]) / 4; f = her; } } return v; };
/* Regnes én gang per etasje og størrelse, ikke hver gang siden tegnes */
const lagret = {}, husket = (hva, k, lag) => { const n = SV.dataNr + JSON.stringify(k); if (!lagret[hva] || lagret[hva].n !== n) lagret[hva] = { n, v: lag() }; return lagret[hva].v; };
function malFelt(l, e, { W, H, p, V, til }, os) {
  const a = modell(), D = Math.min(2, window.devicePixelRatio || 1), c = l.getContext('2d'), f = farger(), om = SV.kart.omrissFor(e), sti = hj => { hj.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](...V(x, y))); c.closePath(); };
  l.width = Math.round(W * D); l.height = Math.round(H * D); c.scale(D, D);
  if (!a.har || e === 'Ute') { for (const q of os) { const m = SV.nett.sisteFor(q.r.id); if (m && tall(m.dbm)) { c.beginPath(); sti(hjorner(q)); c.fillStyle = `rgb(${farge(m.dbm, f).map(Math.round)})`; c.fill(); } } return; }
  const { n, m } = raster(W, H, p), v = husket('felt', [e, W, H], () => { const u = new Float32Array(n * m); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) u[j * n + i] = a.verdi(e, ...til((i + 0.5) * W / n, (j + 0.5) * H / m)); return mykt(u, n, m); });
  const lite = lerretet(n, m), g = lite.getContext('2d'), b = g.createImageData(n, m); v.forEach((x, i) => { b.data.set(farge(x, f), i * 4); b.data[i * 4 + 3] = 255; }); g.putImageData(b, 0, 0);
  c.save(); c.beginPath(); if (om) sti(om); else for (const q of os) sti(hjorner(q)); c.clip(); c.imageSmoothingQuality = 'high';
  /* feltet svakt i bunnen, og cellene fra varmekartet oppå, sekskanter eller ruter etter det som er valgt der. De går i ett over hele etasjen. */
  c.globalAlpha = 0.45; c.drawImage(lite, 0, 0, W, H); c.globalAlpha = 1; const cel = SV.varme.celler(e, { lag: 'nett', rom: new Map() }), dx = SV.varme.SIDE * p, dy = cel.form === 'ruter' ? dx : dx * Math.sqrt(3) / 2, form = { form: cel.form, r: cel.r * p };
  for (let j = 0, y = dy / 2; y < H + dy; j++, y += dy) for (let x = (j % 2 && cel.form !== 'ruter' ? 0 : dx / 2); x < W + dx; x += dx) { const i = Math.min(m - 1, Math.floor(y / H * m)) * n + Math.min(n - 1, Math.floor(x / W * n)); c.fillStyle = `rgb(${farge(v[i], f).map(Math.round)})`; SV.varme.celle(c, { x, y }, form); c.fill(); }
  c.restore();
}
/* Bølgene: ringer som er lyse foran og mørke bak, svakere der signalet er svakere. Hvert wifi-punkt har sin egen takt. */
const RING = 2.1, rolig = matchMedia('(prefers-reduced-motion: reduce)');
let bolge = null, stoppet = false, synlig = true, ramme = 0, sist = 0, tid = 1.4, vakt = null; try { stoppet = localStorage.getItem('hus.nettbolger') === 'av'; } catch { /* privat vindu */ }
function lagBolger(l, e, { W, H, p, til }, kilder, os) {
  const a = modell(), { n, m } = raster(W, H, p), om = SV.kart.omrissFor(e), inne = (x, y) => (om ? inni({ hjorner: om }, x, y) : os.some(q => inni(q, x, y))); l.width = n; l.height = m;
  const { k, ruter } = husket('bolger', [e, W, H, kilder.map(o => o.id)], () => {
  const sted = [], ruter = []; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const q = til((i + 0.5) * W / n, (j + 0.5) * H / m); if (inne(...q)) { sted.push(q); ruter.push(j * n + i); } }
  return { ruter, k: kilder.map((o, i) => ({ takt: 2.6 + 0.8 * (i % 4), fase: i * 0.37, d: Float32Array.from(sted, q => Math.hypot(q[0] - o.x, q[1] - o.y) / RING), s: Float32Array.from(sted, q => Math.max(0, Math.min(1, ((a.har ? a.niva(o, e, ...q) : a.niva(o, e, ...q) - 12) + 84) / 38)) ** 1.5 * (o.e === e ? 1 : 0.6)) })) };
  });
  bolge = { l, n, m, k, ruter, b: l.getContext('2d').createImageData(n, m) }; tegnBolger(); synlig = true; if (vakt) vakt.disconnect(); if (window.IntersectionObserver) { vakt = new IntersectionObserver(x => { synlig = x[x.length - 1].isIntersecting; driv(); }); vakt.observe(l); } driv();
}
const PULS = Float32Array.from({ length: 512 }, (_, i) => { const u = i / 512, lys = (u - 0.78) / 0.1, bak = (u - 0.52) / 0.14; return Math.exp(-lys * lys) - 0.45 * Math.exp(-bak * bak); });
function tegnBolger() {
  const { l, k, ruter, b } = bolge, d = b.data;
  for (let r = 0; r < ruter.length; r++) {
    let v = 0; for (const o of k) { const s = o.s[r]; if (s < 0.02) continue; let u = o.d[r] - tid / o.takt - o.fase; v += s * PULS[Math.floor((u - Math.floor(u)) * 512)]; }
    const i = ruter[r] * 4, c = v > 0 ? 255 : 20; d[i] = d[i + 1] = d[i + 2] = c; d[i + 3] = Math.min(0.8, v > 0 ? v * 0.7 : -v * 0.4) * 255;
  }
  l.getContext('2d').putImageData(b, 0, 0);
}
const gaar = () => !!bolge && bolge.l.isConnected && !stoppet && !rolig.matches && synlig && !document.hidden && bolge.k.length > 0;
function driv() { if (ramme || !bolge) return; sist = 0; ramme = requestAnimationFrame(slag); }
function slag(naa) {
  ramme = 0; if (!gaar()) { if (bolge && !bolge.l.isConnected) { bolge = null; if (vakt) vakt.disconnect(); } return; }
  if (!sist) sist = naa; else if (naa - sist >= 32) { tid += Math.min(0.1, (naa - sist) / 1000); sist = naa; tegnBolger(); }
  ramme = requestAnimationFrame(slag);
}
document.addEventListener('visibilitychange', driv);
/* egne objekter: leses .matches på det samme i sløyfen, kommer ikke varselet i Chromium */
for (const k of ['(prefers-reduced-motion: reduce)', '(prefers-color-scheme: dark)']) matchMedia(k).addEventListener('change', () => { if (ui.view === 'nett') SV.render(); });

/* ---------- tegningen ---------- */
const velg = v => { st.valgt = v; SV.render(); const p = SV.$('nk_panel'); if (v && p) p.scrollIntoView({ block: 'nearest' }); };
/* en gruppe i tegningen som virker som en knapp, med finger, mus og tastatur */
function trykk(id, navn, fn, valgt, a, ...inn) {
  const g = s('g', { id, tabindex: 0, role: 'button', 'aria-label': navn, ...(valgt == null ? {} : { 'aria-pressed': String(valgt) }), ...a }, ...inn);
  g.addEventListener('click', fn); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(null); } }); return g;
}
const kobling = n => (n.kobling === 'kabel' || n.kobling === 'fiber' ? 'fast' : n.kobling === 'wifi' ? 'wifi' : 'ukjent'), medHva = n => ({ kabel: 'med kabel', fiber: 'med fiber', wifi: 'over wifi' }[n.kobling] || 'men koblingen er ukjent');
const apneEnhet = n => (ui.readOnly ? velg({ enheter: [n.id] }) : SV.nett.rediger(n.id));
const FRA = e => ({ 'Kjeller / sokkel': 'sokkelen', Loft: 'loftet' }[e] || e);
function tegning(e, runde = null) {
  const os = tegnet(e), t = SV.kart.ytter() + 0.15, hj = os.flatMap(hjorner).concat(SV.kart.omrissFor(e) || []), x0 = Math.min(...hj.map(p => p[0])) - t, y0 = Math.min(...hj.map(p => p[1])) - t, B = Math.max(...hj.map(p => p[0])) + t - x0, D = Math.max(...hj.map(p => p[1])) + t - y0;
  /* et bredt hus legges på høykant på telefon, som på Plan */
  const smal = innerWidth <= 760, snudd = smal && B > D * 1.12, bredt = Math.min(innerWidth - (smal ? 26 : 60), 1000), [b, d] = snudd ? [D, B] : [B, D], p = Math.min(bredt / b, (smal ? 560 : 520) / d), W = b * p, H = d * p;
  const V = (x, y) => (snudd ? [W - (y - y0) * p, (x - x0) * p] : [(x - x0) * p, (y - y0) * p]), til = (u, v) => (snudd ? [v / p + x0, (W - u) / p + y0] : [u / p + x0, v / p + y0]), a = modell(), mal = { W, H, p, V, til }, apn = liste('apninger').filter(x => x.etasje === e), g = [];
  const maling = new Map(os.map(q => [q.r.id, SV.nett.sisteFor(q.r.id)]).filter(([, m]) => m && tall(m.dbm)));
  const felt = h('canvas', { class: 'nk-felt', 'aria-hidden': 'true' }), ringer = h('canvas', { class: 'nk-bolger', 'aria-hidden': 'true' }); if (a.har || maling.size) malFelt(felt, e, mal, os);
  const plan = s('g', { transform: `${snudd ? `translate(${W} 0) rotate(90) ` : ''}scale(${p / M}) translate(${-x0 * M} ${-y0 * M})`, style: `--u:${(M / p).toFixed(3)}` }, SV.kart.murer(e, os),
    os.map(q => s('path', { d: SV.kart.vei(hjorner(q)), class: `p-rom g-${SV.kart.gulv(q.r)}` })), SV.kart.delevegger(e, os), apn.map(x => SV.kart.apning(x, os)));
  /* enhetene som har plass her, og strekene mellom dem. En node uten fast plass står midt i rommet sitt, med stiplet kant. */
  const her = liste('nett').map(n => { const o = a.noder.find(q => q.id === n.id); return { n, o, s: SV.sted(n) || (o && { x: o.x, y: o.y }) }; }).filter(x => x.s && (S.rom[x.n.romId] || {}).etasje === e).map(x => { const [vx, vy] = V(x.s.x, x.s.y); return { ...x, x: Math.max(14, Math.min(W - 14, vx)), y: Math.max(14, Math.min(H - 14, vy)) }; }), paa = new Map(her.map(x => [x.n.id, x]));
  for (const x of her) { const f = paa.get(x.n.forelderId), over = S.nett[x.n.forelderId], opp = over && (S.rom[over.romId] || {}).etasje;
    if (f) g.push(s('path', { d: `M${x.x} ${x.y}L${f.x} ${f.y}`, class: 'nk-strek under' }), s('path', { d: `M${x.x} ${x.y}L${f.x} ${f.y}`, class: 'nk-strek ' + kobling(x.n) }));
    else if (over && opp && opp !== e) { /* bryter ut til siden og peker opp eller ned, etter hvor den andre etasjen er */
      const o = SV.ETASJER.indexOf(opp) > SV.ETASJER.indexOf(e) ? -1 : 1, x2 = x.x + (x.x > W / 2 ? -24 : 24), y2 = x.y + o * 13, d2 = `M${x.x} ${x.y}H${x2}V${y2}`; g.push(s('path', { d: d2, class: 'nk-strek under' }), s('path', { d: d2, class: 'nk-strek ' + kobling(x.n) }), s('path', { d: `M${x2 - 5} ${y2 - o * 5}L${x2} ${y2}L${x2 + 5} ${y2 - o * 5}`, class: 'nk-pil' })); } }
  /* står flere på samme sted, er det ruteren som gir navnet og bølgene, så en node, ellers bare antallet */
  const bunter = SV.samle(her, 26), rom = [], tekst = [], rang = x => (x.n.type === 'Ruter' ? 2 : x.o ? 1 : 0);
  for (const l of bunter) { l.ting.sort((x, y) => rang(y) - rang(x)); const f = l.ting[0]; l.hoved = l.ting.length === 1 || rang(f) ? f : null; if (l.hoved) { l.x = f.x; l.y = f.y; } }
  /* noder i etasjen over og under, eller de nærmeste om det ikke er noen der */
  const wifi = bunter.filter(l => l.hoved && l.hoved.o), avstand = o => Math.abs(a.etasjer.indexOf(o.e) - a.etasjer.indexOf(e)), andre = e === 'Ute' ? [] : a.noder.filter(o => o.e !== e), rekke = Math.max(1, wifi.length ? 1 : Math.min(...andre.map(avstand), 9));
  const fra = andre.filter(o => avstand(o) <= rekke).map(o => { const [x, y] = V(o.x, o.y); return { o, x: Math.max(14, Math.min(W - 14, x)), y: Math.max(14, Math.min(H - 14, y)) }; }).filter((x, i, l) => !l.some((y, j) => y.o.e === x.o.e && Math.hypot(x.x - y.x, x.y - y.y) < 26 && ((y.o.n.type === 'Ruter') - (x.o.n.type === 'Ruter') || i - j) > 0));
  if (!runde) lagBolger(ringer, e, mal, [...wifi.map(l => l.hoved.o), ...fra.map(x => x.o)], os);
  /* stedene det er målt */
  const maalt = a.malt.filter(m => m.e === e && m.fast).map(m => { const [x, y] = V(m.x, m.y); return { m, x, y }; });
  /* navnene på wifi-punktene: under merket om det er plass, ellers over eller ved siden av. Dørene og romnavnene skal helst være fri. */
  const opptatt = [...[...bunter, ...fra].map(l => ({ x: l.x, y: l.y, b: 17, h: 17 })), ...maalt.map(l => ({ x: l.x + 9, y: l.y, b: 15, h: 9 })), ...(runde ? runde.forslag : []).map(o => { const [x, y] = V(o.x, o.y); return { x, y, b: 15, h: 15 }; })], merkelapp = (x, y, navn, under, kl, r) => {
    const n2 = navn.length > 24 ? navn.slice(0, 23) + '…' : navn, hb = Math.max(n2.length * (kl ? 3.1 : 3.7), under.length * 3) + 4, hh = under ? 14 : 8, tx = Math.max(hb + 2, Math.min(W - hb - 2, x)); let best = null;
    const dekker = (l, X, Y) => l.reduce((n, o) => n + Math.max(0, hb + o.b - Math.abs(o.x - X)) * Math.max(0, hh + o.h - Math.abs(o.y - Y)) / 100, 0);
    for (const [X, Y] of [y + r + hh + 3, y - r - hh - 3, y + r + hh + 18, y - r - hh - 18].map(v => [tx, v]).concat([-1, 1].map(k => [x + k * (r + hb + 2), y]))) { const u = (Y - hh < 0 || Y + hh > H || X - hb < 0 || X + hb > W ? 9 : 0) + dekker(opptatt, X, Y) + dekker(helst, X, Y) * 0.6 + Math.abs(Y - y) / 60 + (X !== tx ? 0.9 : 0); if (!best || u < best.u) best = { u, tx: X, ty: Y }; }
    opptatt.push({ x: best.tx, y: best.ty, b: hb, h: hh }); return s('g', { class: 'nk-navn' + kl, transform: `translate(${best.tx.toFixed(1)} ${best.ty.toFixed(1)})` }, s('text', { y: under ? -1 : 4.5, 'text-anchor': 'middle' }, n2), under ? s('text', { y: 12, 'text-anchor': 'middle', class: 'nk-liten' }, under) : null);
  };
  const helst = [...apn.filter(o => o.type === 'dør' && [o.x1, o.y1, o.x2, o.y2].every(tall)).map(o => { const [x, y] = V((o.x1 + o.x2) / 2, (o.y1 + o.y2) / 2), l = Math.hypot(o.x2 - o.x1, o.y2 - o.y1) * p * 0.6; return { x, y, b: l, h: l }; }),
    ...os.map(q => { const hb = Math.max((q.r.navn || 'Rom').length * 3.9, 24), [x, y] = plass(q, V, opptatt, hb); return { x, y, b: hb, h: 15 }; })];
  const navn = [...wifi.map(l => merkelapp(l.x, l.y, l.hoved.n.navn || l.hoved.n.type, l.hoved.o.omtrent ? 'omtrent her' : '', '', 16)), ...(runde ? [] : fra).map(x => merkelapp(x.x, x.y, 'fra ' + FRA(x.o.e), '', ' fra', 11))];
  const hinder = opptatt.flatMap(o => (o.b < 18 ? [o] : Array.from({ length: Math.ceil(o.b / 8) + 1 }, (_, i, l) => ({ x: o.x - o.b + 2 * o.b * i / Math.ceil(o.b / 8), y: o.y }))));
  for (const q of os) {
    const alle = a.malt.filter(o => o.id === q.r.id), flere = alle.length > 1, tall_ = alle.map(o => o.dbm), fraTil = flere ? [Math.min(...tall_), Math.max(...tall_)] : null, m = maling.get(q.r.id), an = a.rom.get(q.r.id), navn = q.r.navn || 'Rom', valgt = !!st.valgt && st.valgt.rom === q.r.id;
    rom.push(trykk('nk_' + q.r.id, `${navn}, ${runde ? 'mål midt i rommet' : flere ? `${alle.length} målinger, fra ${dbmTekst(fraTil[0])} til ${dbmTekst(fraTil[1])}` : m ? `målt ${dbmTekst(m.dbm)}, ${SV.nett.signal(m.dbm).tekst} signal` : an != null ? `ikke målt, regnet til ca. ${dbmTekst(an)}` : 'ikke målt'}`, ev => { if (!runde) { velg(valgt ? null : { rom: q.r.id }); return; } const b = ev && ev.detail && ev.currentTarget.ownerSVGElement.getBoundingClientRect(), k = b ? til((ev.clientX - b.x) / b.width * W, (ev.clientY - b.y) / b.height * H) : [midt(q).x, midt(q).y]; runde.velg(q, k[0], k[1]); }, runde ? null : valgt, { class: 'nk-rom' + (valgt ? ' valgt' : ''), 'data-rom': q.r.id }, s('path', { d: 'M' + hjorner(q).map(([x, y]) => V(x, y).map(v => v.toFixed(1)).join(' ')).join('L') + 'Z' })));
    const k = hjorner(q).map(([x, y]) => V(x, y)), xs = k.map(c => c[0]), bx = Math.max(...xs) - Math.min(...xs), str = Math.max(10.5, Math.min(14, (bx - 8) / (navn.length * 0.57))), kutt = Math.max(3, Math.floor((bx - 6) / (str * 0.57))), n2 = navn.length > kutt ? navn.slice(0, kutt - 1) + '…' : navn, under = (flere ? [`${nb(fraTil[0])} til ${nb(fraTil[1])} målt`, `${alle.length} målinger`, `${alle.length} målt`] : m ? [dbmTekst(m.dbm) + ' målt', nb(m.dbm) + ' målt', nb(m.dbm)] : [an != null ? 'ca. ' + nb(an) : 'Ikke målt']).find(x => x.length * 6.3 < bx) || '', hb = Math.max(n2.length * str * 0.29, under.length * 3.3), [tx, ty] = plass(q, V, hinder, hb);
    tekst.push(s('g', { class: 'nk-tekst' + (m ? ' malt' : ''), transform: `translate(${tx.toFixed(1)} ${ty.toFixed(1)})` }, s('text', { y: -2, 'text-anchor': 'middle', style: `font-size:${str.toFixed(1)}px` }, n2), under ? s('text', { y: 13, 'text-anchor': 'middle', class: 'nk-tall' }, under) : null));
  }
  const merker = bunter.map(l => { const { x, y, hoved, ting } = l, en = ting.length === 1 && hoved.n, w = hoved && hoved.o, id = 'nk_e_' + ting[0].n.id, tegn = (r) => s('path', { d: SV.tegnFor(hoved.n), class: 'nk-ik', transform: `translate(${-12 * r} ${-12 * r}) scale(${r})` });
    return trykk(id, en ? `${en.navn}, ${en.type}${w && w.omtrent ? ', omtrent her' : ''}${S.nett[en.forelderId] ? `, koblet til ${S.nett[en.forelderId].navn} ${medHva(en)}` : ''}` : `${ting.length} enheter på samme sted: ${ting.map(t2 => t2.n.navn).join(', ')}`, () => (en ? apneEnhet(en) : velg({ enheter: ting.map(t2 => t2.n.id) })), null, { class: 'nk-enhet' + (w ? ' wifi' : '') + (w && w.omtrent ? ' omtrent' : ''), transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})`, ...(en ? { 'data-enhet': en.id } : {}) },
      s('circle', { r: 21, class: 'nk-treff' }), hoved ? s('title', null, hoved.n.navn) : null, w ? [s('circle', { r: 15.5 }), tegn(0.84)] : hoved ? [s('rect', { x: -10.5, y: -10.5, width: 21, height: 21, rx: 5.5 }), tegn(0.62)] : [s('circle', { r: 12 }), s('text', { y: 4.5, 'text-anchor': 'middle' }, String(ting.length))],
      hoved && !en ? s('g', { class: 'nk-antall', transform: 'translate(12.5 -12.5)' }, s('circle', { r: 8.5 }), s('text', { y: 4, 'text-anchor': 'middle' }, String(ting.length))) : null); });
  const under = fra.map(({ o, x, y }) => { const opp = SV.ETASJER.indexOf(o.e) > SV.ETASJER.indexOf(e); return trykk('nk_f_' + o.id, `${o.n.navn || o.n.type} i ${FRA(o.e)}. Vis den etasjen`, () => { st.etasje = o.e; st.valgt = null; SV.render(); }, null, { class: 'nk-fra', transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` }, s('circle', { r: 18, class: 'nk-treff' }), s('title', null, o.n.navn), s('circle', { r: 10 }), s('path', { d: opp ? 'M0 4.5V-4.5M-4 -.5L0 -4.5L4 -.5' : 'M0 -4.5V4.5M-4 .5L0 4.5L4 .5' })); });
  const prikker = maalt.map(({ m, x, y }) => s('g', { class: 'nk-maalt', transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` }, s('circle', { r: 4 }), s('text', { x: 8, y: 4 }, nb(m.dbm))));
  const steder = runde ? [runde.forslag.map((o, i) => { const [x, y] = V(o.x, o.y); return trykk('nk_forslag_' + (i + 1), `Forslag ${i + 1}: mål i ${o.q.r.navn || 'rommet'}`, () => runde.velg(o.q, o.x, o.y), null, { class: 'nk-forslag', transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` }, s('circle', { r: 21, class: 'nk-treff' }), s('circle', { r: 13 }), s('text', { y: 5, 'text-anchor': 'middle' }, String(i + 1))); })] : null;
  return h('div', { class: 'nk-flate' + (runde ? ' runde' : ''), style: `aspect-ratio:${W.toFixed(1)}/${H.toFixed(1)};width:${W.toFixed(0)}px` }, felt, ringer, s('svg', { viewBox: `0 0 ${W.toFixed(1)} ${H.toFixed(1)}`, class: 'nk-svg', role: 'group', 'aria-label': 'Dekningen i ' + e }, SV.kart.monstre(), plan, rom, g, tekst, navn, prikker, runde ? null : under, merker, steder), runde && runde.sted ? prikk(runde, os, V, til, W, H, p) : null);
}
/* Prikken der du står. Den ligger utenfor tegningen som en egen knapp, så siden fortsatt ruller når man drar et annet sted. */
function prikk(runde, os, V, til, W, H, p) {
  const el = h('button', { type: 'button', class: 'nk-her', id: 'mr_prikk', 'aria-label': `Du står i ${(S.rom[runde.sted.romId] || {}).navn || 'rommet'}. Dra, eller bruk piltastene.` }, h('i')); let na = V(runde.sted.x, runde.sted.y), drar = null;
  const vis = () => { el.style.left = (na[0] / W * 100).toFixed(2) + '%'; el.style.top = (na[1] / H * 100).toFixed(2) + '%'; };
  /* rommet under punktet, ellers det nærmeste, med punktet flyttet inn til kanten */
  const feste = (u, v) => { const [x, y] = til(u, v), inne = os.find(q => inni(q, x, y)); if (inne) return { q: inne, x, y }; let b = null; for (const q of os) for (const w of SV.geo.vegger(q)) { const ux = (w.x2 - w.x1) / w.l, uy = (w.y2 - w.y1) / w.l, t = Math.max(Math.min(0.1, w.l / 2), Math.min(w.l - Math.min(0.1, w.l / 2), (x - w.x1) * ux + (y - w.y1) * uy)), a = w.x1 + ux * t - w.nx * 0.05, c = w.y1 + uy * t - w.ny * 0.05, d = Math.hypot(x - a, y - c); if (!b || d < b.d) b = { d, q, x: a, y: c }; } return b; };
  const flytt = (u, v) => { const f = feste(u, v); if (f) { na = V(f.x, f.y); vis(); } return f; };
  el.addEventListener('pointerdown', e => { if (e.button || !e.isPrimary) return; const r = el.parentNode.getBoundingClientRect(); drar = { fra: na, x: e.clientX, y: e.clientY, k: W / r.width, til: null }; ui.laas = true; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', e => { if (!drar || (!drar.til && Math.hypot(e.clientX - drar.x, e.clientY - drar.y) < 4)) return; el.classList.add('dras'); drar.til = flytt(drar.fra[0] + (e.clientX - drar.x) * drar.k, drar.fra[1] + (e.clientY - drar.y) * drar.k); });
  const slutt = lagre => { if (!drar) return; const d = drar; drar = null; ui.laas = false; el.classList.remove('dras'); if (lagre && d.til) runde.flytt(d.til.q, d.til.x, d.til.y); else { na = d.fra; vis(); } if (ui.dirty) SV.scheduleRender(); };
  el.addEventListener('pointerup', () => slutt(true)); el.addEventListener('pointercancel', () => slutt(false));
  el.addEventListener('keydown', e => { const v = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!v || drar) return; e.preventDefault(); const f = flytt(na[0] + v[0] * 0.05 * p, na[1] + v[1] * 0.05 * p); if (f) runde.flytt(f.q, f.x, f.y); });
  vis(); return el;
}
/* Teksten står der det er mest luft: inne i rommet og unna merkene */
function plass(q, V, bunter, hb) {
  const m = midt(q); let best = null;
  for (let i = 1; i < 14; i++) for (let j = 1; j < 14; j++) {
    const x = q.x + q.b * i / 14, y = q.y + q.d * j / 14; if (!inni(q, x, y)) continue; const [a, b] = V(x, y), [cx, cy] = V(m.x, m.y);
    const ute = [-1, 0, 1].reduce((n, u) => n + [-14, 16].filter(v => { const px = 0.01, [ax, ay] = V(x + px, y), [bx, by] = V(x, y + px), det = (ax - a) * (by - b) - (bx - a) * (ay - b), dx = u * hb, dy = v; return !inni(q, x + px * (dx * (by - b) - dy * (bx - a)) / det, y + px * (dy * (ax - a) - dx * (ay - b)) / det); }).length, 0);
    const naer = bunter.reduce((n, l) => n + Math.max(0, 1 - Math.hypot(Math.max(0, Math.abs(l.x - a) - hb), Math.max(0, Math.abs(l.y - b) - 14)) / 15), 0), u = ute * 3 + naer * 4 + Math.hypot(a - cx, b - cy) / 150; if (!best || u < best.u) best = { u, a, b };
  }
  return best ? [best.a, best.b] : V(m.x, m.y);
}

/* ---------- det som mangler ---------- */
function mangler() {
  const l = [], rad = (tekst, knapp, fn) => l.push(h('li', null, h('span', { text: tekst }), ui.readOnly || !knapp ? null : btn(knapp, fn, 'mini')));
  for (const m of SV.nett.siste()) if (!S.rom[m.romId]) rad(`Målingen «${m.sted || 'uten navn'}» er ikke koblet til et rom.`, 'Velg rom', () => SV.nett.redigerMaling(m.id)); else if (!harPlan(S.rom[m.romId])) rad(`${S.rom[m.romId].navn || 'Rommet'} er målt, men ikke tegnet på kartet.`, 'Åpne rommet', () => SV.apneRom(m.romId));
  for (const n of liste('nett').sort((a, b) => erNode(b) - erNode(a) || SV.navnSort(a, b))) {
    if (SV.sted(n)) continue; const r = S.rom[n.romId], navn = n.navn || n.type || 'Enheten';
    if (!r) rad(`${navn} har ikke noe rom.`, 'Velg rom', () => SV.nett.rediger(n.id)); else rad(`${navn} er ikke satt ut på kartet.`, harPlan(r) ? 'Sett ut' : '', () => SV.kartlegg(n.romId));
  }
  return l;
}
function panel() {
  const v = st.valgt; if (!v) return null; const lukk = btn('Lukk', () => velg(null), 'mini ghost');
  if (v.enheter) { const l = v.enheter.map(id => S.nett[id] && { id, ...S.nett[id] }).filter(Boolean).sort((a, b) => ((b.pos || {}).z ?? -1) - ((a.pos || {}).z ?? -1)); if (!l.length) return null;
    return h('div', { class: 'nk-panel', id: 'nk_panel' }, h('div', { class: 'nk-hode' }, h('h3', { text: l.length > 1 ? `${l.length} enheter på samme sted` : l[0].navn }), lukk), h('ul', null, l.map(n => h('li', null, h('span', null, h('b', { text: n.navn }), h('span', { class: 'meta', text: ' ' + [n.type, n.pos && tall(n.pos.z) ? `${SV.nb2(n.pos.z)} m over gulvet` : '', S.nett[n.forelderId] ? 'koblet til ' + S.nett[n.forelderId].navn : ''].filter(Boolean).join(', ') })), ui.readOnly ? null : btn('Åpne', () => SV.nett.rediger(n.id), 'mini'))))); }
  const r = S.rom[v.rom]; if (!r) return null; const m = SV.nett.sisteFor(v.rom), a = modell(), an = a.rom.get(v.rom), alle = a.malt.filter(o => o.id === v.rom);
  return h('div', { class: 'nk-panel', id: 'nk_panel' }, h('div', { class: 'nk-hode' }, h('h3', { text: r.navn || 'Rom' }), lukk),
    alle.length > 1 ? h('ul', null, alle.map(o => h('li', null, h('span', null, h('b', { text: `${dbmTekst(o.dbm)}, ${SV.nett.signal(o.dbm).tekst} signal` }), h('span', { class: 'meta', text: ` ${SV.fmtDato(o.m.dato)}` })), ui.readOnly ? null : btn('Rediger', () => SV.nett.redigerMaling(o.mal), 'mini'))))
    : m ? h('p', null, h('b', { text: tall(m.dbm) ? `${dbmTekst(m.dbm)}, ${SV.nett.signal(m.dbm).tekst} signal` : 'Signalet er ikke målt' }), h('span', { class: 'meta', text: ' ' + [`Målt ${SV.fmtDato(m.dato)}`, tall(m.ping) ? `ping ${nb(m.ping)} ms${m.pingTil ? ' til nettsiden' : ''}` : '', tall(m.ned) ? `${nb(m.ned)} Mbps ned` : '', tall(m.opp) ? `${nb(m.opp)} Mbps opp` : ''].filter(Boolean).join(' · ') }))
      : h('p', { text: an != null ? `Ikke målt. Regnet til ca. ${dbmTekst(an)} ut fra avstand og vegger.${a.bom != null ? ` På de målte rommene bommer regnestykket med ${nb(Math.round(a.bom))} dB i snitt.` : ''}` : 'Ikke målt ennå.' }),
    ui.readOnly ? null : h('div', { class: 'acts' }, btn('Ny måling her', () => SV.nett.nyMaling({ romId: v.rom, sted: r.navn || '' }), 'primary mini'), m && alle.length < 2 ? btn('Rediger målingen', () => SV.nett.redigerMaling(m.id), 'mini') : null));
}
function omTallene(a, malt, antall) {
  if (st.etasje === 'Ute') return malt ? 'Ute vises bare det som er målt.' : 'Ingen målinger ute ennå.';
  if (!a.har) return !a.noder.length ? 'Velg rom for ruteren eller en node, så farges hele etasjen.' : 'Legg inn én måling, så farges hele etasjen.';
  const regnet = `regnet ut fra avstand og vegger${a.tilpasset ? `, tilpasset etter ${a.tilpasset} målinger` : ''}.`, grovt = a.grovt ? 'grovt ' : '';
  return malt === antall ? `Alle rommene er målt. Mellom målingene er det ${grovt}${regnet}` : malt ? `Målt i ${malt} rom. Resten er ${grovt}${regnet}` : `Ingen rom er målt her. Alt er ${grovt}${regnet}`;
}
SV.nettkart = () => {
  const et = etasjer(); if (!et.length) return h('section', null, h('h2', { text: 'Dekning i huset' }), h('p', { class: 'lede small', text: 'Kartet kommer når rommene er tegnet.' }), SV.tegner() ? rw(btn('Til tegningen', () => SV.go('plan'), 'mini')) : null);
  if (!et.includes(st.etasje)) { const n = e => liste('nettmal').filter(m => (S.rom[m.romId] || {}).etasje === e).length * 2 + liste('nett').filter(x => (S.rom[x.romId] || {}).etasje === e).length; st.etasje = et.reduce((a, b) => (n(b) > n(a) ? b : a)); st.valgt = null; }
  const a = modell(), os = tegnet(st.etasje), maltHer = os.filter(q => { const m = SV.nett.sisteFor(q.r.id); return m && tall(m.dbm); }).length, malt = maltHer > 0 || (a.har && st.etasje !== 'Ute'), mg = mangler(), har = f => liste('nett').some(n => SV.sted(n) && S.nett[n.forelderId] && kobling(n) === f), linje = (k, t) => h('span', null, s('svg', { viewBox: '0 0 30 10', 'aria-hidden': 'true' }, s('path', { d: 'M1 5H29', class: 'nk-strek ' + k })), t);
  return h('section', { class: 'nk' + (malt ? ' farget' : ''), id: 'nettkart' }, h('div', { class: 'vhead' }, h('div', null, h('h2', { text: 'Dekning i huset' }), h('p', { class: 'lede small', text: 'Trykk på et rom for å se eller legge inn en måling, eller på en enhet for å åpne den.' })),
      et.length > 1 ? h('div', { class: 'segment', role: 'group', 'aria-label': 'Etasje' }, et.map(e => h('button', { type: 'button', id: 'nk_et_' + e.replace(/\W/g, ''), 'aria-pressed': String(e === st.etasje), onclick: () => { st.etasje = e; st.valgt = null; SV.render(); } }, kort(e)))) : null),
    h('div', { class: 'nk-ark' }, tegning(st.etasje)),
    h('div', { class: 'nk-tegn' }, malt ? h('span', { class: 'nk-skala' }, `Svakt ${nb(SVAK)}`, h('i'), `${nb(STERK)} sterkt`) : null, har('fast') ? linje('fast', 'Kabel') : null, har('wifi') ? linje('wifi', 'Wifi') : null, har('ukjent') ? linje('ukjent', 'Ukjent') : null,
      bolge && bolge.k.length && !rolig.matches ? h('button', { type: 'button', class: 'btn mini', id: 'nk_bolger', onclick: () => { stoppet = !stoppet; try { localStorage.setItem('hus.nettbolger', stoppet ? 'av' : 'paa'); } catch { /* privat vindu */ } SV.render(); } }, stoppet ? 'Start bølgene' : 'Stopp bølgene') : null),
    h('p', { class: 'small dim nk-om', text: omTallene(a, maltHer, os.length) }),
    ui.readOnly ? null : h('div', { class: 'acts' }, btn('Målerunde', () => SV.go('nett/runde'), 'primary mini'), btn('Vegger og dekker', () => SV.vegg.rediger(), 'mini')),
    panel(),
    mg.length ? h('details', { class: 'nk-mangler', open: mg.length < 4 }, h('summary', { text: mg.length === 1 ? 'Én ting mangler på kartet' : `${mg.length} ting mangler på kartet` }), h('ul', null, mg)) : null);
};
Object.assign(SV.nettkart, { modell, tegning, etasjer, midt, kort });
/** Til testene: går bølgene, og hvor langt de er kommet */
SV.nettkart.bolger = () => ({ gaar: gaar(), tid, antall: bolge ? bolge.k.length : 0 });
})();
