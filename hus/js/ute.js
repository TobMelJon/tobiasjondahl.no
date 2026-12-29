// Terrasser, carport, plattinger og trapper (uteplasser) i plantegningen, og skjemaene for dem.
const SV = window.SV;
const { S, h, s, btn, rw, liste, clone, nyId, nb2, write, remove, toast, openForm } = SV;
const { cm, harPlan, harPos, hjorner, areal } = SV.geo;
const TYPER = [['terrasse', 'Terrasse'], ['carport', 'Carport'], ['platting', 'Platting']];
const tall = (v) => typeof v === 'number' && Number.isFinite(v), par = (p) => Array.isArray(p) && tall(p[0]) && tall(p[1]);

/** Omrisset på arket: hjørnene, eller et rektangel rundt linja en trapp går langs. null når målene mangler. Ren funksjon. */
export function flate(u) {
  if (u.type === 'trapp') {
    if (!par(u.fra) || !par(u.til)) return null;
    const [x1, y1] = u.fra, [x2, y2] = u.til, l = Math.hypot(x2 - x1, y2 - y1); if (l < 0.05) return null;
    const b = (tall(u.bredde) ? u.bredde : 0.9) / 2, nx = -(y2 - y1) / l * b, ny = (x2 - x1) / l * b;
    return [[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]];
  }
  return Array.isArray(u.hjorner) && u.hjorner.length > 2 && u.hjorner.every(par) ? u.hjorner : null;
}
/** Etasjene en uteplass hører til: den gulvet ligger nærmest. En trapp hører til i begge ender. */
export function etasjerFor(u, etasjer) {
  const l = etasjer.filter((e) => tall(e.gulv)); if (!l.length) return [];
  const naer = (z) => l.reduce((a, e) => (Math.abs(e.gulv - z) < Math.abs(a.gulv - z) ? e : a)).navn;
  if (u.type === 'trapp') return [...new Set([u.fra, u.til].filter((p) => Array.isArray(p) && tall(p[2])).map((p) => naer(p[2])))];
  return tall(u.hoyde) ? [naer(u.hoyde)] : [];
}
/* laveste først, så en terrasse tegnes over carporten under den */
const nivaa = (u) => (u.type === 'trapp' ? 99 : tall(u.hoyde) ? u.hoyde : 0);
/* Der navnet kan stå: midt på, ellers der flaten ikke er dekket av en høyere. null når hele er dekket. */
function navnested(u) {
  const f = flate(u), g = grense(f), over = liste('uteplasser').filter((o) => o.id !== u.id && o.type !== 'trapp' && nivaa(o) > nivaa(u) && flate(o)).map(flate), x = (g.x0 + g.x1) / 2;
  for (const d of [0.5, 0.75, 0.25, 0.87, 0.13]) { const y = g.y0 + (g.y1 - g.y0) * d; if (d === 0.5 && u.type === 'trapp') return [x, y]; if ([-0.3, 0, 0.3].every((e) => SV.geo.inni({ hjorner: f }, x, y + e) && !over.some((o) => SV.geo.inni({ hjorner: o }, x, y + e)))) return [x, y]; }
  return over.length ? null : [x, (g.y0 + g.y1) / 2];
}
const erInne = (u) => u.type === 'trapp' && !!u.rom;
const synlige = (etasje) => liste('uteplasser').filter((u) => flate(u) && (etasje === 'Ute' ? !erInne(u) : etasjerFor(u, (S.meta.bygg || {}).etasjer || []).includes(etasje))).sort((a, b) => nivaa(a) - nivaa(b));
const grense = (l) => { const x = l.map((p) => p[0]), y = l.map((p) => p[1]); return { x0: Math.min(...x), y0: Math.min(...y), x1: Math.max(...x), y1: Math.max(...y) }; };
/* På «Ute» vises huset dempet, så du ser hvor uteplassene ligger */
function huset() {
  const om = Object.values((S.meta.bygg || {}).omriss || {}).filter((o) => Array.isArray(o) && o.length > 2 && o.every(par));
  return om.length ? om : liste('rom').filter((r) => harPlan(r) && !['Ute', 'Ikke plassert'].includes(r.etasje)).map((r) => hjorner(r.plan));
}
const alleFlater = (etasje) => [...(etasje === 'Ute' ? huset() : []), ...synlige(etasje).map(flate)];

