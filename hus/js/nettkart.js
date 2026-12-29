/* Kartet øverst på Nett: signalet i hvert rom, enhetene og hva de henger på. Veggene er fra kart.js og cellene fra varmekart.js, som på Plan.
   Målt og anslått ser aldri like ut. Et målt rom er fylt og har et tall. Et anslag er skravert og heter «Anslag», og finnes bare når det treffer på de målte rommene. */
(() => {
'use strict';
const SV = window.SV, { S, ui, h, s, btn, rw, liste, nb } = SV, { hjorner, inni, areal, harPlan } = SV.geo, M = SV.kart.M;
const st = ui.nettkart = { etasje: '', valgt: null };
const tall = v => typeof v === 'number' && Number.isFinite(v), dbmTekst = v => `${nb(v)} dBm`, kort = e => (e === 'Kjeller / sokkel' ? 'Sokkel' : e), erNode = n => n.type === 'Ruter' || n.type === 'Wifi-node';
const tegnet = e => liste('rom').filter(r => r.etasje === e && harPlan(r)).map(r => ({ r, ...r.plan }));
const etasjer = () => SV.ETASJER.filter(e => e !== 'Ikke plassert' && tegnet(e).length && (e !== 'Ute' || liste('nett').some(n => (S.rom[n.romId] || {}).etasje === 'Ute') || liste('nettmal').some(m => (S.rom[m.romId] || {}).etasje === 'Ute')));

/* ---------- anslaget ---------- */
/* Signalet faller med avstanden, og litt til for hver vegg og hvert gulv på veien. Nivået flyttes så det passer med målingene i huset. */
const VEGG = 4, DEKKE = 13, NOK = 3, HOYST = 7;
function midt(q) {
  let b = null; for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) { const x = q.x + q.b * i / 12, y = q.y + q.d * j / 12; if (!inni(q, x, y)) continue; const a = Math.hypot((x - q.x) / q.b - 0.5, (y - q.y) / q.d - 0.5); if (!b || a < b.a) b = { x, y, a }; }
  return b || { x: q.x + q.b / 2, y: q.y + q.d / 2 };
}
const gulv = e => { const x = ((S.meta.bygg || {}).etasjer || []).find(y => y.navn === e); return x && tall(x.gulv) ? x.gulv : SV.ETASJER.filter(y => y !== 'Ute').indexOf(e) * 2.6; };
function vegger(a, b, rom) {
  const l = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(l / 0.1); let sist = null, antall = 0;
  for (let i = 0; i <= n; i++) { const x = a.x + (b.x - a.x) * i / (n || 1), y = a.y + (b.y - a.y) * i / (n || 1), q = rom.find(o => inni(o, x, y)); if (q) { if (sist && sist !== q) antall++; sist = q; } }
  return antall;
}
let minne = null;
function anslag() {
  if (minne && minne.nr === SV.dataNr) return minne; const rom = {}, alle = etasjer().filter(e => e !== 'Ute'), inne = alle.flatMap(e => (rom[e] = tegnet(e)));
  /* bare noder med fast plass: står de et ukjent sted, kan ikke avstanden regnes ut */
  const noder = liste('nett').filter(erNode).map(n => { const p = SV.sted(n), r = S.rom[n.romId]; return p && r && alle.includes(r.etasje) ? { ...p, e: r.etasje } : null; }).filter(Boolean);
  const raa = q => { const m = midt(q); return Math.max(...noder.map(n => { const dz = Math.abs(gulv(n.e) - gulv(q.r.etasje)), etg = Math.abs(alle.indexOf(n.e) - alle.indexOf(q.r.etasje)); return -40 - 24 * Math.log10(Math.max(1, Math.hypot(n.x - m.x, n.y - m.y, dz))) - VEGG * vegger(n, m, rom[q.r.etasje]) - DEKKE * etg; })); };
  const ut = new Map(), malte = noder.length ? inne.map(q => [q, SV.nett.sisteFor(q.r.id)]).filter(([, m]) => m && tall(m.dbm)).map(([q, m]) => m.dbm - raa(q)) : [], snitt = l => l.reduce((a, x) => a + x, 0) / l.length;
  /* prøven: hvert målt rom gjettes ut fra de andre. Bommer det for mye, vises ingen anslag. */
  const bom = malte.length >= NOK ? snitt(malte.map((x, i) => Math.abs(x - snitt(malte.filter((_, j) => j !== i))))) : null, bra = bom != null && bom <= HOYST;
  if (bra) { const flytt = snitt(malte); for (const q of inne) { const m = SV.nett.sisteFor(q.r.id); if (!m || !tall(m.dbm)) ut.set(q.r.id, Math.max(-90, Math.min(-40, Math.round((raa(q) + flytt) / 5) * 5))); } }
  return (minne = { nr: SV.dataNr, rom: ut, bom, bra, malte: malte.length, noder: noder.length });
}

/* ---------- tegningen ---------- */
const velg = v => { st.valgt = v; SV.render(); const p = SV.$('nk_panel'); if (v && p) p.scrollIntoView({ block: 'nearest' }); };
/* en gruppe i tegningen som virker som en knapp, med finger, mus og tastatur */
function trykk(id, navn, fn, valgt, a, ...inn) {
  const g = s('g', { id, tabindex: 0, role: 'button', 'aria-label': navn, ...(valgt == null ? {} : { 'aria-pressed': String(valgt) }), ...a }, ...inn);
  g.addEventListener('click', fn); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } }); return g;
}
const kobling = n => (n.kobling === 'kabel' || n.kobling === 'fiber' ? 'fast' : n.kobling === 'wifi' ? 'wifi' : 'ukjent'), medHva = n => ({ kabel: 'med kabel', fiber: 'med fiber', wifi: 'over wifi' }[n.kobling] || 'men koblingen er ukjent');
const apneEnhet = n => (ui.readOnly ? velg({ enheter: [n.id] }) : SV.nett.rediger(n.id));
function tegning(e) {
  const os = tegnet(e), t = SV.kart.ytter() + 0.15, hj = os.flatMap(hjorner).concat(SV.kart.omrissFor(e) || []), x0 = Math.min(...hj.map(p => p[0])) - t, y0 = Math.min(...hj.map(p => p[1])) - t, B = Math.max(...hj.map(p => p[0])) + t - x0, D = Math.max(...hj.map(p => p[1])) + t - y0;
  /* et bredt hus legges på høykant på telefon, som på Plan */
  const smal = innerWidth <= 760, snudd = smal && B > D * 1.12, bredt = Math.min(innerWidth - (smal ? 26 : 60), 1000), [b, d] = snudd ? [D, B] : [B, D], p = Math.min(bredt / b, (smal ? 560 : 520) / d), W = b * p, H = d * p;
  const V = (x, y) => (snudd ? [W - (y - y0) * p, (x - x0) * p] : [(x - x0) * p, (y - y0) * p]), a = anslag(), apn = liste('apninger').filter(x => x.etasje === e), g = [];
  const maling = new Map(os.map(q => [q.r.id, SV.nett.sisteFor(q.r.id)]).filter(([, m]) => m && tall(m.dbm))), varme = new Map([...maling].map(([id, m]) => [id, { fast: SV.varme.nettverdi(m.dbm) }]));
  for (const q of os) if (a.rom.has(q.r.id)) varme.set(q.r.id, { fast: SV.varme.nettverdi(a.rom.get(q.r.id)) });
  const lerret = h('canvas', { class: 'nk-celler', 'aria-hidden': 'true' }); if (varme.size) male(lerret, e, varme, a, { W, H, p, x0, y0, snudd }, os);
  const plan = s('g', { transform: `${snudd ? `translate(${W} 0) rotate(90) ` : ''}scale(${p / M}) translate(${-x0 * M} ${-y0 * M})`, style: `--u:${(M / p).toFixed(3)}` }, SV.kart.murer(e, os),
    os.map(q => s('path', { d: SV.kart.vei(hjorner(q)), class: `p-rom g-${SV.kart.gulv(q.r)}` })), SV.kart.delevegger(e, os), apn.map(x => SV.kart.apning(x, os)));
  /* enhetene som har fast plass her, og strekene mellom dem */
  const her = liste('nett').map(n => ({ n, s: SV.sted(n) })).filter(x => x.s && (S.rom[x.n.romId] || {}).etasje === e).map(x => { const [vx, vy] = V(x.s.x, x.s.y); return { ...x, x: Math.max(14, Math.min(W - 14, vx)), y: Math.max(14, Math.min(H - 14, vy)) }; }), paa = new Map(her.map(x => [x.n.id, x]));
  for (const x of her) { const f = paa.get(x.n.forelderId), over = S.nett[x.n.forelderId], opp = over && (S.rom[over.romId] || {}).etasje;
    if (f) g.push(s('path', { d: `M${x.x} ${x.y}L${f.x} ${f.y}`, class: 'nk-strek under' }), s('path', { d: `M${x.x} ${x.y}L${f.x} ${f.y}`, class: 'nk-strek ' + kobling(x.n) }));
    else if (over && opp && opp !== e) { /* bryter ut til siden og peker opp eller ned, etter hvor den andre etasjen er */
      const o = SV.ETASJER.indexOf(opp) > SV.ETASJER.indexOf(e) ? -1 : 1, x2 = x.x + (x.x > W / 2 ? -24 : 24), y2 = x.y + o * 13, d2 = `M${x.x} ${x.y}H${x2}V${y2}`; g.push(s('path', { d: d2, class: 'nk-strek under' }), s('path', { d: d2, class: 'nk-strek ' + kobling(x.n) }), s('path', { d: `M${x2 - 5} ${y2 - o * 5}L${x2} ${y2}L${x2 + 5} ${y2 - o * 5}`, class: 'nk-pil' })); } }
  const bunter = SV.samle(her, 26), rom = [], tekst = [];
  for (const q of os) {
    const m = maling.get(q.r.id), an = a.rom.get(q.r.id), navn = q.r.navn || 'Rom', under = m ? dbmTekst(m.dbm) : an != null ? 'Anslag' : 'Ikke målt', valgt = !!st.valgt && st.valgt.rom === q.r.id;
    rom.push(trykk('nk_' + q.r.id, `${navn}, ${m ? `målt ${dbmTekst(m.dbm)}, ${SV.nett.signal(m.dbm).tekst} signal` : an != null ? `ikke målt, anslag rundt ${dbmTekst(an)}` : 'ikke målt'}`, () => velg(valgt ? null : { rom: q.r.id }), valgt, { class: 'nk-rom' + (valgt ? ' valgt' : ''), 'data-rom': q.r.id }, s('path', { d: 'M' + hjorner(q).map(([x, y]) => V(x, y).map(v => v.toFixed(1)).join(' ')).join('L') + 'Z' })));
    const k = hjorner(q).map(([x, y]) => V(x, y)), xs = k.map(c => c[0]), bx = Math.max(...xs) - Math.min(...xs), str = Math.max(10.5, Math.min(14, (bx - 8) / (navn.length * 0.57))), kutt = Math.max(3, Math.floor((bx - 6) / (str * 0.57))), n2 = navn.length > kutt ? navn.slice(0, kutt - 1) + '…' : navn, hb = Math.max(n2.length * str * 0.29, under.length * 3.3), [tx, ty] = plass(q, V, bunter, hb);
    tekst.push(s('g', { class: 'nk-tekst' + (m ? ' malt' : ''), transform: `translate(${tx.toFixed(1)} ${ty.toFixed(1)})` }, s('text', { y: -2, 'text-anchor': 'middle', style: `font-size:${str.toFixed(1)}px` }, n2), under.length * 6.3 < bx ? s('text', { y: 13, 'text-anchor': 'middle', class: 'nk-tall' }, under) : null));
  }
  const merker = bunter.map(l => { const { x, y } = l, en = l.ting.length === 1 && l.ting[0].n, id = 'nk_e_' + l.ting[0].n.id;
    return trykk(id, en ? `${en.navn}, ${en.type}${S.nett[en.forelderId] ? `, koblet til ${S.nett[en.forelderId].navn} ${medHva(en)}` : ''}` : `${l.ting.length} enheter på samme sted: ${l.ting.map(t2 => t2.n.navn).join(', ')}`, () => (en ? apneEnhet(en) : velg({ enheter: l.ting.map(t2 => t2.n.id) })), null, { class: 'nk-enhet', transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})`, ...(en ? { 'data-enhet': en.id } : {}) },
      s('circle', { r: 21, class: 'nk-treff' }), en ? [s('title', null, en.navn), s('rect', { x: -12, y: -12, width: 24, height: 24, rx: 6 }), s('path', { d: SV.tegnFor(en), class: 'nk-ik', transform: 'translate(-8.4 -8.4) scale(.7)' })] : [s('circle', { r: 13 }), s('text', { y: 4.5, 'text-anchor': 'middle' }, String(l.ting.length))]); });
  return h('div', { class: 'nk-flate', style: `aspect-ratio:${W.toFixed(1)}/${H.toFixed(1)};width:${W.toFixed(0)}px` }, lerret, s('svg', { viewBox: `0 0 ${W.toFixed(1)} ${H.toFixed(1)}`, class: 'nk-svg', role: 'group', 'aria-label': 'Dekningen i ' + e }, SV.kart.monstre(), plan, rom, g, tekst, merker));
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
function male(l, e, varme, a, { W, H, p, x0, y0, snudd }, os) {
  const D = Math.min(2, window.devicePixelRatio || 1), c = l.getContext('2d'), v = SV.varme.celler(e, { lag: 'nett', rom: varme, kant: true }), f = p * D; l.width = Math.round(W * D); l.height = Math.round(H * D);
  if (snudd) { c.translate(W * D, 0); c.rotate(Math.PI / 2); } c.scale(f, f); c.translate(-x0, -y0);
  for (const q of os) {
    c.save(); c.beginPath(); hjorner(q).forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y)); c.closePath(); c.clip(); const an = a.rom.has(q.r.id);
    for (const z of v.celler) if (z.rom === q.r.id) { SV.varme.celle(c, z, v); c.fillStyle = SV.varme.farge(z.verdi, 'nett'); c.globalAlpha = an ? 0.3 : 1; c.fill(); }
    /* skravuren ligger under veggene, som cellene */
    if (an) { c.globalAlpha = 0.5; c.strokeStyle = '#fff'; c.lineWidth = 1.3 / p; c.beginPath(); for (let u = -q.d; u < q.b; u += 11 / p) { c.moveTo(q.x + u, q.y + q.d); c.lineTo(q.x + u + q.d, q.y); } c.stroke(); }
    c.restore();
  }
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
  const r = S.rom[v.rom]; if (!r) return null; const m = SV.nett.sisteFor(v.rom), a = anslag(), an = a.rom.get(v.rom);
  return h('div', { class: 'nk-panel', id: 'nk_panel' }, h('div', { class: 'nk-hode' }, h('h3', { text: r.navn || 'Rom' }), lukk),
    m ? h('p', null, h('b', { text: tall(m.dbm) ? `${dbmTekst(m.dbm)}, ${SV.nett.signal(m.dbm).tekst} signal` : 'Signalet er ikke målt' }), h('span', { class: 'meta', text: ' ' + [`Målt ${SV.fmtDato(m.dato)}`, tall(m.ping) ? `ping ${nb(m.ping)} ms` : '', tall(m.ned) ? `${nb(m.ned)} Mbps ned` : '', tall(m.opp) ? `${nb(m.opp)} Mbps opp` : ''].filter(Boolean).join(' · ') }))
      : h('p', { text: an != null ? `Ikke målt. Anslag: rundt ${dbmTekst(an)}, ut fra avstand og vegger til nærmeste node. På de målte rommene bommer det med ${nb(Math.round(a.bom))} dB i snitt.` : 'Ikke målt ennå.' }),
    ui.readOnly ? null : h('div', { class: 'acts' }, btn('Ny måling her', () => SV.nett.nyMaling({ romId: v.rom, sted: r.navn || '' }), 'primary mini'), m ? btn('Rediger målingen', () => SV.nett.redigerMaling(m.id), 'mini') : null));
}
SV.nettkart = () => {
  const et = etasjer(); if (!et.length) return h('section', null, h('h2', { text: 'Dekning i huset' }), h('p', { class: 'lede small', text: 'Kartet kommer når rommene er tegnet.' }), rw(btn('Til tegningen', () => SV.go('plan'), 'mini')));
  if (!et.includes(st.etasje)) { const n = e => liste('nettmal').filter(m => (S.rom[m.romId] || {}).etasje === e).length * 2 + liste('nett').filter(x => (S.rom[x.romId] || {}).etasje === e).length; st.etasje = et.reduce((a, b) => (n(b) > n(a) ? b : a)); st.valgt = null; }
  const a = anslag(), malt = liste('nettmal').some(m => tall(m.dbm) && S.rom[m.romId] && harPlan(S.rom[m.romId])), mg = mangler(), har = f => liste('nett').some(n => SV.sted(n) && S.nett[n.forelderId] && kobling(n) === f), linje = (k, t) => h('span', null, s('svg', { viewBox: '0 0 30 10', 'aria-hidden': 'true' }, s('path', { d: 'M1 5H29', class: 'nk-strek ' + k })), t);
  return h('section', { class: 'nk' + (malt ? ' varme' : ''), id: 'nettkart' }, h('div', { class: 'vhead' }, h('div', null, h('h2', { text: 'Dekning i huset' }), h('p', { class: 'lede small', text: 'Trykk på et rom for å se eller legge inn en måling, eller på en enhet for å åpne den.' })),
      et.length > 1 ? h('div', { class: 'segment', role: 'group', 'aria-label': 'Etasje' }, et.map(e => h('button', { type: 'button', id: 'nk_et_' + e.replace(/\W/g, ''), 'aria-pressed': String(e === st.etasje), onclick: () => { st.etasje = e; st.valgt = null; SV.render(); } }, kort(e)))) : null),
    h('div', { class: 'nk-ark' }, tegning(st.etasje)),
    h('div', { class: 'nk-tegn' }, malt ? h('span', { class: 'nk-skala' }, 'Målt: svakt', h('i', { style: `background:linear-gradient(90deg,${[0, 0.33, 0.66, 1].map(x => SV.varme.farge(x, 'nett')).join()})` }), 'godt') : null, a.rom.size ? h('span', null, h('i', { class: 'nk-rute' }), 'Anslag, ikke målt') : null, har('fast') ? linje('fast', 'Kabel') : null, har('wifi') ? linje('wifi', 'Wifi') : null, har('ukjent') ? linje('ukjent', 'Ukjent') : null),
    panel(),
    malt && !a.rom.size && liste('rom').some(r => harPlan(r) && r.etasje !== 'Ute' && !SV.nett.sisteFor(r.id)) ? h('p', { class: 'small dim', text: a.noder && a.malte < NOK ? `Med ${NOK} målte rom kan resten anslås.` : !a.noder ? 'Settes ruteren eller en node ut på kartet, kan resten anslås.' : 'Rom uten måling anslås ikke, for anslaget traff for dårlig på de målte.' }) : null,
    mg.length ? h('details', { class: 'nk-mangler', open: mg.length < 4 }, h('summary', { text: mg.length === 1 ? 'Én ting mangler på kartet' : `${mg.length} ting mangler på kartet` }), h('ul', null, mg)) : null);
};
SV.nettkart.anslag = anslag;
})();
