/* Etasjekartet: huset som en tegning du kan dra og knipe i, med ett ark per etasje og alt som er lagt inn, på plass i rommene.
   Et plassert rom har feltet plan i rom/<id>: { x, y, b, d, malt } i meter fra øverste venstre hjørne. malt = true når
   målene er tatt på stedet, ellers er de omtrentlige. Nederst på arket er husets forside.
   hoyde er takhøyde, og hjorner gjør rommet til noe annet enn et rektangel. Et punkt og en nettenhet kan ha
   pos: { x, y, z } der x og y er andel (0–1) av rommet og z er meter over gulvet. Se DATAMODELL.md. Bilde til å tegne etter ligger i plan/<etasje-nøkkel>.
   Selve tegningen lages i kart.js. Her er kameraet, arket ved siden av, søket og redigeringen. */
(() => {
'use strict';
const SV = window.SV;
const { S, ui, h, s, btn, rw, openForm, write, remove, liste, clone, nyId, nb, nb2, toast, stor } = SV;

const M = SV.kart.M;     /* tegneenheter per meter */
const GHOST = 3;         /* side på rom som ikke er plassert, i meter */
const LAG = [['el', 'El'], ['vann', 'Rør'], ['nett', 'Nett'], ['sol', 'Sol'], ['saker', 'Saker'], ['mal', 'Mål'], ['mobler', 'Eksempelmøbler'], ['smart', 'Smart']];
const husket = (() => { try { return JSON.parse(localStorage.getItem('hus-kart')) || {}; } catch { return {}; } })();
const st = ui.plan = { etasje: '', valgt: null, ting: null, rediger: false, stokk: false, lag: { el: true, vann: true, nett: false, sol: false, saker: true, mal: false, smart: false, ...husket.lag, mobler: husket.vismob ?? false, /* vismob er nytt navn, så alle enheter fikk møblene av én gang */ ...(new URLSearchParams(location.search).get('mobler') === '1' ? { mobler: true } : {}) }, kurs: '', kursliste: false, ark: 'liten', solMin: null, apning: null, sett: '', settPkt: null, snuValg: husket.snu ?? null, snudd: false };
/* rettes planen, og er tegneverktøyene på? Ellers er det bare punkter, nettutstyr og møbler som kan flyttes. */
const tegner = () => st.rediger && SV.tegner();
const huskLag = () => { try { localStorage.setItem('hus-kart', JSON.stringify({ lag: st.lag, vismob: st.lag.mobler, snu: st.snuValg })); } catch { /* privat vindu */ } };
const { harPlan, cm, hjorner, areal, inni, vegger, sideNavn, medMal, paaVegg, innvendig, halvVegg } = SV.geo;
let drag = null, svgEl = null;

const nokkel = e => ({ 'Kjeller / sokkel': 'sokkel', '1. etasje': 'etasje-1', '2. etasje': 'etasje-2', Loft: 'loft', Ute: 'ute' }[e] || 'annet');
const kortEtasje = e => (e === 'Kjeller / sokkel' ? 'Sokkel' : e);
const rund = v => Math.round(v * 10) / 10;
const kort = (t, n) => (t.length > n ? t.slice(0, n - 1) + '…' : t);
/* Svaret huskes: å spørre om bredden midt i en bevegelse tvinger nettleseren til å regne ut hele siden på nytt */
const smalMq = matchMedia('(max-width:599px),(max-width:760px) and (min-height:501px)'); let smal_ = smalMq.matches; smalMq.addEventListener('change', () => { smal_ = smalMq.matches; });
const smal = () => smal_;
const rolig = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const apningerI = etasje => liste('apninger').filter(a => a.etasje === etasje && ['x1', 'y1', 'x2', 'y2'].every(k => typeof a[k] === 'number'));

function etasjer() {
  const ut = [];
  for (const e of [...SV.ETASJER].reverse()) if (e !== 'Ikke plassert' && (liste('rom').some(r => r.etasje === e) || (e === 'Ute' && SV.ute.finnes()))) ut.push(e);
  /* en etasje med et navn vi ikke kjenner, skal også kunne åpnes */
  for (const r of liste('rom')) if (typeof r.etasje === 'string' && r.etasje && !SV.ETASJER.includes(r.etasje) && !ut.includes(r.etasje)) ut.push(r.etasje);
  return ut;
}
/* Rommene i en etasje med mål. Uplasserte rom legges i en rad under de andre, og lagres ikke før de flyttes. */
function oppsett(etasje) {
  const rom = liste('rom').filter(r => r.etasje === etasje && !SV.ute.uten(r)).sort(SV.navnSort);
  const paa = rom.filter(harPlan).map(r => ({ r, ...r.plan, ghost: false }));
  let y = paa.length ? Math.max(...paa.map(q => q.y + q.d)) + 1.2 : 0;
  let x = paa.length ? Math.min(...paa.map(q => q.x)) : 0;
  const x0 = x;
  for (const r of rom.filter(q => !harPlan(q))) {
    paa.push({ r, x, y, b: GHOST, d: GHOST, ghost: true });
    x += GHOST + 0.4;
    if (x - x0 > 9.5) { x = x0; y += GHOST + 0.4; }
  }
  return paa;
}

/* ---------- det som er i rommene ---------- */
const iVann = t => t === 'Vann' || t === 'Avløp';
const lagFor = SV.lagFor = p => (SV.erEl(p.type) ? 'el' : iVann(p.type) ? 'vann' : 'annet');
/* Oppslag per rom, laget på nytt når dataene endres. Ellers ville hvert rom gått gjennom alle punktene. */
let reg = null, regNr = -1;
function register() {
  if (reg && regNr === SV.dataNr) return reg;
  regNr = SV.dataNr; reg = { punkter: new Map(), nett: new Map(), saker: new Map(), annet: false };
  const legg = (m, x) => { if (m.has(x.romId)) m.get(x.romId).push(x); else m.set(x.romId, [x]); };
  for (const p of liste('punkter').sort(SV.navnSort)) { legg(reg.punkter, p); if (lagFor(p) === 'annet') reg.annet = true; }
  for (const n of liste('nett').sort(SV.navnSort)) legg(reg.nett, n);
  for (const x of liste('saker').filter(q => q.status !== 'løst').sort(SV.sakSort)) legg(reg.saker, x);
  return reg;
}
const synligPunkt = p => { const l = lagFor(p); return st.lag[l] !== false || (st.kurs && p.kursId === st.kurs) || (st.ting && st.ting.id === p.id); };
const tingI = romId => { const r = register(); return [...(r.punkter.get(romId) || []).filter(synligPunkt).map(x => ({ c: 'punkter', x })), ...(r.nett.get(romId) || []).filter(x => st.lag.nett || (st.ting && st.ting.id === x.id)).map(x => ({ c: 'nett', x }))]; };
const romFarge = r => (r.del === 'Utleiedel' ? ' utleie' : '');

/* ---------- kameraet ---------- */
/* x og y er midten av skjermen i meter på arket, u er tegneenheter per piksel. Det er felles for alle etasjene. */
const kam = { x: 5, y: 4, u: 1, w: 0, h: 0, rort: false, tegnetU: 0, anim: 0, vent: 0 };
const U_MIN = 0.09, U_MAX = 3.2;
/* Tegningen kan snus et kvart, så et bredt hus fyller en høy skjerm. Bare visningen snus: alle tall er de samme.
   tilV: fra huset til skjermens retninger. fraV: tilbake. */
const tilV = (x, y) => (st.snudd ? [-y, x] : [x, y]), fraV = (x, y) => (st.snudd ? [y, -x] : [x, y]);
const panTil = (dx, dy, fra = kam) => { const [x, y] = fraV(dx, dy); return { x: fra.x + x * kam.u / M, y: fra.y + y * kam.u / M }; };
/* Rammen til et rom slik den ligger på skjermen, i meter */
const synsramme = q => (st.snudd ? { x: -(q.y + q.d), y: q.x, b: q.d, d: q.b } : { x: q.x, y: q.y, b: q.b, d: q.d });
const RETT = 'rotate(var(--snu,0deg))';
/* Har du ikke valgt selv, snus den på en smal skjerm når huset da blir minst 15 % større. Ute følger huset, så den ikke spretter. */
function velgSnu() {
  const l = liste('rom').filter(r => harPlan(r) && r.etasje !== 'Ikke plassert'), inne = l.filter(r => r.etasje !== 'Ute'), bruk = inne.length ? inne : l; let auto = false;
  if (smal() && kam.h > kam.w && bruk.length) {
    const b = Math.max(...bruk.map(r => r.plan.x + r.plan.b)) - Math.min(...bruk.map(r => r.plan.x)) + 0.6, d = Math.max(...bruk.map(r => r.plan.y + r.plan.d)) - Math.min(...bruk.map(r => r.plan.y)) + 0.6, W = kam.w - 28, H = kam.h - 250;
    auto = Math.min(W / d, H / b) > 1.15 * Math.min(W / b, H / d);
  }
  const ny = st.snuValg == null ? auto : st.snuValg; if (ny === !!st.snudd) return false;
  st.snudd = SV.kartSnudd = ny; K.scene.setAttribute('transform', ny ? 'rotate(90)' : ''); svgEl.style.setProperty('--snu', ny ? '-90deg' : '0deg'); svgEl.classList.toggle('snudd', ny); K.nokkel = ''; return true;
}
const varmeKam = () => ({ x: kam.x, y: kam.y, w: kam.w, h: kam.h, ppm: ppm(), snudd: st.snudd });
const ppm = () => M / kam.u;   /* piksler per meter */
const merkeFaktor = () => Math.max(12, Math.min(26, ppm() * (smal() ? 0.6 : 0.5))) / 26;
function settKam() {
  if (!kam.w || !svgEl) return;
  const { u, w, h: hh } = kam, [x, y] = tilV(kam.x, kam.y);
  svgEl.setAttribute('viewBox', `${(x * M - w / 2 * u).toFixed(2)} ${(y * M - hh / 2 * u).toFixed(2)} ${(w * u).toFixed(2)} ${(hh * u).toFixed(2)}`);
  svgEl.style.setProperty('--u', u.toFixed(4)); svgEl.style.setProperty('--mk', (u * merkeFaktor()).toFixed(4));
  svgEl.classList.toggle('langt', ppm() < 29); svgEl.classList.toggle('naer', ppm() > 95);
  maalestav(); if (K.varme) SV.varme.tegn(K.lerret, null, varmeKam());
  if (Math.abs(Math.log(u / (kam.tegnetU || 1e-9))) > 0.03) { clearTimeout(kam.vent); kam.vent = setTimeout(() => { if (svgEl.isConnected && !drag && !finger.size) tegn(); }, 110); }
}
/* Plassen som er dekket av kontroller, i piksler */
function kanter() {
  /* lav skjerm og smalt nettbrett har etasjene på rad, så kartet får bredden */
  if (!smal() && innerHeight <= 500) return { t: st.rediger ? 100 : SV.varme.ledig() ? K.topp.offsetHeight + 14 : 56, r: 58, b: 56, l: 14 };
  if (!smal() && kam.w <= 560) return { t: 158, r: 14, b: 74, l: 14 };
  if (!smal()) return { t: st.rediger ? 100 : SV.varme.ledig() ? K.topp.offsetHeight + 24 : 66, r: 24, b: 40, l: 110 };
  /* arket kan være på vei opp, så høyden det skal få, brukes */
  const topp = K.topp.offsetHeight + 14, ark = st.ark === 'liten' ? (st.rediger ? 160 : 78) : st.ark === 'halv' ? Math.min(kam.h * 0.46, 380) : kam.h * 0.9;
  return { t: topp, r: 14, b: Math.min(ark, kam.h - topp - 120) + (st.ark === 'liten' ? (st.rediger ? 112 : 60) : 10), l: 14 };
}
function vis(g, luft = 0.4, maksPpm = 150) {
  const k = kanter(), w = Math.max(60, kam.w - k.l - k.r), hh = Math.max(60, kam.h - k.t - k.b);
  const [gb, gh] = st.snudd ? [g.y1 - g.y0, g.x1 - g.x0] : [g.x1 - g.x0, g.y1 - g.y0], u = Math.max(M / maksPpm, Math.min(U_MAX, Math.max((gb + 2 * luft) * M / w, (gh + 2 * luft) * M / hh))), [ox, oy] = fraV((k.r - k.l) / 2, (k.b - k.t) / 2);
  return { u, x: (g.x0 + g.x1) / 2 + ox * u / M, y: (g.y0 + g.y1) / 2 + oy * u / M };
}
/* Rammen rundt det som skal vises: alle etasjene samlet, så de ligger likt når du bytter. Ute og uplasserte rom tas med når de vises. */
function rammeRundt(etasje) {
  const g = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }, med = (x0, y0, x1, y1) => { g.x0 = Math.min(g.x0, x0); g.y0 = Math.min(g.y0, y0); g.x1 = Math.max(g.x1, x1); g.y1 = Math.max(g.y1, y1); };
  for (const r of liste('rom')) if (harPlan(r) && (r.etasje === etasje || (etasje !== 'Ute' && !['Ute', 'Ikke plassert'].includes(r.etasje)))) med(r.plan.x, r.plan.y, r.plan.x + r.plan.b, r.plan.y + r.plan.d);
  for (const q of oppsett(etasje)) if (q.ghost) med(q.x, q.y, q.x + q.b, q.y + q.d);
  const u = etasje === 'Ute' ? SV.ute.grenser('Ute') : null; if (u) med(u.x0, u.y0, u.x1, u.y1);
  const bi = S.plan[nokkel(etasje)]; if (tegner() && bi && bi.bilde) med(bi.x, bi.y, bi.x + bi.b, bi.y + bi.b * 0.7);
  return g.x1 > g.x0 ? g : { x0: 0, y0: 0, x1: 8, y1: 6 };
}
function fly(til, tid = 420) {
  cancelAnimationFrame(kam.anim); kam.anim = 0;
  if (!kam.w || rolig() || !svgEl.isConnected || !tid) { Object.assign(kam, til); settKam(); if (kam.w && !drag) tegn(); return; }
  const fra = { x: kam.x, y: kam.y, u: kam.u }, start = performance.now();
  const steg = n => {
    const t = Math.min(1, (n - start) / tid), e = 1 - (1 - t) ** 3; kam.u = fra.u * (til.u / fra.u) ** e;
    /* midten følger utsnittet, så målet ikke slenger ut av bildet når det zoomes mye */
    const f = Math.abs(til.u - fra.u) < 1e-6 ? e : (kam.u - fra.u) / (til.u - fra.u); kam.x = fra.x + (til.x - fra.x) * f; kam.y = fra.y + (til.y - fra.y) * f;
    settKam(); kam.anim = t < 1 ? requestAnimationFrame(steg) : 0; if (t === 1) tegn();
  };
  kam.anim = requestAnimationFrame(steg);
}
function visAlt(tid) { if (velgSnu()) tid = 0; kam.rort = false; kam.for = null; fly(vis(rammeRundt(st.etasje), smal() ? 0.3 : 0.8), tid); }
function zoom(f, px, py, tid) {
  const u = Math.max(U_MIN, Math.min(U_MAX, kam.u / f)), dx = (px == null ? 0 : px - kam.w / 2), dy = (py == null ? 0 : py - kam.h / 2);
  kam.for = null; const [vx, vy] = fraV(dx, dy), til = { u, x: kam.x + vx * (kam.u - u) / M, y: kam.y + vy * (kam.u - u) / M }; kam.rort = true;
  if (tid) fly(til, tid); else { cancelAnimationFrame(kam.anim); kam.anim = 0; Object.assign(kam, til); settKam(); }
}
/* Utsnittet fra før kartet fløy til noe, så det går tilbake dit når arket lukkes. Flytter du kartet selv, glemmes det. */
const huskSted = () => { if (!kam.for) kam.for = { rort: kam.rort, etasje: st.etasje, x: kam.x, y: kam.y, u: kam.u }; };
function tilbake() { const f = kam.for; kam.for = null; if (f && f.etasje === st.etasje && f.rort) { fly({ x: f.x, y: f.y, u: f.u }); return; } if (f || !kam.rort) visAlt(); }
function flyTilRom(id) { const r = S.rom[id]; if (!r) return; const q = oppsett(r.etasje).find(o => o.r.id === id), p = q || (SV.ute.uten(r) && SV.ute.samleflate() && SV.ute.samleflate().plan); if (p) { huskSted(); kam.rort = true; fly(vis({ x0: p.x, y0: p.y, x1: p.x + p.b, y1: p.y + p.d }, 0.7, 110)); } }
function maalestav() {
  const l = [0.5, 1, 2, 5, 10].find(m => m * ppm() > 44) || 10; if (K.stavL !== l) { K.stavL = l; K.stavT.textContent = nb(l) + ' m'; }
  K.stav.style.width = (l * ppm()).toFixed(1) + 'px';
}

/* ---------- rammen rundt kartet ---------- */
/* Lages én gang og brukes om igjen, så kameraet, rullingen og feltet du skriver i, står urørt når dataene endres */
let K = null;
const IK = { sok: 'M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14M16 16l5 5', lukk: 'M6 6l12 12M18 6L6 18', pluss: 'M12 5v14M5 12h14', minus: 'M5 12h14', alt: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', blyant: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4', drei: 'M4 12a8 8 0 1 0 2.600-5.900M4 4v5h5', tre: 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM12 12l8-4.500M12 12v9M12 12L4 7.500', angre: 'M8 5L4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3', gjorom: 'M16 5l4 4-4 4M20 9H10a6 6 0 0 0 0 12h3', snu: 'M4 8h13l-3-3M20 16H7l3 3', dor: 'M4 20h16M7 20V4M7 4a13 13 0 0 1 13 16', vindu: 'M3 9h18v6H3zM3 12h18', apen: 'M3 12h4M17 12h4M7 7v10M17 7v10', punkt: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M9 12h.01M15 12h.01', mal: 'M3 8h18v8H3zM7 8v3M11 8v4M15 8v3M19 8v4', rom: 'M4 4h16v16H4zM12 9v6M9 12h6', tak: 'M3 12l9-8 9 8M6 10v10h12V10', kurs: 'M13 3L5 14h6l-1 7 8-11h-6z', gaa: 'M9 5l7 7-7 7', tilbake: 'M15 5l-7 7 7 7' };
const ik = n => s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'ik' }, s('path', { d: IK[n] }));
const ikKnapp = (n, navn, fn, cls) => h('button', { type: 'button', class: 'kart-ik ' + (cls || ''), 'aria-label': navn, title: navn, onclick: fn }, ik(n));
function lagRamme() {
  const grunn = s('g', { class: 'p-grunn' }), etg = s('g', { class: 'p-etasje' });
  const scene = s('g', { class: 'p-scene' }, grunn, etg);
  svgEl = s('svg', { class: 'planark', role: 'group', tabindex: '0' }, SV.kart.monstre(), scene);
  K = { scene, grunn, etg, etasje: '', nokkel: '', topp: h('div', { class: 'kart-topp' }), et: h('div', { class: 'segment kart-et', role: 'group', 'aria-label': 'Etasje' }), knapper: h('div', { class: 'kart-knapper' }), sol: h('div', { class: 'kart-sol', hidden: true }), stavT: h('span'), stav: h('i') };
  K.kompass = h('div', { class: 'kart-kompass' }); K.nede = h('div', { class: 'kart-nede' }, K.kompass, h('div', { class: 'kart-stav', 'aria-hidden': 'true' }, K.stavT, K.stav));
  K.sok = h('input', { type: 'text', id: 'plan_sok', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'plan_treff', 'aria-label': 'Søk i huset', placeholder: SV.paa('hvor') ? 'Hvor er …' : 'Søk i huset', autocomplete: 'off', enterkeyhint: 'search', oninput: visTreff, onfocus: visTreff, onkeydown: sokTast });
  K.treff = h('div', { class: 'kart-treff', id: 'plan_treff', role: 'listbox', 'aria-label': 'Treff', hidden: true });
  K.sokrad = h('div', { class: 'kart-sok' }, ik('sok'), K.sok, h('button', { type: 'button', class: 'kart-ik tom', 'aria-label': 'Tøm søket', onclick: () => { K.sok.value = ''; visTreff(); K.sok.focus(); } }, ik('lukk')));
  K.kropp = h('div', { class: 'ark-kropp' });
  K.tak = h('button', { type: 'button', class: 'ark-tak', 'aria-label': 'Vis mer eller mindre' }, h('i'));
  K.ark = h('aside', { class: 'kart-ark', 'aria-label': 'Om det som er valgt' }, K.tak, K.kropp);
  K.lerret = h('canvas', { class: 'kart-varme', 'aria-hidden': 'true' });
  K.flate = h('div', { class: 'kart-flate' }, K.lerret, svgEl, K.topp, K.et, K.nede, K.knapper, K.sol);
  K.rot = h('div', { class: 'kart' }, h('h1', { class: 'skjult', text: 'Plantegning' }), K.flate, K.ark);
  svgEl.addEventListener('pointerdown', ned); svgEl.addEventListener('pointermove', flytt); svgEl.addEventListener('pointerup', opp); svgEl.addEventListener('pointercancel', opp);
  svgEl.addEventListener('pointerleave', () => { if (st.lys && !drag && !pan) lysApn(null); }); svgEl.addEventListener('wheel', hjul, { passive: false }); svgEl.addEventListener('keydown', tast);
  svgEl.addEventListener('dblclick', e => { if (!st.rediger) { const r = svgEl.getBoundingClientRect(); zoom(2, e.clientX - r.left, e.clientY - r.top, 260); } });
  document.addEventListener('pointerdown', e => { if (!K.treff.hidden && !K.sokrad.contains(e.target) && !K.treff.contains(e.target)) lukkTreff(); });
  arkDrag();
  /* Arket kommer opp under fingeren. Trykket som åpnet det, skal ikke også treffe en knapp i arket. */
  K.rot.addEventListener('pointerdown', e => { K.fraKart = svgEl.contains(e.target); }, true);
  K.ark.addEventListener('click', e => { if (K.fraKart && e.detail) { e.preventDefault(); e.stopPropagation(); } }, true);
  new ResizeObserver(() => {
    const r = svgEl.getBoundingClientRect(); if (!r.width || (r.width === kam.w && r.height === kam.h)) return;
    const varSmal = K.smal; K.smal = smal(); kam.w = r.width; kam.h = r.height; if (varSmal !== K.smal) SV.scheduleRender(); if (kam.rort) settKam(); else { visAlt(0); } tegn();
  }).observe(svgEl);
  return K;
}
/* Bytter innholdet uten å miste tastaturfokus */
function bytt(el, ...nytt) {
  const a = document.activeElement, i = a && a !== el && el.contains(a) && !a.id ? (a.getAttribute('aria-label') || a.textContent) : null;
  el.replaceChildren(...nytt.flat(Infinity).filter(Boolean));
  if (i) { const n = [...el.querySelectorAll('button,a')].find(x => (x.getAttribute('aria-label') || x.textContent) === i); if (n) n.focus({ preventScroll: true }); }
}

