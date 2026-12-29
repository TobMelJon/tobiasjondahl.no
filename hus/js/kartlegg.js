// Kartleggingsrunden: gå rundt i huset med telefonen og sett ut stikk, brytere, lys og nettutstyr.
// Ett rom fyller skjermen. Trykk der punktet er, velg type, og det er lagret.
// Alt skrives gjennom laget (lager.js), så det virker også når nettet er borte. Angre her virker også uten nett.
const SV = window.SV;
const { S, ui, h, s, btn, rw, liste, clone, nyId, nb2, write, remove } = SV;
const { hjorner, vegger, inni, harPlan, cm, sideNavn } = SV.geo;

/* Rekkefølgen er etter hvor ofte de trengs i en runde. Symbolene er de samme som i etasjekartet. */
const TYPER = [['Stikkontakt', 'punkter'], ['Bryter', 'punkter'], ['Lys', 'punkter'], ['Varme', 'punkter'], ['Apparat', 'punkter'], ['Wifi-node', 'nett'], ['Ruter', 'nett'],
  ['Vann', 'punkter'], ['Avløp', 'punkter'], ['Ventilasjon', 'punkter'], ['Smarthus', 'punkter'], ['TV og media', 'nett'], ['PC', 'nett'], ['Switch', 'nett'], ['Fiberboks', 'nett'], ['Kamera', 'nett'], ['Annet', 'punkter']];
const FORST = 7, VANLIG = { Stikkontakt: 0.3, Bryter: 1.1 };   // det samme som 3D-visningen bruker når høyden ikke er satt
const { tegnFor, ikon } = SV;

const st = ui.runde = { rom: '', sted: null, valgt: null, plasser: null, flere: false, sisteKurs: [], melding: '', serie: null, rest: false };
const nullstill = () => Object.assign(st, { sted: null, valgt: null, bunt: null, plasser: null, flere: false, melding: '' });

/* ---------- rommene ---------- */
/* Flatene det kan trykkes på: rommet selv, eller uteplassene når «rommet» er ute og ikke har egne mål */
const flater = (r) => (!r ? [] : SV.ute.uten(r) ? SV.ute.flater() : harPlan(r) ? [{ id: undefined, navn: '', plan: r.plan }] : []);
const kan = (r) => flater(r).length > 0, erUte = (r) => SV.ute.uten(r);
const ting = (romId) => [...liste('punkter').map((x) => ({ c: 'punkter', ...x })), ...liste('nett').map((x) => ({ c: 'nett', ...x }))].filter((x) => x.romId === romId);
const plassert = (romId) => ting(romId).filter(SV.sted);
const uplassert = (romId) => ting(romId).filter((x) => !SV.sted(x)).sort(SV.navnSort);
const romListe = () => SV.romSortert().filter((r) => r.etasje !== 'Ikke plassert' && (r.etasje !== 'Ute' || kan(r)));
export function framdrift() { const alle = romListe(); return { ferdige: alle.filter((r) => r.kartlagt).length, alle: alle.length }; }
function neste(fra) {
  const l = romListe().filter(kan), i = l.findIndex((r) => r.id === fra);
  return [...l.slice(i + 1), ...l.slice(0, Math.max(i, 0))].find((r) => !r.kartlagt) || null;
}
/* Neste rom som har punkter uten plass, i samme rekkefølge som lista */
function nesteRest(fra) { const l = romListe().filter(kan), i = l.findIndex((r) => r.id === fra); return [...l.slice(i + 1), ...l.slice(0, Math.max(i, 0))].find((r) => uplassert(r.id).length) || null; }
const adresse = (id) => 'kartlegg' + (id ? '/' + encodeURIComponent(id) : '');
SV.kartlegg = (id) => SV.go(adresse(id));
/* Fra rom til rom uten nye steg i historikken, så «tilbake» på telefonen alltid går til lista */
function byttRom(id) {
  history.replaceState(null, '', location.pathname + location.search + '#' + adresse(id));
  st.serie = null; nullstill(); SV.ruteFraHash(); SV.render();
}

