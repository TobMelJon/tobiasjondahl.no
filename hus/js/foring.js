/* Ledninger og rør som streker på planen, og «Skal jeg bore her?». Én rad i meta per strekning, meta/foring-<id>, se DATAMODELL.md.
   Appen tegner bare det som er lagt inn, og sier aldri at det er trygt å bore: det som ikke står her, vet vi ikke. */
(() => {
'use strict';
const SV = window.SV, { S, h, s, btn, liste, nb2 } = SV, M = SV.kart.M, FORAN = 'foring-';
/* navn, laget strekningen hører til, bokstaven på streken */
const SLAG = { kabel: ['Kabel', 'el', ''], 'kaldt vann': ['Kaldt vann', 'vann', 'K'], 'varmt vann': ['Varmt vann', 'vann', 'V'], 'avløp': ['Avløp', 'vann', 'A'], gulvvarme: ['Gulvvarme', 'vann', 'G'], nettkabel: ['Nettkabel', 'nett', 'N'] };
const LIGGER = { vegg: 'I veggen', tak: 'I taket', gulv: 'I gulvet', 'under gulvet': 'Under gulvet', 'utenpå': 'Utenpå' };
const tall = p => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);
/* Enden følger punktet den går til, så streken henger på når merket flyttes */
const ende = (id, etasje, p) => { const x = S.punkter[id] || S.nett[id], r = x && S.rom[x.romId], o = r && r.etasje === etasje && SV.sted({ ...x, id }); return o ? [o.x, o.y] : p; };
let minne = { nr: -1, l: [] };
function alle() {
  if (minne.nr === SV.dataNr) return minne.l; const l = [];
  for (const id of Object.keys(S.meta)) {
    const x = S.meta[id]; if (!id.startsWith(FORAN) || !x || !SLAG[x.slag] || !Array.isArray(x.punkter)) continue;
    const p = x.punkter.filter(tall).map(q => [q[0], q[1]]); if (p.length < 2) continue;
    p[0] = ende(x.fra, x.etasje, p[0]); p[p.length - 1] = ende(x.til, x.etasje, p[p.length - 1]); l.push({ ...x, id, p, sett: x.sikkerhet === 'sett' });
  }
  minne = { nr: SV.dataNr, l }; return l;
}
const finn = id => alle().find(f => f.id === id), lag = f => (f.slag === 'gulvvarme' && f.kursId ? 'el' : SLAG[f.slag][1]);
const strom = f => f.slag === 'kabel' || (f.slag === 'gulvvarme' && !!f.kursId), kurs = f => (strom(f) && S.kurser[f.kursId]) || null;
const navn = f => (f.slag === 'kabel' ? (kurs(f) ? 'Kabel, ' + SV.kursTittel(kurs(f)) : 'Kabel, ukjent kurs') : SLAG[f.slag][0]);
const klasse = f => ({ kabel: 'kabel', 'kaldt vann': 'kaldt', 'varmt vann': 'varmt', 'avløp': 'avlop', gulvvarme: 'gulv', nettkabel: 'nett' }[f.slag]);
const farge = f => (kurs(f) ? SV.kursFarge(f.kursId) : strom(f) ? 'var(--warn)' : null);
/* Endene som går til en annen etasje: 'opp' eller 'ned' */
const skift = f => [['start', 0], ['slutt', f.p.length - 1]].filter(([k]) => f[k] === 'opp' || f[k] === 'ned').map(([k, i]) => ({ vei: f[k], x: f.p[i][0], y: f.p[i][1] }));
const naermest = (x, y, [ax, ay], [bx, by]) => { const l2 = (bx - ax) ** 2 + (by - ay) ** 2, t = l2 ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l2)) : 0, qx = ax + (bx - ax) * t, qy = ay + (by - ay) * t; return { x: qx, y: qy, a: Math.hypot(x - qx, y - qy) }; };
const fraStrek = (f, x, y) => Math.min(...f.p.slice(1).map((b, i) => naermest(x, y, f.p[i], b).a));
/* Fortsettelsen i etasjen over eller under: samme slag og kurs, og den slutter der denne slutter */
function videre(f) {
  const rang = e => SV.ETASJER.indexOf(e), ut = [];
  for (const a of skift(f)) for (const g of alle()) if (g !== f && g.slag === f.slag && (g.kursId || '') === (f.kursId || '') && (a.vei === 'opp' ? rang(g.etasje) > rang(f.etasje) : rang(g.etasje) < rang(f.etasje)) && skift(g).some(b => b.vei !== a.vei && Math.hypot(a.x - b.x, a.y - b.y) < 0.4) && !ut.some(o => o.id === g.id)) ut.push({ id: g.id, vei: a.vei, etasje: g.etasje });
  return ut;
}
const vises = (f, o) => (o.bore || o.valgt === f.id || (o.kurs ? kurs(f) && f.kursId === o.kurs : false) || o.lag[lag(f)] !== false);