/* Flatene punkter kan stå på, med samme form som et rom på arket. Trapper er ikke med. */
const flater = () => liste('uteplasser').filter((u) => u.type !== 'trapp' && flate(u)).sort((a, b) => nivaa(a) - nivaa(b)).map((u) => { const f = flate(u), g = grense(f); return { id: u.id, navn: u.navn || 'Uten navn', navnested: navnested(u), type: u.type, plan: { x: g.x0, y: g.y0, b: cm(g.x1 - g.x0), d: cm(g.y1 - g.y0), hjorner: f } }; }).filter((q) => q.plan.b > 0 && q.plan.d > 0);
/* Rammen pos regnes i: uteplassen når uteplassId er satt, ellers rommet. null når den ikke finnes. */
SV.rammeFor = (x) => { if (x.uteplassId) { const q = flater().find((y) => y.id === x.uteplassId); return q ? q.plan : null; } const r = S.rom[x.romId]; return r && harPlan(r) ? r.plan : null; };
/** Stedet på arket i meter, eller null når punktet ikke er plassert */
SV.sted = (x) => { const q = harPos(x) && SV.rammeFor(x); return q ? { x: q.x + x.pos.x * q.b, y: q.y + x.pos.y * q.d } : null; };

SV.ute = {
  flater, huset: () => huset(),
  /* Et «rom» ute uten egne mål: punktene i det står på uteplassene */
  uten: (r) => !!r && r.etasje === 'Ute' && !harPlan(r) && flater().length > 0,
  /* Der de uplasserte punktene samles: den største terrassen, ellers den største flaten */
  samleflate: () => flater().sort((a, b) => (b.type === 'terrasse') - (a.type === 'terrasse') || areal(b.plan) - areal(a.plan))[0],
  finnes: () => liste('uteplasser').some((u) => !erInne(u)),
  grenser: (etasje) => { const f = alleFlater(etasje).flat(); return f.length ? grense(f) : null; },
  tegn(etasje, M, rediger, F) {
    const vei = (l, lukk = true) => 'M' + l.map(([x, y]) => `${x * M} ${y * M}`).join('L') + (lukk ? 'Z' : ''), g = [];
    if (etasje === 'Ute') for (const o of huset()) g.push(s('path', { d: vei(o), class: 'p-husflate' }));
    for (const u of synlige(etasje)) {
      const f = flate(u), k = [s('path', { d: vei(f), class: 'p-uteflate' })];
      if (u.type === 'trapp') { const n = Math.max(2, Math.round(Math.hypot(u.til[0] - u.fra[0], u.til[1] - u.fra[1]) / 0.28)); for (let i = 1; i < n; i++) { const t = i / n, m = (a, b) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; k.push(s('path', { d: vei([m(f[0], f[1]), m(f[3], f[2])], false), class: 'p-trinn' })); }
        /* pila går oppover, fra foten av trappa */
        const [ax, ay] = u.fra, [bx, by] = u.til, l = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / l, uy = (by - ay) / l, p = (t, n) => [ax + ux * t - uy * n, ay + uy * t + ux * n];
        k.push(s('path', { d: vei([p(0.14, 0), p(l - 0.12, 0)], false) + vei([p(l - 0.3, -0.13), p(l - 0.12, 0), p(l - 0.3, 0.13)], false), class: 'p-pil' }), s('circle', { cx: p(0.14, 0)[0] * M, cy: p(0.14, 0)[1] * M, r: 0.05 * M, class: 'p-pilfot' })); }
      for (const r of u.rekkverk || []) if (par(r.fra) && par(r.til)) k.push(s('path', { d: vei([r.fra, r.til], false), class: 'p-rekkverk' + (r.tett ? ' tett' : '') }));
      for (const p of u.stolper || []) if (par(p)) k.push(s('rect', { x: p[0] * M - 3, y: p[1] * M - 3, width: 6, height: 6, class: 'p-stolpe' }));
      const b = grense(f), navn = u.navn || 'Uten navn', plass = (b.x1 - b.x0) * M - 8, sted = navnested(u);
      /* står ellers i veien for romnavnene, så dempede flater får bare navn når det er god plass */
      if (u.type !== 'trapp' && navn.length * 13 * F * 0.58 < (SV.kartSnudd ? (b.y1 - b.y0) * M - 8 : plass) && (SV.kartSnudd ? b.x1 - b.x0 : b.y1 - b.y0) * M > 20 * F && sted) k.push(s('text', { x: sted[0] * M, y: sted[1] * M + 4 * F, transform: SV.kartSnudd ? `rotate(-90 ${sted[0] * M} ${sted[1] * M})` : null, 'text-anchor': 'middle', class: 'p-utenavn', style: `font-size:${(13 * F).toFixed(1)}px` }, navn));
      const el = s('g', { class: 'p-ute t-' + (u.type || 'annet') + (erInne(u) ? ' inne' : etasje === 'Ute' ? '' : ' dempet') + (rediger && etasje === 'Ute' ? ' kanred' : ''), 'data-ute': u.id }, s('title', null, navn), k);
      if (rediger && etasje === 'Ute') el.addEventListener('click', () => rediger_(u.id));
      g.push(el);
    }
    return g;
  },
  panel() {
    const l = liste('uteplasser').sort(SV.navnSort);
    return h('div', { class: 'sheet blk forst' }, h('h3', { text: 'Terrasser, carport og trapper' }),
      l.length ? h('ul', { class: 'plan-liste' }, l.map((u) => { const f = flate(u); return h('li', null, SV.ui.readOnly ? h('span', { text: u.navn }) : h('button', { type: 'button', class: 'plan-lenke knapplenke', onclick: () => rediger_(u.id) }, u.navn || 'Uten navn'), h('span', { class: 'dim', text: !f ? 'mangler mål' : u.type === 'trapp' ? 'trapp' : SV.nb(areal({ hjorner: f })) + ' m²' })); })) : h('p', { class: 'small dim', text: 'Ingen lagt inn.' }),
      !SV.tegner() ? null : rw(h('div', { class: 'acts' }, btn('Ny flate', () => rediger_(), 'mini'), btn('Ny trapp', () => rediger_(null, true), 'mini'))));
  }
};