/* ---------- visning ---------- */
function vPlan() {
  const et = etasjer();
  if (!et.length) return [h('div', { class: 'vhead' }, h('div', null, h('h1', { text: 'Plantegning' }))),
    SV.tomtForRom('Her kommer etasjene når rommene er lagt inn.')];
  if (st.foring && (st.rediger || st.settPkt || st.valgt || st.ting || st.bunt || !SV.foring.finn(st.foring))) st.foring = '';
  if (st.bore && (st.rediger || st.settPkt || st.valgt || st.ting || st.foring || st.bore.etasje !== st.etasje || !S.rom[st.bore.rom])) st.bore = null;
  if (st.borevalg && (st.rediger || st.settPkt || st.bore)) st.borevalg = false;
  if (!tegner()) { st.stokk = false; st.apning = null; st.sett = ''; }
  if (!K) lagRamme();
  /* først etasjen med flest tegnede rom, og ute bare når det ikke finnes noe annet */
  if (!et.includes(st.etasje)) { const antall = e => liste('rom').filter(r => r.etasje === e && harPlan(r)).length; st.etasje = et.includes('2. etasje') ? '2. etasje' : et.filter(e => e !== 'Ute').sort((a, b) => antall(b) - antall(a))[0] || et[0]; }
  if (st.valgt && !(S.rom[st.valgt] && S.rom[st.valgt].etasje === st.etasje)) st.valgt = null;
  if (st.ting && !(S[st.ting.c][st.ting.id] && S[st.ting.c][st.ting.id].romId === st.valgt)) st.ting = null;
  if (st.bunt && (st.ting || st.apning || st.settPkt || st.valgt !== st.bunt.rom || (st.bunt.ting = st.bunt.ting.filter(t => S[t.c][t.id])).length < 2)) st.bunt = null;
  if (st.mobel && (!st.rediger || !st.lag.mobler || st.ting || st.apning || st.bunt || st.valgt !== st.mobel.rom || !SV.mobler.finn(st.mobel.rom, st.mobel.id))) st.mobel = null;
  if (st.vegg && ((st.rediger && !tegner()) || st.ting || st.apning || st.bunt || st.mobel || (st.valgt !== st.vegg.a && st.valgt !== st.vegg.b) || !SV.vegg.mellom(st.etasje).some(o => o.a === st.vegg.a && o.b === st.vegg.b))) st.vegg = null;
  if (st.kurs && !S.kurser[st.kurs]) st.kurs = '';
  svgEl.setAttribute('aria-label', 'Plantegning av ' + st.etasje); svgEl.classList.toggle('redigerer', st.rediger); K.rot.classList.toggle('red', st.rediger); K.rot.classList.toggle('setter', !!st.sett || !!st.borevalg); K.rot.classList.toggle('setterpkt', !!st.settPkt); if (st.apning && !S.apninger[st.apning]) st.apning = null;
  const natt = !!SV.smartLag && SV.valg.les('kart') === 'natt' && !st.rediger, stand = SV.smartLag ? SV.smartLag((!!st.lag.smart || natt || SV.varme.smart()) && !st.rediger) : null; SV.smartStand = st.lag.smart ? stand : null;
  /* de oppdiktede lysene hører bare hjemme i eksempelhuset, eller når laget «Smart (eksempel)» er slått på */
  SV.nattStand = natt && stand && (st.lag.smart || ui.demo || !SV.smartEksempel()) ? stand : null; if (SV.smartStand && SV.smartEksempel()) for (const l of LAG) if (l[0] === 'smart') l[1] = 'Smart (eksempel)'; if (!SV.smartStand) LAG.at(-1)[1] = 'Smart';
  const ku = st.kurs && S.kurser[st.kurs];
  const kursKnapp = st.lag.el && liste('kurser').length && !st.rediger ? h('button', { type: 'button', class: 'lagknapp kursknapp', 'aria-pressed': String(!!ku), style: ku ? `--kf:${SV.kursFarge(st.kurs)}` : null, onclick: () => { if (ku) { st.kurs = ''; st.kursliste = false; if (!st.valgt) st.ark = 'liten'; } else { st.kursliste = true; st.valgt = st.ting = null; st.ark = 'halv'; } SV.render(); if (!kam.rort) visAlt(); } }, ku ? SV.kursKort(ku) : 'Følg en kurs', ku ? ik('lukk') : null) : null;
  const rulle = K.lag ? K.lag.scrollLeft : 0;
  /* varmekartet har sin egen rad: hva varmen viser, og mønsteret */
  const varm = SV.varme.ledig(); K.rot.classList.toggle('varme', SV.varme.paa());
  K.lag = varm ? h('div', { class: 'kart-lag', role: 'group', 'aria-label': 'Hva varmekartet viser' }, SV.varme.rad()) : h('div', { class: 'kart-lag', role: 'group', 'aria-label': 'Hva kartet viser' }, ku ? kursKnapp : null, PAA_RAD.map(k => lagKnapp(LAG.find(l => l[0] === k))), flereLag().filter(l => l[0] !== 'annet' && st.lag[l[0]] !== false).map(lagKnapp), ku ? null : kursKnapp, h('button', { type: 'button', class: 'lagknapp', id: 'flere_lag', 'aria-haspopup': 'dialog', onclick: visFlere }, 'Flere'));
  const hint = st.sett ? (st.sett === 'dør' ? 'Trykk på veggen der døra er.' : st.sett === 'vindu' ? 'Trykk på veggen der vinduet er.' : 'Trykk på veggen der åpningen er.') : st.mobel ? 'Dra møbelet dit det skal stå.' : !tegner() ? 'Dra et punkt eller nettutstyr dit det skal stå.' : st.apning ? 'Dra den langs veggen, eller i endene.' : st.valgt ? 'Dra rommet, eller dra i en vegg.' : 'Trykk på et rom, en dør eller et punkt.';
  bytt(K.topp, st.borevalg ? h('div', { class: 'kart-redrad' }, h('span', { class: 'kart-hint', role: 'status', text: 'Trykk på veggen du vil bore i.' }), btn('Avbryt', () => { st.borevalg = false; SV.render(); }, 'mini')) : st.rediger ? h('div', { class: 'kart-redrad' }, h('span', { class: 'kart-hint', role: 'status', text: hint }), st.sett ? btn('Avbryt', () => { st.sett = ''; SV.render(); }, 'mini') : null) : K.sokrad,
  st.rediger || st.borevalg ? null : K.treff, K.lag, varm ? h('div', { class: 'varme-linje' }, SV.varme.forklaring()) : null);
  if (rulle && !ku) K.lag.scrollLeft = rulle;
  /* forklaringen tar plass øverst, så huset passes inn på nytt når den kommer eller går */
  /* rulles først når siden er satt inn, ellers nullstilles det */
  if (varm) queueMicrotask(() => { const v = K.lag.querySelector('.varmelag[aria-pressed=true]'); if (!v) return; const l = K.lag.getBoundingClientRect(), r = v.getBoundingClientRect(); if (r.right > l.right - 20 || r.left < l.left) K.lag.scrollLeft += r.left - l.left - l.width / 3; });
  const topph = varm ? K.topp.offsetHeight : 0; if (topph !== (K.topph || 0)) { K.topph = topph; if (kam.w && !kam.rort) visAlt(); }
  const treffI = {}; if (ku) for (const p of liste('punkter')) if (p.kursId === st.kurs && S.rom[p.romId]) { const e = S.rom[p.romId].etasje; treffI[e] = (treffI[e] || 0) + 1; }
  bytt(K.et, et.map(e => h('button', { type: 'button', 'aria-pressed': String(e === st.etasje), onclick: () => tilEtasje(e) }, kortEtasje(e), treffI[e] ? h('span', { class: 'et-treff', style: `background:${SV.kursFarge(st.kurs)}`, 'aria-label': treffI[e] + ' punkter' }, String(treffI[e])) : null)));
  K.et.hidden = et.length < 2;
  bytt(K.knapper, st.rediger ? h('div', { class: 'kart-steg' }, h('button', { type: 'button', class: 'kart-ik', id: 'kart_angre', 'aria-label': 'Angre', title: 'Angre', disabled: !SV.steg.harBak(), onclick: () => SV.steg.bak() }, ik('angre')), h('button', { type: 'button', class: 'kart-ik', id: 'kart_gjorom', 'aria-label': 'Gjør om', title: 'Gjør om', disabled: !SV.steg.harFram(), onclick: () => SV.steg.fram() }, ik('gjorom'))) : null,
    st.rediger ? btn('Ferdig', () => rediger(false), 'primary') : null, h('div', { class: 'kart-zoom' }, ikKnapp('pluss', 'Zoom inn', () => zoom(1.6, null, null, 220)), ikKnapp('minus', 'Zoom ut', () => zoom(1 / 1.6, null, null, 220)), ikKnapp('drei', 'Snu tegningen', () => { st.snuValg = !st.snudd; huskLag(); velgSnu(); if (st.valgt && !st.rediger) flyTilRom(st.valgt); else visAlt(0); }, 'snu'), ikKnapp('alt', 'Vis hele etasjen', () => visAlt())),
    st.rediger || smal() ? null : [SV.paa('utskrift') ? btn('Skriv ut', () => SV.skrivUtPlan(st.etasje)) : null, rw(h('a', { class: 'btn', href: '#kartlegg' }, 'Kartlegg')), rw(btn(redigerNavn(), () => rediger(true), 'primary'))]);
  const innhold = arket(), nk = [st.rediger, st.etasje, st.valgt, st.ting && st.ting.id, !!st.bunt, st.mobel && st.mobel.id, st.vegg && st.vegg.a + '/' + st.vegg.b, st.kurs, st.kursliste, st.stokk, st.rediger && st.apning, !!st.settPkt, st.settPkt && st.settPkt.fast, st.foring, st.bore && [st.bore.x, st.bore.y]].join();
  bytt(K.kropp, innhold); if (K.arkNokkel !== nk) { if (K.arkNokkel && !rolig() && !st.rediger) K.kropp.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'ease-out' }); K.arkNokkel = nk; K.kropp.scrollTop = 0; }
  K.rot.dataset.ark = st.ark; K.rot.classList.toggle('valgtrom', !!st.valgt); K.tak.setAttribute('aria-expanded', String(st.ark !== 'liten'));
  solrad(); kompass();
  if (kam.w) tegn();
  /* kom du hit fra en annen side, flyr kartet dit når det har fått sin størrelse */
  if (st.flyTil) { const f = st.flyTil; st.flyTil = null; requestAnimationFrame(() => requestAnimationFrame(() => { if (ui.view === 'plan') f(); })); }
  if (st.finnTing) { const id = st.finnTing; st.finnTing = null; setTimeout(() => { st.funnet = id; velgTing('punkter', id); }, 0); }
  return [K.rot];
}
const redigerNavn = () => (SV.tegner() ? 'Rediger plan' : 'Flytt ting');
function rediger(paa) { st.rediger = paa; st.lys = null; st.stokk = false; st.apning = null; st.sett = ''; st.ting = null; st.kurs = ''; st.kursliste = false; st.ark = 'liten'; lukkTreff(); SV.render(); if (!kam.rort) visAlt(); }
function tilEtasje(e) { if (e === st.etasje) { visAlt(); return; } st.etasje = e; st.valgt = st.ting = null; if (st.ark === 'full') st.ark = 'halv'; if (!st.kurs) st.ark = 'liten'; SV.render(); if (!kam.rort || e === 'Ute' || K.varUte) visAlt(); K.varUte = e === 'Ute'; }
function lukkArk() { if (st.foring || st.bore) { st.foring = ''; st.bore = null; } else if (st.settPkt) st.settPkt = null; else if (st.apning) st.apning = null; else if (st.mobel) st.mobel = null; else if (st.vegg) st.vegg = null; else if (st.bunt) st.bunt = null; else if (st.ting) st.ting = null; else if (st.valgt) st.valgt = null; else { st.kursliste = false; st.kurs = ''; } if (!st.valgt) st.ark = 'liten'; SV.render(); if (!st.valgt && !st.kurs) tilbake(); }

/* Lagene på kartet. El, Rør, Nett og Saker ligger alltid framme. Resten er bak «Flere», og det som er slått på der, vises også på raden. */
const PAA_RAD = ['el', 'vann', 'nett', 'saker'];
const lagKnapp = ([k, navn]) => h('button', { type: 'button', class: 'lagknapp', 'aria-pressed': String(st.lag[k] !== false), onclick: () => { st.lag[k] = st.lag[k] === false; if (k === 'el' && !st.lag.el) { st.kurs = ''; st.kursliste = false; } huskLag(); SV.render(); } }, k === 'mobler' && (!st.lag.mobler || (SV.mobler && SV.mobler.noen())) ? 'Møbler' : navn);
const flereLag = () => LAG.concat(register().annet ? [['annet', 'Annet']] : []).filter(([k]) => !PAA_RAD.includes(k) && (k !== 'mobler' || st.lag.mobler || !st.rediger || tegner()));
function visFlere() {
  const d = SV.$('dlg'), boks = h('div', { class: 'flere-lag', role: 'group', 'aria-label': 'Flere lag' }), lukk = fn => () => { d.close(); fn(); };
  const tegnKnapper = () => { const i = [...boks.children].indexOf(document.activeElement); boks.replaceChildren(...flereLag().map(l => { const k = lagKnapp(l); k.addEventListener('click', tegnKnapper); return k; })); if (i >= 0 && boks.children[i]) boks.children[i].focus(); };
  tegnKnapper();
  d.replaceChildren(h('div', { class: 'form' }, h('header', { class: 'form-head' }, h('div', { class: 'grow' }, h('h2', { text: 'Vis mer på kartet' })), btn('Ferdig', () => d.close(), 'primary mini')), h('div', { class: 'form-body' }, boks,
    h('div', { class: 'acts' }, st.rediger || st.settPkt || st.kurs ? null : h('button', { type: 'button', class: 'btn', id: 'flere_varmekart', onclick: lukk(SV.varme.slaaPaa) }, 'Varmekart'), h('button', { type: 'button', class: 'btn', id: 'tegnemate', onclick: lukk(() => SV.valg.vis('kart')) }, 'Tegnemåte')))));
  d.showModal();
}