/* ---------- strekene ---------- */
/* o: { etasje, lag, kurs, valgt, bore, F, rett } */
function tegn(o) {
  const l = alle().filter(f => f.etasje === o.etasje && vises(f, o)).sort((a, b) => (a.id === o.valgt) - (b.id === o.valgt) || (a.slag === 'kabel') - (b.slag === 'kabel')), ut = [];
  for (const f of l) {
    const d = 'M' + f.p.map(([x, y]) => (x * M).toFixed(1) + ' ' + (y * M).toFixed(1)).join('L'), av = o.kurs && !(kurs(f) && f.kursId === o.kurs), paa = o.valgt === f.id || (o.kurs && !av), fa = farge(f);
    const g = s('g', { class: `p-foring f-${klasse(f)}${f.sett ? '' : ' antatt'}${av ? ' av' : ''}${paa ? ' paa' : ''}`, style: fa ? '--ff:' + fa : null, 'data-foring': f.id, role: 'button', tabindex: av ? null : '0', 'aria-label': `${navn(f)}, ${f.sett ? 'sett' : 'antatt'}` },
      s('path', { d, class: 'luft' }), s('path', { d, class: 'strek' }), f.slag === 'avløp' ? s('path', { d, class: 'kjerne' }) : null);
    /* bokstaven eller kursnummeret midt på den lengste biten, så slaget kan leses uten farge */
    let best = 0, m = null; f.p.slice(1).forEach((b, i) => { const a = f.p[i], n = Math.hypot(b[0] - a[0], b[1] - a[1]); if (n > best) { best = n; m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; } });
    const t = SLAG[f.slag][2] || (kurs(f) ? String(kurs(f).nr || '') : '?'); if (!av && t && m && best * M / o.F > 34) g.append(s('g', { class: 'f-lapp', style: `transform:translate(${(m[0] * M).toFixed(1)}px,${(m[1] * M).toFixed(1)}px) ${o.rett} scale(${o.F.toFixed(4)})` }, s('rect', { x: -6 - t.length * 3, y: -8, width: 12 + t.length * 6, height: 16, rx: 8 }), s('text', { y: 4, 'text-anchor': 'middle' }, t)));
    for (const a of skift(f)) g.append(s('g', { class: 'f-skift', 'data-vei': a.vei, style: `transform:translate(${(a.x * M).toFixed(1)}px,${(a.y * M).toFixed(1)}px) ${o.rett} scale(${o.F.toFixed(4)})` }, s('title', null, a.vei === 'opp' ? 'Går opp til etasjen over' : 'Går ned til etasjen under'), s('circle', { r: 10 }), s('path', { d: a.vei === 'opp' ? 'M0 5V-5M-4 -1L0 -5L4 -1' : 'M0 -5V5M-4 1L0 5L4 1' })));
    ut.push(g);
  }
  return ut;
}
/* Streken nærmest et trykk, innenfor luft meter */
function ved(o, x, y, luft) { let b = null; for (const f of alle()) { if (f.etasje !== o.etasje || !vises(f, o)) continue; const a = fraStrek(f, x, y); if (a < luft && (!b || a < b.a)) b = { f, a }; } return b && b.f; }

