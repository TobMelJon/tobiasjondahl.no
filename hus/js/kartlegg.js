// Kartleggingsrunden: gå rundt i huset med telefonen og sett ut stikk, brytere, lys og nettutstyr.
// Ett rom fyller skjermen. Trykk der punktet er, velg type, og det er lagret.
// Alt skrives gjennom laget (lager.js), så det virker også når nettet er borte. Angre her virker også uten nett.
const SV = window.SV;
const { S, ui, h, s, btn, rw, liste, clone, nyId, nb2, write, remove } = SV;
const { hjorner, vegger, inni, harPlan, cm, sideNavn } = SV.geo;

/* Navn, samling, og merket på en flate som er 24 × 24 */
const TYPER = [
  ['Stikkontakt', 'punkter', 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M9 12h.01M15 12h.01'], ['Bryter', 'punkter', 'M7 3h10v18H7zM7 12h10M12 15v3'],
  ['Lys', 'punkter', 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3z'], ['Varme', 'punkter', 'M7 4c-3 4 3 5 0 9s3 4 0 7M12 4c-3 4 3 5 0 9s3 4 0 7M17 4c-3 4 3 5 0 9s3 4 0 7'],
  ['Apparat', 'punkter', 'M5 3h14v18H5zM5 7h14M12 10a4 4 0 1 0 0 8a4 4 0 1 0 0-8'], ['Wifi-node', 'nett', 'M3 9a13 13 0 0 1 18 0M6 13a8.5 8.5 0 0 1 12 0M9 16.5a4 4 0 0 1 6 0M12 20h.01'],
  ['Ruter', 'nett', 'M3 13h18v7H3zM7 16.5h.01M11 16.5h.01M17 13V5M7 13V5'],
  ['Vann', 'punkter', 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z'], ['Avløp', 'punkter', 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M8 10h8M8 14h8'], ['Ventilasjon', 'punkter', 'M4 4h16v16H4zM4 9h16M4 14h16'],
  ['Smarthus', 'punkter', 'M4 11l8-7 8 7v9H4zM12 12v4'], ['TV og media', 'nett', 'M3 5h18v11H3zM8 20h8'], ['PC', 'nett', 'M4 5h16v10H4zM2 19h20'], ['Switch', 'nett', 'M3 9h18v7H3zM7 12v1M11 12v1M15 12v1'],
  ['Fiberboks', 'nett', 'M5 5h14v10H5zM12 15v6M9 9h6'], ['Kamera', 'nett', 'M3 8h12v9H3zM15 11l6-3v9l-6-3'], ['Annet', 'punkter', 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M12 8v5M12 16h.01']];
const FORST = 7, VANLIG = { Stikkontakt: 0.3, Bryter: 1.1 };   // det samme som 3D-visningen bruker når høyden ikke er satt
const tegnFor = (t) => (TYPER.find((x) => x[0] === t) || TYPER[TYPER.length - 1])[2];
const ikon = (t) => s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: tegnFor(t) }));

const st = ui.runde = { rom: '', sted: null, valgt: null, plasser: null, flere: false, angre: [], melding: '' };
const nullstill = () => Object.assign(st, { sted: null, valgt: null, plasser: null, flere: false, melding: '' });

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
const adresse = (id) => 'kartlegg' + (id ? '/' + encodeURIComponent(id) : '');
SV.kartlegg = (id) => SV.go(adresse(id));
/* Fra rom til rom uten nye steg i historikken, så «tilbake» på telefonen alltid går til lista */
function byttRom(id) {
  history.replaceState(null, '', location.pathname + location.search + '#' + adresse(id));
  nullstill(); SV.ruteFraHash(); SV.render();
}

/* ---------- lagre og angre ---------- */
/* Angrelista husker bare feltene som ble endret, så andres endringer i samme rad får stå. */
function husk(tekst, poster, samle) {
  const sist = st.angre[st.angre.length - 1];
  if (samle && sist && sist.samle === samle) return;
  st.angre.push({ tekst, rom: st.rom, samle, poster }); if (st.angre.length > 50) st.angre.shift();
}
const felt = (c, id, ...navn) => ({ c, id, felt: Object.fromEntries(navn.map((k) => [k, S[c][id][k] === undefined ? undefined : clone(S[c][id][k])])) });
function angre() {
  const x = st.angre.pop(); if (!x) return;
  for (const p of x.poster) {
    if (p.ny) remove(p.c, p.id);
    else if (p.rad) { if (!S[p.c][p.id]) write(p.c, p.id, p.rad); }
    else if (S[p.c][p.id]) write(p.c, p.id, { ...clone(S[p.c][p.id]), ...p.felt });
  }
  if (x.rom !== st.rom && kan(S.rom[x.rom])) { st.rom = x.rom; byttRom(x.rom); }
  nullstill(); st.melding = 'Angret: ' + x.tekst; SV.render();
}
const navnFor = (t) => { const n = ting(st.rom).filter((x) => x.type === t).length; return n ? `${t} ${n + 1}` : t; };
function nyttPunkt(type, c) {
  const id = nyId(), navn = navnFor(type), felles = { navn, romId: st.rom, type, notat: '', pos: { x: st.sted.x, y: st.sted.y }, ...(st.sted.uteplassId ? { uteplassId: st.sted.uteplassId } : {}) };
  write(c, id, c === 'punkter' ? { ...felles, kursId: '', bekreftet: false, watt: null }
    : { ...felles, forelderId: (type !== 'Ruter' && (liste('nett').find((n) => n.type === 'Ruter') || {}).id) || '', kobling: 'ukjent', merke: '', status: 'antatt', sort: 50 });
  husk(navn, [{ c, id, ny: true }]);
  nullstill(); st.valgt = { c, id }; st.melding = navn + ' er lagret.'; SV.render();
}
function sett(x, sted) {
  const r = S[x.c][x.id]; if (!r) return;
  husk(r.navn, [felt(x.c, x.id, 'pos', 'uteplassId')]);
  write(x.c, x.id, { ...clone(r), pos: { ...(r.pos || {}), x: sted.x, y: sted.y }, uteplassId: sted.uteplassId });
}
/* Etter at ett punkt er plassert, står det neste på lista klart. Da er det ett trykk per punkt. */
function plasser(x, sted, videre) {
  const l = uplassert(st.rom), i = l.findIndex((y) => y.id === x.id), nav = S[x.c][x.id] && S[x.c][x.id].navn;
  sett(x, sted);
  const n = videre ? [...l.slice(i + 1), ...l.slice(0, Math.max(i, 0))][0] : null;
  nullstill(); st.melding = `${nav} er plassert.`;
  if (n) st.plasser = { c: n.c, id: n.id, videre: true }; else st.valgt = { c: x.c, id: x.id };
  SV.render();
}
function settFerdig(ja) {
  const r = S.rom[st.rom]; husk(ja ? `${r.navn} er ferdig` : `${r.navn} er ikke ferdig`, [felt('rom', st.rom, 'kartlagt')]);
  write('rom', st.rom, { ...clone(r), kartlagt: ja ? SV.today() : null });
  if (!ja) { SV.render(); return; }
  const n = neste(st.rom); byttRom(n ? n.id : '');
  st.melding = `${r.navn} er ferdig.` + (n ? '' : ' Alle rommene med mål er ferdige.'); SV.render();
}

/* ---------- tegningen ---------- */
/* Flaten lever så lenge appen er åpen, så et trykk ikke går tapt når siden tegnes på nytt. */
const flate = s('svg', { class: 'kl-flate', role: 'img' });
let sk = null, ned = null;
const paaSkjerm = (x, y) => [sk.ox + (x - sk.x0) * sk.k, sk.oy + (y - sk.y0) * sk.k];
function tegn() {
  const r = S.rom[st.rom], b = flate.getBoundingClientRect(), fl = flater(r); if (!fl.length || b.width < 10) return;
  const x0 = Math.min(...fl.map((q) => q.plan.x)), y0 = Math.min(...fl.map((q) => q.plan.y)), p = { x: x0, y: y0, b: Math.max(...fl.map((q) => q.plan.x + q.plan.b)) - x0, d: Math.max(...fl.map((q) => q.plan.y + q.plan.d)) - y0 }, kant = 34, W = b.width, H = b.height, k = Math.min((W - 2 * kant) / p.b, (H - 2 * kant) / p.d);
  sk = { k, x0: p.x, y0: p.y, ox: (W - p.b * k) / 2, oy: (H - p.d * k) / 2 };
  flate.setAttribute('viewBox', `0 0 ${W} ${H}`); flate.setAttribute('aria-label', 'Tegning av ' + r.navn);
  const vei = (q) => 'M' + hjorner(q).map(([x, y]) => paaSkjerm(x, y).map((v) => v.toFixed(1)).join(' ')).join('L') + 'Z', g = [];
  for (const o of liste('rom')) if (o.id !== st.rom && o.etasje === r.etasje && harPlan(o)) g.push(s('path', { d: vei(o.plan), class: 'kl-nabo' }));
  if (erUte(r)) for (const l of SV.ute.huset()) g.push(s('path', { d: vei({ hjorner: l }), class: 'kl-nabo kl-hus' }));
  for (const q of fl) g.push(s('path', { d: vei(q.plan), class: 'kl-rom-gulv' + (q.id ? ' ute' : ''), 'data-flate': q.id }));
  for (const q of fl) if (q.id && q.navnested) { const [x, y] = paaSkjerm(...q.navnested); if (q.navn.length * 7.5 < q.plan.b * k - 6) g.push(s('text', { x, y: y + 4, class: 'kl-utenavn', 'text-anchor': 'middle' }, q.navn)); }
  for (const a of liste('apninger')) {
    const v = harPlan(r) && a.etasje === r.etasje && vegger(r.plan).find((w) => SV.geo.paaVegg(a, w)); if (!v) continue;
    /* tegnes på veggstreken, selv om åpningen ligger midt i veggen */
    const u = (a.x1 - v.x1) * v.nx + (a.y1 - v.y1) * v.ny, [x1, y1] = paaSkjerm(a.x1 - v.nx * u, a.y1 - v.ny * u), [x2, y2] = paaSkjerm(a.x2 - v.nx * u, a.y2 - v.ny * u), l = { x1, y1, x2, y2 };
    g.push(s('line', { ...l, class: 'p-hull kl-hull' }), a.type === 'åpning' ? null : s('g', { class: 'p-apning ' + (a.type === 'dør' ? 'dor' : 'vindu') }, s('line', { ...l, class: 'p-blad kl-blad' })));
  }
  const punkt = (x, y, kl, type) => s('g', { class: 'kl-merke ' + kl, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` }, s('circle', { r: 15 }), type ? s('path', { d: tegnFor(type), transform: 'translate(-10 -10) scale(.83)' }) : s('path', { d: 'M-6 0H6M0 -6V6' }));
  for (const x of plassert(st.rom)) g.push(punkt(...paaSkjerm(SV.sted(x).x, SV.sted(x).y), x.c + (st.valgt && st.valgt.id === x.id ? ' valgt' : ''), x.type));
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
    const naer = plassert(st.rom).map((x) => { const [a, c] = paaSkjerm(SV.sted(x).x, SV.sted(x).y); return { x, a: Math.hypot(a - sx, c - sy) }; }).sort((a, c) => a.a - c.a)[0];
    if (naer && naer.a < 18) { nullstill(); st.valgt = { c: naer.x.c, id: naer.x.id }; SV.render(); return; }
  }
  /* ute kan flater ligge over hverandre, som en carport under en terrasse. Da kan den andre velges etterpå. */
  const X = sk.x0 + (sx - sk.ox) / sk.k, Y = sk.y0 + (sy - sk.oy) / sk.k;
  const treff = fl.map((q) => ({ q, inne: inni(q.plan, X, Y), s: finnSted(q.plan, X, Y, 24 / sk.k, 40 / sk.k) })).filter((x) => x.s).sort((a, c) => c.inne - a.inne || hoydePaa(c.q) - hoydePaa(a.q));
  if (!treff.length) return;
  const alle = treff.filter((x) => x.inne === treff[0].inne).map(({ q, s }) => (q.id ? { ...s, uteplassId: q.id, flate: q.navn } : s)), sted = { ...alle[0], alle };
  if (st.plasser) { plasser(st.plasser, sted, st.plasser.videre); return; }
  nullstill(); st.sted = sted; SV.render();
});

/* ---------- panelet under tegningen ---------- */
const typeKnapp = ([t, c]) => h('button', { type: 'button', class: 'kl-type ' + c, onclick: () => nyttPunkt(t, c) }, ikon(t), h('span', { text: t }));
function velgType() {
  const l = uplassert(st.rom), w = st.sted;
  return [
    h('div', { class: 'kl-hode' }, h('p', null, h('b', { text: 'Hva er her?' }), ' ', h('span', { class: 'dim sted', text: w.flate ? w.flate + (w.vegg ? ', ' + w.vegg.replace('veggen', 'kanten').replace(' vegg', ' kant') : '') : w.vegg ? `${SV.stor(w.vegg)}, ${nb2(w.fra)} m fra ${w.vannrett ? 'venstre' : 'toppen'}` : 'På gulvet eller i taket' })), btn('Avbryt', () => { nullstill(); SV.render(); }, 'ghost mini')),
    w.alle && w.alle.length > 1 ? h('div', { class: 'kl-chips', role: 'group', 'aria-label': 'Hvilken flate?' }, w.alle.map((a) => h('button', { type: 'button', class: 'btn mini lagknapp', 'aria-pressed': String(a.uteplassId === w.uteplassId), onclick: () => { st.sted = { ...a, alle: w.alle }; SV.render(); } }, a.flate))) : null,
    l.length ? h('div', { class: 'kl-chips' }, h('span', { class: 'small dim', text: 'Lagt inn før:' }), l.map((x) => h('button', { type: 'button', class: 'btn mini', onclick: () => plasser(x, w, false) }, x.navn))) : null,
    h('div', { class: 'kl-typer' }, (st.flere ? TYPER.slice(FORST) : TYPER.slice(0, FORST)).map(typeKnapp), h('button', { type: 'button', class: 'kl-type mer', onclick: () => { st.flere = !st.flere; SV.render(); } }, s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: st.flere ? 'M15 5l-7 7 7 7' : 'M5 12h.01M12 12h.01M19 12h.01' })), h('span', { text: st.flere ? 'Tilbake' : 'Flere' })))
  ];
}
function taBilde(c, id) {
  const inp = h('input', { type: 'file', accept: 'image/*', capture: 'environment', onchange: async () => {
    const f = inp.files[0]; if (!f) return;
    const r = await SV.lastOpp(f, { ko: true }), x = S[c][id]; if (!r || !x) return;
    const dok = nyId();
    write('dokumenter', dok, { tittel: x.navn, kategori: 'Bilde', dato: SV.today(), romId: x.romId || '', sakId: '', [c === 'punkter' ? 'punktId' : 'nettId']: id, fil: r.id, filtype: r.contentType, storrelse: r.sizeBytes, lenke: '', notat: '' });
    husk('bildet av ' + x.navn, [{ c: 'dokumenter', id: dok, ny: true }]);
    st.melding = r.venter ? 'Bildet er husket, og sendes når nettet er tilbake.' : 'Bildet er lagret.'; SV.render();
  } });
  inp.click();
}
function detaljer({ c, id }) {
  const x = S[c][id], r = S.rom[st.rom], z = x.pos && x.pos.z, ute = erUte(r), vanlig = VANLIG[x.type] || (x.type === 'Lys' ? (ute ? 2 : null) : 0.8), lukk = () => { nullstill(); SV.render(); };
  const endre = (navn, v) => { husk(`endring av ${x.navn}`, [felt(c, id, ...Object.keys(v))], navn && `${navn}/${id}`); write(c, id, { ...clone(S[c][id]), ...v }); };
  const settHoyde = (v) => { const pos = { ...S[c][id].pos }; if (v == null) delete pos.z; else pos.z = Math.round(Math.max(0, Math.min(6, v)) * 100) / 100; endre('hoyde', { pos }); st.melding = ''; SV.render(); };
  const tak = (r.plan && r.plan.hoyde) || (((S.meta.bygg || {}).etasjer || []).find((e) => e.navn === r.etasje) || {}).hoyde || 2.4, naa = z != null ? z : vanlig != null ? vanlig : cm(tak - 0.05);
  const bilder = liste('dokumenter').filter((d) => d[c === 'punkter' ? 'punktId' : 'nettId'] === id).length;
  const kurser = c === 'punkter' && SV.erEl(x.type) ? SV.skapSortert().flatMap((k) => SV.kurserI(k.id).map((q) => [q.id, SV.kursTittel(q)])) : [];
  return [
    h('div', { class: 'kl-hode' }, h('p', null, h('b', { text: x.navn }), ' ', h('span', { class: 'dim', text: st.melding ? st.melding.replace(x.navn + ' er ', '').replace(/^./, (b) => b.toUpperCase()) : x.type })), btn('Lukk', lukk, 'ghost mini')),
    ui.readOnly ? null : h('div', { class: 'kl-hoyde', role: 'group', 'aria-label': 'Høyde over gulvet' },
      h('span', { text: 'Høyde' }), h('button', { type: 'button', class: 'btn', 'aria-label': '10 cm lavere', onclick: () => settHoyde(naa - 0.1) }, '−'),
      h('b', { id: 'kl_hoyde', text: z != null ? nb2(z) + ' m' : x.type === 'Lys' ? (ute ? 'Ikke satt' : 'I taket') : nb2(vanlig) + ' m, vanlig' }),
      h('button', { type: 'button', class: 'btn', 'aria-label': '10 cm høyere', onclick: () => settHoyde(naa + 0.1) }, '+'), z != null ? btn('Vanlig', () => settHoyde(null), 'ghost mini') : null),
    ui.readOnly ? null : h('div', { class: 'kl-felt' },
      h('input', { id: 'kl_navn', type: 'text', 'aria-label': 'Navn', autocomplete: 'off', value: x.navn, onchange: (e) => { const v = e.target.value.trim(); if (v && S[c][id] && v !== S[c][id].navn) { endre('', { navn: v }); st.melding = ''; } } }),
      kurser.length ? h('select', { id: 'kl_kurs', 'aria-label': 'Kurs', value: x.kursId || '', onchange: (e) => { const v = e.target.value; e.target.blur(); endre('', { kursId: v, bekreftet: false }); SV.render(); } }, h('option', { value: '' }, 'Ukjent kurs'), kurser.map(([v, n]) => h('option', { value: v }, n))) : null),
    rw(h('div', { class: 'acts' }, btn(bilder ? `Bilde (${bilder})` : 'Ta bilde', () => taBilde(c, id), 'mini'), btn('Flytt', () => { nullstill(); st.plasser = { c, id }; SV.render(); }, 'mini'),
      btn('Slett', () => { husk(x.navn, [{ c, id, rad: clone(S[c][id]) }]); remove(c, id); nullstill(); st.melding = x.navn + ' er slettet.'; SV.render(); }, 'danger mini')))
  ];
}
function plasserPanel() {
  const x = S[st.plasser.c][st.plasser.id], l = uplassert(st.rom), i = l.findIndex((y) => y.id === st.plasser.id);
  return [h('div', { class: 'kl-hode' }, h('p', null, 'Trykk der ', h('b', { text: x.navn }), ' er.', st.melding ? h('span', { class: 'dim', text: ' ' + st.melding }) : null), btn('Avbryt', () => { nullstill(); SV.render(); }, 'ghost mini')),
    st.plasser.videre && l.length > 1 ? h('div', { class: 'acts' }, h('span', { class: 'small dim', text: `${l.length} igjen i lista` }), btn('Hopp over', () => { const n = l[(i + 1) % l.length]; st.plasser = { c: n.c, id: n.id, videre: true }; st.melding = ''; SV.render(); }, 'mini')) : null];
}
function hvile(r) {
  const l = uplassert(st.rom);
  return [SV.utenNettTekst() ? h('p', { class: 'small dim', text: SV.utenNettTekst() }) : null, h('p', { class: 'kl-hint' }, st.melding ? h('b', { text: st.melding + ' ' }) : null, ui.readOnly ? 'Trykk på et merke for å se hva det er.' : erUte(r) ? 'Trykk på uteplassen der noe er.' : 'Trykk på veggen eller gulvet der noe er.'),
    l.length ? h('div', { class: 'kl-losse' }, h('p', { class: 'small', text: 'Lagt inn før, men ikke plassert. Velg ett, og trykk der det er:' }), h('div', { class: 'kl-chips' }, l.map((x) => (ui.readOnly ? h('span', { class: 'chip', text: x.navn }) : h('button', { type: 'button', class: 'btn mini', onclick: () => { nullstill(); st.plasser = { c: x.c, id: x.id, videre: true }; SV.render(); } }, x.navn))))) : r.kartlagt ? h('p', { class: 'small dim', text: 'Rommet ble merket ferdig ' + SV.fmtDato(r.kartlagt) + '.' }) : null];
}
function vRom(id) {
  const r = S.rom[id], n = plassert(id).length, u = uplassert(id).length;
  if (st.rom !== id) { nullstill(); st.rom = id; }
  for (const k of ['valgt', 'plasser']) if (st[k] && !(S[st[k].c][st[k].id] && S[st[k].c][st[k].id].romId === id)) st[k] = null;
  requestAnimationFrame(tegn);
  const nx = neste(id);
  return h('div', { class: 'kl-rom' },
    h('header', { class: 'kl-topp' }, h('button', { type: 'button', class: 'btn ghost', 'aria-label': 'Til romlista', onclick: () => { nullstill(); st.rom = ''; byttRom(''); } }, 'Rom'),
      h('div', null, h('h1', { text: r.navn }), h('p', { class: 'small dim', text: `${n} plassert${u ? `, ${u} igjen` : ''}${r.kartlagt ? ' · ferdig' : ''}` })), h('span', { class: 'sync', id: 'kl_sync', role: 'status' })),
    h('div', { class: 'kl-kart' }, flate),
    h('div', { class: 'kl-panel' },
      h('div', { class: 'kl-innhold', 'aria-live': 'polite' }, st.plasser ? plasserPanel() : st.sted ? velgType() : st.valgt ? detaljer(st.valgt) : hvile(r)),
      h('div', { class: 'kl-bunn' }, rw(h('button', { type: 'button', class: 'btn', id: 'kl_angre', disabled: !st.angre.length, onclick: angre }, 'Angre')),
        rw(btn(r.kartlagt ? 'Ikke ferdig' : erUte(r) ? r.navn + ' er ferdig' : 'Rommet er ferdig', () => settFerdig(!r.kartlagt), r.kartlagt ? '' : 'primary')), h('button', { type: 'button', class: 'btn', disabled: !nx, onclick: () => byttRom(nx.id) }, 'Neste rom'))));
}

/* ---------- romlista ---------- */
function vListe() {
  st.rom = '';
  const f = framdrift(), n = neste(''), grupper = new Map();
  for (const r of romListe()) { if (!grupper.has(r.etasje)) grupper.set(r.etasje, []); grupper.get(r.etasje).push(r); }
  return [
    h('div', { class: 'vhead' }, h('div', null, h('h1', { text: 'Kartlegg huset' }), h('p', { class: 'lede', text: st.melding || 'Gå fra rom til rom og trykk inn hvor ting sitter. Det virker også der nettet er dårlig, så lenge appen er åpen.' })),
      h('div', { class: 'acts' }, st.angre.length ? rw(btn('Angre', angre)) : null, n ? btn((f.ferdige || plassert(n.id).length ? 'Fortsett med ' : 'Start med ') + n.navn, () => SV.kartlegg(n.id), 'primary') : null)),
    !f.alle ? h('div', { class: 'empty' }, h('h2', { text: 'Ingen rom ennå' }), h('p', { text: 'Legg inn rommene først.' }), rw(btn('Legg inn rom', () => SV.redigerRom(), 'primary')))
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
SV.forlat.kartlegg = () => { nullstill(); st.rom = ''; };
/* Kortet på Hjem */
SV.kartleggKort = () => {
  const f = framdrift(); if (ui.readOnly || !f.alle) return null;
  return h('a', { class: 'sheet kl-kort', href: '#kartlegg' }, h('span', { class: 'rad-main' }, h('b', { text: 'Kartlegg huset' }), h('span', { class: 'meta', text: f.ferdige === f.alle ? 'Alle rommene er ferdige' : `${f.ferdige} av ${f.alle} rom er ferdige. Gå rundt med telefonen og sett ut stikk, brytere og lys.` })), SV.fremdrift(f.ferdige, f.alle));
};