/* ---------- arket: nederst på telefon, ved siden av på PC ---------- */
const HOYDER = ['liten', 'halv', 'full'];
function arkDrag() {
  let y0 = 0, h0 = 0, dratt = false, id = null;
  const slutt = () => { id = null; K.ark.style.height = ''; K.ark.classList.remove('dras'); };
  const start = e => { if (!smal() || e.button) return; id = e.pointerId; y0 = e.clientY; h0 = K.ark.offsetHeight; dratt = false; K.tak.setPointerCapture(id); };
  K.tak.addEventListener('pointerdown', start);
  K.tak.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const d = y0 - e.clientY; if (Math.abs(d) > 5) dratt = true; if (dratt) { K.ark.classList.add('dras'); K.ark.style.height = Math.max(70, Math.min(K.rot.clientHeight * 0.92, h0 + d)) + 'px'; } });
  K.tak.addEventListener('pointerup', e => { if (e.pointerId !== id) return; const hh = K.ark.offsetHeight / K.rot.clientHeight; if (dratt) { st.ark = hh < 0.28 ? 'liten' : hh < 0.68 ? 'halv' : 'full'; } slutt(); if (dratt) SV.render(); });
  K.tak.addEventListener('pointercancel', slutt);
  K.tak.addEventListener('click', () => { if (dratt) { dratt = false; return; } st.ark = st.ark === 'liten' ? 'halv' : st.ark === 'halv' ? 'full' : 'liten'; SV.render(); });
}
function fot(os, ghosts) {
  const m2 = os.filter(q => !q.ghost).reduce((a, q) => a + areal(q), 0) + (st.etasje === 'Ute' ? SV.ute.flater().reduce((a, q) => a + areal(q.plan), 0) : 0);
  const losse = os.map(q => q.r.id).concat(st.etasje === 'Ute' ? liste('rom').filter(SV.ute.uten).map(r => r.id) : []).flatMap(tingI).filter(t => !SV.sted(t.x)).length;
  return h('p', { class: 'plan-fot meta' }, [SV.smartStand && SV.smartEksempel() ? 'Smart: oppdiktet eksempel' : SV.nattStand && SV.smartEksempel() ? 'Lysene er oppdiktet eksempel' : SV.valg.les('kart') === 'natt' && !SV.nattStand && !st.rediger ? 'Homey er ikke koblet til. Prøv: trykk på et rom, så tennes det her i kartet' : '',m2 ? `${nb(rund(m2))} m² tegnet` : 'Ingen rom er lagt på plass ennå', losse ? `${losse} ${losse === 1 ? 'punkt' : 'punkter'} med stiplet kant: plassering ikke satt` : '', ghosts ? `${ghosts} rom med stiplet kant er ikke plassert` : ''].filter(Boolean).join(' · '));
}
const arkHode = (navn, under, lukk, mer) => h('header', { class: 'ark-hode' }, h('div', { class: 'grow' }, h('h2', { text: navn }), under), mer, lukk ? ikKnapp('lukk', 'Lukk', lukkArk) : null);
function arket() {
  const os = oppsett(st.etasje), ghosts = os.filter(q => q.ghost).length, uterom = st.etasje === 'Ute' ? liste('rom').filter(SV.ute.uten) : [];
  if (st.rediger) return [st.stokk ? SV.malestokk(st.etasje, () => { st.stokk = false; SV.render(); visAlt(); }) : null,
    st.bunt ? buntKort() : st.ting ? SV.samlet.valg(st.ting) : null, st.mobel ? mobelark() : st.vegg ? veggark() : st.apning ? apningsark() : st.valgt ? romark(st.valgt) : [arkHode(kortEtasje(st.etasje), fot(os, ghosts)), !tegner() ? h('div', { class: 'blk' }, h('p', { class: 'small', text: 'Et punkt som ikke vises på kartet, finner du ved å trykke på rommet. Alt lagres med en gang.' })) : h('div', { class: 'blk ark-acts' }, h('div', { class: 'verktoy' }, verktoy('rom', 'Nytt rom', nyttRom), VEGGTING.map(setteknapp)), h('p', { class: 'small', text: (st.lag.mobler && SV.mobler && st.etasje !== 'Ute' ? 'Møblene kan dras dit de skal stå. ' : '') + 'Alt lagres med en gang. Én rute er 1 m.' }), h('div', { class: 'acts' }, st.stokk ? null : btn('Juster målestokken', () => { st.stokk = true; st.ark = 'halv'; SV.render(); }, 'mini'), btn('Høyder og tak', redigerBygg, 'mini')))],
    st.etasje === 'Ute' ? SV.ute.panel() : null, st.valgt || st.apning ? null : uterom.map(r => panel(r.id)), apningsboks(), bildeboks()];
  if (st.bore) return [arkHode('Skal jeg bore her?', h('p', { class: 'meta', text: SV.foring.boretittel(st.bore) }), true), SV.foring.borekort(st.bore, { tilTing: velgTing, tilStrek: velgForing })];
  if (st.foring) { const f = SV.foring.finn(st.foring); return [arkHode(SV.foring.navn(f), h('p', { class: 'meta', text: f.etasje }), true), SV.foring.innhold(f, { tilTing: velgTing, tilStrek: velgForing, tilKurs: id => { st.foring = ''; st.kurs = id; st.lag.el = true; st.ark = 'halv'; SV.render(); visAlt(); } })]; }
  if (st.vegg) return veggark();
  if (st.settPkt) return SV.punktark();
  if (st.valgt) return panel(st.valgt);
  if (st.kurs) return kursark();
  if (st.kursliste) return [arkHode('Følg en kurs', h('p', { class: 'meta', text: 'Alt på kursen lyser opp i hele huset.' }), true), SV.skapSortert().map(k => h('div', { class: 'blk' }, liste('skap').length > 1 ? h('h3', { text: k.navn }) : null, SV.kurserI(k.id).map(q => { const n = liste('punkter').filter(p => p.kursId === q.id).length; return rad(null, SV.kursTittel(q), n ? `${n} ${n === 1 ? 'punkt' : 'punkter'}` : 'ingen punkter lagt inn', () => { st.kurs = q.id; SV.render(); visAlt(); }, SV.kursFarge(q.id), String(q.nr || '•')); })))];
  /* på telefon ligger knappene i arket, så tegningen får plassen */
  const lite = smal();
  return [arkHode(st.etasje === 'Ute' ? 'Uteplassene' : kortEtasje(st.etasje), fot(os, ghosts), false, lite ? rw(btn(redigerNavn(), () => rediger(true))) : null),
    lite ? h('div', { class: 'blk ark-acts' }, h('div', { class: 'acts' }, rw(h('a', { class: 'btn', href: '#kartlegg' }, 'Kartlegg med telefonen')), SV.paa('utskrift') ? btn('Skriv ut', () => SV.skrivUtPlan(st.etasje)) : null)) : null,
    SV.setUt(st.etasje), ghosts && SV.tegner() ? h('div', { class: 'blk' }, h('h3', { text: 'Tegn etasjen' }), h('p', { class: 'small', text: 'Rom med stiplet kant har ikke mål. Mål opp ett rom om gangen, eller last opp den gamle plantegningen og dra rommene oppå den.' }), rw(h('div', { class: 'acts' }, btn('Start', () => rediger(true), 'mini primary')))) : null,
    st.etasje === 'Ute' ? SV.ute.panel() : null, uterom.map(r => panel(r.id)),
    os.length ? h('div', { class: 'blk' }, h('h3', { text: 'Rom' }), os.map(q => { const n = (register().punkter.get(q.r.id) || []).length, sk = (register().saker.get(q.r.id) || []).length; return h('button', { type: 'button', class: 'ark-rad', onclick: () => velgRom(q.r.id, true) }, h('i', { class: 'romprikk g-' + SV.kart.gulv(q.r) }), h('span', { class: 'ark-navn' }, h('b', { text: q.r.navn || 'Uten navn' }), h('span', { class: 'meta', text: [q.ghost ? 'ikke plassert' : nb(rund(areal(q))) + ' m²', n ? `${n} ${n === 1 ? 'punkt' : 'punkter'}` : ''].filter(Boolean).join(' · ') })), sk ? h('span', { class: 'chip warn', text: sk === 1 ? '1 sak' : sk + ' saker' }) : null); })) : null,
    SV.tegner() ? rw(h('div', { class: 'blk' }, h('div', { class: 'acts' }, btn('Nytt rom', () => nyttRom(), 'mini')))) : null];
}
/* ---------- arket når du retter ---------- */
const verktoy = (n, navn, fn, paa) => h('button', { type: 'button', 'aria-pressed': paa == null ? null : String(paa), onclick: fn }, ik(n), h('span', { text: navn }));
const VEGGTING = [['dør', 'dor', 'Dør'], ['vindu', 'vindu', 'Vindu'], ['åpning', 'apen', 'Åpning']];
const setteknapp = ([t, i, navn]) => verktoy(i, navn, () => { st.sett = st.sett === t ? '' : t; st.apning = null; st.ark = 'liten'; SV.render(); }, st.sett === t);
/* «Flytt ting»: det i rommet som kan flyttes. Trykk på en rad, så lyser merket opp i kartet. */
function flytteliste(id) { const r = register(), l = [...(r.punkter.get(id) || []).map(x => ({ c: 'punkter', x })), ...(r.nett.get(id) || []).map(x => ({ c: 'nett', x }))]; return h('div', { class: 'blk' }, l.length ? l.map(t => tingRad(t.c, t.x)) : h('p', { class: 'small dim', text: 'Ingen punkter eller nettutstyr i rommet.' }), SV.kartlegg && harPlan(S.rom[id]) ? h('div', { class: 'acts' }, btn('Sett ut punkter', () => SV.settUt(id), 'mini')) : null); }
function romark(id) {
  const r = S.rom[id], p = harPlan(r) ? r.plan : null;
  return [arkHode(r.navn || 'Rom', h('p', { class: 'meta', text: p ? `${nb2(p.b)} × ${nb2(p.d)} m, ${nb(rund(areal(p)))} m²` + (p.malt ? ' · målt opp' : ' · omtrentlige mål') : tegner() ? 'Dra rommet på plass, eller skriv inn målene' : 'Ikke plassert på tegningen' }), true),
    !tegner() ? [flytteliste(id), p ? moblerboks(id) : null] : [h('div', { class: 'blk ark-acts' }, h('div', { class: 'verktoy' }, verktoy('mal', 'Sett mål', () => redigerMal(id)), p ? VEGGTING.map(setteknapp) : null, p ? verktoy('punkt', 'Punkter', () => SV.kartlegg(id)) : null),
      h('div', { class: 'acts' }, btn('Rediger rom', () => SV.redigerRom(id), 'mini'), verktoyRomVed(id))), p ? moblerboks(id) : null, p ? veggboks(id) : null]];
}
/* ---------- hva veggen er laget av ---------- */
const valgtVegg = F => { const vg = SV.vegg.mellom(st.etasje).find(o => o.a === st.vegg.a && o.b === st.vegg.b); return vg ? vg.linjer.map(([x1, y1, x2, y2]) => s('line', { x1: x1 * M, y1: y1 * M, x2: x2 * M, y2: y2 * M, class: 'p-veggvalgt', style: `stroke-width:${(9 * F).toFixed(2)}px` })) : []; };
function velgVegg(o) { st.ting = st.apning = st.bunt = st.mobel = null; st.sett = ''; if (st.valgt !== o.a && st.valgt !== o.b) st.valgt = o.a; st.vegg = { a: o.a, b: o.b }; st.ark = st.rediger ? 'liten' : 'halv'; SV.render(); }
function veggboks(id) {
  const l = SV.vegg.mellom(st.etasje).filter(o => o.a === id || o.b === id); if (!l.length) return null;
  return h('div', { class: 'blk' }, h('h3', { text: 'Vegger' }), h('p', { class: 'small dim', text: 'Hva veggen er laget av, sier noe om hvor godt wifi kommer gjennom.' }), l.map(o => { const n = o.a === id ? o.b : o.a, t = SV.vegg.type(o.a, o.b); return h('button', { type: 'button', class: 'ark-rad', id: 'veggrad_' + n, onclick: () => velgVegg(o) }, h('span', { class: 'ark-navn' }, h('b', { text: 'Mot ' + ((S.rom[n] || {}).navn || 'rommet') })), h('span', { class: 'dim', text: t ? SV.vegg.typeNavn(t) : 'Vet ikke' })); }));
}
function veggark() { return [arkHode(SV.vegg.navn(st.vegg), h('p', { class: 'meta', text: 'Hva er den laget av?' }), true), h('div', { class: 'blk ark-acts' }, SV.vegg.valg(st.vegg), h('div', { class: 'acts' }, btn('Det vanlige i hver etasje', () => SV.vegg.rediger(), 'mini')))]; }
/* ---------- møbler ---------- */
const mobelKnapp = (romId, id) => h('button', { type: 'button', class: 'btn mini', id: 'mob_' + id, onclick: () => velgMobel(romId, id) }, SV.mobler.navn(id));
function moblerboks(id) {
  if (!st.lag.mobler || !SV.mobler) return null; const l = SV.mobler.iRommet(id), borte = SV.mobler.borte(id), egne = SV.mobler.egne(id).length; if (!l.length && !egne) return null;
  return h('div', { class: 'blk mobler' }, h('h3', { text: 'Møbler' }), h('p', { class: 'small dim', text: l.every(t => t.flyttet) ? 'Trykk på et møbel, og dra det dit det skal stå.' : l.some(t => t.flyttet) ? 'De som ikke er flyttet, er eksempler. Trykk på et møbel, og dra det dit det skal stå.' : 'Eksempler som appen har satt ut. Trykk på et møbel, og dra det dit det skal stå.' }),
    l.length ? h('div', { class: 'chips' }, l.map(t => mobelKnapp(id, t.id))) : null,
    borte.length ? h('ul', { class: 'mobler-borte' }, borte.map(b => h('li', null, h('span', { text: SV.mobler.navn(b) + ' er tatt bort' }), btn('Legg tilbake', () => { SV.mobler.tilbake(id, b); SV.render(); if (!SV.mobler.finn(id, b)) toast('Det er ikke plass til det nå. Flytt noe først.'); }, 'mini')))) : null,
    egne ? h('div', { class: 'acts' }, btn('Sett tilbake slik det var', () => { const g = SV.mobler.nullstill(id); SV.render(); toast('Møblene står slik appen satte dem.', g); }, 'mini')) : null);
}
function velgMobel(rom, id) { st.valgt = rom; st.ting = st.apning = st.bunt = null; st.sett = ''; st.mobel = { rom, id }; st.ark = 'liten'; SV.render(); }
const mobelFokus = () => { const m = st.mobel, el = m && K.etg.querySelector(`[data-mid="${CSS.escape(m.id)}"][data-mrom="${CSS.escape(m.rom)}"]`); if (el) el.focus({ preventScroll: true }); };
function dreiMobel(grader) {
  const { rom, id } = st.mobel, t = SV.mobler.finn(rom, id), til = ((t.vinkel + grader) % 360 + 360) % 360, n = SV.mobler.sett(rom, { id, x: t.x, y: t.y, vinkel: til }, 'mobel/' + rom + '/' + id);
  SV.render(); const av = n && Math.abs(((n.vinkel - til) % 360 + 540) % 360 - 180); if (!n || av > 1) toast('Det er ikke plass til å dreie det slik her.');
}
/* dx og dy i meter på arket */
function skyvMobel(dx, dy) { const { rom, id } = st.mobel, t = SV.mobler.finn(rom, id), p = S.rom[rom].plan; SV.mobler.sett(rom, { id, x: t.x + dx / p.b, y: t.y + dy / p.d, vinkel: t.vinkel }, 'mobel/' + rom + '/' + id); SV.render(); }
function mobelark() {
  const { rom, id } = st.mobel, t = SV.mobler.finn(rom, id), navn = SV.mobler.navn(id);
  return [arkHode(navn, h('p', { class: 'meta', text: `${S.rom[rom].navn || 'Rom uten navn'}. ${t.flyttet ? 'Flyttet hit' : 'Eksempel, satt ut av appen'}` }), true),
    h('div', { class: 'blk ark-acts' }, h('div', { class: 'acts' }, h('button', { type: 'button', class: 'btn', id: 'mob_drei', onclick: () => dreiMobel(90) }, 'Drei'), h('button', { type: 'button', class: 'btn', id: 'mob_litt_v', 'aria-label': 'Drei 15 grader mot klokka', onclick: () => dreiMobel(-15) }, '−15°'), h('button', { type: 'button', class: 'btn', id: 'mob_litt_h', 'aria-label': 'Drei 15 grader med klokka', onclick: () => dreiMobel(15) }, '+15°'),
      btn('Ta bort', () => { const g = SV.mobler.taBort(rom, id); st.mobel = null; SV.render(); toast(navn + ' er tatt bort.', g); }, 'danger')),
      t.flyttet ? h('div', { class: 'acts' }, btn('Tilbake til vanlig plass', () => { SV.mobler.tilbake(rom, id); SV.render(); }, 'mini')) : null)];
}
const verktoyRomVed = id => btn('Nytt rom ved siden av', () => nyttRom(id), 'mini');
function apningsark() {
  const a = { id: st.apning, ...S.apninger[st.apning] }, l = cm(Math.hypot(a.x2 - a.x1, a.y2 - a.y1)), os = oppsett(st.etasje).filter(q => !q.ghost), v = veggFor(a), sl = a.type === 'dør' ? SV.kart.slag(a, SV.kart.bandet(a, os)) : null;
  const endre = f => { write('apninger', a.id, { ...clone(S.apninger[a.id]), ...f }); SV.render(); }, bredde = d => { const n = leggPaa(v, v ? langs(v, (a.x1 + a.x2) / 2, (a.y1 + a.y2) / 2) : 0, cm(l + d)); if (n) SV.steg.samlet('bredde/' + a.id, () => endre(n)); };
  const nv = apnNavn().get(a.id) || { type: stor(a.type || 'åpning'), nr: 0, hvor: '' }, fra = v ? cm(langs(v, (a.x1 + a.x2) / 2, (a.y1 + a.y2) / 2) - l / 2) : null;
  return [arkHode(nv.type + (nv.nr ? ' ' + nv.nr : ''), h('p', { class: 'meta', text: v ? `${stor(nv.hvor)}. ${nb2(fra)} m fra hjørnet` : 'Står ikke på en vegg' }), true),
    h('div', { class: 'blk ark-acts' }, v ? h('div', { class: 'steller' }, h('span', { text: 'Bredde' }), h('div', null, ikKnapp('minus', 'Smalere', () => bredde(-0.1)), h('b', { text: nb2(l) + ' m' }), ikKnapp('pluss', 'Bredere', () => bredde(0.1)))) : null,
      h('div', { class: 'segment', role: 'group', 'aria-label': 'Hva er det?' }, VEGGTING.map(([t, , navn]) => h('button', { type: 'button', 'aria-pressed': String(a.type === t), onclick: () => { const s0 = STANDARD[t], g0 = STANDARD[a.type] || s0; endre({ type: t, bunn: a.bunn === g0[1] ? s0[1] : a.bunn, topp: a.topp === g0[2] ? s0[2] : a.topp }); } }, navn))),
      sl ? h('div', { class: 'acts' }, l < 1.4 ? btn('Heng i andre enden', () => endre({ slar: sl.slar, hengsel: sl.hengsel === 'v' ? 'h' : 'v' }), 'mini') : null, btn('Slå andre veien', () => endre({ hengsel: sl.hengsel, slar: sl.slar === 'minus' ? 'pluss' : 'minus' }), 'mini'), sl.sett ? null : btn('Slår riktig', () => endre({ hengsel: sl.hengsel, slar: sl.slar }), 'mini')) : null,
      h('div', { class: 'acts' }, btn('Alle mål', () => redigerApning(a.id), 'mini'), btn('Slett', () => { const g = remove('apninger', a.id); st.apning = null; SV.render(); toast(stor(a.type) + ' er slettet.', g); }, 'mini danger')))];
}
/* Én linje i arket, med merket slik det ser ut i kartet */
function rad(x, navn, under, fn, farge, tekst) {
  return h('button', { type: 'button', class: 'ark-rad' + (x && st.ting && st.ting.id === x.id ? ' valgt' : ''), onclick: fn }, h('i', { class: 'merke' + (farge ? '' : ' uten'), style: farge ? `background:${farge}` : null }, tekst || (x ? SV.ikon(x) : null)), h('span', { class: 'ark-navn' }, h('b', { text: navn }), under ? h('span', { class: 'meta', text: under }) : null));
}
const merkeFarge = (c, x) => (c === 'nett' ? 'var(--ink)' : iVann(x.type) ? 'var(--k-vann)' : lagFor(x) === 'annet' ? 'var(--ink-2)' : SV.kursFarge(x.kursId));
const tingRad = (c, x) => rad(x, x.navn || 'Uten navn', [c === 'nett' ? x.type : lagFor(x) === 'el' ? (S.kurser[x.kursId] ? SV.kursTittel(S.kurser[x.kursId]) : 'ukjent kurs') : x.type, SV.sted(x) ? '' : 'plassering ikke satt'].filter(Boolean).join(', '), () => velgTing(c, x.id), merkeFarge(c, x));
function kursark() {
  const k = { ...S.kurser[st.kurs], id: st.kurs }, sak = SV.runde.merke(k), ps = liste('punkter').filter(p => p.kursId === st.kurs).sort(SV.navnSort), rom = SV.romSortert().filter(r => ps.some(p => p.romId === r.id));
  return [arkHode(SV.kursTittel(k), h('p', { class: 'meta', text: [k.ampere ? k.ampere + ' A' : '', k.tverrsnitt ? nb(k.tverrsnitt) + ' mm²' : '', ps.length ? `${ps.length} ${ps.length === 1 ? 'punkt' : 'punkter'} i ${rom.length} rom` : 'ingen punkter lagt inn'].filter(Boolean).join(' · ') }), true),
    sak ? h('div', { class: 'blk acts' }, sak, h('a', { class: 'btn mini', href: '#kurser/runde/' + encodeURIComponent(k.id) }, 'Se saken')) : null, k.notat ? h('div', { class: 'blk' }, h('p', { class: 'note', text: k.notat })) : null,
    rom.map(r => h('div', { class: 'blk' }, h('h3', { text: `${r.navn || 'Rom uten navn'}, ${kortEtasje(r.etasje).toLowerCase()}` }), ps.filter(p => p.romId === r.id).map(p => tingRad('punkter', p)))), SV.foring.forKurs(st.kurs, velgForing),
    h('div', { class: 'blk' }, h('div', { class: 'acts' }, btn('Velg en annen', () => { st.kurs = ''; st.kursliste = true; st.ark = 'halv'; SV.render(); }, 'mini'), h('a', { class: 'btn mini ghost', href: '#kurser' }, 'Åpne sikringsskapet')))];
}
function tingKort() {
  const { c, id } = st.ting, x = { id, ...S[c][id] }, k = S.kurser[x.kursId], z = x.pos && typeof x.pos.z === 'number' ? x.pos.z : null, bilder = liste('dokumenter').filter(d => d[c === 'nett' ? 'nettId' : 'punktId'] === id);
  const linje = (a, b) => (b ? h('p', { class: 'ark-fakta' }, h('span', { text: a }), h('b', { text: b })) : null);
  return h('div', { class: 'blk ting-kort' }, h('div', { class: 'ting-topp' }, h('i', { class: 'merke stor' + (merkeFarge(c, x) ? '' : ' uten'), style: merkeFarge(c, x) ? `background:${merkeFarge(c, x)}` : null }, SV.ikon(x)), h('div', { class: 'grow' }, h('b', { text: x.navn || 'Uten navn' }), h('span', { class: 'meta', text: x.type || 'Annet' })), ikKnapp('lukk', 'Lukk ' + (x.navn || 'punktet'), () => { st.ting = null; SV.render(); })),
    c === 'punkter' && SV.erEl(x.type) ? linje('Kurs', k ? SV.kursTittel(k) + (x.bekreftet ? ', testet' + (x.testet ? ' ' + SV.fmtDato(x.testet) : '') : ', ikke testet') : 'Ukjent') : null, k && c === 'punkter' && SV.runde.skalAv({ ...k, id: x.kursId }) ? h('p', { class: 'flag crit', text: 'Kursen skal stå av, det er en åpen sak på den.' }) : null, linje('Høyde over gulvet', z == null ? '' : nb2(z) + ' m'), SV.samlet.valg(st.ting), c === 'punkter' ? SV.foring.styring(id, velgTing) : null, linje('Effekt', x.watt ? nb(x.watt) + ' W' : ''), linje('Merke', x.merke), c === 'punkter' ? SV.vannKort(x) : null, c === 'punkter' && SV.enhetPaa ? SV.enhetPaa(x) : null, SV.sted(x) || SV.hvor.erTing(x) ? null : h('p', { class: 'flag warn', text: 'Plasseringen er ikke satt.' }),
    SV.hvor.innhold(x).length > 1 ? h('ul', { class: 'hvor-liste' }, SV.hvor.innhold(x).map(t => h('li', { text: t }))) : x.notat ? h('p', { class: 'note', text: x.notat }) : null,
    SV.bildene(bilder),
    h('div', { class: 'acts' }, rw(btn('Rediger', () => (c === 'nett' ? SV.nett.rediger(id) : SV.redigerPunkt(id)), 'mini')), c === 'punkter' && !st.rediger && (SV.hvor.erTing(x) || !SV.sted(x)) && SV.hvor.kanSettes(x.romId) ? rw(btn(SV.sted(x) ? 'Flytt' : 'Sett i kartet', () => SV.hvor.flytt(id), 'mini')) : null, rw(btn('Ta bilde', () => SV.taBilde({ tittel: x.navn, romId: x.romId || '', [c === 'nett' ? 'nettId' : 'punktId']: id }), 'mini')), k && !st.rediger ? btn('Vis hele kursen', () => { st.kurs = x.kursId; st.valgt = st.ting = null; st.lag.el = true; SV.render(); visAlt(); }, 'mini') : null));
}
function panel(id) {
  const r = S.rom[id], p = harPlan(r) ? r.plan : null, uten = SV.ute.uten(r), g = register();
  const ps = g.punkter.get(id) || [], saker = g.saker.get(id) || [], nett = g.nett.get(id) || [], mal = SV.nett ? SV.nett.sisteFor(id) : null;
  const jobber = SV.oppgaver().filter(o => o.romId === id && o.f && !o.forslag), dok = liste('dokumenter').filter(d => d.romId === id && !d.punktId && !d.nettId && (d.fase !== 'åpen' || !SV.paa('prosjekt')));
  const ap = p && !uten ? apningerI(r.etasje).filter(a => vegger(p).some(v => paaVegg(a, v))) : [], antall = t => ap.filter(a => a.type === t).length, flertall = (n, a, b) => (n ? `${n} ${n === 1 ? a : b}` : '');
  const romdel = l => l.map(q => tingRad('punkter', q));
  return [arkHode(r.navn || 'Rom', h('p', { class: 'meta', text: p ? `${nb2(p.b)} × ${nb2(p.d)} m, ${nb(rund(areal(p)))} m²` + (p.hoyde ? `, ${nb2(p.hoyde)} m under taket` : '') + (p.malt ? ' · målt opp' : ' · omtrentlige mål') : uten ? 'Punktene plasseres på uteplassene' : 'Ikke plassert på tegningen' }), st.valgt === id),
    st.bunt ? buntKort() : null, st.ting && st.valgt === id ? tingKort() : null,
    h('div', { class: 'blk ark-acts' }, r.notat ? h('p', { class: 'note', text: r.notat }) : null, rw(h('div', { class: 'acts' }, p || uten ? btn('Sett ut punkter', () => SV.settUt(id), 'mini primary') : null, uten || !SV.tegner() ? null : btn('Sett mål', () => redigerMal(id), 'mini' + (p ? '' : ' primary')), btn('Nytt punkt', () => SV.redigerPunkt(null, { romId: id }), 'mini'), btn('Ta bilde', () => SV.taBilde({ tittel: r.navn, romId: id }), 'mini'), btn('Rediger rom', () => SV.redigerRom(id), 'mini ghost'))), p && !uten ? btn('Skal jeg bore her?', () => { st.valgt = st.ting = null; st.borevalg = true; st.ark = 'liten'; SV.render(); }, 'mini ghost') : null, ps.length || saker.length ? btn('Ark til håndverker', () => SV.tilHandverker('rom', id), 'mini ghost') : null),
    saker.length ? h('div', { class: 'blk' }, h('h3', { text: 'Åpne saker' }), saker.map(q => h('button', { type: 'button', class: 'ark-rad', onclick: () => SV.apneSak(q.id) }, h('i', { class: 'merke sak a-' + (q.alvor || 'lav') }, s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: SV.TEGN.sak }))), h('span', { class: 'ark-navn' }, h('b', { text: q.tittel }), q.nesteSteg ? h('span', { class: 'meta', text: q.nesteSteg }) : null)))) : null,
    h('div', { class: 'blk' }, h('h3', { text: 'Punkter' }), ps.length ? romdel(ps) : h('p', { class: 'small dim', text: 'Ingen punkter lagt inn.' })),
    nett.length || mal ? h('div', { class: 'blk' }, h('h3', { text: 'Nett' }), nett.map(q => tingRad('nett', q)), mal ? h('p', { class: 'small', text: 'Sist målt ' + [typeof mal.dbm === 'number' ? mal.dbm + ' dBm' : '', typeof mal.ping === 'number' ? nb(mal.ping) + (mal.pingTil ? ' ms til nettsiden' : ' ms til ruteren') : ''].filter(Boolean).join(', ') }) : null) : null,
    jobber.length ? h('div', { class: 'blk' }, h('h3', { text: 'Vedlikehold' }), jobber.map(o => h('p', { class: 'ark-fakta' }, h('span', { text: o.tittel }), h('b', { class: o.f.niva === 'senere' ? '' : 'flag warn', text: SV.statusTekst(o.f) })))) : null,
    SV.bakVeggen(id), p && !uten && !ui.readOnly && !SV.tegner() ? veggboks(id) : null, dok.length ? h('div', { class: 'blk' }, h('h3', { text: 'Bilder og dokumenter' }), SV.bildene(dok)) : null,
    ap.length ? h('div', { class: 'blk' }, h('p', { class: 'small dim', text: [flertall(antall('dør'), 'dør', 'dører'), flertall(antall('vindu'), 'vindu', 'vinduer'), flertall(antall('åpning'), 'åpning', 'åpninger')].filter(Boolean).join(', ') })) : null];
}
function velgRom(id, flyDit) {
  const r = S.rom[id]; if (!r) return; const samme = st.valgt === id && !flyDit;
  if (samme && st.rediger) { if (st.mobel || st.vegg) { st.mobel = st.vegg = null; SV.render(); } return; }
  st.mobel = st.vegg = null;
  if (samme) { st.valgt = st.ting = null; st.ark = 'liten'; SV.render(); if (!st.rediger) tilbake(); return; }
  st.etasje = r.etasje; st.valgt = id; st.ting = null; st.kursliste = false; if (st.ark === 'liten' && !st.rediger) st.ark = 'halv'; SV.render();
  if (!st.rediger && (flyDit || smal())) flyTilRom(id);
}
/* En strek på kartet. Ligger den i en annen etasje, byttes det dit. */
function velgForing(id) { const f = SV.foring.finn(id); if (!f) return; st.etasje = f.etasje; st.valgt = st.ting = st.bunt = st.vegg = st.bore = null; st.kursliste = false; if (st.kurs && f.kursId !== st.kurs) st.kurs = ''; st.foring = id; if (st.ark === 'liten') st.ark = 'halv'; K.arkNokkel = ''; SV.render(); vedStrek(f.p); }
/* Kartet flyttes så streken eller veggen ikke blir liggende under arket */
function vedStrek(p) { const x = p.map(q => q[0]), y = p.map(q => q[1]); huskSted(); kam.rort = true; fly(vis({ x0: Math.min(...x) - 0.8, y0: Math.min(...y) - 0.8, x1: Math.max(...x) + 0.8, y1: Math.max(...y) + 0.8 }, 0, Math.max(smal() ? 60 : 80, ppm()))); }
function bor(p, luft) { const w = SV.foring.veggVed(st.etasje, p.x, p.y, luft); if (!w) return false; st.valgt = st.ting = st.bunt = st.vegg = null; st.kurs = st.foring = ''; st.kursliste = st.borevalg = false; st.bore = w; st.ark = 'halv'; K.arkNokkel = ''; SV.render(); if (smal()) vedStrek([[w.x - 0.8, w.y - 0.8], [w.x + 0.8, w.y + 0.8]]); return true; }
const strekvalg = () => ({ etasje: st.etasje, lag: st.lag, kurs: st.kurs, valgt: st.foring, bore: !!st.bore });
function velgTing(c, id, flyDit = true) {
  const x = S[c][id], r = x && S.rom[x.romId]; if (!r) return;
  if (st.kurs && x.kursId !== st.kurs) st.kurs = '';
  st.etasje = r.etasje; st.valgt = x.romId; st.ting = { c, id }; st.kursliste = false; if (st.ark === 'liten') st.ark = 'halv'; K && (K.arkNokkel = ''); SV.render();
  const p = SV.sted({ id, ...x }); if (flyDit) { if (p) { huskSted(); kam.rort = true; const v = vis({ x0: p.x - 1.6, y0: p.y - 1.3, x1: p.x + 1.6, y1: p.y + 1.3 }, 0, Math.max(smal() ? 72 : 100, ppm())); fly(v); } else flyTilRom(x.romId); }
}