/* ---------- kortet for én strek ---------- */
const fakta = (a, b) => (b ? h('p', { class: 'ark-fakta' }, h('span', { text: a }), h('b', { text: b })) : null);
const bildene = f => (Array.isArray(f.bilder) ? f.bilder : []).filter(id => S.dokumenter[id]).map(id => ({ ...S.dokumenter[id], id }));
const merke = f => h('span', { class: 'chip ' + (f.sett ? 'ok' : 'warn'), text: f.sett ? 'Sett' : 'Antatt' });
function innhold(f, { tilTing, tilStrek, tilKurs }) {
  const pkt = (t, id) => { const c = S.punkter[id] ? 'punkter' : S.nett[id] ? 'nett' : ''; return c ? h('p', { class: 'ark-fakta' }, h('span', { text: t }), h('button', { type: 'button', class: 'lenkeknapp', onclick: () => tilTing(c, id) }, S[c][id].navn || 'Uten navn')) : null; }, b = bildene(f), v = videre(f);
  return [h('div', { class: 'blk' }, h('p', { class: 'foring-status' }, merke(f), ' ', f.sett ? 'Noen har sett hvor den går.' : 'Ingen har sett den. Veien er en antakelse.'),
    fakta('Ligger', LIGGER[f.ligger] || 'Vet ikke'), f.slag === 'gulvvarme' ? fakta('Kurs', kurs(f) ? SV.kursTittel(kurs(f)) : '') : null, fakta('Hvordan vi vet det', f.kilde || 'Ikke skrevet ned'), fakta('Dato', f.dato ? SV.fmtDato(f.dato) : ''), pkt('Fra', f.fra), pkt('Til', f.til),
    skift(f).filter(a => !v.some(o => o.vei === a.vei)).map(a => fakta('Går videre', a.vei === 'opp' ? 'Opp til etasjen over' : 'Ned til etasjen under')), f.notat ? h('p', { class: 'note', text: f.notat }) : null,
    v.length || kurs(f) ? h('div', { class: 'acts' }, v.map(o => btn(`Følg den ${o.vei} til ${o.etasje === 'Kjeller / sokkel' ? 'sokkelen' : o.etasje}`, () => tilStrek(o.id), 'mini')), kurs(f) ? btn('Vis hele kursen', () => tilKurs(f.kursId), 'mini') : null) : null),
    b.length ? h('div', { class: 'blk' }, h('h3', { text: 'Bilder' }), SV.bildene(b)) : null];
}
/* Strekene på én kurs, til kursarket */
function forKurs(id, tilStrek) {
  const l = alle().filter(f => kurs(f) && f.kursId === id);
  return h('div', { class: 'blk' }, h('h3', { text: 'Ledninger' }), l.length ? l.map(f => h('button', { type: 'button', class: 'ark-rad', onclick: () => tilStrek(f.id) }, h('span', { class: 'ark-navn' }, h('b', { text: endene(f) }), h('span', { class: 'meta', text: `${f.etasje}, ${(LIGGER[f.ligger] || 'vet ikke hvor den ligger').toLowerCase()}` })), merke(f))) : h('p', { class: 'small dim', text: 'Vi vet ikke hvor ledningene går. Ingen er lagt inn.' }));
}
const endene = f => { const n = id => (S.punkter[id] || S.nett[id] || {}).navn, a = n(f.fra), b = n(f.til); return a && b ? `${a} til ${b}` : b ? 'Til ' + b : a ? 'Fra ' + a : SLAG[f.slag][0]; };