/* ---------- skjema ---------- */
/** «2,5 8» på hver linje → [[2.5, 8], …]. null når noe ikke kan leses. Ren funksjon. */
export function lesPunkter(tekst, antall = 2) {
  const ut = String(tekst || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => l.split(/[\s;]+/).map((x) => (/^-?\d+([.,]\d+)?$/.test(x) ? cm(Number(x.replace(',', '.'))) : NaN)));
  return ut.every((p) => p.length === antall && p.every(Number.isFinite)) ? ut : null;
}
const skriv = (l) => l.map((p) => p.map((v) => String(v).replace('.', ',')).join('  ')).join('\n');
const erRekt = (l) => { if (l.length !== 4) return false; const g = grense(l); return l.every(([x, y]) => (x === g.x0 || x === g.x1) && (y === g.y0 || y === g.y1)); };
function rediger_(id, trapp) {
  const old = id ? S.uteplasser[id] : {}; if (!old) return;
  if (id) trapp = old.type === 'trapp';
  const har = !trapp && flate(old), g = har && grense(har), rekt = !har || erRekt(har);
  const slett = id ? () => toast((old.navn || 'Uteplassen') + ' er slettet.', remove('uteplasser', id)) : null;
  const kart = 'x fra venstre og y fra toppen av arket, i meter. Utenfor huset kan tallene være negative.';
  if (trapp) {
    openForm({
      title: id ? 'Rediger trapp' : 'Ny trapp', values: { navn: 'Trapp', ...old, fra: old.fra ? skriv([old.fra]) : '', til: old.til ? skriv([old.til]) : '' },
      fields: [{ key: 'navn', label: 'Navn', required: true }, { key: 'fra', label: 'Nederst: x, y og høyde', required: true, half: true, placeholder: '3  9,5  0' }, { key: 'til', label: 'Øverst: x, y og høyde', required: true, half: true, placeholder: '3  8  2,6', hint: kart }, { key: 'bredde', label: 'Bredde (m)', type: 'number' }, { key: 'notat', label: 'Notat', type: 'textarea', rows: 2 }],
      sjekk: (v) => { const f = {}; for (const k of ['fra', 'til']) if ((lesPunkter(v[k], 3) || []).length !== 1) f[k] = 'Skriv tre tall med mellomrom, for eksempel 3  9,5  0.'; if (v.bredde != null && (v.bredde < 0.2 || v.bredde > 20)) f.bredde = 'Mellom 0,2 og 20 meter.'; return f; },
      onSave: (v) => write('uteplasser', id || nyId(), { ...clone(old), type: 'trapp', navn: v.navn, fra: lesPunkter(v.fra, 3)[0], til: lesPunkter(v.til, 3)[0], bredde: v.bredde, notat: v.notat }), onDelete: slett
    });
    return;
  }
  openForm({
    title: id ? 'Rediger ' + (old.navn || 'uteplass') : 'Ny flate ute',
    values: { type: 'terrasse', ...old, x: g ? cm(g.x0) : null, y: g ? cm(g.y0) : null, b: g ? cm(g.x1 - g.x0) : null, d: g ? cm(g.y1 - g.y0) : null, hj: rekt ? '' : skriv(har) },
    fields: [
      { key: 'navn', label: 'Navn', required: true, half: true, placeholder: 'Terrasse' }, { key: 'type', label: 'Type', type: 'select', half: true, options: TYPER },
      { key: 'hoyde', label: 'Høyde på gulvet (m)', type: 'number', hint: 'Regnet fra gulvet i den nederste etasjen, som er 0.' },
      ...(rekt ? [{ key: 'x', label: 'Fra venstre på arket (m)', type: 'number', half: true }, { key: 'y', label: 'Fra toppen av arket (m)', type: 'number', half: true, hint: 'Utenfor huset kan tallene være negative.' }, { key: 'b', label: 'Bredde (m)', type: 'number', half: true }, { key: 'd', label: 'Dybde (m)', type: 'number', half: true }] : []),
      { key: 'hj', label: rekt ? 'Eller hjørnene, hvis den ikke er firkantet' : 'Hjørnene, i rekkefølge rundt', type: 'textarea', rows: rekt ? 2 : 6, placeholder: '0  8\n6  8\n6  10,5', hint: 'Ett hjørne per linje: ' + kart },
      { key: 'notat', label: 'Notat', type: 'textarea', rows: 2 }],
    sjekk: (v) => {
      const f = {}, l = lesPunkter(v.hj);
      if (v.hj && (!l || l.length < 3)) f.hj = 'Skriv minst tre hjørner, med to tall på hver linje.';
      else if (!v.hj && !rekt) f.hj = 'Skriv minst tre hjørner, med to tall på hver linje.';
      else if (!v.hj) { for (const k of ['x', 'y', 'b', 'd']) if (v[k] == null) f[k] = 'Må fylles ut.'; for (const k of ['b', 'd']) if (v[k] != null && (v[k] < 0.2 || v[k] > 60)) f[k] = 'Mellom 0,2 og 60 meter.'; }
      return f;
    },
    onSave: (v) => {
      const hj = v.hj ? lesPunkter(v.hj) : [[v.x, v.y], [cm(v.x + v.b), v.y], [cm(v.x + v.b), cm(v.y + v.d)], [v.x, cm(v.y + v.d)]].map((p) => p.map(cm));
      const ny = { rekkverk: [], stolper: [], farge: null, ...clone(old), navn: v.navn, type: v.type, hoyde: v.hoyde, notat: v.notat };
      const uendret = har && hj.length === har.length && [...hj].sort().join() === [...har].sort().join();
      if (!uendret) {
        ny.hjorner = hj;
        /* rekkverk og stolper følger med når flaten flyttes eller får ny størrelse */
        if (g && !v.hj && g.x1 > g.x0 && g.y1 > g.y0) { const n = grense(hj), f = (p) => [cm(n.x0 + (p[0] - g.x0) / (g.x1 - g.x0) * (n.x1 - n.x0)), cm(n.y0 + (p[1] - g.y0) / (g.y1 - g.y0) * (n.y1 - n.y0))]; ny.stolper = (ny.stolper || []).map(f); ny.rekkverk = (ny.rekkverk || []).map((r) => ({ ...r, fra: f(r.fra), til: f(r.til) })); }
      }
      write('uteplasser', id || nyId(), ny);
    },
    onDelete: slett
  });
}