/* Ringen rundt det søket fant. Uten plass i rommet lyser hele rommet. Den er der til noe annet velges. */
function funnet(F) {
  const id = st.funnet, p = S.punkter[id];
  if (!(p ? st.ting && st.ting.id === id : st.valgt === id && !st.ting)) { st.funnet = null; return []; }
  const o = p && SV.sted({ id, ...p }); if (o) return [s('g', { class: 'p-funnet', transform: `translate(${o.x * M} ${o.y * M}) scale(${F * merkeFaktor()})` }, s('circle', { r: 19, class: 'luft' }), s('circle', { r: 19 }), s('circle', { r: 19, class: 'bolge' }))];
  const q = oppsett(st.etasje).find(x => x.r.id === (p ? p.romId : id)); return q ? [s('path', { d: SV.kart.vei(hjorner(q)), class: 'p-funnet rommet' })] : [];
}

/* ---------- søk ---------- */
const vask = t => String(t || '').toLocaleLowerCase('nb');
const TREFFIKON = { ny: 'M12 5v14M5 12h14', hovedkran: SV.TEGN.kran, hovedbryter: SV.TEGN.skap, skap: SV.TEGN.skap, slukkere: 'M9 8h6v13H9zM12 8V4M12 4h5M9 12h6M12 4L8 6', telefon: 'M6 3h4l1.500 5-2 1.500a11 11 0 0 0 5 5l1.500-2 5 1.500v4a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z', dok: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6', ved: 'M14.500 6.500a4 4 0 0 1 5-1l-2.500 2.500 1 2 2 1 .5-.5a4.500 4.500 0 0 1-6 3L8 20a2.100 2.100 0 0 1-3-3l6.500-6.500a4.500 4.500 0 0 1 3-4z' };
const HASTER = [['hovedkran', 'Hovedkran', 'stoppekran hovedstoppekran stenge stoppe vannet lekkasje lekker renner nød'], ['hovedbryter', 'Hovedbryter', 'slå av strømmen hovedsikring sikringsskap nød'], ['slukkere', 'Brannslukkere', 'brannslukker slukkeapparat slukningsapparat brann røyk nød'],
  ['nettselskap', 'Nettselskap', 'strømbrudd strømmen er borte telefon nød'], ['rorlegger', 'Rørlegger', 'vann lekkasje telefon nød'], ['elektriker', 'Elektriker', 'strøm telefon nød'], ['forsikring', 'Forsikring', 'skade avtale telefon nød']];
function finn(q) {
  const ord = (SV.hvor.rens(q) || vask(q)).split(/\s+/).filter(Boolean).map(SV.hvor.former); if (!ord.length) return [];
  const ut = [], rn = id => (S.rom[id] ? `${S.rom[id].navn}, ${kortEtasje(S.rom[id].etasje).toLowerCase()}` : 'ikke knyttet til noe rom');
  const prov = (navn, mer, x) => { const n = vask(navn), alt = n + ' ' + vask(mer); if (!ord.every(l => l.some(o => alt.includes(o)))) return; ut.push({ navn, ...x, p: (ord[0].some(o => n.startsWith(o)) ? 0 : ord[0].some(o => n.includes(o)) ? 1 : 2) + (x.vekt || 0) }); };
  for (const r of liste('rom')) prov(r.navn, r.etasje + ' ' + (r.notat || ''), { under: kortEtasje(r.etasje), fn: () => velgRom(r.id, true), rom: r });
  const visPunkt = p => () => { const l = lagFor(p); if (st.lag[l] === false) st.lag[l] = true; st.funnet = p.id; velgTing('punkter', p.id); };
  /* steder som er skrevet med ord, vises i rommet ordene nevner */
  const visRom = tekst => { const id = SV.hvor.romI(tekst); return id ? () => { st.funnet = id; velgRom(id, true); } : null; };
  for (const p of liste('punkter')) for (const n of SV.hvor.innhold(p)) if (vask(n) !== vask(p.navn)) prov(stor(n), '', { under: `${p.navn} · ${rn(p.romId)}`, fn: visPunkt(p), x: p, c: 'punkter', vekt: 0.05 });
  for (const p of liste('punkter')) { const k = S.kurser[p.kursId]; prov(p.navn, `${p.type} ${(S.rom[p.romId] || {}).navn || ''} ${k ? SV.kursTittel(k) : ''} ${p.notat || ''}`, { under: rn(p.romId) + (k ? ' · ' + SV.kursKort(k) : ''), fn: visPunkt(p), x: p, c: 'punkter', vekt: 0.1 }); }
  for (const n of liste('nett')) prov(n.navn, `${n.type} ${n.merke || ''} ${(S.rom[n.romId] || {}).navn || ''} nett`, { under: rn(n.romId), fn: () => { st.lag.nett = true; if (S.rom[n.romId]) velgTing('nett', n.id); else SV.go('nett'); }, x: n, c: 'nett', vekt: 0.1 });
  for (const k of liste('kurser')) prov(SV.kursTittel(k), 'sikring', { under: 'Vis alt på kursen', fn: () => { st.lag.el = true; st.kurs = k.id; st.valgt = st.ting = null; st.ark = 'halv'; SV.render(); visAlt(); }, farge: SV.kursFarge(k.id), nr: String(k.nr || '•'), vekt: 0.3 });
  for (const u of liste('uteplasser')) if (!u.rom) prov(u.navn, u.type, { under: 'Ute', fn: () => { tilEtasje('Ute'); }, vekt: 0.2 });
  for (const x of liste('saker')) if (x.status !== 'løst') prov(x.tittel, 'sak ' + (x.system || ''), { under: 'Sak' + (S.rom[x.romId] ? ' i ' + S.rom[x.romId].navn : ''), fn: () => SV.apneSak(x.id), sak: x, vekt: 0.4 });
  for (const k of liste('skap')) prov(k.navn, 'sikringsskap skap strøm sikring ' + (k.plassering || ''), { under: k.plassering || 'Sikringsskap', fn: (S.rom[k.romId] ? () => { st.funnet = k.romId; velgRom(k.romId, true); } : visRom(k.plassering)) || (() => SV.go('kurser')), tegn: 'skap', vekt: 0.2 });
  for (const d of liste('dokumenter')) prov(d.tittel, `dokument ${d.type || ''} ${d.notat || ''} ${(S.rom[d.romId] || {}).navn || ''}`, { under: [d.type || 'Dokument', (S.rom[d.romId] || {}).navn].filter(Boolean).join(' · '), fn: () => { const u = d.fil ? SV.filUrl(d.fil) : /^https:\/\//i.test(d.lenke || '') ? d.lenke : ''; /* samme regel som i dokumentlisten: bare https */ if (u) window.open(u, '_blank', 'noopener'); else SV.go('dokumenter'); }, tegn: 'dok', vekt: 1.6 });
  for (const o of liste('vedlikehold')) prov(o.tittel, 'vedlikehold ' + (o.system || ''), { under: 'Vedlikehold', fn: () => SV.go('vedlikehold'), tegn: 'ved', vekt: 1.7 });
  /* det man leter etter når noe skjer, med ordene man bruker da. Mangler svaret, sier søket det. */
  const nod = S.meta.nod || {};
  for (const [k, n, ord2] of HASTER) { const nr = /(?:\+47 ?)?\d(?: ?\d){7}(?!\d)/.exec(['nettselskap', 'rorlegger', 'elektriker'].includes(k) && nod[k] || ''); if (nod[k]) prov(n, ord2, { under: nod[k] + (nr ? '. Trykk for å ringe.' : ''), vekt: ['hovedkran', 'hovedbryter', 'slukkere'].includes(k) ? -2.2 : -0.5, tegn: TREFFIKON[k] ? k : k === 'forsikring' ? 'dok' : 'telefon', langt: true, fn: nr ? () => { location.href = 'tel:' + nr[0].replace(/ /g, ''); } : ['hovedkran', 'hovedbryter', 'slukkere'].includes(k) ? visRom(nod[k]) : null }); else if (!ui.readOnly && ['hovedkran', 'hovedbryter', 'slukkere'].includes(k)) prov(n, ord2, { under: 'Ikke skrevet inn ennå. Trykk for å fylle ut.', fn: () => SV.redigerNod(), tegn: k, vekt: 0.7 }); }
  /* ligger tingen i en liste på et sted, vises tingen og ikke stedet en gang til */
  const i = new Set(ut.filter(t => t.c === 'punkter' && t.x.navn !== t.navn).map(t => t.x.id));
  return ut.filter(t => !(t.c === 'punkter' && t.x.navn === t.navn && t.p >= 2 && i.has(t.x.id))).sort((a, b) => a.p - b.p || SV.navnSort(a, b)).slice(0, 12).concat(nyttPunkt(q));
}
/* «ny stikkontakt i stua», «bryter gang»: legg det inn med ett trykk i kartet */
const NYTT = [['Stikkontakt', /^stikk(ontakt(en|er)?)?$/], ['Bryter', /^bryter(en|e)?$/], ['Lys', /^(lys|lampe|taklys|lyspunkt)$/]], ENT = { Stikkontakt: 'Ny stikkontakt', Bryter: 'Ny bryter', Lys: 'Nytt lys' };
function nyttPunkt(q) {
  if (ui.readOnly) return []; const o = String(q).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean), t = NYTT.find(([, re]) => o.some(x => re.test(x))); if (!t) return [];
  const rom = SV.hvor.romI(q), r = S.rom[rom], kjent = r ? String(r.navn || '').toLowerCase().split(/\s+/) : [], rest = o.filter(x => !t[1].test(x) && !/^(ny|nytt|nye|legg|sett|inn|til|en|et|i|på|ved|og)$/.test(x) && !kjent.some(n => x.startsWith(n.replace(/e$/, '')))); if (rest.length) return [];
  return [{ navn: ENT[t[0]] + (r ? ' i ' + r.navn : ''), under: 'Trykk i kartet der den er', tegn: 'ny', p: 9, fn: () => SV.settNytt(t[0], rom) }];
}
let treffene = [], treffNr = 0;
function visTreff() {
  const q = K.sok.value.trim(); treffene = finn(q); treffNr = 0; K.sokrad.classList.toggle('fylt', !!q); const tom = !q && document.activeElement === K.sok ? SV.hvor.forslag(id => { st.funnet = id; K.sok.blur(); lukkTreff(); velgTing('punkter', id); }) : null; K.treff.hidden = !q && !tom; K.sok.setAttribute('aria-expanded', String(!!q));
  if (tom) { K.treff.replaceChildren(tom); K.sok.removeAttribute('aria-activedescendant'); return; }
  K.treff.replaceChildren(...(treffene.length ? treffene.map((t, i) => h('button', { type: 'button', role: 'option', id: 'treff_' + i, 'aria-selected': String(i === 0), class: 'ark-rad' + (t.langt ? ' langt' : ''), onclick: () => ta(i) },
    t.rom ? h('i', { class: 'romprikk g-' + SV.kart.gulv(t.rom) }) : h('i', { class: 'merke' + (t.farge || (t.c && merkeFarge(t.c, t.x)) || t.sak || t.tegn ? '' : ' uten') + (t.sak ? ' sak a-' + t.sak.alvor : ''), style: t.sak ? null : t.farge || (t.c && merkeFarge(t.c, t.x)) ? `background:${t.farge || merkeFarge(t.c, t.x)}` : null }, t.nr || (t.tegn ? s('svg', { viewBox: '0 0 24 24' }, s('path', { d: TREFFIKON[t.tegn] })) : t.x ? SV.ikon(t.x) : t.sak ? s('svg', { viewBox: '0 0 24 24' }, s('path', { d: SV.TEGN.sak })) : null)),
    h('span', { class: 'ark-navn' }, h('b', { text: t.navn }), h('span', { class: 'meta', text: t.under })))) : q ? [h('p', { class: 'sheet-empty', text: `Fant ikke «${q}» i huset.` }), rw(h('div', { class: 'acts treff-ny' }, !SV.paa('hvor') ? null : btn(`Legg inn hvor «${kort(SV.hvor.rens(q) || q, 22)}» ligger`, () => { K.sok.value = ''; visTreff(); lukkTreff(); SV.hvor.skjema(stor(SV.hvor.rens(q) || q), st.valgt || ''); }, 'mini'), btn('Legg til som punkt', () => { K.sok.value = ''; visTreff(); SV.redigerPunkt(null, { navn: stor(q), type: /kran|vann|bereder|utekran/i.test(q) ? 'Vann' : /sluk|avløp/i.test(q) ? 'Avløp' : /lys|lampe/i.test(q) ? 'Lys' : 'Stikkontakt', ...(st.valgt ? { romId: st.valgt } : {}) }); }, 'mini ghost')))] : []));
  K.sok.setAttribute('aria-activedescendant', treffene.length ? 'treff_0' : '');
}
function lukkTreff() { if (!K) return; K.treff.hidden = true; K.sok.setAttribute('aria-expanded', 'false'); }
function ta(i) { const t = treffene[i]; if (!t || !t.fn) return; K.sok.value = ''; K.sokrad.classList.remove('fylt'); K.sok.blur(); lukkTreff(); t.fn(); }
function sokTast(e) {
  if (e.key === 'Escape') { K.sok.value = ''; visTreff(); svgEl.focus({ preventScroll: true }); return; }
  if (e.key === 'Enter') { e.preventDefault(); ta(treffNr); if (document.activeElement === document.body) svgEl.focus({ preventScroll: true }); return; }
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; e.preventDefault(); const l = K.treff.querySelectorAll('[role=option]'); if (!l.length) return;
  treffNr = (treffNr + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length; l.forEach((x, i) => x.setAttribute('aria-selected', String(i === treffNr))); l[treffNr].scrollIntoView({ block: 'nearest' }); K.sok.setAttribute('aria-activedescendant', 'treff_' + treffNr);
}

/* ---------- sol og himmelretning ---------- */
function solNaa() { const inn = SV.sol.innst(), sol = SV.sol.pos(st.solMin == null ? Date.now() : SV.sol.fraVegg(SV.today(), st.solMin), inn.lat, inn.lon); return { inn, sol, oppe: SV.sol.synlig(sol, inn) }; }
function solTekst({ inn, sol, oppe }) { return inn.forside == null ? 'Sett husets retning under Sol først' : !oppe ? (sol.alt > 0 ? 'Sola er bak ' + SV.sol.bak(sol.az, inn) : 'Sola er ikke oppe') : `Sola står i ${SV.sol.himmelnavn(sol.az)}, ${Math.round(sol.alt)}° opp`; }
function solrad() {
  K.sol.hidden = !st.lag.sol || st.rediger; if (K.sol.hidden || K.sol.contains(document.activeElement)) return;
  const min = st.solMin == null ? SV.sol.minNaa() : st.solMin, t = h('b', { class: 'p-soltekst', text: solTekst(solNaa()) }), kl = h('span', { class: 'sol-kl', text: klok(min) });
  const oppdater = () => { t.textContent = solTekst(solNaa()); kl.textContent = klok(st.solMin == null ? SV.sol.minNaa() : st.solMin); tegn(); kompass(); };
  K.sol.replaceChildren(t, h('div', { class: 'sol-rad' }, kl, h('input', { type: 'range', id: 'plan_solmin', min: 0, max: 1435, step: 5, value: min, 'aria-label': 'Klokkeslett for sola', oninput: e => { st.solMin = +e.target.value; oppdater(); } }), btn('Nå', () => { st.solMin = null; if (document.activeElement) document.activeElement.blur(); SV.render(); }, 'mini')));
}
const klok = m => `${String(Math.floor(m / 60)).padStart(2, '0')}.${String(Math.round(m) % 60).padStart(2, '0')}`;
/* Forsiden ligger nederst på arket. Uten retning vises ingen nordpil. */
function kompass() {
  const f = SV.sol.innst().forside; K.kompass.hidden = f == null; if (f == null) return; const { sol, oppe } = solNaa(), v = az => az - f - 180 + (st.snudd ? 90 : 0);
  K.kompass.replaceChildren(s('svg', { viewBox: '-24 -24 48 48', role: 'img', 'aria-label': `Nord er ${Math.round(((v(0) % 360) + 360) % 360)} grader fra toppen av arket` }, s('circle', { r: 21, class: 'ko-ring' }), s('g', { transform: `rotate(${v(0)})` }, s('path', { d: 'M0 -15L5 3L0 0L-5 3Z', class: 'ko-nord' }), s('text', { y: 14, 'text-anchor': 'middle', transform: `rotate(${-v(0)} 0 11)` }, 'N')), st.lag.sol && oppe ? s('circle', { r: 5, cy: -21, transform: `rotate(${v(sol.az)})`, class: 'ko-sol' }) : null));
}

/* ---------- tegning ---------- */
/* Mens en vegg eller en dør dras, tegnes huset som om endringen var lagret. Den lagres når fingeren slippes. */
function tegn() {
  const f = drag && drag.forhand; if (!f) { tegnNaa(); return; }
  const gml = [], g0 = reg; for (const c of ['rom', 'apninger', 'punkter', 'nett', 'nettmal', 'meta']) for (const [id, x] of Object.entries(f[c] || {})) { gml.push([c, id, S[c][id]]); S[c][id] = x; }
  reg = null; SV.moblerFrisk = !!drag.mobel; try { tegnNaa(); } finally { SV.moblerFrisk = false; for (const [c, id, x] of gml) S[c][id] = x; reg = g0; if (!g0) regNr = -1; }
}
const proev = new Set(); let proevNr = 0;
const lyser = id => (SV.nattStand ? !!(SV.nattStand.get(id) || { lys: [] }).lys.length : SV.valg.les('kart') === 'natt' && !st.rediger && proev.has(id));
const INGEN = { el: false, vann: false, nett: false, sol: false, saker: false, mal: false, mobler: false, smart: false, annet: false };
/* I varmekartet er det cellene som teller, så lagene er av mens det tegnes. Valgene i raden står urørt. */
function tegnNaa() {
  if (!svgEl || !kam.w) return; const v = SV.varme.paa(); K.varme = v;
  if (!v) { SV.varme.tegn(K.lerret, [], varmeKam()); tegnKart(); return; }
  const lag = st.lag, sm = SV.smartStand; st.lag = INGEN; SV.smartStand = null;
  try { tegnKart(); } finally { st.lag = lag; SV.smartStand = sm; }
  SV.varme.tegn(K.lerret, varmeflater(), varmeKam());
}
/* Rommene i etasjen, og terrassen der rom ute uten egen tegning samles */
const varmeflater = () => [...oppsett(st.etasje), ...(st.etasje === 'Ute' && SV.ute.samleflate() ? liste('rom').filter(SV.ute.uten).slice(0, 1).map(r => ({ r, ...SV.ute.samleflate().plan })) : [])];
function tegnKart() {
  const ny = K.etasje !== st.etasje, gml = K.etg, vist = st.rediger ? 'rediger' : [st.valgt, st.kurs, JSON.stringify(st.lag)].join();
  const os = oppsett(st.etasje).map(q => (drag && drag.id === q.r.id && drag.plan ? { ...q, ...drag.plan, ghost: false } : q)), paa = os.filter(q => !q.ghost), F = kam.u, apn = apningerI(st.etasje);
  const nk = drag ? '' : [K.varme ? SV.varme.nokkel() : '', SV.dataNr, st.etasje, st.rediger, JSON.stringify(st.lag), JSON.stringify(st.settPkt), st.lag.smart || SV.nattStand ? SV.smartNr : '', SV.valg.les('kart'), !!SV.nattStand, proevNr, st.funnet, st.lag.mobler ? SV.moblerNr : '', st.valgt, st.ting && st.ting.id, st.bunt && st.bunt.ting.map(t => t.id).join('+'), st.mobel && st.mobel.rom + '/' + st.mobel.id, st.vegg && st.vegg.a + '/' + st.vegg.b, st.apning, st.sett, st.kurs, st.foring, st.bore && [st.bore.x, st.bore.y], F.toFixed(4), st.solMin, st.lag.sol ? Math.floor(Date.now() / 60000) : ''].join();
  if (nk && nk === K.nokkel) return; K.nokkel = nk; kam.tegnetU = F;
  const g = [], bi = S.plan[nokkel(st.etasje)], bu = bi && bi.bilde ? SV.filUrl(bi.bilde) : null, r0 = rammeRundt(st.etasje);
  /* rutenettet: én rute er én meter */
  const x0 = Math.floor(r0.x0 - 8), x1 = Math.ceil(r0.x1 + 8), y0 = Math.floor(r0.y0 - 8), y1 = Math.ceil(r0.y1 + 8); let d = '';
  for (let x = x0; x <= x1; x++) d += `M${x * M} ${y0 * M}V${y1 * M}`; for (let y = y0; y <= y1; y++) d += `M${x0 * M} ${y * M}H${x1 * M}`;
  K.grunn.replaceChildren(s('path', { d, class: 'p-rute' }));
  /* etasjen under synes som en svak kontur der den stikker ut */
  const under = etasjeUnder(st.etasje); if (under) g.push(s('path', { d: under, class: 'p-under' }));
  g.push(...SV.kart.murer(st.etasje, paa), ...(st.etasje === 'Ute' ? SV.ute.tegn(st.etasje, M, tegner(), F) : []));
  const so = st.lag.sol ? solNaa() : null, solOppe = so && so.oppe && so.inn.forside != null;
  for (const q of os) if (q.r.id !== st.valgt) g.push(romTegn(q)); const vq = os.find(q => q.r.id === st.valgt); if (vq) g.push(romTegn(vq));
  if (bu) g.push(s('image', { href: bu, x: bi.x * M, y: bi.y * M, width: bi.b * M, opacity: tegner() ? bi.styrke || 0.5 : 0, class: 'p-bilde' }));
  if (solOppe) g.push(...SV.kart.sollys(paa, apn, so.sol, so.inn.forside));
  g.push(...SV.kart.delevegger(st.etasje, paa));
  /* i «Rediger plan» kan møblene tas tak i, og det valgte ligger øverst */
  if (st.lag.mobler && st.rediger && SV.moblerTegn) {
    const l = SV.moblerTegn(st.etasje, '', [], 0, { valgt: st.mobel ? st.mobel.rom + '/' + st.mobel.id : '' }).filter(Boolean); l.sort((a, b) => a.classList.contains('valgt') - b.classList.contains('valgt'));
    for (const el of l) el.addEventListener('keydown', e => {
      const p = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], er = st.mobel && st.mobel.id === el.dataset.mid && st.mobel.rom === el.dataset.mrom;
      if (e.key === 'Enter' || e.key === ' ') velgMobel(el.dataset.mrom, el.dataset.mid); else if (er && p) skyvMobel(...fraV(...p).map(z => z * 0.05)); else if (er && (e.key === 'r' || e.key === 'R') && !e.ctrlKey && !e.metaKey) dreiMobel(90); else return;
      e.preventDefault(); e.stopPropagation(); mobelFokus();
    });
    g.push(...l);
  }
  if (st.lag.mobler && !st.rediger && SV.moblerTegn) g.push(...SV.moblerTegn(st.etasje, st.valgt, paa.flatMap(q => tingI(q.r.id)).map(t => SV.sted(t.x)).filter(Boolean), 12 * F * merkeFaktor() / M).filter(Boolean));
  if (solOppe) for (const q of paa) for (const v of vegger(q)) {
    /* yttervegger som vender mot sola. Arkets nederste kant er forsiden. */
    const az = so.inn.forside + Math.atan2(-v.nx, v.ny) * 180 / Math.PI, t = SV.kart.ytter();
    if (!paa.some(o => o !== q && inni(o, v.mx + v.nx * 0.45, v.my + v.ny * 0.45)) && SV.sol.vinkel(so.sol.az, SV.sol.norm(az)) < 88) g.push(s('line', { x1: (v.x1 + v.nx * t) * M, y1: (v.y1 + v.ny * t) * M, x2: (v.x2 + v.nx * t) * M, y2: (v.y2 + v.ny * t) * M, class: 'p-solvegg' }));
  }
  for (const a of apn) { const el = SV.kart.apning(a, paa, tegner()); if (tegner() && st.lys === a.id) el.classList.add('lyst'); g.push(el); }
  if (st.etasje !== 'Ute') g.push(...SV.ute.tegn(st.etasje, M, tegner(), F));
  if (st.lag.mal) g.push(...SV.kart.maal(st.etasje, paa, F));
  /* natt: vinduene i rom med lys på skinner utover */
  if (SV.valg.les('kart') === 'natt') for (const q of paa) if (lyser(q.r.id)) for (const v of vegger(q)) for (const a of apn) if (a.type === 'vindu' && paaVegg(a, v)) g.push(s('path', { d: `M${a.x1 * M} ${a.y1 * M}L${a.x2 * M} ${a.y2 * M}`, class: 'p-vindulys bred' }), s('path', { d: `M${a.x1 * M} ${a.y1 * M}L${a.x2 * M} ${a.y2 * M}`, class: 'p-vindulys' }));
  if (!K.varme) for (const el of SV.foring.tegn({ ...strekvalg(), F, rett: RETT })) { el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); velgForing(el.dataset.foring); } }); g.push(el); }
  if (st.bore) g.push(...SV.foring.boretegn(st.bore, F));
  if (st.ting && st.ting.c === 'punkter' && !st.rediger) g.push(...SV.foring.buer(st.ting.id, st.etasje));
  /* punktene ligger over dørene, så de alltid kan leses og dras */
  if (st.funnet && !st.rediger) g.push(...funnet(F)); else st.funnet = null;
  K.bunter = finnBunter([...os, ...(st.etasje === 'Ute' ? liste('rom').filter(SV.ute.uten).map(r => ({ r })) : [])], F);
  for (const q of os) g.push(...tingTegn(q, F));
  if (st.etasje === 'Ute') for (const r of liste('rom').filter(SV.ute.uten)) g.push(...tingTegn({ r, ...SV.ute.samleflate().plan, ute: true }, F));
  if (st.settPkt && st.settPkt.sted) { const q = paa.find(o => o.r.id === st.settPkt.romId); if (q) g.push(s('g', { class: 'p-nyting', transform: `translate(${(q.x + st.settPkt.sted.x * q.b) * M} ${(q.y + st.settPkt.sted.y * q.d) * M}) rotate(${st.snudd ? -90 : 0}) scale(${F})` }, s('circle', { r: 15 }), s('path', { d: 'M-6 0H6M0-6V6' }))); }
  if (!st.rediger && st.vegg) g.push(...valgtVegg(F));
  if (tegner()) {
    /* de som heter det samme, har nummeret fra lista i kartet også */
    const navn = apnNavn(); for (const a of apn) { const nr = (navn.get(a.id) || {}).nr; if (!nr) continue; const b = SV.kart.bandet(a, paa), [x, y] = b.p(b.l / 2, (b.lo + b.hi) / 2); g.push(s('g', { class: 'p-apnnr', 'data-nr': a.id, style: `transform:translate(${(x * M).toFixed(1)}px,${(y * M).toFixed(1)}px) ${RETT} scale(${F.toFixed(4)})` }, s('circle', { r: 9 }), s('text', { y: 4, 'text-anchor': 'middle' }, String(nr)))); }
    g.push(...grep(paa, apn, F));
  }
  const etg = s('g', { class: 'p-etasje' + (st.valgt && !st.rediger ? ' har-valgt' : '') + (st.kurs ? ' har-kurs' : '') }, g);
  if (ny && K.etasje && !rolig() && svgEl.isConnected) {
    /* går du opp, synker den gamle etasjen ned under den nye, og omvendt */
    const rang = e => SV.ETASJER.indexOf(e), opp_ = st.etasje !== 'Ute' && K.etasje !== 'Ute' ? Math.sign(rang(st.etasje) - rang(K.etasje)) : 0, sentrum = `${kam.x * M}px ${kam.y * M}px`, valg = { duration: 380, easing: 'cubic-bezier(.2,.7,.2,1)' };
    svgEl.querySelectorAll('.p-gammel').forEach(x => x.remove());
    gml.setAttribute('class', 'p-gammel'); gml.setAttribute('aria-hidden', 'true'); etg.style.transformOrigin = gml.style.transformOrigin = sentrum;
    if (opp_ < 0) K.scene.insertBefore(etg, gml); else K.scene.append(etg);
    gml.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: opp_ > 0 ? 'scale(.9)' : opp_ < 0 ? 'scale(1.12)' : 'none' }], { ...valg, fill: 'forwards' }).onfinish = () => gml.remove();
    etg.animate([{ opacity: 0, transform: opp_ > 0 ? 'scale(1.12)' : opp_ < 0 ? 'scale(.9)' : 'none' }, { opacity: 1, transform: 'none' }], valg);
  } else if (K.vist && K.vist !== vist && !drag && !rolig() && svgEl.isConnected) {
    /* et annet rom, en kurs eller et lag: det nye ligger ferdig under, og det gamle toner bort */
    svgEl.querySelectorAll('.p-gammel').forEach(x => x.remove()); gml.setAttribute('class', gml.getAttribute('class') + ' p-gammel'); gml.setAttribute('aria-hidden', 'true');
    K.scene.insertBefore(etg, gml); gml.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-out', fill: 'forwards' }).onfinish = () => gml.remove();
  } else gml.replaceWith(etg);
  K.vist = vist; K.etg = etg; K.etasje = st.etasje;
}
/* Håndtakene ligger øverst, så de alltid kan tas: ett per vegg i det valgte rommet, eller endene på den valgte åpningen */
function grep(paa, apn, F) {
  const g = [], pil = (el, dx, dy) => { el.addEventListener('keydown', e => { const p = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (p) { e.preventDefault(); e.stopPropagation(); dx(fraV(...p)); } }); return el; };
  const a = st.apning && apn.find(x => x.id === st.apning);
  if (a) {
    const l = Math.hypot(a.x2 - a.x1, a.y2 - a.y1), v = veggFor(a), til = d => { if (!v) return; const n = leggPaa(v, langs(v, (a.x1 + a.x2) / 2, (a.y1 + a.y2) / 2) + d, l, 0.01); if (n) { write('apninger', a.id, { ...clone(S.apninger[a.id]), ...n }); SV.render(); } };
    g.push(s('line', { x1: a.x1 * M, y1: a.y1 * M, x2: a.x2 * M, y2: a.y2 * M, class: 'p-apnvalgt', style: `stroke-width:${(26 * F).toFixed(2)}px` }),
      pil(s('g', { class: 'p-grep', 'data-apngrep': 'm', tabindex: '0', role: 'button', 'aria-label': 'Flytt langs veggen med piltastene' }, s('line', { x1: a.x1 * M, y1: a.y1 * M, x2: a.x2 * M, y2: a.y2 * M, stroke: 'transparent', 'stroke-width': 44 * F, 'stroke-linecap': 'round' })), p => til((p[0] + p[1]) * 0.05)),
      ...[[a.x1, a.y1, '1', a.x1 - a.x2, a.y1 - a.y2], [a.x2, a.y2, '2', a.x2 - a.x1, a.y2 - a.y1]].map(([x, y, n, ux, uy]) => s('g', { class: 'p-grep', 'data-apngrep': n, style: `transform:translate(${(x * M + ux / l * 13 * F).toFixed(1)}px,${(y * M + uy / l * 13 * F).toFixed(1)}px) scale(${F.toFixed(4)})` }, s('circle', { r: 20, class: 'felt' }), s('circle', { r: 8 }))));
    if (drag && drag.apn) g.push(lapp((a.x1 + a.x2) / 2 * M + fraV(0, -34)[0] * F, (a.y1 + a.y2) / 2 * M + fraV(0, -34)[1] * F, nb2(cm(l)) + ' m' + (v ? ', ' + nb2(cm(langs(v, (a.x1 + a.x2) / 2, (a.y1 + a.y2) / 2) - l / 2)) + ' fra hjørnet' : ''), F));
    return g;
  }
  if (st.vegg) g.push(...valgtVegg(F));
  const q = !st.sett && !st.mobel && !st.vegg && paa.find(o => o.r.id === st.valgt); if (!q) return g;
  vegger(q).forEach((v, i) => {
    if (v.l < 0.35 || v.l * M / F < 34) return; const x = v.mx * M + v.nx * 2 * F, y = v.my * M + v.ny * 2 * F, ns = (Math.abs(v.ny) > Math.abs(v.nx)) !== !!st.snudd, snu = Math.atan2(v.y2 - v.y1, v.x2 - v.x1) * 180 / Math.PI;
    g.push(pil(s('g', { class: 'p-grep ' + (ns ? 'ns' : 'ew'), 'data-rom': q.r.id, 'data-vegg': i, tabindex: '0', role: 'button', 'aria-label': `Flytt ${sideNavn(v)}. Piltastene flytter 5 cm.`, style: `transform:translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${snu.toFixed(1)}deg) scale(${F.toFixed(4)})` }, s('rect', { x: -26, y: -20, width: 52, height: 38, class: 'felt' }), s('rect', { x: -15, y: -5, width: 30, height: 10, rx: 5 })),
      p => { const m = (p[0] * v.nx + p[1] * v.ny) * 0.05; if (m) { lagreVegg(SV.geo.flyttVegg(q.r.id, i, m)); SV.render(); const n = svgEl.querySelector(`.p-grep[data-vegg="${i}"]`); if (n) n.focus(); } }));
  });
  if (drag && drag.vegg != null) { const v = vegger(q)[drag.vegg]; g.push(lapp(v.mx * M - v.nx * 52 * F, v.my * M - v.ny * 52 * F, `${nb2(q.b)} × ${nb2(q.d)} m`, F)); }
  else if (drag && drag.plan) g.push(lapp((q.x + q.b / 2) * M + fraV(0, -34)[0] * F, (q.y + q.d / 2) * M + fraV(0, -34)[1] * F, `${nb2(q.b)} × ${nb2(q.d)} m`, F));
  return g;
}
function lapp(x, y, t, F) { const b = t.length * 7.8 + 18; return s('g', { class: 'p-lapp', style: `transform:translate(${x.toFixed(1)}px,${y.toFixed(1)}px) ${RETT} scale(${F.toFixed(4)})` }, s('rect', { x: -b / 2, y: -14, width: b, height: 28, rx: 14 }), s('text', { y: 5, 'text-anchor': 'middle' }, t)); }
function lagreVegg(u) { if (!u.m) return; for (const c of ['rom', 'apninger', 'punkter', 'nett', 'nettmal', 'meta']) for (const [id, x] of Object.entries(u[c] || {})) write(c, id, clone(x)); }
function etasjeUnder(e) {
  const rekke = SV.ETASJER.filter(x => !['Ute', 'Ikke plassert'].includes(x)), i = rekke.indexOf(e);
  for (let j = i - 1; j >= 0; j--) { const l = liste('rom').filter(r => r.etasje === rekke[j] && harPlan(r)); if (l.length) return SV.kart.omrissFor(rekke[j]) ? SV.kart.vei(SV.kart.omrissFor(rekke[j])) : l.map(r => SV.kart.vei(hjorner(r.plan))).join(''); }
  return '';
}
function romTegn(q) {
  const { r } = q, X = q.x * M, Y = q.y * M, B = q.b * M, D = q.d * M, k = [], valgt = st.valgt === r.id, d = SV.kart.vei(hjorner(q));
  const mal = st.lag.nett && SV.nett ? SV.nett.sisteFor(r.id) : null, treff = st.kurs && (register().punkter.get(r.id) || []).some(p => p.kursId === st.kurs);
  const kl = 'p-rom g-' + SV.kart.gulv(r) + ' b-' + SV.kart.bruk(r) + (q.ghost ? ' ghost' : '') + romFarge(r) + (valgt ? ' valgt' : '') + (mal ? ' sig-' + SV.nett.signal(mal.dbm).niva : '');
  k.push(s('path', { d, class: kl }));
  if (!q.ghost && !mal && ['flis', 'bord', 'dekke'].includes(SV.kart.gulv(r))) k.push(s('path', { d, class: 'p-monster', fill: `url(#m-${SV.kart.gulv(r)})` }));
  if (!q.ghost && !mal && SV.valg.les('kart') === 'akvarell') k.push(...SV.kart.akvarell(q));
  if (!q.ghost && lyser(r.id)) k.push(s('path', { d, class: 'p-glod', fill: 'url(#m-glod)' }));
  const sm = !q.ghost && SV.smartStand && SV.smartStand.get(r.id); if (sm && sm.temp != null) k.push(s('path', { d, class: 'p-temp', fill: SV.smartFarge(sm.temp) }));
  if (!valgt && (st.valgt && !st.rediger) && !lyser(r.id)) k.push(s('path', { d, class: 'p-slor' }));
  if (treff) k.push(s('path', { d, class: 'p-kursrom', fill: SV.kursFarge(st.kurs) }));
  if (valgt) k.push(s('path', { d, class: 'p-valgt' }));
  if (tegner() && valgt && !q.ghost && !st.sett && !st.apning && !st.mobel) { const u = kam.u, [hx, hy] = Array.isArray(q.hjorner) ? hjorner(q).reduce((a, c) => (c[0] + c[1] > a[0] + a[1] ? c : a)).map(z => z * M) : [X + B, Y + D]; /* et rom med egen form har håndtaket i sitt eget hjørne */ k.push(s('path', { d: `M${hx - 16 * u} ${hy}L${hx} ${hy - 16 * u}V${hy}Z`, class: 'p-hjorne', 'data-hjorne': '1' }), s('rect', { x: hx - 22 * u, y: hy - 22 * u, width: 30 * u, height: 30 * u, fill: 'transparent', class: 'p-hjornefelt', 'data-hjorne': '1' })); }
  const n = (register().punkter.get(r.id) || []).length, el = s('g', { 'data-rom': r.id, class: 'p-gruppe' + (valgt ? ' valgt' : ''), tabindex: '0', role: 'button', 'aria-pressed': String(valgt), 'aria-label': `${r.navn || 'Rom uten navn'}${q.ghost ? ', ikke plassert' : `, ${nb(rund(areal(q)))} kvadratmeter`}${K.varme ? `, ${SV.varme.navn()}: ${(SV.varme.rom(r.id) || { lang: 'ingenting' }).lang}` : n ? `, ${n} ${n === 1 ? 'punkt' : 'punkter'}` : ''}` }, k);
  el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); velg(r.id); } });
  return el;
}
/* Midten av rommet slik øyet ser den: stedet lengst fra veggene, eller midt på når rommet er et rektangel */
function midten(q) {
  if (!Array.isArray(q.hjorner)) return [q.x + q.b / 2, q.y + q.d / 2];
  const vs = vegger(q), til = (x, y) => Math.min(...vs.map(v => { const t = Math.max(0, Math.min(1, ((x - v.x1) * (v.x2 - v.x1) + (y - v.y1) * (v.y2 - v.y1)) / (v.l * v.l))); return Math.hypot(x - v.x1 - t * (v.x2 - v.x1), y - v.y1 - t * (v.y2 - v.y1)); }));
  let b = [q.x + q.b / 2, q.y + q.d / 2], best = inni(q, ...b) ? til(...b) + 0.05 : -1;
  for (let i = 1; i < 14; i++) for (let j = 1; j < 14; j++) { const x = q.x + q.b * i / 14, y = q.y + q.d * j / 14; if (inni(q, x, y)) { const a = til(x, y); if (a > best + 0.01) { best = a; b = [x, y]; } } }
  return b;
}
/* Finner plass til navnet og til merkene som ikke er plassert, uten at de dekker hverandre eller merkene som står fast.
   De uplasserte samles i en egen ramme, så det ikke ser ut som om de står et bestemt sted. */