/* ---------- bryteren og lampene ---------- */
const styrer = id => { const x = S.punkter[id]; return (x && Array.isArray(x.styrer) ? x.styrer : []).filter(i => i !== id && S.punkter[i]); };
const styresAv = id => liste('punkter').filter(p => styrer(p.id).includes(id)).map(p => p.id);
function styring(id, tilTing) {
  const rad = (t, l) => (l.length ? h('p', { class: 'ark-fakta' }, h('span', { text: t }), h('span', { class: 'foring-lenker' }, l.map(i => { const p = S.punkter[i], r = S.rom[p.romId]; return h('button', { type: 'button', class: 'lenkeknapp', onclick: () => tilTing('punkter', i) }, (p.navn || 'Uten navn') + (r && r.id !== (S.punkter[id] || {}).romId ? ', ' + r.navn : '')); }))) : null);
  return [rad('Styrer', styrer(id)), rad('Styres av', styresAv(id))];
}
/* Buer fra den valgte bryteren til lampene, eller fra lampen til bryterne */
function buer(id, etasje) {
  const her = i => { const p = S.punkter[i], r = p && S.rom[p.romId]; return r && r.etasje === etasje ? SV.sted({ ...p, id: i }) : null; }, a = her(id); if (!a) return [];
  return [...new Set([...styrer(id), ...styresAv(id)])].map(i => [i, her(i)]).filter(o => o[1]).flatMap(([i, b]) => { const dx = b.x - a.x, dy = b.y - a.y, kx = (a.x + b.x) / 2 - dy * 0.18, ky = (a.y + b.y) / 2 + dx * 0.18, d = `M${(a.x * M).toFixed(1)} ${(a.y * M).toFixed(1)}Q${(kx * M).toFixed(1)} ${(ky * M).toFixed(1)} ${(b.x * M).toFixed(1)} ${(b.y * M).toFixed(1)}`; return [s('path', { d, class: 'p-styrer', 'data-styrer': i }), s('circle', { cx: b.x * M, cy: b.y * M, class: 'p-styrt' })]; });
}