/* ---------- lagre og angre ---------- */
/* Angre og gjør om er felles for hele appen (angre.js). Gjelder det et annet rom, går vi dit først. */
function steg(vei) {
  const x = SV.steg.sist(vei); if (!x) return; if (!x.her) { SV.steg[vei](); return; }
  const rom = x.romId && kan(S.rom[x.romId]) ? x.romId : '', svar = SV.steg[vei](null, true);
  if (rom && st.rom && rom !== st.rom) byttRom(rom);
  nullstill(); st.melding = svar; SV.render();
}
const navnFor = (t) => { const n = ting(st.rom).filter((x) => x.type === t).length; return n ? `${t} ${n + 1}` : t; };
function nyttPunkt(type, c, kursId = '') {
  const id = nyId(), navn = navnFor(type), felles = { navn, romId: st.rom, type, notat: '', pos: { x: st.sted.x, y: st.sted.y }, ...(st.sted.uteplassId ? { uteplassId: st.sted.uteplassId } : {}) };
  write(c, id, c === 'punkter' ? { ...felles, kursId, bekreftet: false, watt: null }
    : { ...felles, forelderId: (type !== 'Ruter' && (liste('nett').find((n) => n.type === 'Ruter') || {}).id) || '', kobling: 'ukjent', merke: '', status: 'antatt', sort: 50 });
  nullstill(); if (st.serie) { st.serie.antall++; st.serie.sist = navn; } else st.valgt = { c, id }; st.melding = navn + ' er lagret.'; SV.render();
}
function sett(x, sted) {
  const r = S[x.c][x.id]; if (!r) return;
  write(x.c, x.id, { ...clone(r), pos: { ...(r.pos || {}), x: sted.x, y: sted.y }, uteplassId: sted.uteplassId });
}
/* Etter at ett punkt er plassert, står det neste på lista klart. Da er det ett trykk per punkt. */
function plasser(x, sted, videre) {
  const l = uplassert(st.rom), i = l.findIndex((y) => y.id === x.id), nav = S[x.c][x.id] && S[x.c][x.id].navn;
  sett(x, sted);
  const n = videre ? [...l.slice(i + 1), ...l.slice(0, Math.max(i, 0))][0] : null;
  nullstill(); st.melding = `${nav} er plassert.`; if (videre) st.rest = true;
  if (n) st.plasser = { c: n.c, id: n.id, videre: true }; else st.valgt = { c: x.c, id: x.id };
  SV.render();
}
function settFerdig(ja) {
  const r = S.rom[st.rom];
  write('rom', st.rom, { ...clone(r), kartlagt: ja ? SV.today() : null });
  if (!ja) { SV.render(); return; }
  const n = neste(st.rom); byttRom(n ? n.id : '');
  st.melding = `${r.navn || 'Rommet'} er ferdig.` + (n ? '' : ' Alle rommene med mål er ferdige.'); SV.render();
}