/* Walk-in blir Walk- og in, Soverom blir Sove- og rom */
function deling(n) { const m = /^(.{2,}-)(.+)$/.exec(n) || /^(.{3,}?)(rom|stue|kjøkken|gang|garasje|kontor|bad|bod|loft)$/i.exec(n); return m ? [m[1].endsWith('-') ? m[1] : m[1] + '-', m[2]] : [n]; }
function fordel(q, F) {
  /* alt regnes slik det ligger på skjermen, også når tegningen er snudd */
  const { r } = q, v = synsramme(q), X = v.x * M, Y = v.y * M, B = v.b * M, D = v.d * M, R = 12 * F * merkeFaktor(), alt = tingI(r.id), rolig0 = !st.kurs && !st.rediger && !(st.settPkt && st.settPkt.romId === r.id) && !(st.ting && st.ting.id && alt.some(t => t.x.id === st.ting.id)),
    /* langt unna: bare antallet i hvert rom */
    fjernt = rolig0 && ppm() < 29 && alt.length > 1, alle = fjernt ? [] : alt, [mx, my] = tilV(...midten(q)).map(z => z * M), inniV = (x, y) => inni(q, ...fraV(x, y));
  /* møblene er svake hindre: navnet velger ledig gulv når det finnes */
  const mob = st.lag.mobler && !st.rediger && SV.moblerFlater && !q.ghost ? SV.moblerFlater(st.etasje, r.id).map(m => { const [ax, ay] = tilV(m.x0, m.y0), [bx, by] = tilV(m.x1, m.y1); return { x: Math.min(ax, bx) * M, y: Math.min(ay, by) * M, b: Math.abs(bx - ax) * M, h: Math.abs(by - ay) * M, vekt: 0.01 }; }) : [];
  const faste = alle.map(t => SV.sted(t.x)).filter(Boolean).map(p => { const [x, y] = tilV(p.x, p.y); return { x: x * M, y: y * M }; }), losse0 = alle.filter(t => !SV.sted(t.x)); let losse = losse0;
  /* varselet i hjørnet er også noe navnet og merkene må vike for */
  const k13 = 13 * F, sak = !st.lag.saker || !register().saker.get(r.id) ? null : [[X + B - k13, Y + k13], [X + k13, Y + k13], [X + B - k13, Y + D - k13], [X + k13, Y + D - k13]].map(([x, y]) => ({ x, y, fri: (inniV(x / M, y / M) ? 0 : -1e4) + Math.min(30 * F, ...faste.map(f => Math.hypot(f.x - x, f.y - y))) - (mob.some(m => x > m.x - k13 && x < m.x + m.b + k13 && y > m.y - k13 && y < m.y + m.h + k13) ? 14 * F : 0) })).reduce((a, c) => (c.fri > a.fri + 1 ? c : a));
  if (sak) faste.push(sak);
  const inne = b => [[0, 0], [1, 0], [1, 1], [0, 1], [0.5, 0], [0.5, 1]].every(([u, v]) => inniV((b.x + 1 + u * (b.b - 2)) / M, (b.y + 1 + v * (b.h - 2)) / M));
  /* hvor stor del av teksten som havner utenfor rommet */
  const utenfor = b => { let n = 0; for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) if (!inniV((b.x + (i + 0.5) / 7 * b.b) / M, (b.y + (j + 0.5) / 3 * b.h) / M)) n++; return n / 21; };
  const dekker = (b, l) => l.reduce((a, c) => a + (c.b ? Math.max(0, Math.min(b.x + b.b, c.x + c.b) - Math.max(b.x, c.x)) * Math.max(0, Math.min(b.y + b.h, c.y + c.h) - Math.max(b.y, c.y)) * (c.vekt || 1) : (() => { const dx = c.x - Math.max(b.x, Math.min(c.x, b.x + b.b)), dy = c.y - Math.max(b.y, Math.min(c.y, b.y + b.h)); return Math.max(0, R + 2 - Math.hypot(dx, dy)) * 20; })()), 0);
  /* den plassen nærmest midten som er helt fri. Finnes ingen, er det bedre å stikke litt utenfor rommet enn å dekke noe */
  const finn = (b, h, harde, nedenfra) => {
    const hinder = [...harde, ...mob]; let best = null; const ys = [], xs = [];
    for (let y = Y + 5; y <= Y + D - h - 5; y += Math.max(6, D / 24)) ys.push(y); if (!ys.length) ys.push(Y + 3); if (nedenfra) ys.reverse();
    for (let x = X + 5; x <= X + B - b - 5; x += Math.max(6, B / 24)) xs.push(x); if (!xs.length) xs.push(X + 5);
    const p = ys.flatMap(y => xs.map(x => [x, y])); if (!nedenfra) p.sort((c, e) => Math.hypot(c[0] + b / 2 - mx, c[1] + h / 2 - my) - Math.hypot(e[0] + b / 2 - mx, e[1] + h / 2 - my));
    for (const [x, y] of p) { const f = { x, y, b, h }, u = dekker(f, hinder) + (inne(f) ? 0 : 10 + utenfor(f) * 60); if (!u) return f; if (!best || u < best.u) best = { ...f, u }; }
    return best;
  };
  /* navnet: krympes litt, så deles det på to linjer, så kuttes det */
  const navn = r.navn || 'Rom', plass = B - 14, bredde = (s0, l) => Math.max(...l.map(x => x.length)) * s0 * 0.58, ord = navn.split(' ').length > 1 ? navn.split(' ') : deling(navn);
  const delt = ord.length > 1 ? ord.slice(1).map((_, i) => (navn.includes(' ') ? [ord.slice(0, i + 1).join(' '), ord.slice(i + 1).join(' ')] : ord)).sort((a, b) => bredde(1, a) - bredde(1, b))[0] : null;
  const liten = 11.5 * F; let str = 15 * F, linjer = [navn];
  while (str > liten && bredde(str, linjer) > plass) str = Math.max(liten, str - 1);
  /* ikke plass på én linje: del navnet, og krymp litt til før noe kuttes */
  if (bredde(str, linjer) > plass) { if (delt && D > 46 * F) linjer = delt; while (str > 10 * F && bredde(str, linjer) > plass) str = Math.max(10 * F, str - 0.5); const n = Math.max(3, Math.floor(plass / (str * 0.58))); linjer = linjer.map(l => kort(l, n)); }
  const mal = st.lag.nett && SV.nett ? SV.nett.sisteFor(r.id) : null, as = 11.5 * F;
  let under = q.ghost ? 'ikke plassert' : mal && [mal.dbm, mal.ping].some(v => typeof v === 'number') ? [typeof mal.dbm === 'number' ? `${mal.dbm} dBm` : '', typeof mal.ping === 'number' ? `${nb(mal.ping)} ms` : ''].filter(Boolean).join(' · ') : `${nb(rund(areal(q)))} m²`;
  if (q.ghost && under.length * as * 0.56 > plass) under = 'uplassert';
  if (K.varme) under = (SV.varme.rom(r.id) || {}).tekst || '';
  if (mal && typeof mal.dbm === 'number' && under.length * as * 0.56 > plass) under = `${mal.dbm} dBm`;
  /* er det trangt, viker arealet først, og så blir navnet på én linje */
  const steg = 2 * R + 4, prRad = Math.max(1, Math.min(losse.length, Math.floor((B - 18) / steg))), rader = Math.ceil(losse.length / prRad);
  const samlet = fjernt ? alt.length : rolig0 && losse0.length > 2 ? losse0.length : 0, s0 = 26 * F * merkeFaktor(); if (samlet) losse = [];
  /* i små rom får tallet hjørnet først, og navnet det som er igjen */
  const legg = (l, u, tallForst) => {
    let tl = samlet && tallForst ? finn(s0, s0, faste, true) : null; const opptatt = tl ? [...faste, tl] : faste;
    const tekst = { linjer: l, str, as, under: u, ...finn(Math.max(bredde(str, l), u.length * as * 0.56), l.length * str * 1.15 + (u ? as * 1.3 : 0) + 3, opptatt, false) };
    /* at et møbel står under, skal ikke gjøre at navn eller areal kuttes */
    if (mob.length && tekst.u) { tekst.paa = dekker(tekst, mob) > 0; tekst.u = dekker(tekst, opptatt) + (inne(tekst) ? 0 : 10 + utenfor(tekst) * 60); }
    const ramme = losse.length ? finn(prRad * steg + 4, rader * steg + 4, [...faste, tekst], true) : null;
    if (mob.length && ramme) ramme.u = dekker(ramme, [...faste, tekst]);
    if (samlet && !tl) tl = finn(s0, s0, [...faste, tekst], true);
    return { tekst, ramme, tl, u: (tekst.u || 0) + (ramme ? ramme.u || 0 : 0) + (tl ? dekker(tl, tallForst ? faste : [...faste, tekst]) + (inne(tl) ? 0 : 5) : 0) };
  };
  const en = delt && linjer.length > 1 ? linjer : [kort(navn, Math.max(3, Math.floor(plass / (str * 0.58))))];
  let valg = null; for (const [l, u] of [[linjer, under], [linjer, ''], [en, '']]) { for (const forst of samlet ? [false, true] : [false]) { const v = legg(l, u, forst); if (!valg || v.u < valg.u) valg = v; if (!v.u) break; } if (!valg.u) break; }
  let { tekst, ramme } = valg; const los = new Map();
  /* uteplassene har alt navnet sitt på midten */
  if (q.ute) { const n = { x: X + B * 0.2, y: Y + D / 2 - 10 * F, b: B * 0.6, h: 20 * F }; tekst = { linjer: [], under: '' }; ramme = losse.length ? finn(prRad * steg + 4, rader * steg + 4, [...faste, n], true) : null; }
  losse.forEach((t, i) => { const [x, y] = fraV(ramme.x + 4 + R + (i % prRad) * steg, ramme.y + 4 + R + Math.floor(i / prRad) * steg); los.set(t.x.id, { x, y }); });
  /* mange uten fast plass blir ett merke med antallet, så de ikke dekker rommet */
  const tall = samlet ? { ...(q.ute ? finn(s0, s0, faste, true) : valg.tl), n: samlet, fjernt } : null;
  return { tekst, ramme, los, R, sak, tall };
}
/* Navnet på et merke står under det. Er det en vegg der, står det over eller ved siden av, der det er mest gulv. */
function navnplass(q, x, y, tekst, f, luft) {
  const [vx, vy] = tilV(x / M, y / M), b = tekst.length * 6.3, plasser = [[0, 23 + luft, 'middle'], [0, -16 - luft, 'middle'], [17 + luft, 4, 'start'], [-17 - luft, 4, 'end']];
  const inne = ([dx, dy, a]) => { const x0 = dx - (a === 'middle' ? b / 2 : a === 'end' ? b : 0); let n = 0; for (let i = 0; i <= 6; i++) for (const h of [-9, 2]) if (inni(q, ...fraV(vx + (x0 + b * i / 6) * f / M, vy + (dy + h) * f / M))) n++; return n; };
  const v = plasser.map(p => [p, inne(p)]).reduce((a, c) => (c[1] > a[1] ? c : a))[0]; return { x: v[0], y: v[1], 'text-anchor': v[2] };
}
/* Merkene som dekker hverandre, samlet for hele etasjen. Gir id-en til hver ting i en bunt, og første ting tegner merket.
   I «Rediger plan» står den valgte for seg selv, så den kan dras ut. */