/* ---------- «Skal jeg bore her?» ---------- */
const VEGGBAND = 0.35;   /* så langt fra vegglinja regnes noe som i eller på veggen, i meter */
function veggVed(etasje, x, y, luft) {
  let b = null; for (const r of liste('rom')) if (r.etasje === etasje && SV.geo.harPlan(r)) for (const v of SV.geo.vegger(r.plan)) { const n = naermest(x, y, [v.x1, v.y1], [v.x2, v.y2]); if (n.a <= luft && (!b || n.a < b.a - 1e-6)) b = { a: n.a, x: n.x, y: n.y, rom: r.id, etasje, v: { x1: v.x1, y1: v.y1, x2: v.x2, y2: v.y2, nx: v.nx, ny: v.ny } }; }
  if (!b) return null; const o = liste('rom').find(r => r.id !== b.rom && r.etasje === etasje && SV.geo.harPlan(r) && [0.15, 0.3, 0.45].some(d => SV.geo.inni(r.plan, b.x + b.v.nx * d, b.y + b.v.ny * d))); b.andre = o ? o.id : ''; return b;
}
/* Alt som er kjent i veggen, det nærmeste først. avstand er langs veggen, fra der det skal bores. */
function iVeggen(w) {
  const { x1, y1, x2, y2 } = w.v, l = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / l, uy = (y2 - y1) / l, langs = (x, y) => (x - x1) * ux + (y - y1) * uy, tvers = (x, y) => Math.abs((x - x1) * uy - (y - y1) * ux), her = langs(w.x, w.y), ut = [];
  const inne = (x, y) => tvers(x, y) <= VEGGBAND && langs(x, y) >= -VEGGBAND && langs(x, y) <= l + VEGGBAND;
  for (const f of alle()) {
    if (f.etasje !== w.etasje) continue; let best = null;
    f.p.slice(1).forEach((b, i) => { const a = f.p[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05)); for (let j = 0; j <= n; j++) { const x = a[0] + (b[0] - a[0]) * j / n, y = a[1] + (b[1] - a[1]) * j / n; if (inne(x, y)) { const d = Math.abs(langs(x, y) - her); if (best == null || d < best) best = d; } } });
    if (best != null) ut.push({ f, avstand: best });
  }
  for (const c of ['punkter', 'nett']) for (const x of liste(c)) { const r = S.rom[x.romId], o = r && r.etasje === w.etasje && SV.sted(x); if (o && (c === 'nett' || SV.lagFor(x) !== 'annet') && inne(o.x, o.y)) ut.push({ c, x, avstand: Math.abs(langs(o.x, o.y) - her) }); }
  return ut.sort((a, b) => a.avstand - b.avstand);
}
const avstand = m => (m < 0.15 ? 'rett her' : nb2(Math.round(m * 10) / 10) + ' m herfra');
function borekort(w, { tilTing, tilStrek }) {
  const l = iVeggen(w), el = l.some(o => o.c === 'punkter' && SV.erEl(o.x.type)), uten = liste('punkter').filter(p => (p.romId === w.rom || p.romId === w.andre) && SV.lagFor(p) !== 'annet' && !SV.sted(p)).length, bilder = [w.rom, w.andre].filter(Boolean).map(id => SV.bakVeggen(id)).filter(Boolean);
  return [h('div', { class: 'blk bore' }, l.length ? h('h3', { text: 'Dette vet vi om i veggen' }) : [h('h3', { class: 'bore-vet', text: 'Vi vet ikke' }), h('p', { text: 'Ingenting er lagt inn i denne veggen. Det betyr ikke at den er tom.' })],
    l.map(o => (o.f ? h('button', { type: 'button', class: 'ark-rad', onclick: () => tilStrek(o.f.id) }, h('span', { class: 'ark-navn' }, h('b', { text: navn(o.f) }), h('span', { class: 'meta', text: `${avstand(o.avstand)}, ${(LIGGER[o.f.ligger] || 'vet ikke hvor den ligger').toLowerCase()}` })), merke(o.f))
      : h('button', { type: 'button', class: 'ark-rad', onclick: () => tilTing(o.c, o.x.id) }, h('i', { class: 'merke', style: `background:${o.c === 'nett' ? 'var(--ink)' : SV.erEl(o.x.type) ? SV.kursFarge(o.x.kursId) || 'var(--warn)' : 'var(--k-vann)'}` }, SV.ikon(o.x)), h('span', { class: 'ark-navn' }, h('b', { text: o.x.navn || 'Uten navn' }), h('span', { class: 'meta', text: [avstand(o.avstand), o.x.pos && typeof o.x.pos.z === 'number' ? nb2(o.x.pos.z) + ' m over gulvet' : 'høyden er ikke målt'].join(', ') }))))),
    uten ? h('p', { class: 'small', text: `${uten} ${uten === 1 ? 'punkt' : 'punkter'} i ${w.andre ? 'disse rommene' : 'rommet'} er ikke satt på plass, så ${uten === 1 ? 'det' : 'de'} kan være i veggen.` }) : null,
    el ? h('p', { class: 'small', text: 'Til stikk og brytere går det ofte ledninger rett opp, rett ned eller til siden.' }) : null,
    h('p', { class: 'flag warn', text: l.length ? 'Vi vet ikke hva mer som ligger her. Sjekk med detektor, og slå av strømmen før du borer.' : 'Sjekk med detektor, og slå av strømmen før du borer.' })), bilder];
}
const boretittel = w => { const a = (S.rom[w.rom] || {}).navn || 'rommet', b = w.andre && (S.rom[w.andre] || {}).navn; return b ? `Veggen mellom ${a} og ${b}` : `Veggen i ${a}`; };
const boretegn = (w, F) => [s('line', { x1: w.v.x1 * M, y1: w.v.y1 * M, x2: w.v.x2 * M, y2: w.v.y2 * M, class: 'p-veggvalgt', style: `stroke-width:${(7 * F).toFixed(2)}px` }), s('g', { class: 'p-bore', transform: `translate(${w.x * M} ${w.y * M}) scale(${F})` }, s('circle', { r: 13 }), s('path', { d: 'M-20 0H20M0 -20V20' }))];

SV.foring = { alle, finn, lag, navn, tegn, ved, innhold, forKurs, styrer, styresAv, styring, buer, veggVed, iVeggen, borekort, boretittel, boretegn, SLAG, LIGGER, FORAN };
})();