/* ---------- tegningen ---------- */
/* Flaten lever så lenge appen er åpen, så et trykk ikke går tapt når siden tegnes på nytt. */
const flate = s('svg', { class: 'kl-flate', role: 'img' });
let sk = null, ned = null;
const paaSkjerm = (x, y) => [sk.ox + (x - sk.x0) * sk.k, sk.oy + (y - sk.y0) * sk.k];
function tegn() {
  const r = S.rom[st.rom], b = flate.getBoundingClientRect(), fl = flater(r); if (!fl.length || b.width < 10) return;
  const x0 = Math.min(...fl.map((q) => q.plan.x)), y0 = Math.min(...fl.map((q) => q.plan.y)), p = { x: x0, y: y0, b: Math.max(...fl.map((q) => q.plan.x + q.plan.b)) - x0, d: Math.max(...fl.map((q) => q.plan.y + q.plan.d)) - y0 }, kant = 34, bunn = 26, W = b.width, H = b.height, k = Math.min((W - 2 * kant) / p.b, (H - 2 * kant - bunn) / p.d);
  sk = { k, x0: p.x, y0: p.y, ox: (W - p.b * k) / 2, oy: (H - bunn - p.d * k) / 2 };
  flate.setAttribute('viewBox', `0 0 ${W} ${H}`); flate.setAttribute('aria-label', 'Tegning av ' + (r.navn || 'rommet uten navn'));
  const vei = (q) => 'M' + hjorner(q).map(([x, y]) => paaSkjerm(x, y).map((v) => v.toFixed(1)).join(' ')).join('L') + 'Z', g = [];
  /* rommet tegnes som i etasjekartet, med veggene, dørene og vinduene det har */
  const M = SV.kart.M, etg = harPlan(r) ? liste('rom').filter((o) => o.etasje === r.etasje && harPlan(o)).map((o) => ({ r: o, ...o.plan })) : [];
  if (etg.length) {
    const d = SV.kart.vei(hjorner(r.plan)), gu = SV.kart.gulv(r);
    g.push(SV.kart.monstre(), s('g', { class: 'kl-hus3', transform: `translate(${(sk.ox - sk.x0 * k).toFixed(2)} ${(sk.oy - sk.y0 * k).toFixed(2)}) scale(${(k / M).toFixed(4)})` }, SV.kart.murer(r.etasje, etg),
      etg.map((o) => (o.r.id === st.rom ? null : s('path', { d: SV.kart.vei(hjorner(o)), class: 'kl-nabogulv' }))), s('path', { d, class: 'p-rom kl-gulv g-' + gu }), ['flis', 'bord', 'dekke'].includes(gu) ? s('path', { d, class: 'p-monster', fill: `url(#m-${gu})` }) : null, SV.kart.delevegger(r.etasje, etg),
      liste('apninger').filter((a) => a.etasje === r.etasje).map((a) => SV.kart.apning(a, etg, false))));
  }
  if (erUte(r)) for (const l of SV.ute.huset()) g.push(s('path', { d: vei({ hjorner: l }), class: 'kl-nabo kl-hus' }));
  for (const q of fl) g.push(s('path', { d: vei(q.plan), class: 'kl-rom-gulv' + (etg.length ? ' over' : '') + (q.id ? ' ute' : ''), 'data-flate': q.id }));
  for (const q of fl) if (q.id && q.navnested) { const [x, y] = paaSkjerm(...q.navnested); if (q.navn.length * 7.5 < q.plan.b * k - 6) g.push(s('text', { x, y: y + 4, class: 'kl-utenavn', 'text-anchor': 'middle' }, q.navn)); }
  const punkt = (x, y, kl, type, farge) => s('g', { class: 'kl-merke ' + kl, style: farge ? `--mf:${farge}` : null, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` }, s('circle', { r: 15 }), type ? s('path', { d: tegnFor(type), transform: 'translate(-10 -10) scale(.83)' }) : s('path', { d: 'M-6 0H6M0 -6V6' }));
  /* merkene som dekker hverandre, blir ett med antall */
  for (const b of bunter()) {
    const paa = b.ting.some((t) => (st.valgt && st.valgt.id === t.x0.id) || (st.bunt && st.bunt.ting.some((u) => u.id === t.x0.id))), { x0: x } = b.ting[0], n = b.ting.length;
    if (n === 1) { g.push(punkt(b.x, b.y, x.c + (paa ? ' valgt' : ''), x, x.c === 'punkter' && SV.kursFarge(x.kursId))); continue; }
    const alle = SV.samlet.ordne(b.ting.map((t) => t.x0)), m = s('g', { class: 'kl-merke bunt' + (paa ? ' valgt' : ''), transform: `translate(${b.x.toFixed(1)} ${b.y.toFixed(1)})`, tabindex: '0', role: 'button', 'aria-label': `${n} ting på samme sted: ${alle.map((t) => S[t.c][t.id].navn).join(', ')}` }, s('circle', { r: 16 }), s('text', { y: 5, 'text-anchor': 'middle' }, String(n)));
    m.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); velgBunt(alle); } }); g.push(m);
  }
  if (st.sted) { const n = SV.sted({ romId: st.rom, uteplassId: st.sted.uteplassId, pos: st.sted }); if (n) g.push(punkt(...paaSkjerm(n.x, n.y), 'ny')); }
  g.push(s('text', { x: W / 2, y: H - 8, class: 'kl-retning', 'text-anchor': 'middle' }, 'mot forsiden av huset'));
  flate.replaceChildren(...g.filter(Boolean));
}
addEventListener('resize', () => { if (ui.view === 'kartlegg' && st.rom) tegn(); });

/** Stedet på veggen eller gulvet nærmest et trykk (meter på arket), eller null når det er for langt utenfor. Ren funksjon. */
export function finnSted(plan, x, y, fest, utenfor) {
  let best = null; const inne = inni(plan, x, y);
  for (const v of vegger(plan)) {
    const ux = (v.x2 - v.x1) / v.l, uy = (v.y2 - v.y1) / v.l, rand = Math.min(0.05, v.l / 2);
    const t = Math.max(rand, Math.min(v.l - rand, (x - v.x1) * ux + (y - v.y1) * uy)), px = v.x1 + ux * t, py = v.y1 + uy * t, a = Math.hypot(x - px, y - py);
    if (!best || a < best.a) best = { a, t, v, px, py };
  }
  let ut;
  if (best && best.a <= (inne ? fest : utenfor)) ut = { px: best.px - best.v.nx * 0.04, py: best.py - best.v.ny * 0.04, vegg: sideNavn(best.v), fra: cm(best.t), vannrett: Math.abs(best.v.x2 - best.v.x1) > Math.abs(best.v.y2 - best.v.y1) };
  else if (inne) ut = { px: x, py: y, vegg: null };
  else return null;
  const r3 = (n) => Math.round(Math.max(0, Math.min(1, n)) * 1000) / 1000;
  return { x: r3((ut.px - plan.x) / plan.b), y: r3((ut.py - plan.y) / plan.d), vegg: ut.vegg, fra: ut.fra, vannrett: ut.vannrett };
}
const bunter = () => SV.samle(plassert(st.rom).map((x) => { const [a, c] = paaSkjerm(SV.sted(x).x, SV.sted(x).y); return { x: a, y: c, x0: x }; }), 22);
function velgBunt(alle) { st.serie = null; nullstill(); st.bunt = { ting: alle.map((t) => ({ c: t.c, id: t.id })), hoyde: '' }; SV.render(); SV.samlet.fokus(); }
const hoydePaa = (q) => (q.id && S.uteplasser[q.id].hoyde) || 0;
flate.addEventListener('pointerdown', (e) => { if (e.isPrimary && !e.button) { ned = { x: e.clientX, y: e.clientY }; ui.laas = true; } });
/* Endringer fra nettet tegnes først når fingeren er løftet. Lyttes på hele vinduet, så låsen alltid slippes. */
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => {
  if (!e.isPrimary || !ui.laas || ui.view !== 'kartlegg') return;
  if (t === 'pointercancel' || !flate.contains(e.target)) ned = null;
  ui.laas = false; if (ui.dirty) SV.scheduleRender();
});
flate.addEventListener('pointerup', (e) => {
  const n = ned; ned = null;
  if (!n || !sk || ui.readOnly || Math.hypot(e.clientX - n.x, e.clientY - n.y) > 14) return;
  const f = document.activeElement; if (f && /^(INPUT|SELECT)$/.test(f.tagName)) f.blur();
  const r = S.rom[st.rom], fl = flater(r); if (!fl.length) return;
  const b = flate.getBoundingClientRect(), sx = e.clientX - b.left, sy = e.clientY - b.top;
  if (!st.plasser) {
    const naer = bunter().map((b) => ({ b, x: b.ting[0].x0, a: Math.hypot(b.x - sx, b.y - sy) })).sort((a, c) => a.a - c.a)[0];
    if (naer && naer.a < (st.serie ? 9 : 18)) { if (naer.b.ting.length > 1) { velgBunt(naer.b.ting.map((t) => t.x0)); return; } st.serie = null; nullstill(); st.valgt = { c: naer.x.c, id: naer.x.id }; SV.render(); return; }
  }
  /* ute kan flater ligge over hverandre, som en carport under en terrasse. Da kan den andre velges etterpå. */
  const X = sk.x0 + (sx - sk.ox) / sk.k, Y = sk.y0 + (sy - sk.oy) / sk.k;
  const treff = fl.map((q) => ({ q, inne: inni(q.plan, X, Y), s: finnSted(q.plan, X, Y, 24 / sk.k, 40 / sk.k) })).filter((x) => x.s).sort((a, c) => c.inne - a.inne || hoydePaa(c.q) - hoydePaa(a.q));
  if (!treff.length) return;
  const alle = treff.filter((x) => x.inne === treff[0].inne).map(({ q, s }) => (q.id ? { ...s, uteplassId: q.id, flate: q.navn } : s)), sted = { ...alle[0], alle };
  if (st.plasser) { plasser(st.plasser, sted, st.plasser.videre); return; }
  nullstill(); st.sted = sted; if (st.serie) { nyttPunkt(st.serie.type, st.serie.c, st.serie.kursId); return; } SV.render();
});

/* ---------- panelet under tegningen ---------- */
const typeKnapp = ([t, c]) => h('button', { type: 'button', class: 'kl-type ' + c, onclick: () => nyttPunkt(t, c) }, ikon(t), h('span', { text: t }));
function velgType() {
  const l = uplassert(st.rom), w = st.sted;
  return [
    h('div', { class: 'kl-hode' }, h('p', null, h('b', { text: 'Hva er her?' }), ' ', h('span', { class: 'dim sted', text: w.her ? 'Samme sted som ' + w.her : w.flate ? w.flate + (w.vegg ? ', ' + w.vegg.replace('veggen', 'kanten').replace(' vegg', ' kant') : '') : w.vegg ? `${SV.stor(w.vegg)}, ${nb2(w.fra)} m fra ${w.vannrett ? 'venstre' : 'toppen'}` : 'På gulvet eller i taket' })), btn('Avbryt', () => { nullstill(); SV.render(); }, 'ghost mini')),
    w.alle && w.alle.length > 1 ? h('div', { class: 'kl-chips', role: 'group', 'aria-label': 'Hvilken flate?' }, w.alle.map((a) => h('button', { type: 'button', class: 'btn mini lagknapp', 'aria-pressed': String(a.uteplassId === w.uteplassId), onclick: () => { st.sted = { ...a, alle: w.alle }; SV.render(); } }, a.flate))) : null,
    l.length ? h('div', { class: 'kl-chips' }, h('span', { class: 'small dim', text: 'Lagt inn før:' }), l.map((x) => h('button', { type: 'button', class: 'btn mini', onclick: () => plasser(x, w, false) }, x.navn))) : null,
    h('div', { class: 'kl-typer' }, (st.flere ? TYPER.slice(FORST) : TYPER.slice(0, FORST)).map(typeKnapp), h('button', { type: 'button', class: 'kl-type mer', onclick: () => { st.flere = !st.flere; SV.render(); } }, s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: st.flere ? 'M15 5l-7 7 7 7' : 'M5 12h.01M12 12h.01M19 12h.01' })), h('span', { text: st.flere ? 'Tilbake' : 'Flere' })))
  ];
}
function taBilde(c, id) {
  const x = S[c][id];
  SV.taBilde({ tittel: x.navn, romId: x.romId || '', [c === 'punkter' ? 'punktId' : 'nettId']: id }, { kamera: true, ferdig: (m) => { st.melding = m; } });
}
/* Noe nytt på nøyaktig samme sted som noe som alt står der */
const herOgsaa = (t) => btn('Sett noe her også', () => { const x = S[t.c][t.id]; nullstill(); st.sted = { x: x.pos.x, y: x.pos.y, uteplassId: x.uteplassId, vegg: null, her: x.navn }; SV.render(); }, 'mini');
function buntListe() {
  return SV.samlet.kort({ ting: st.bunt.ting, st: st.bunt, lukk: () => { nullstill(); SV.render(); }, apne: (t) => { nullstill(); st.valgt = { c: t.c, id: t.id }; SV.render(); }, flytt: (t) => { nullstill(); st.plasser = { c: t.c, id: t.id }; SV.render(); }, mer: rw(h('div', { class: 'acts' }, herOgsaa(st.bunt.ting[0]))) });
}
function detaljer({ c, id }) {
  const x = S[c][id], r = S.rom[st.rom], z = x.pos && x.pos.z, ute = erUte(r), vanlig = VANLIG[x.type] || (x.type === 'Lys' ? (ute ? 2.35 : null) : 0.8), lukk = () => { nullstill(); SV.render(); };
  const endre = (v) => { write(c, id, { ...clone(S[c][id]), ...v }); };
  const settHoyde = (v) => { const pos = { ...S[c][id].pos }; if (v == null) delete pos.z; else pos.z = Math.round(Math.max(0, Math.min(6, v)) * 100) / 100; SV.steg.samlet('hoyde/' + id, () => endre({ pos })); st.melding = ''; SV.render(); };
  const tak = (r.plan && r.plan.hoyde) || (((S.meta.bygg || {}).etasjer || []).find((e) => e.navn === r.etasje) || {}).hoyde || 2.4, naa = z != null ? z : vanlig != null ? vanlig : cm(tak - 0.05);
  const bilder = liste('dokumenter').filter((d) => d[c === 'punkter' ? 'punktId' : 'nettId'] === id).length;
  const kurser = c === 'punkter' && SV.erEl(x.type) ? SV.skapSortert().flatMap((k) => SV.kurserI(k.id).map((q) => [q.id, SV.kursTittel(q)])) : [];
  const settKurs = (v) => { endre({ kursId: v, bekreftet: false, testet: undefined }); if (v) st.sisteKurs = [v, ...st.sisteKurs.filter((k) => k !== v)].slice(0, 4); st.melding = ''; SV.render(); };
  /* ett trykk for det som er mest sannsynlig: kursene du brukte sist, og de som finnes i rommet */
  const forslag = kurser.length && !x.kursId ? [...new Set([...st.sisteKurs, ...liste('punkter').filter((q) => q.romId === st.rom && q.kursId).map((q) => q.kursId)])].filter((k) => S.kurser[k]).slice(0, 4) : [];
  return [
    h('div', { class: 'kl-hode' }, h('p', null, h('b', { text: x.navn }), ' ', h('span', { class: 'dim', text: st.melding ? st.melding.replace(x.navn + ' er ', '').replace(/^./, (b) => b.toUpperCase()) : x.type })), btn('Lukk', lukk, 'ghost mini')),
    ui.readOnly ? null : h('div', { class: 'kl-hoyde', role: 'group', 'aria-label': 'Høyde over gulvet' },
      h('span', { text: 'Høyde' }), h('button', { type: 'button', class: 'btn', 'aria-label': '10 cm lavere', onclick: () => settHoyde(naa - 0.1) }, '−'),
      h('b', { id: 'kl_hoyde', text: z != null ? nb2(z) + ' m' : x.type === 'Lys' && !ute ? 'I taket' : nb2(vanlig) + ' m, vanlig' }),
      h('button', { type: 'button', class: 'btn', 'aria-label': '10 cm høyere', onclick: () => settHoyde(naa + 0.1) }, '+'), z != null ? btn('Vanlig', () => settHoyde(null), 'ghost mini') : null),
    SV.samlet.valg({ c, id }),
    ui.readOnly ? null : h('div', { class: 'kl-felt' },
      h('input', { id: 'kl_navn', type: 'text', 'aria-label': 'Navn', autocomplete: 'off', value: x.navn, onchange: (e) => { const v = e.target.value.trim(); if (v && S[c][id] && v !== S[c][id].navn) { endre({ navn: v }); st.melding = ''; } } }),
      kurser.length ? h('select', { id: 'kl_kurs', 'aria-label': 'Kurs', value: x.kursId || '', onchange: (e) => { const v = e.target.value; e.target.blur(); settKurs(v); } }, h('option', { value: '' }, 'Ukjent kurs'), kurser.map(([v, n]) => h('option', { value: v }, n))) : null),
    !ui.readOnly && forslag.length ? h('div', { class: 'kl-chips', role: 'group', 'aria-label': 'Hvilken kurs?' }, forslag.map((k) => h('button', { type: 'button', class: 'btn mini kl-kurs', onclick: () => settKurs(k) }, h('i', { style: `background:${SV.kursFarge(k)}` }), SV.kursTittel(S.kurser[k])))) : null,
    rw(h('div', { class: 'acts' }, btn('Flere slike', () => { nullstill(); st.serie = { type: x.type, c, kursId: x.kursId || '', antall: 0, sist: '' }; SV.render(); }, 'mini'), btn(bilder ? `Bilde (${bilder})` : 'Ta bilde', () => taBilde(c, id), 'mini'), herOgsaa({ c, id }), btn('Flytt', () => { st.serie = null; nullstill(); st.plasser = { c, id }; SV.render(); }, 'mini'),
      btn('Slett', () => { remove(c, id); nullstill(); st.melding = x.navn + ' er slettet.'; SV.render(); }, 'danger mini')))
  ];
}
/* Fire stikk på rad: velg typen én gang, så er det ett trykk for hver */
function seriePanel() {
  const x = st.serie, k = S.kurser[x.kursId];
  return [h('div', { class: 'kl-hode' }, h('p', null, 'Hvert trykk på tegningen setter ut: ', h('b', { text: x.type }), k ? h('span', { class: 'dim', text: ', ' + SV.kursTittel(k) }) : null), btn('Ferdig', () => { st.serie = null; nullstill(); SV.render(); }, 'primary mini')),
    h('p', { class: 'small dim', role: 'status', text: x.antall ? `${x.sist} er lagret. ${x.antall} satt ut.` : 'Ingen satt ut ennå.' })];
}
function plasserPanel() {
  const x = S[st.plasser.c][st.plasser.id], l = uplassert(st.rom), i = l.findIndex((y) => y.id === st.plasser.id);
  return [h('div', { class: 'kl-hode' }, h('p', null, 'Trykk der ', h('b', { text: x.navn }), ' er.', st.melding ? h('span', { class: 'dim', text: ' ' + st.melding }) : null), btn(st.plasser.videre ? 'Noe annet' : 'Avbryt', () => { nullstill(); SV.render(); }, 'ghost mini')),
    st.plasser.videre && l.length > 1 ? h('div', { class: 'acts' }, h('span', { class: 'small dim', text: `${l.length} igjen i lista` }), btn('Hopp over', () => { const n = l[(i + 1) % l.length]; st.plasser = { c: n.c, id: n.id, videre: true }; st.melding = ''; SV.render(); }, 'mini')) : null];
}
function hvile(r) {
  const l = uplassert(st.rom);
  return [SV.utenNettTekst() ? h('p', { class: 'small dim', text: SV.utenNettTekst() }) : null, h('p', { class: 'kl-hint' }, st.melding ? h('b', { text: st.melding + ' ' }) : null, ui.readOnly ? 'Trykk på et merke for å se hva det er.' : erUte(r) ? 'Trykk på uteplassen der noe er.' : 'Trykk på veggen eller gulvet der noe er.'),
    l.length ? h('div', { class: 'kl-losse' }, h('p', { class: 'small', text: 'Lagt inn før, men ikke plassert. Velg ett, og trykk der det er:' }), h('div', { class: 'kl-chips' }, l.map((x) => (ui.readOnly ? h('span', { class: 'chip', text: x.navn }) : h('button', { type: 'button', class: 'btn mini', onclick: () => { nullstill(); st.plasser = { c: x.c, id: x.id, videre: true }; SV.render(); } }, x.navn))))) : r.kartlagt ? h('p', { class: 'small dim', text: 'Rommet ble merket ferdig ' + SV.fmtDato(r.kartlagt) + '.' }) : null];
}
const stegKnapp = (vei, id, navn, d) => h('button', { type: 'button', class: 'btn', id, 'aria-label': navn, title: navn, disabled: !(vei === 'bak' ? SV.steg.harBak() : SV.steg.harFram()), onclick: () => steg(vei) }, s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'ik' }, s('path', { d })));
function vRom(id) {
  const r = S.rom[id], n = plassert(id).length, u = uplassert(id).length;
  /* ligger det punkter uten plass her, står det første klart, så det er ett trykk per punkt fra du kommer inn */
  if (st.rom !== id) { st.serie = null; nullstill(); st.rom = id; const f = !ui.readOnly && uplassert(id)[0]; if (f) st.plasser = { c: f.c, id: f.id, videre: true }; }
  if (ui.kommTil) { nullstill(); st.plasser = ui.kommTil; ui.kommTil = null; }
  for (const k of ['valgt', 'plasser']) if (st[k] && !(S[st[k].c][st[k].id] && S[st[k].c][st[k].id].romId === id)) st[k] = null;
  if (st.bunt && (st.bunt.ting = st.bunt.ting.filter((t) => S[t.c][t.id] && S[t.c][t.id].romId === id)).length < 2) st.bunt = null;
  /* tegnes før neste trykk kan komme. Ventet den på neste bilde, gikk et raskt trykk tapt fordi målestokken manglet. */
  queueMicrotask(tegn);
  const nx = neste(id), rest = st.rest && !u && !st.serie && !st.sted && !ui.readOnly && nesteRest(id);
  return h('div', { class: 'kl-rom' },
    h('header', { class: 'kl-topp' }, h('button', { type: 'button', class: 'btn ghost', 'aria-label': 'Til romlista', onclick: () => { nullstill(); st.rom = ''; byttRom(''); } }, 'Rom'),
      h('div', null, h('h1', { text: r.navn || 'Rom uten navn' }), h('p', { class: 'small dim', text: `${n} plassert${u ? `, ${u} igjen` : ''}${r.kartlagt ? ' · ferdig' : ''}` })), h('span', { class: 'sync', id: 'kl_sync', role: 'status' })),
    h('div', { class: 'kl-kart' }, flate),
    h('div', { class: 'kl-panel' },
      h('div', { class: 'kl-innhold', 'aria-live': 'polite' }, st.plasser ? plasserPanel() : st.serie ? seriePanel() : st.sted ? velgType() : st.bunt ? buntListe() : st.valgt ? detaljer(st.valgt) : hvile(r)),
      h('div', { class: 'kl-bunn' }, rw(h('div', { class: 'kl-steg' }, stegKnapp('bak', 'kl_angre', 'Angre', 'M8 5L4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3'), stegKnapp('fram', 'kl_gjorom', 'Gjør om', 'M16 5l4 4-4 4M20 9H10a6 6 0 0 0 0 12h3'))),
        rw(btn(r.kartlagt ? 'Ikke ferdig' : rest ? 'Ferdig' : erUte(r) ? r.navn + ' er ferdig' : 'Rommet er ferdig', () => settFerdig(!r.kartlagt), r.kartlagt || rest ? '' : 'primary')), rest ? btn(`Neste: ${rest.navn || 'uten navn'}`, () => byttRom(rest.id), 'primary kl-rest') : h('button', { type: 'button', class: 'btn', disabled: !nx, onclick: () => byttRom(nx.id) }, 'Neste rom'))));
}

/* ---------- romlista ---------- */
function vListe() {
  st.rom = '';
  const f = framdrift(), n = (!ui.readOnly && nesteRest('')) || neste(''), grupper = new Map();
  for (const r of romListe()) { if (!grupper.has(r.etasje)) grupper.set(r.etasje, []); grupper.get(r.etasje).push(r); }
  return [
    h('div', { class: 'vhead' }, h('div', null, h('h1', { text: 'Kartlegg huset' }), h('p', { class: 'lede', text: st.melding || 'Gå fra rom til rom og trykk inn hvor ting sitter. Det virker også der nettet er dårlig, så lenge appen er åpen.' })),
      h('div', { class: 'acts' }, n ? btn((f.ferdige || plassert(n.id).length ? 'Fortsett med ' : 'Start med ') + (n.navn || 'rommet uten navn'), () => SV.kartlegg(n.id), 'primary') : null)),
    !f.alle ? h('div', { class: 'empty' }, h('h2', { text: 'Ingen rom ennå' }), h('p', { text: 'Legg inn rommene først.' }), rw(btn('Legg inn rom', () => SV.nyttRom(), 'primary')))
      : h('section', null, h('div', { class: 'sheet' }, h('div', { class: 'stat' }, h('p', null, h('b', { text: `${f.ferdige} av ${f.alle}` }), ' rom er ferdige'), SV.fremdrift(f.ferdige, f.alle)))),
    [...grupper].map(([e, rom]) => h('section', null, h('h2', { text: e }), h('div', { class: 'sheet' }, rom.map((r) => {
      const a = plassert(r.id).length, b = uplassert(r.id).length, har = kan(r);
      return h('button', { type: 'button', class: 'rad', dataset: { rom: r.id }, onclick: () => (har ? SV.kartlegg(r.id) : ui.readOnly ? null : SV.redigerMal(r.id)) },
        h('span', { class: 'rad-main' }, h('b', { text: r.navn }), h('span', { class: 'meta', text: har ? (a + b ? `${a} av ${a + b} plassert` : 'Ingenting lagt inn ennå') : 'Rommet må ha mål før noe kan plasseres' })),
        h('span', { class: 'rad-side' }, h('span', { class: 'chip ' + (!har ? 'warn' : r.kartlagt ? 'ok' : a ? 'accent' : ''), text: !har ? 'Sett mål' : r.kartlagt ? 'Ferdig' : a ? 'Påbegynt' : 'Ikke startet' })));
    }))))
  ];
}
SV.views.kartlegg = () => { const r = ui.sub && S.rom[ui.sub]; return kan(r) ? vRom(ui.sub) : vListe(); };
SV.forlat.kartlegg = () => { st.serie = null; st.rest = false; nullstill(); st.rom = ''; };
/* Punkter som er lagt inn uten plass i kartet: hva man får igjen for å sette dem ut, og én knapp til rommet med flest */
SV.setUt = (etasje) => {
  if (ui.readOnly) return null; const l = liste('rom').filter((r) => (!etasje || r.etasje === etasje) && kan(r)).map((r) => ({ r, n: uplassert(r.id).length })).filter((x) => x.n).sort((a, b) => b.n - a.n); if (!l.length) return null; const n = l.reduce((m, x) => m + x.n, 0), pk = l.reduce((m, x) => m + uplassert(x.r.id).filter((y) => y.c === 'punkter').length, 0), en = n - pk, { r } = l[0], hva = [pk ? `${pk} ${pk === 1 ? 'punkt' : 'punkter'}` : '', en ? `${en} ${en === 1 ? 'nettenhet' : 'nettenheter'}` : ''].filter(Boolean).join(' og ');
  return h('div', { class: 'sett-ut' }, h('p', null, h('b', { text: `${hva} mangler plass i kartet.` }), ' ', n === 1 ? 'Sett det ut, så finner du det igjen uten å lete.' : 'Sett dem ut, så ser du hvor alt er uten å stå i rommet.'), btn(`Start med ${r.navn || 'rom uten navn'} (${l[0].n})`, () => { SV.go(adresse(r.id), () => { const x = uplassert(r.id)[0]; if (x) ui.kommTil = { c: x.c, id: x.id, videre: true }; }); }, 'primary'));
};
/* Kortet på Hjem */
SV.kartlagtAntall = () => framdrift().ferdige;
SV.kartleggKort = () => {
  const f = framdrift(); if (ui.readOnly || !f.alle) return null;
  return h('a', { class: 'sheet kl-kort', href: '#kartlegg' }, h('span', { class: 'rad-main' }, h('b', { text: 'Kartlegg huset' }), h('span', { class: 'meta', text: f.ferdige === f.alle ? 'Alle rommene er ferdige' : `${f.ferdige} av ${f.alle} rom er ferdige. Gå rundt med telefonen og sett ut stikk, brytere og lys.` })), f.ferdige ? SV.fremdrift(f.ferdige, f.alle) : null);
};