function finnBunter(rader, F) {
  const ut = new Map(), l = rader.flatMap(({ r }) => tingI(r.id)).filter(t => !((drag && drag.ting && drag.ting.id === t.x.id) || (st.rediger && st.ting && st.ting.id === t.x.id))).map(t => ({ t, p: SV.sted(t.x) })).filter(o => o.p).map(o => ({ t: o.t, x: o.p.x * M, y: o.p.y * M }));
  for (const b of SV.samle(l, 18 * F * merkeFaktor())) if (b.ting.length > 1) for (const o of b.ting) ut.set(o.t.x.id, b);
  return ut;
}
function buntTegn(b) {
  const ting = b.ting.map(o => o.t), farger = new Set(ting.map(t => merkeFarge(t.c, t.x))), paa = st.kurs && ting.some(t => t.x.kursId === st.kurs), valgt = (st.ting && ting.some(t => t.x.id === st.ting.id)) || (st.bunt && ting.some(t => st.bunt.ting.some(u => u.id === t.x.id)));
  const ordnet = SV.samlet.ordne(ting.map(t => ({ c: t.c, id: t.x.id }))), navn = ordnet.map(t => S[t.c][t.id].navn), el = s('g', { class: 'p-bunt' + (st.kurs && !paa ? ' av' : '') + (valgt ? ' valgt' : ''), 'data-bunt': ordnet.map(t => t.c + '/' + t.id).join(' '), 'data-rom': ting[0].x.romId, tabindex: '0', role: 'button', 'aria-label': `${ting.length} ting på samme sted: ${navn.join(', ')}`, style: `--mf:${farger.size === 1 && [...farger][0] ? [...farger][0] : 'var(--ink)'};transform:translate(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px) ${RETT} scale(var(--mk))` },
    s('title', null, navn.join('\n')), valgt ? s('circle', { r: 21, class: 'p-puls' }) : null, s('circle', { r: 14 }), s('text', { y: 5, 'text-anchor': 'middle' }, String(ting.length)));
  el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); velgBunt(el.dataset.bunt); } }); return el;
}
function velgBunt(nokler) {
  const ting = nokler.split(' ').map(n => { const i = n.indexOf('/'); return { c: n.slice(0, i), id: n.slice(i + 1) }; }), r = ting.map(t => (S[t.c][t.id] || {}).romId).find(id => S.rom[id]); if (!r) return;
  st.etasje = S.rom[r].etasje; st.valgt = r; st.ting = st.apning = null; st.kursliste = false; st.bunt = { ting, rom: r, hoyde: '' }; if (st.ark === 'liten') st.ark = 'halv'; K.arkNokkel = ''; SV.render(); SV.samlet.fokus();
}
const buntKort = () => SV.samlet.kort({ ting: st.bunt.ting, st: st.bunt, lukk: lukkArk, apne: t => velgTing(t.c, t.id, false), flytt: t => { if (st.rediger) { velgTing(t.c, t.id, false); st.ark = 'liten'; SV.render(); toast('Dra merket dit det skal stå.'); } else SV.hvor.flytt(t.id, t.c); } });
/* Punktene, nettutstyret og navnet i et rom. Stiplet kant: plasseringen er ikke satt. */
function tingTegn(q, F) {
  const { r } = q, k = [], { tekst, ramme, los, R, sak, tall } = fordel(q, F), naer = ppm() > 95, rett = st.snudd ? 'rotate(-90)' : null, sr = synsramme(q), her = (x, y) => fraV(x, y).map(z => z.toFixed(1) + 'px').join(',');
  if (ramme) k.push(s('rect', { transform: rett, x: ramme.x, y: ramme.y, width: ramme.b, height: ramme.h, rx: R + 4, class: 'p-losse' }));
  if (tall) k.push(s('g', { class: 'p-antall' + (tall.fjernt ? '' : ' los'), 'data-antall': tall.n, style: `transform:translate(${her(tall.x + tall.b / 2, tall.y + tall.h / 2)}) ${RETT} scale(var(--mk))` }, s('title', null, tall.fjernt ? `${tall.n} punkter. Zoom inn for å se dem.` : `${tall.n} punkter uten fast plass`), s('circle', { r: 13 }), s('text', { y: 4.5, 'text-anchor': 'middle' }, String(tall.n))));
  /* den valgte tegnes sist, så den ligger øverst og kan dras */
  const er = t => +!!(st.ting && st.ting.id === t.x.id); for (const { c, x: p } of [...tingI(r.id)].sort((a, b) => er(a) - er(b))) {
    const bunt = K.bunter && K.bunter.get(p.id); if (bunt) { if (!(tall && tall.fjernt) && bunt.ting[0].t.x.id === p.id) k.push(buntTegn(bunt)); continue; }
    if (tall && (tall.fjernt || !SV.sted(p))) continue;
    const dp = drag && drag.ting && drag.ting.samling === c && drag.ting.id === p.id && drag.pos ? SV.sted({ ...p, ...drag.pos }) : SV.sted(p), valgt = st.ting && st.ting.id === p.id;
    const { x, y } = dp ? { x: dp.x * M, y: dp.y * M } : los.get(p.id), ikke = SV.sted(p) ? '' : ' (plassering ikke satt)', ku = S.kurser[p.kursId], av = st.kurs && p.kursId !== st.kurs, farge = merkeFarge(c, p);
    const a = { class: (c === 'nett' ? 'p-nett' : 'p-punkt') + (farge ? '' : ' ukjent') + (av ? ' av' : '') + (st.kurs && !av ? ' paa' : '') + (dp ? '' : ' los') + (valgt ? ' valgt' : ''), 'data-ting': c, 'data-id': p.id, 'data-rom': r.id, style: `--mf:${farge || 'var(--warn)'};transform:translate(${x.toFixed(1)}px,${y.toFixed(1)}px) ${RETT} scale(var(--mk))` };
    k.push(s('g', a, s('title', null, p.navn + (c === 'nett' ? '' : lagFor(p) === 'el' ? ': ' + (ku ? SV.kursTittel(ku) : 'ukjent kurs') : ': ' + p.type) + ikke), valgt ? s('circle', { r: 20, class: 'p-puls' }) : null,
      c === 'nett' ? s('rect', { x: -12, y: -12, width: 24, height: 24, rx: 6 }) : s('circle', { r: 12 }), s('path', { d: SV.tegnFor(p), class: 'p-ik', transform: 'translate(-8.4 -8.4) scale(.7)' }), naer && !av ? s('text', { ...navnplass(q, x, y, kort(p.navn || p.type, 22), F * merkeFaktor(), st.funnet === p.id ? 8 : 0), class: 'p-merkenavn' }, kort(p.navn || p.type, 22)) : null));
  }
  const sk = st.lag.saker ? register().saker.get(r.id) : null, mx = tekst.x + (tekst.b || 0) / 2;
  /* navnet tegnes sist med en lys kant, så det kan leses også der rommet er fullt */
  k.push(s('g', { class: 'p-tekst', 'data-navn': r.id, transform: rett }, tekst.paa ? s('rect', { x: tekst.x - 5 * F, y: tekst.y - 1 * F, width: tekst.b + 10 * F, height: tekst.h + 3 * F, rx: 7 * F, class: 'p-navnbunn g-' + SV.kart.gulv(r) + ' b-' + SV.kart.bruk(r) }) : null, tekst.linjer.map((l, i) => s('text', { x: mx, y: tekst.y + tekst.str * (0.9 + i * 1.15), 'text-anchor': 'middle', class: 'p-navn', style: `font-size:${tekst.str.toFixed(2)}px` }, l)),
    tekst.under ? s('text', { x: mx, y: tekst.y + tekst.linjer.length * tekst.str * 1.15 + tekst.as, 'text-anchor': 'middle', class: 'p-areal', style: `font-size:${tekst.as.toFixed(2)}px` }, tekst.under) : null));
  const sm = !q.ghost && SV.smartStand && SV.smartStand.get(r.id);
  if (sm) {
    /* får ikke alt plass i rommet, vises det viktigste: varsel, det som står åpent, temperaturen */
    const alle = [sm.temp != null ? nb(Math.round(sm.temp * 10) / 10) + '°' : '', sm.lys.length ? 'lys på' : '', sm.apne.length ? sm.apne[0].type + (sm.apne[0].type === 'vindu' ? ' åpent' : ' åpen') : '', sm.varsel.length ? 'varsel!' : ''], plass = sr.b * M / F - 8, bredde = t => t.length * 6.6 + 16;
    const tx = [[0, 1, 2, 3], [0, 2, 3], [2, 3], [3], [2], [0]].map(v => v.map(i => alle[i]).filter(Boolean).join(' · ')).find(t => t && bredde(t) <= plass && (!sm.varsel.length || t.includes('varsel')));
    if (tx) k.push(s('g', { class: 'p-smart' + (sm.varsel.length ? ' varsel' : ''), style: `transform:translate(${her((sr.x + sr.b / 2) * M, (sr.y + sr.d) * M - 13 * F)}) ${RETT} scale(${F.toFixed(4)})` }, s('rect', { x: -tx.length * 3.3 - 8, y: -10, width: tx.length * 6.6 + 16, height: 20, rx: 10 }), s('text', { y: 4, 'text-anchor': 'middle' }, tx)));
    for (const e of sm.lys) { const pk = S.punkter[e.punkt], o = pk && SV.sted({ ...pk, id: e.punkt }); if (o) k.unshift(s('circle', { cx: o.x * M, cy: o.y * M, r: 34, class: 'p-lyser' })); }
  }
  if (sk && sk.length) k.push(s('g', { class: 'p-sak a-' + (sk[0].alvor || 'lav'), style: `transform:translate(${her(sak.x, sak.y)}) ${RETT} scale(${(F * 0.8).toFixed(3)})` }, s('title', null, sk.map(x => x.tittel).join('\n')), s('path', { d: 'M0 -10L11 9H-11Z' }), s('text', { y: 6.5, 'text-anchor': 'middle' }, sk.length > 1 ? String(sk.length) : '!')));
  return k;
}
function velg(id) {
  /* uten kilde til lys kan rommene tennes i kartet. Det er bare for øyet, og lagres aldri. */
  if (SV.valg.les('kart') === 'natt' && !SV.nattStand && !st.rediger) { proev.has(id) ? proev.delete(id) : proev.add(id); proevNr++; }
  velgRom(id); const g = svgEl.querySelector(`[data-rom="${CSS.escape(id)}"].p-gruppe`); if (g) g.focus({ preventScroll: true }); }

/* Nytt rom med navn og mål i ett skjema, lagt inntil et rom som er tegnet fra før */
/* Det samme skjemaet uansett hvor du står. Er du ikke i kartet, velger du etasje selv. */
SV.nyttRom = () => { if (!SV.tegner()) toast('Rom legges inn med «Tegne planen selv» på.', null, ['Innstillinger', SV.tilTegnevalget]); else if (ui.view === 'plan' && liste('rom').length) nyttRom(); else SV.redigerRom(null, null, true); };
function nyttRom(ved) {
  const andre = oppsett(st.etasje).filter(q => !q.ghost), v0 = typeof ved === 'string' ? ved : st.valgt && andre.some(q => q.r.id === st.valgt) ? st.valgt : (andre[andre.length - 1] || { r: {} }).r.id || '';
  openForm({ title: 'Nytt rom', values: { ved: v0, side: 'h', etasje: st.etasje === 'Ikke plassert' ? '1. etasje' : st.etasje, del: 'Hoveddel' },
    fields: [{ key: 'navn', label: 'Navn', required: true, placeholder: 'Vindfang' }, { key: 'b', label: 'Bredde (m)', type: 'number', half: true, hint: 'Mot høyre på tegningen. Kan settes senere.' }, { key: 'd', label: 'Dybde (m)', type: 'number', half: true, hint: 'Nedover, mot forsiden av huset.' },
      andre.length ? { key: 'ved', label: 'Ligger inntil', type: 'select', half: true, options: andre.map(q => [q.r.id, q.r.navn]) } : null, andre.length ? { key: 'side', label: 'På hvilken side?', type: 'select', half: true, options: SIDER } : null,
      { key: 'etasje', label: 'Etasje', type: 'select', half: true, options: SV.ETASJER }, { key: 'del', label: 'Del av huset', type: 'select', half: true, options: ['Hoveddel', 'Utleiedel'] }].filter(Boolean),
    sjekk: v => { const f = {}; for (const k of ['b', 'd']) if (v[k] != null && (v[k] < 0.3 || v[k] > 40)) f[k] = 'Skriv et mål mellom 0,3 og 40 meter.'; if ((v.b == null) !== (v.d == null)) f[v.b == null ? 'b' : 'd'] = 'Skriv begge målene, eller ingen.'; return f; },
    onSave: v => {
      const id = nyId(), rad = { navn: v.navn, etasje: v.etasje, del: v.del, notat: '' }, annen = v.etasje !== st.etasje;
      if (v.b != null) { /* i en annen etasje legges det rett over eller under det valgte rommet */
        const q = andre.find(o => o.r.id === v.ved), s0 = q && annen ? q : q ? vedSiden(q, v.side, v.b, v.d) : { x: 0, y: 0 }; rad.plan = { x: cm(s0.x), y: cm(s0.y), b: cm(v.b), d: cm(v.d), malt: false }; }
      if (annen) st.etasje = v.etasje; write('rom', id, rad); st.valgt = id; st.apning = null; st.ark = 'liten'; kam.rort = false; requestAnimationFrame(() => { if (!kam.rort) visAlt(); });
    } });
}
const SIDER = [['h', 'Til høyre for'], ['v', 'Til venstre for'], ['u', 'Nedenfor, mot forsiden'], ['o', 'Ovenfor, mot baksiden']];
const vedSiden = (q, side, b, d) => { const t = veggtykk(st.etasje); return { x: side === 'h' ? q.x + q.b + t : side === 'v' ? q.x - b - t : q.x, y: side === 'u' ? q.y + q.d + t : side === 'o' ? q.y - d - t : q.y }; };
function redigerMal(id) {
  const r = S.rom[id], p = harPlan(r) ? r.plan : null;
  const naboer = oppsett(r.etasje).filter(q => !q.ghost && q.r.id !== id), spor = !p && naboer.length > 0;
  openForm({
    title: 'Mål: ' + (r.navn || 'rom'), values: p || { b: null, d: null, malt: false, ved: '', side: 'h', x: spor ? null : 0, y: spor ? null : 0 },
    fields: [
      { key: 'b', label: 'Bredde på arket (m)', type: 'number', required: true, half: true },
      { key: 'd', label: 'Dybde på arket (m)', type: 'number', required: true, half: true },
      { key: 'hoyde', label: 'Takhøyde (m)', type: 'number', hint: 'Bare hvis den er annerledes enn i resten av etasjen.' },
      spor ? { key: 'ved', label: 'Ligger inntil', type: 'select', half: true, options: [['', 'Skriv inn under'], ...naboer.map(q => [q.r.id, q.r.navn])] } : null,
      spor ? { key: 'side', label: 'På hvilken side?', type: 'select', half: true, options: SIDER } : null,
      { key: 'x', label: 'Fra venstre på arket (m)', type: 'number', half: true },
      { key: 'y', label: 'Fra toppen av arket (m)', type: 'number', half: true, hint: 'Samme nullpunkt i alle etasjer. Du kan også dra rommet på plass.' },
      { key: 'malt', label: 'Målt på stedet, ikke bare anslått', type: 'checkbox' }].filter(Boolean),
    sjekk: v => {
      const f = {};
      for (const k of ['b', 'd']) if (v[k] < 0.3 || v[k] > 40) f[k] = 'Skriv et mål mellom 0,3 og 40 meter.';
      if (v.hoyde != null && (v.hoyde < 0.5 || v.hoyde > 12)) f.hoyde = 'Skriv en høyde mellom 0,5 og 12 meter.';
      if (!v.ved && (v.x == null || v.y == null)) f[spor ? 'ved' : v.x == null ? 'x' : 'y'] = spor ? 'Velg et rom det ligger inntil, eller skriv inn plasseringen.' : 'Må fylles ut.';
      return f;
    },
    onSave: v => {
      let { x, y } = v;
      const q = v.ved && naboer.find(n => n.r.id === v.ved);
      const t = veggtykk(r.etasje); if (q) { x = v.side === 'h' ? q.x + q.b + t : v.side === 'v' ? q.x - v.b - t : q.x; y = v.side === 'u' ? q.y + q.d + t : v.side === 'o' ? q.y - v.d - t : q.y; }
      const ny = medMal(p ? clone(p) : null, { x: cm(x), y: cm(y), b: cm(v.b), d: cm(v.d) });
      ny.malt = !!v.malt; if (v.hoyde == null) delete ny.hoyde; else ny.hoyde = cm(v.hoyde);
      st.valgt = id; lagrePlan(id, ny);
    },
    slettTekst: 'Ta av tegningen',
    onDelete: p ? () => { toast('Rommet er tatt av tegningen.', lagrePlan(id, null)); } : null
  });
}
function lagrePlan(id, plan) { const r = clone(S.rom[id]); if (plan) r.plan = plan; else delete r.plan; return write('rom', id, r); }
/* ---------- dører og vinduer ---------- */
/* Rommene en dør eller et vindu hører til, så like linjer i lista kan skilles fra hverandre */
const apnRom = a => alleVegger().filter((v, i, l) => paaVegg(a, v) && l.findIndex(w => w.rom === v.rom && paaVegg(a, w)) === i);
/* «nordveggen» når husets retning er satt, ellers «veggen mot forsiden» */
function veggNavn(v) { const f = SV.sol.innst().forside; return f == null ? sideNavn(v) : SV.sol.himmelnavn(Math.atan2(v.nx, -v.ny) * 180 / Math.PI + f + 180) + 'veggen'; }
/* Navn og nummer på alt i etasjen. Like navn får nummer fra venstre mot høyre, og det samme nummeret står i kartet. */
function apnNavn() {
  const like = new Map(), ut = new Map();
  for (const a of apningerI(st.etasje)) { const v = apnRom(a), hvor = !v.length ? 'står ikke på en vegg' : v.length > 1 ? 'mellom ' + v.map(w => w.romNavn).join(' og ') : `${v[0].romNavn}, ${veggNavn(v[0])}`, n = { type: stor(a.type || 'åpning'), hvor, nr: 0 }, k = n.type + hvor; ut.set(a.id, n); like.set(k, [...(like.get(k) || []), { a, n }]); }
  for (const l of like.values()) if (l.length > 1) l.sort((p, q) => p.a.x1 + p.a.x2 - q.a.x1 - q.a.x2 || p.a.y1 + p.a.y2 - q.a.y1 - q.a.y2).forEach((x, i) => { x.n.nr = i + 1; });
  return ut;
}
const apnTekst = n => n.type + (n.nr ? ' ' + n.nr : '') + ', ' + n.hvor;
/* Døra eller vinduet nærmest et sted på arket, innenfor så mange piksler fra det som er tegnet i veggen */
function apningVed(p, naer) {
  const os = oppsett(st.etasje).filter(q => !q.ghost); let best = null;
  for (const a of apningerI(st.etasje)) {
    const b = SV.kart.bandet(a, os), [ox, oy] = b.p(0, 0), [ux, uy] = b.p(1, 0).map((z, i) => z - [ox, oy][i]), t = (p.x - ox) * ux + (p.y - oy) * uy, n = (p.y - oy) * ux - (p.x - ox) * uy;
    const d = Math.hypot(Math.max(0, -t, t - b.l), Math.max(0, b.lo - n, n - b.hi)); if (d < Math.max(0.08, naer / ppm()) && (!best || d < best.d)) best = { d, a };
  }
  return best;
}
/* Avstanden i piksler fra trykket til kanten av merket, under null inni det */
const avMerke = (el, e) => { const r = el.querySelector('circle:not(.p-puls),rect').getBoundingClientRect(); return Math.hypot(r.left + r.width / 2 - e.clientX, r.top + r.height / 2 - e.clientY) - r.width / 2; };
const fingerbredde = e => (e.pointerType === 'mouse' ? 10 : 22);
/* Lyser opp det samme i kartet og i lista, uten å tegne siden på nytt */
function lysApn(id, rull) {
  st.lys = id || null; if (!K) return;
  for (const el of svgEl.querySelectorAll('.p-apning')) el.classList.toggle('lyst', el.dataset.apning === st.lys);
  for (const el of K.kropp.querySelectorAll('.apn-rad')) { const paa = el.dataset.apn === st.lys; el.classList.toggle('lyst', paa); if (paa && rull) { const a = el.getBoundingClientRect(), b = K.kropp.getBoundingClientRect(); if (a.top < b.top) K.kropp.scrollTop -= b.top - a.top + 8; else if (a.bottom > b.bottom) K.kropp.scrollTop += a.bottom - b.bottom + 8; } }
}
function velgApning(id) {
  const a = S.apninger[id]; if (!a) return; st.apning = id; st.ting = null; st.sett = ''; st.lys = null; st.ark = 'liten'; SV.render(); if (!kam.w) return;
  const mx = (a.x1 + a.x2) / 2, my = (a.y1 + a.y2) / 2, [dx, dy] = tilV(mx - kam.x, my - kam.y), x = kam.w / 2 + dx * ppm(), y = kam.h / 2 + dy * ppm(), k = kanter();
  if (x < 8 || x > kam.w - 8 || y < k.t || y > kam.h - k.b) { kam.rort = true; kam.for = null; fly(vis({ x0: mx, y0: my, x1: mx, y1: my }, 0.4, ppm())); }
}
const STANDARD = { dør: [0.9, 0, 2.05], vindu: [1.2, 0.9, 2.1], åpning: [1.2, 0, 2.1] };
const alleVegger = () => oppsett(st.etasje).filter(q => !q.ghost).flatMap(q => vegger(q).map((v, i) => ({ ...v, i, rom: q.r.id, romNavn: q.r.navn || 'Rom uten navn' })));
const langs = (v, x, y) => ((x - v.x1) * (v.x2 - v.x1) + (y - v.y1) * (v.y2 - v.y1)) / v.l;
const veggFor = a => { const l = alleVegger().filter(v => paaVegg(a, v)); return l.find(v => v.rom === st.valgt) || l[0] || null; };
/* Legger en åpning med midten m meter langs veggen, midt i veggtykkelsen. Får den ikke plass, gjøres den smalere. */
function leggPaa(v, m, bredde, rutet = 0.05) {
  if (!v || v.l < 0.35) return null; const br = Math.max(0.3, Math.min(bredde, cm(v.l))), fra = Math.max(0, Math.min(v.l - br, Math.round((m - br / 2) / rutet) * rutet)), ux = (v.x2 - v.x1) / v.l, uy = (v.y2 - v.y1) / v.l, u = halvVegg(v, st.etasje), X = v.x1 + v.nx * u, Y = v.y1 + v.ny * u;
  return { x1: cm(X + ux * fra), y1: cm(Y + uy * fra), x2: cm(X + ux * (fra + br)), y2: cm(Y + uy * (fra + br)) };
}
function naermesteVegg(p, maks) {
  let b = null; for (const v of alleVegger()) { const t = Math.max(0, Math.min(v.l, langs(v, p.x, p.y))), a = Math.hypot(p.x - v.x1 - (v.x2 - v.x1) * t / v.l, p.y - v.y1 - (v.y2 - v.y1) * t / v.l) - (v.rom === st.valgt ? 0.02 : 0); if (a < maks && (!b || a < b.a)) b = { a, v }; } return b && b.v;
}
function settApning(p) {
  const v = naermesteVegg(p, Math.max(0.5, 34 / ppm())); if (!v) { toast('Trykk nærmere en vegg.'); return; }
  const s0 = STANDARD[st.sett], sted = leggPaa(v, langs(v, p.x, p.y), s0[0]); if (!sted) { toast('Veggen er for kort.'); return; }
  const id = nyId(); write('apninger', id, { etasje: st.etasje, type: st.sett, notat: '', bunn: s0[1], topp: s0[2], ...sted }); st.sett = ''; st.apning = id; st.ark = 'liten'; SV.render();
}
function apningsboks() {
  if (!tegner()) return null;
  const navn = apnNavn(), a = apningerI(st.etasje).sort((p, q) => apnTekst(navn.get(p.id)).localeCompare(apnTekst(navn.get(q.id)), 'nb', { numeric: true }));
  return h('div', { class: 'sheet blk forst' }, h('h3', { text: 'Dører og vinduer' }),
    a.length ? h('ul', { class: 'apn-liste' }, a.map(x => h('li', null, h('button', { type: 'button', class: 'apn-rad' + (st.lys === x.id ? ' lyst' : ''), id: 'apn_' + x.id, 'data-apn': x.id, 'aria-pressed': String(st.apning === x.id), onclick: () => velgApning(x.id), onmouseenter: () => lysApn(x.id), onmouseleave: () => lysApn(null), onfocus: () => lysApn(x.id), onblur: () => lysApn(null) },
      h('span', null, apnTekst(navn.get(x.id)), x.notat ? h('small', { text: x.notat }) : null), h('b', { text: nb2(cm(Math.hypot(x.x2 - x.x1, x.y2 - x.y1))) + ' m' }))))) : h('p', { class: 'small dim', text: 'Ingen lagt inn i denne etasjen.' }),
    rw(h('div', { class: 'acts' }, btn('Ny dør eller vindu', () => redigerApning(), 'mini'))));
}
function redigerApning(id) {
  const old = id ? S.apninger[id] : {};
  const rom = oppsett(st.etasje).filter(q => !q.ghost).sort((a, b) => (b.r.id === st.valgt) - (a.r.id === st.valgt));
  if (!rom.length) { toast('Legg inn mål på et rom i etasjen først.'); return; }
  const alle = rom.flatMap(q => vegger(q).map((v, i) => ({ ...v, id: q.r.id + '#' + i, navn: `${q.r.navn || 'Rom uten navn'}: ${sideNavn(v)} (${nb2(cm(v.l))} m)` })));
  const paa = id ? alle.find(v => paaVegg(old, v)) : null;
  /* av de to endene er den til venstre eller øverst nærmest hjørnet */
  const fra = paa ? cm(Math.min(...[[old.x1, old.y1], [old.x2, old.y2]].map(([x, y]) => ((x - paa.x1) * (paa.x2 - paa.x1) + (y - paa.y1) * (paa.y2 - paa.y1)) / paa.l))) : null;
  const standard = STANDARD;
  openForm({
    title: id ? 'Rediger dør eller vindu' : 'Ny dør eller vindu',
    values: id ? { ...old, vegg: paa ? paa.id : '', fra, bredde: cm(Math.hypot(old.x2 - old.x1, old.y2 - old.y1)) } : { type: 'dør', vegg: alle[0].id },
    fields: [
      { key: 'type', label: 'Hva er det?', type: 'select', options: [['dør', 'Dør'], ['vindu', 'Vindu'], ['åpning', 'Åpning uten dør']] },
      { key: 'vegg', label: 'Hvilken vegg?', type: 'select', options: [...(id && !paa ? [['', 'Slik den ligger nå']] : []), ...alle.map(v => [v.id, v.navn])], hint: 'En dør mellom to rom legges inn én gang, i ett av rommene.' },
      { key: 'fra', label: 'Fra hjørnet (m)', type: 'number', half: true, hint: 'Fra venstre hjørne på arket, eller fra det øverste.' },
      { key: 'bredde', label: 'Bredde (m)', type: 'number', half: true, hint: 'Tomt gir vanlig bredde.' },
      { key: 'bunn', label: 'Underkant over gulvet (m)', type: 'number', half: true },
      { key: 'topp', label: 'Overkant over gulvet (m)', type: 'number', half: true },
      { key: 'notat', label: 'Notat', placeholder: 'Terrassedør' }],
    sjekk: v => {
      const f = {}, s0 = standard[v.type], w = alle.find(x => x.id === v.vegg), br = v.bredde == null ? s0[0] : v.bredde;
      if (br <= 0) f.bredde = 'Må være over 0.';
      if (w && v.fra == null) f.fra = 'Må fylles ut.';
      else if (w && (v.fra < 0 || v.fra + br > w.l + 0.02)) f.fra = `Får ikke plass på veggen, som er ${nb2(cm(w.l))} m.`;
      if ((v.topp == null ? s0[2] : v.topp) <= (v.bunn == null ? s0[1] : v.bunn)) f.topp = 'Må være høyere enn underkanten.';
      return f;
    },
    onSave: v => {
      const s0 = standard[v.type], w = alle.find(x => x.id === v.vegg), br = v.bredde == null ? s0[0] : v.bredde;
      const d = { ...clone(old), etasje: old.etasje || st.etasje, type: v.type, notat: v.notat, bunn: v.bunn == null ? s0[1] : v.bunn, topp: v.topp == null ? s0[2] : v.topp };
      if (w) { const ux = (w.x2 - w.x1) / w.l, uy = (w.y2 - w.y1) / w.l, u = paa && paa.id === w.id ? (old.x1 - w.x1) * w.nx + (old.y1 - w.y1) * w.ny : halvVegg(w, d.etasje), X = w.x1 + w.nx * u, Y = w.y1 + w.ny * u; /* åpningen ligger midt i veggen */ Object.assign(d, { x1: cm(X + ux * v.fra), y1: cm(Y + uy * v.fra), x2: cm(X + ux * (v.fra + br)), y2: cm(Y + uy * (v.fra + br)) }); }
      write('apninger', id || nyId(), d);
    },
    onDelete: id ? () => toast('Slettet.', remove('apninger', id)) : null
  });
}

/* ---------- høyder og tak (meta/bygg) ---------- */
function redigerBygg() {
  const old = S.meta.bygg || {}, tak = old.tak || {}, har = Array.isArray(old.etasjer) ? old.etasjer : [];
  const et = SV.ETASJER.filter(e => !['Ute', 'Ikke plassert'].includes(e) && (har.some(x => x.navn === e) || liste('rom').some(r => r.etasje === e)));
  const v0 = { yttervegg: old.yttervegg, innervegg: old.innervegg, form: tak.form || 'ukjent', mone: tak.mone || 'x', vinkel: tak.vinkel, utstikk: tak.utstikk, malt: old.malt };
  et.forEach((e, i) => { const x = har.find(y => y.navn === e) || {}; v0['g' + i] = x.gulv; v0['h' + i] = x.hoyde; });
  openForm({
    title: 'Høyder og tak', values: v0,
    fields: [
      ...et.flatMap((e, i) => [
        { key: 'g' + i, label: `Gulv i ${e} (m)`, type: 'number', half: true, hint: i === 0 ? 'Regnes fra gulvet i den nederste etasjen, som er 0.' : undefined },
        { key: 'h' + i, label: 'Takhøyde (m)', type: 'number', half: true }]),
      { key: 'yttervegg', label: 'Tykkelse yttervegg (m)', type: 'number', half: true }, { key: 'innervegg', label: 'Tykkelse innervegg (m)', type: 'number', half: true },
      { key: 'form', label: 'Takform', type: 'select', half: true, options: [['ukjent', 'Vet ikke'], ['sal', 'Saltak'], ['valm', 'Valmtak'], ['pult', 'Pulttak'], ['flat', 'Flatt tak']] },
      { key: 'mone', label: 'Mønet går', type: 'select', half: true, options: [['x', 'Langs forsiden'], ['y', 'Fra forsiden og bakover']] },
      { key: 'vinkel', label: 'Takvinkel (grader)', type: 'number', half: true }, { key: 'utstikk', label: 'Takutstikk (m)', type: 'number', half: true },
      { key: 'malt', label: 'Målt på stedet, ikke bare anslått', type: 'checkbox' }],
    sjekk: v => {
      const f = {};
      et.forEach((e, i) => { if (v['h' + i] != null && (v['h' + i] < 0.5 || v['h' + i] > 12)) f['h' + i] = 'Mellom 0,5 og 12 meter.'; });
      for (const k of ['yttervegg', 'innervegg']) if (v[k] != null && (v[k] <= 0 || v[k] > 1.5)) f[k] = 'Skriv i meter, for eksempel 0,2.';
      if (v.vinkel != null && (v.vinkel < 0 || v.vinkel > 80)) f.vinkel = 'Mellom 0 og 80 grader.';
      if (v.utstikk != null && (v.utstikk < 0 || v.utstikk > 5)) f.utstikk = 'Mellom 0 og 5 meter.';
      return f;
    },
    onSave: v => {
      /* tomme felt utelates, så visningen kan si at de er anslått */
      const uten = o => Object.fromEntries(Object.entries(o).filter(x => x[1] != null));
      const d = { ...clone(old), etasjer: [...et.map((e, i) => uten({ ...(har.find(y => y.navn === e) || {}), navn: e, gulv: v['g' + i], hoyde: v['h' + i] })).filter(x => x.gulv != null || x.hoyde != null), ...har.filter(x => !et.includes(x.navn))],
        yttervegg: v.yttervegg, innervegg: v.innervegg, tak: uten({ ...tak, form: v.form, mone: v.mone, vinkel: v.vinkel, utstikk: v.utstikk }), malt: v.malt };
      write('meta', 'bygg', uten(d));
    }
  });
}

/* ---------- bilde å tegne etter ---------- */
function bildeboks() {
  if (!tegner()) return null;
  const k = nokkel(st.etasje), b = S.plan[k];
  const inp = h('input', { type: 'file', id: 'plan_fil', accept: 'image/png,image/jpeg,image/webp', hidden: true, onchange: async e => {
    const f = e.target.files[0]; if (!f) return;
    toast('Laster opp bildet …');
    const r = await SV.lastOpp(f, { ko: true, tatt: x => write('plan', k, { bilde: x.id, x: 0, y: 0, b: b && b.b ? b.b : 10, styrke: 0.5 }) }); if (r) SV.render();
  } });
  const juster = f => { const d = clone(S.plan[k]); f(d); write('plan', k, d); };
  return h('div', { class: 'sheet blk forst' }, h('h3', { text: 'Bilde å tegne etter' }), inp,
    b && b.bilde ? [
      h('p', { class: 'small', text: 'Sett bredden så kjente mål på bildet stemmer med rutene.' }),
      h('label', { class: 'vfelt' }, h('span', { class: 'vlab', text: 'Hele bildet er så bredt (m)' }), h('input', { type: 'text', inputmode: 'decimal', id: 'plan_bb', value: nb(b.b), onchange: e => { const v = Number(e.target.value.replace(',', '.')); if (v > 0 && v < 200) juster(d => { d.b = v; }); e.target.blur(); } })),
      h('div', { class: 'acts' }, btn('Bytt bilde', () => inp.click(), 'mini'), SV.slettKnapp(() => { toast('Bildet er fjernet.', SV.remove('plan', k)); SV.render(); }, 'Fjern bildet', 'mini'))
    ] : [h('p', { class: 'small', text: 'Har du plantegningen fra salgsoppgaven eller byggesaken? Last opp et bilde av den og dra rommene oppå.' }), h('div', { class: 'acts' }, btn('Last opp bilde', () => inp.click(), 'mini'))]);
}


/* Tykkelsen på veggen mellom to rom, når rommene er tegnet med innvendige mål */
const veggtykk = etasje => (innvendig(etasje) ? (S.meta.bygg || {}).innervegg || 0.1 : 0);
/* Fester kanter til naborom når de er nærmere enn 25 cm. Med innvendige mål blir det plass til veggen imellom. */
function fest(p, id, hjorne) {
  /* v: kanter som passer for rommets venstre og øverste side, h: for høyre og nederste */
  const xs = { v: [], h: [] }, ys = { v: [], h: [] }, t = veggtykk(st.etasje);
  for (const o of oppsett(st.etasje)) if (!o.ghost && o.r.id !== id) for (const [l, a, b] of [[xs, o.x, o.x + o.b], [ys, o.y, o.y + o.d]]) { l.v.push(a, b + t); l.h.push(b, a - t); }
  const naer = (v, l) => { let b = null; for (const x of l) if (Math.abs(x - v) < 0.25 && (b == null || Math.abs(x - v) < Math.abs(b - v))) b = x; return b; };
  if (hjorne) {
    const hx = naer(p.x + p.b, xs.h), hy = naer(p.y + p.d, ys.h);
    return { x: p.x, y: p.y, b: hx == null ? rund(p.b) : cm(hx - p.x), d: hy == null ? rund(p.d) : cm(hy - p.y) };
  }
  const v = naer(p.x, xs.v), hh = naer(p.x + p.b, xs.h), o = naer(p.y, ys.v), u = naer(p.y + p.d, ys.h);
  return { x: v != null ? cm(v) : hh != null ? cm(hh - p.b) : rund(p.x), y: o != null ? cm(o) : u != null ? cm(u - p.d) : rund(p.y), b: p.b, d: p.d };
}
/* ---------- fingre, mus og tastatur ---------- */
function tilArk(e) { const r = svgEl.getBoundingClientRect(); return panTil(e.clientX - r.left - kam.w / 2, e.clientY - r.top - kam.h / 2); }
const finger = new Map(); let pan = null, knip = null;
function nullPan(e) { pan = { x: e.clientX, y: e.clientY, kx: kam.x, ky: kam.y, flyttet: false, spor: [[e.timeStamp, e.clientX, e.clientY]], mal: e.target }; }
function nullKnip() { const [a, b] = [...finger.values()], r = svgEl.getBoundingClientRect(), mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top; const [vx, vy] = fraV(mx - kam.w / 2, my - kam.h / 2); kam.for = null; knip = { r, l: Math.hypot(a.x - b.x, a.y - b.y) || 1, u: kam.u, ax: kam.x + vx * kam.u / M, ay: kam.y + vy * kam.u / M }; }
function ned(e) {
  clearTimeout(hold); if (e.button) return;
  cancelAnimationFrame(kam.anim); kam.anim = 0; lukkTreff(); if (document.activeElement === K.sok) K.sok.blur();
  finger.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { svgEl.setPointerCapture(e.pointerId); } catch { /* eldre nettlesere */ }
  ui.laas = true;
  if (finger.size === 2) { drag = null; pan = null; nullKnip(); tegn(); return; }
  if (finger.size > 2) return;
  if (tegner() && !st.sett) {
    const vg = e.target.closest('[data-vegg]'), ag = e.target.closest('[data-apngrep]');
    if (vg) { const i = +vg.dataset.vegg, q = oppsett(st.etasje).find(o => o.r.id === vg.dataset.rom); drag = { id: q.r.id, vegg: i, v: vegger(q)[i], fra: q, start: tilArk(e), px: e.clientX, py: e.clientY, flyttet: false }; e.preventDefault(); return; }
    if (ag && S.apninger[st.apning]) { drag = { apn: st.apning, ende: ag.dataset.apngrep, a: clone(S.apninger[st.apning]), start: tilArk(e), px: e.clientX, py: e.clientY, flyttet: false }; e.preventDefault(); return; }
  }
  if (st.sett || (st.apning && !e.target.closest('[data-ting]'))) { nullPan(e); return; }
  const pg = e.target.closest('[data-ting]'), rg = pg || e.target.closest('.p-gruppe');
  /* møbler: med mus dras de med en gang, med finger når møbelet er valgt */
  if (st.rediger && st.lag.mobler && SV.mobler && !pg && !e.target.closest('[data-hjorne]')) {
    const a = tilArk(e), t = tegner() && apningVed(a, 0) ? null : SV.mobler.ved(st.etasje, a.x, a.y, e.pointerType === 'mouse' ? 0 : 12 / ppm());
    if (t && (e.pointerType === 'mouse' || (st.mobel && st.mobel.id === t.id && st.mobel.rom === t.rom.id))) { drag = { mobel: { id: t.id, x: t.x, y: t.y, vinkel: t.vinkel }, id: t.rom.id, start: a, px: e.clientX, py: e.clientY, flyttet: false }; e.preventDefault(); return; }
  }
  /* med mus kan alt dras med en gang. Med finger flyttes kartet, til rommet er valgt. */
  if (st.rediger && rg && (pg || tegner()) && (pg || e.pointerType === 'mouse' || rg.dataset.rom === st.valgt)) {
    const id = rg.dataset.rom, q = oppsett(st.etasje).find(o => o.r.id === id);
    drag = { id, start: tilArk(e), fra: q, hjorne: !!e.target.closest('[data-hjorne]'), flyttet: false, ting: pg ? { samling: pg.dataset.ting, id: pg.dataset.id } : null, px: e.clientX, py: e.clientY }; e.preventDefault(); return;
  }
  nullPan(e); startHold(e);
}
/* Holder man på en vegg uten å dra, svarer kartet på om noe er kjent i den */
let hold = 0, holdt = false;
function startHold(e) {
  holdt = false; if (st.rediger || st.settPkt || st.sett || K.varme) return; const p = tilArk(e), pil = e.pointerType;
  hold = setTimeout(() => { if (!pan || pan.flyttet || finger.size !== 1) return; if (bor(p, Math.min(0.5, Math.max(0.2, (pil === 'mouse' ? 8 : 16) / ppm())))) { pan = null; holdt = true; if (navigator.vibrate) navigator.vibrate(15); } }, 550);
}
let ramme_ = 0;
/* To fingre gir to meldinger per bilde. Kartet flyttes én gang per bilde. */
let kamR = 0; const kamSnart = () => { if (!kamR) kamR = requestAnimationFrame(() => { kamR = 0; settKam(); }); };
const snart = () => { if (!ramme_) ramme_ = requestAnimationFrame(() => { ramme_ = 0; if (drag) tegn(); }); };
function flytt(e) {
  const f0 = finger.get(e.pointerId); if (f0) { f0.x = e.clientX; f0.y = e.clientY; }
  if (knip && finger.size >= 2) {
    const [a, b] = [...finger.values()], r = knip.r, mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
    kam.u = Math.max(U_MIN, Math.min(U_MAX, knip.u * knip.l / (Math.hypot(a.x - b.x, a.y - b.y) || 1))); Object.assign(kam, panTil(kam.w / 2 - mx, kam.h / 2 - my, { x: knip.ax, y: knip.ay })); kam.rort = true; kamSnart(); return;
  }
  if (pan && f0) {
    const dx = e.clientX - pan.x, dy = e.clientY - pan.y; if (!pan.flyttet && Math.hypot(dx, dy) < 6) return;
    if (!pan.flyttet) { pan.flyttet = true; kam.for = null; svgEl.classList.add('drar'); }
    Object.assign(kam, panTil(-dx, -dy, { x: pan.kx, y: pan.ky })); kam.rort = true; pan.spor.push([e.timeStamp, e.clientX, e.clientY]); if (pan.spor.length > 6) pan.spor.shift(); kamSnart(); return;
  }
  if (!drag && !pan && !knip && tegner() && e.pointerType === 'mouse') { const a = !st.sett && !e.target.closest('[data-ting]') && apningVed(tilArk(e), fingerbredde(e)), id = a ? a.a.id : null; svgEl.classList.toggle('overapn', !!id); if (id !== (st.lys || null)) lysApn(id, true); return; }
  if (!drag || !st.rediger) return;
  if (!drag.flyttet && Math.hypot(e.clientX - drag.px, e.clientY - drag.py) < 5) return;
  drag.flyttet = true;
  const a = tilArk(e), f = drag.fra, dx = a.x - drag.start.x, dy = a.y - drag.start.y;
  if (drag.vegg != null) {
    const v = drag.v; let m = dx * v.nx + dy * v.ny; const c = v.mx * v.nx + v.my * v.ny;
    /* fester til vegger som går på samme linje i andre rom, ellers til hele 5 cm */
    const linjer = alleVegger().filter(w => w.rom !== drag.id && Math.abs(w.nx * v.nx + w.ny * v.ny) > 0.99).map(w => { const k = w.mx * v.nx + w.my * v.ny; return w.nx * v.nx + w.ny * v.ny > 0 ? k : k - veggtykk(st.etasje); }).filter(k => Math.abs(k - c - m) < 9 / ppm() && Math.abs(k - c) > 0.02).sort((p, q) => Math.abs(p - c - m) - Math.abs(q - c - m));
    m = linjer.length ? cm(linjer[0] - c) : Math.round(m * 20) / 20; if (drag.forhand && drag.m === m) return; drag.m = m; drag.forhand = SV.geo.flyttVegg(drag.id, drag.vegg, m, 0.35); snart(); return;
  }
  if (drag.mobel) {
    const p = S.rom[drag.id].plan, m = drag.mobel, r3 = z => Math.round(z * 1000) / 1000; drag.til = { ...m, x: r3(m.x + dx / p.b), y: r3(m.y + dy / p.d) }; drag.forhand = { rom: { [drag.id]: SV.mobler.forhand(drag.id, drag.til) } }; snart(); return;
  }
  if (drag.apn) {
    const g = drag.a, l = Math.hypot(g.x2 - g.x1, g.y2 - g.y1), v0 = veggFor(g); let n = null;
    if (drag.ende === 'm') { const mx = (g.x1 + g.x2) / 2 + dx, my = (g.y1 + g.y2) / 2 + dy, v = naermesteVegg({ x: mx, y: my }, 0.9) || v0; if (v) n = leggPaa(v, langs(v, mx, my), l); }
    else if (v0) { const t = [[g.x1, g.y1], [g.x2, g.y2]].map(([x, y]) => langs(v0, x, y)), i = drag.ende === '1' ? 0 : 1, fast = t[1 - i], ny = Math.max(0, Math.min(v0.l, Math.round((langs(v0, g[i ? 'x2' : 'x1'] + dx, g[i ? 'y2' : 'y1'] + dy)) * 20) / 20)); if (Math.abs(ny - fast) >= 0.3 && (ny - fast) * (t[i] - fast) > 0) n = leggPaa(v0, (ny + fast) / 2, Math.abs(ny - fast), 0.01); }
    if (n) { drag.forhand = { apninger: { [drag.apn]: { ...g, ...n } } }; snart(); } return;
  }
  if (drag.ting) {
    /* ute følger punktet den flaten det slippes på, ellers den nærmeste */
    const kl = v => Math.max(0.02, Math.min(0.98, v)), av = p => Math.hypot(a.x - Math.max(p.x, Math.min(p.x + p.b, a.x)), a.y - Math.max(p.y, Math.min(p.y + p.d, a.y)));
    const u = f ? null : SV.ute.flater().sort((p, q) => inni(q.plan, a.x, a.y) - inni(p.plan, a.x, a.y) || av(p.plan) - av(q.plan))[0], q = f || u.plan;
    drag.pos = { pos: { x: kl((a.x - q.x) / q.b), y: kl((a.y - q.y) / q.d) }, uteplassId: u ? u.id : undefined };
  } else if (!f) return;
  else {
    const p = drag.hjorne ? { x: f.x, y: f.y, b: Math.max(0.8, f.b + dx), d: Math.max(0.8, f.d + dy) } : { x: f.x + dx, y: f.y + dy, b: f.b, d: f.d };
    drag.plan = medMal(f.ghost ? null : S.rom[drag.id].plan, fest(p, drag.id, drag.hjorne));
  }
  snart();
}
/* Trykket treffer det nærmeste merket innenfor en fingerbredde, ellers rommet under */
function trykk(e) {
  if (st.settPkt) {
    const p = tilArk(e), q = oppsett(st.etasje).find(o => !o.ghost && inni(o, p.x, p.y)); if (!q) { toast('Trykk inne i et rom.'); return; }
    /* nær en vegg havner punktet på veggen */
    let x = p.x, y = p.y; const v = vegger(q).map(w => ({ w, a: (w.mx - x) * w.nx + (w.my - y) * w.ny })).filter(o => o.a >= 0 && o.a < 0.3).sort((a, b) => a.a - b.a)[0]; if (v) { x += v.w.nx * v.a; y += v.w.ny * v.a; }
    const f = z => Math.round(Math.max(0, Math.min(1, z)) * 1000) / 1000; Object.assign(st.settPkt, { romId: q.r.id, sted: { x: f((x - q.x) / q.b), y: f((y - q.y) / q.d) } }); st.valgt = q.r.id; if (st.settPkt.fast) SV.settFast(); else if (st.ark === 'liten') st.ark = 'halv'; SV.render(); return;
  }
  if (st.borevalg) { if (!bor(tilArk(e), Math.max(0.3, 26 / ppm()))) toast('Trykk nærmere en vegg.'); return; }
  let best = null; const naer = e.pointerType === 'mouse' ? 6 : 14;
  for (const el of K.etg.querySelectorAll('[data-ting],[data-bunt]')) { const a = avMerke(el, e); if (a < naer && (!best || a < best.a)) best = { a, el }; }
  if (best && (!st.rediger || (best.a < 0 && !st.sett && !st.apning))) { if (best.el.dataset.bunt) { velgBunt(best.el.dataset.bunt); return; } velgTing(best.el.dataset.ting, best.el.dataset.id, false); if (smal()) velgTing(best.el.dataset.ting, best.el.dataset.id); return; }
  const p = tilArk(e), q = oppsett(st.etasje).find(o => inni(o, p.x, p.y));
  if (st.sett) { settApning(p); return; }
  if (st.rediger) {
    const ap = tegner() && apningVed(p, fingerbredde(e));
    if (ap) { velgApning(ap.a.id); return; }
    const vv = st.apning || !tegner() ? null : SV.vegg.ved(st.etasje, p.x, p.y, (e.pointerType === 'mouse' ? 4 : 9) / ppm()); if (vv) { velgVegg(vv); return; }
    const mt = st.lag.mobler && SV.mobler && !st.apning ? SV.mobler.ved(st.etasje, p.x, p.y, e.pointerType === 'mouse' ? 0 : 8 / ppm()) : null; if (mt) { velgMobel(mt.rom.id, mt.id); return; }
    if (st.apning) { st.apning = null; if (q) st.valgt = q.r.id; SV.render(); return; }
  }
  if (!st.rediger && !K.varme) { const f = SV.foring.ved(strekvalg(), p.x, p.y, (e.pointerType === 'mouse' ? 6 : 11) / ppm()); if (f) { velgForing(f.id); return; } if (!q && (st.foring || st.bore)) { lukkArk(); return; } }
  if (q) velg(q.r.id); else if (best) velg(best.el.dataset.rom); else if (st.valgt || st.ting || st.kursliste) { st.valgt = st.ting = null; st.kursliste = false; st.ark = 'liten'; SV.render(); if (!st.rediger) tilbake(); }
}
function opp(e) {
  clearTimeout(hold);
  finger.delete(e.pointerId); if (!finger.size) ui.laas = false;
  if (knip) { if (finger.size === 1) { const [f] = finger.values(); knip = null; pan = { x: f.x, y: f.y, kx: kam.x, ky: kam.y, flyttet: true, spor: [] }; } else if (!finger.size) { knip = null; } if (!finger.size) ferdig(); return; }
  if (pan) {
    const p = pan; pan = null; svgEl.classList.remove('drar'); if (e.type === 'pointercancel') { ferdig(); return; }
    if (!p.flyttet) { ferdig(); trykk(e); return; }
    /* litt fart videre når fingeren slipper */
    const f = p.spor[0], s1 = p.spor[p.spor.length - 1]; if (f && s1 && s1[0] > f[0] && e.timeStamp - s1[0] < 60 && !rolig()) { const dt = s1[0] - f[0], vx = (s1[1] - f[1]) / dt, vy = (s1[2] - f[2]) / dt; if (Math.hypot(vx, vy) > 0.25) fly({ u: kam.u, ...panTil(-vx * 160, -vy * 160) }, 480); }
    ferdig(); return;
  }
  if (holdt) { if (!finger.size) { holdt = false; ferdig(); } return; }
  if (!drag) return;
  const x = drag; drag = null;
  if (e.type === 'pointercancel') { SV.render(); return; }
  /* håndtaket på veggen ligger ofte midt på et vindu. Et trykk uten å dra gjelder vinduet. */
  if (x.vegg != null && !x.flyttet) { const o = apningVed(tilArk(e), fingerbredde(e)); if (o) { velgApning(o.a.id); return; } const p = tilArk(e), w = SV.vegg.ved(st.etasje, p.x, p.y, fingerbredde(e) / ppm()); if (w) { velgVegg(w); return; } }
  if (x.mobel) { if (!x.flyttet) { trykk(e); return; } st.valgt = x.id; st.ting = st.apning = st.bunt = null; st.mobel = { rom: x.id, id: x.mobel.id }; if (x.til && !SV.mobler.sett(x.id, x.til)) toast('Det er ikke plass til det der.'); SV.render(); return; }
  if (x.vegg != null || x.apn) { if (x.flyttet && x.forhand) { if (x.apn) write('apninger', x.apn, x.forhand.apninger[x.apn]); else { lagreVegg(x.forhand); const f = x.forhand.fulgte; if (f) toast(f.map(o => `${{ dør: 'Døra', vindu: 'Vinduet' }[o.type] || 'Åpningen'} ${o.kortet ? 'ble kortere' : 'fulgte med veggen'}.`).join(' ')); } } SV.render(); return; }
  if (!x.flyttet) { if (st.rediger && !x.ting) { trykk(e); return; }
    /* et merke like ved et vindu skal ikke ta trykket når fingeren var utenfor selve merket */
    if (x.ting) { const el = K.etg.querySelector(`[data-ting][data-id="${CSS.escape(x.ting.id)}"]`), o = tegner() && el && avMerke(el, e) >= 0 && apningVed(tilArk(e), fingerbredde(e)); if (o) { velgApning(o.a.id); return; } }
    if (st.rediger && x.ting && e.pointerType !== 'mouse') velgTing(x.ting.samling, x.ting.id, false); else velg(x.id); return; }
  if (x.ting && x.pos) {
    const { samling, id } = x.ting, p = S[samling][id] && clone(S[samling][id]);
    if (p) { const { pos, uteplassId } = x.pos; p.pos = { ...(p.pos || {}), x: Math.round(pos.x * 1000) / 1000, y: Math.round(pos.y * 1000) / 1000 }; p.uteplassId = uteplassId; write(samling, id, p); }
  } else if (x.plan && S.rom[x.id]) {
    const gml = harPlan(S.rom[x.id]) ? S.rom[x.id].plan : null, dx = gml ? x.plan.x - gml.x : 0, dy = gml ? x.plan.y - gml.y : 0;
    const sammeMal = gml && gml.b === x.plan.b && gml.d === x.plan.d;
    /* dører og vinduer som bare hører til dette rommet, blir med når det flyttes */
    const andre = oppsett(st.etasje).filter(q => !q.ghost && q.r.id !== x.id).flatMap(vegger);
    const med = sammeMal ? apningerI(st.etasje).filter(a => vegger(gml).some(v => paaVegg(a, v)) && !andre.some(v => paaVegg(a, v))) : [];
    for (const a of med) write('apninger', a.id, { ...clone(S.apninger[a.id]), x1: cm(a.x1 + dx), y1: cm(a.y1 + dy), x2: cm(a.x2 + dx), y2: cm(a.y2 + dy) });
    st.valgt = x.id; lagrePlan(x.id, { ...x.plan, malt: !!(gml && gml.malt && sammeMal) });
  }
  SV.render();
}
/* Det som kom fra laget mens fingeren var nede, tegnes nå */
function ferdig() { settKam(); if (ui.dirty) SV.scheduleRender(); else if (Math.abs(Math.log(kam.u / kam.tegnetU)) > 0.03) tegn(); }
function hjul(e) {
  e.preventDefault(); const r = svgEl.getBoundingClientRect(), l = e.deltaMode === 1 ? 20 : 1;
  /* to fingre på styreflaten flytter kartet, knip og musehjul zoomer */
  if (!e.ctrlKey && (e.deltaX || (Math.abs(e.deltaY) < 40 && e.deltaMode === 0))) { cancelAnimationFrame(kam.anim); kam.anim = 0; kam.rort = true; Object.assign(kam, panTil(e.deltaX, e.deltaY)); settKam(); return; }
  zoom(Math.exp(-Math.max(-160, Math.min(160, e.deltaY * l)) * (e.ctrlKey ? 0.01 : 0.0022)), e.clientX - r.left, e.clientY - r.top);
}
function tast(e) {
  const p = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (p) { e.preventDefault(); kam.rort = true; fly({ u: kam.u, ...panTil(p[0] * 90, p[1] * 90) }, 160); }
  else if (e.key === '+' || e.key === '=') zoom(1.4, null, null, 160); else if (e.key === '-') zoom(1 / 1.4, null, null, 160); else if (e.key === '0') visAlt();
}
/* Esc og / virker hvor som helst på kartsiden, ikke bare når selve tegningen har fokus */
document.addEventListener('keydown', e => {
  if (!K || ui.view !== 'plan' || !svgEl.isConnected || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || SV.$('dlg').open || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  if (e.key === '/') { e.preventDefault(); K.sok.focus(); }
  else if (e.key === 'Escape' && st.borevalg) { e.preventDefault(); st.borevalg = false; SV.render(); }
  else if (e.key === 'Escape' && (st.foring || st.bore || st.settPkt || st.apning || st.ting || st.valgt || st.kurs || st.kursliste)) {
    const id = st.valgt; e.preventDefault(); lukkArk();
    const el = id && [...K.etg.querySelectorAll('.p-gruppe')].find(g => g.dataset.rom === id); (el || svgEl).focus({ preventScroll: true });
  }
});
/* Fra «Hvor er …» på Hjem: kartet tegnes og feltet får fokus i samme trykk, så ingen bokstaver går tapt og telefonen viser tastaturet */
SV.tilSok = () => { SV.go('plan'); SV.rute(); SV.render(); if (K) K.sok.focus({ preventScroll: true }); };
SV.forlat.plan = () => { if (st.settPkt) { st.settPkt = null; st.ark = 'liten'; } st.sett = ''; if (SV.smartLag) SV.smartLag(false); finger.clear(); drag = pan = knip = null; ui.laas = false; cancelAnimationFrame(kam.anim); kam.anim = 0; lukkTreff(); };

SV.views.plan = vPlan;
SV.redigerBygg = redigerBygg;
SV.planRediger = () => rediger(true);
SV.redigerMal = id => { st.etasje = S.rom[id].etasje; redigerMal(id); };
SV.flyTilRom = flyTilRom;
SV.apneRom = id => SV.go('plan', () => { st.etasje = S.rom[id].etasje; st.valgt = id; st.ting = null; st.ark = 'halv'; st.flyTil = () => flyTilRom(id); });
SV.apnePlan = etasje => SV.go('plan', () => { st.etasje = etasje; st.valgt = st.ting = null; });
/* Etasjen du ser på hvis kursen finnes der, ellers den der kursen har flest punkter */
function etasjeForKurs(id) { const n = {}; for (const p of liste('punkter')) if (p.kursId === id && S.rom[p.romId]) { const e = S.rom[p.romId].etasje; n[e] = (n[e] || 0) + 1; } return n[st.etasje] ? st.etasje : Object.keys(n).sort((a, b) => n[b] - n[a])[0]; }
/* Vis et punkt, et nettutstyr eller en hel kurs i kartet */
SV.visITegning = (c, id) => SV.go('plan', () => { if (c === 'kurser') { st.kurs = id; st.lag.el = true; st.valgt = st.ting = null; st.ark = 'halv'; st.flyTil = () => visAlt(); const e = etasjeForKurs(id); if (e && e !== st.etasje) st.etasje = e; return; } const x = S[c][id]; if (c === 'rom') { if (!x) return; st.etasje = x.etasje || st.etasje; st.valgt = id; st.ting = st.kurs = null; st.ark = 'halv'; st.flyTil = () => velgRom(id, true); return; } if (c === 'nett') st.lag.nett = true; st.etasje = S.rom[x.romId].etasje; st.valgt = x.romId; st.ting = { c, id }; st.ark = 'halv'; st.flyTil = () => velgTing(c, id); });
SV.eksport.push(D => {
  const rom = Object.entries(D.rom || {}).map(([id, r]) => ({ id, ...r })).filter(harPlan);
  if (!rom.length) return ['## Plantegning', 'Ingen rom er lagt på tegningen ennå. Ikke anta hvor rommene ligger i forhold til hverandre.'];
  const L = ['## Plantegning', 'Mål i meter. x går mot høyre og y nedover på arket, og nederste kant er husets forside.'];
  for (const r of rom.sort((a, b) => String(a.etasje).localeCompare(String(b.etasje), 'nb'))) L.push(`- ${r.navn || 'Rom uten navn'} (${r.etasje}): ${nb2(r.plan.b)} × ${nb2(r.plan.d)} m, hjørne x ${nb2(r.plan.x)}, y ${nb2(r.plan.y)}${r.plan.hoyde ? `, takhøyde ${nb2(r.plan.hoyde)} m` : ''}${r.plan.hjorner ? `, hjørner ${r.plan.hjorner.map(p => p.join('/')).join(' ')}` : ''}, ${r.plan.malt ? 'målt' : 'omtrentlig'}.`);
  const ute = Object.values(D.rom || {}).filter(r => !harPlan(r) && r.etasje !== 'Ute').map(r => r.navn);
  if (ute.length) L.push('Ikke plassert på tegningen: ' + ute.join(', ') + '.');
  const by = (D.meta || {}).bygg;
  if (by) {
    for (const e of by.etasjer || []) L.push(`- ${e.navn}: ${[e.gulv != null ? `gulv på ${nb2(e.gulv)} m` : '', e.hoyde != null ? `takhøyde ${nb2(e.hoyde)} m` : ''].filter(Boolean).join(', ')}.`);
    if (by.tak && by.tak.form && by.tak.form !== 'ukjent') L.push(`- Tak: ${by.tak.form}${by.tak.vinkel != null ? `, ${nb(by.tak.vinkel)} grader` : ''}.`);
    if (!by.malt) L.push('Høydene og taket er anslått, ikke målt.');
  }
  const ap = Object.values(D.apninger || {});
  if (ap.length) { L.push('Dører og vinduer (x/y til x/y, underkant–overkant over gulvet):'); for (const a of ap) L.push(`- ${stor(a.type || 'åpning')} i ${a.etasje}: ${a.x1}/${a.y1} til ${a.x2}/${a.y2}, ${nb2(a.bunn)}–${nb2(a.topp)} m${a.notat ? '. ' + a.notat : ''}`); }
  const ut = Object.values(D.uteplasser || {}), p = l => (l || []).map(q => q.join('/')).join(' ');
  if (ut.length) { L.push('Ute (x/y på arket, høyde over gulvet i nederste etasje):'); for (const u of ut) L.push(`- ${u.navn} (${u.type}): ${u.type === 'trapp' ? `fra ${p([u.fra || []])} til ${p([u.til || []])}` : `hjørner ${p(u.hjorner)}${u.hoyde != null ? `, høyde ${nb2(u.hoyde)} m` : ''}`}.${u.notat ? ' ' + u.notat : ''}`); }
  return L;
});
})();
