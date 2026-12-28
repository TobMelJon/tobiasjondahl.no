/* Plantegning: rommene fra journalen lagt ut på et rutenett, ett ark per etasje.
   Et plassert rom har feltet plan i rom/<id>: { x, y, b, d, malt } i meter fra øverste venstre hjørne. malt = true når
   målene er tatt på stedet, ellers er de omtrentlige. Nederst på arket er husets forside.
   Et punkt kan ha pos: { x, y } som andel (0–1) av rommet. Bilde til å tegne etter ligger i plan/<etasje-nøkkel>. */
(() => {
'use strict';
const SV = window.SV;
const { S, ui, h, s, btn, rw, openForm, write, liste, clone, nb, toast } = SV;

const M = 40;            /* tegneenheter per meter */
const GHOST = 3;         /* side på rom som ikke er plassert, i meter */
const st = ui.plan = { etasje: '', valgt: null, rediger: false, lag: { el: true, nett: false, sol: false }, kurs: '', angre: [] };
let drag = null, svgEl = null, boks = null;

const nokkel = e => ({ 'Kjeller / sokkel': 'sokkel', '1. etasje': 'etasje-1', '2. etasje': 'etasje-2', Loft: 'loft', Ute: 'ute' }[e] || 'annet');
const harPlan = r => r.plan && ['x', 'y', 'b', 'd'].every(k => typeof r.plan[k] === 'number');
const rund = v => Math.round(v * 10) / 10;
const kort = (t, n) => (t.length > n ? t.slice(0, n - 1) + '…' : t);

function etasjer() {
  const ut = [];
  for (const e of [...SV.ETASJER].reverse()) if (e !== 'Ikke plassert' && liste('rom').some(r => r.etasje === e)) ut.push(e);
  return ut;
}
/* Rommene i en etasje med mål. Uplasserte rom legges i en rad under de andre, og lagres ikke før de flyttes. */
function oppsett(etasje) {
  const rom = liste('rom').filter(r => r.etasje === etasje).sort(SV.navnSort);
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
function punktPos(p, i, n) {
  if (p.pos && typeof p.pos.x === 'number' && typeof p.pos.y === 'number') return p.pos;
  /* fordelt langs veggene til noen flytter dem */
  const t = ((i + 0.5) / n) * 4, k = Math.floor(t), f = 0.16 + 0.68 * (t - k);
  return [{ x: f, y: 0.8 }, { x: 0.86, y: 1 - f }, { x: 1 - f, y: 0.5 }, { x: 0.14, y: f }][k];
}
const elPunkter = romId => liste('punkter').filter(p => p.romId === romId && SV.erEl(p.type)).sort(SV.navnSort);

/* ---------- visning ---------- */
function vPlan() {
  const et = etasjer();
  if (!et.length) return [h('div', { class: 'vhead' }, h('div', null, h('h1', { text: 'Plantegning' }))),
    h('div', { class: 'empty' }, h('h2', { text: 'Ingen rom ennå' }), h('p', { text: 'Legg inn rommene først. Da kan du dra dem på plass her.' }), rw(btn('Legg inn rom', () => SV.redigerRom(), 'primary')))];
  if (!et.includes(st.etasje)) st.etasje = et.includes('2. etasje') ? '2. etasje' : et[0];
  if (st.valgt && !(S.rom[st.valgt] && S.rom[st.valgt].etasje === st.etasje)) st.valgt = null;
  const os = oppsett(st.etasje), ghosts = os.filter(q => q.ghost).length;
  const areal = os.filter(q => !q.ghost).reduce((a, q) => a + q.b * q.d, 0);
  const lagKnapp = (k, navn) => h('button', { type: 'button', class: 'btn mini lagknapp', 'aria-pressed': String(st.lag[k]), onclick: () => { st.lag[k] = !st.lag[k]; SV.render(); } }, navn);
  svgEl = s('svg', { class: 'planark' + (st.rediger ? ' redigerer' : ''), role: 'group', 'aria-label': 'Plantegning av ' + st.etasje });
  if (!drag) boks = null;
  tegn();
  svgEl.addEventListener('pointerdown', ned);
  svgEl.addEventListener('pointermove', flytt);
  svgEl.addEventListener('pointerup', opp);
  svgEl.addEventListener('pointercancel', opp);
  const kursvalg = SV.skapSortert().flatMap(k => SV.kurserI(k.id));
  return [
    h('div', { class: 'vhead' },
      h('div', null, h('h1', { text: 'Plantegning' }),
        h('p', { class: 'lede', text: st.rediger ? 'Dra rommene på plass, og dra i hjørnet for å endre størrelse. Punktene i rommene kan også flyttes. Alt lagres med en gang.' : 'Trykk på et rom for å se hva som er i det. Nederst på arket er husets forside.' })),
      h('div', { class: 'acts' },
        st.rediger && st.angre.length ? btn('Angre', angre) : null,
        rw(btn(st.rediger ? 'Ferdig' : 'Rediger plan', () => { st.rediger = !st.rediger; st.angre = []; SV.render(); }, st.rediger ? 'primary' : '')))),
    h('section', null,
      h('div', { class: 'plan-verktoy' },
        h('div', { class: 'segment', role: 'group', 'aria-label': 'Etasje' }, et.map(e => h('button', { type: 'button', 'aria-pressed': String(e === st.etasje), onclick: () => { st.etasje = e; st.valgt = null; SV.render(); } }, e === 'Kjeller / sokkel' ? 'Sokkel' : e))),
        h('div', { class: 'acts' }, h('span', { class: 'small dim', text: 'Vis' }), lagKnapp('el', 'El'), lagKnapp('nett', 'Nett'), lagKnapp('sol', 'Sol nå')),
        st.lag.el && kursvalg.length ? h('label', { class: 'inline' }, 'Kurs',
          h('select', { id: 'plan_kurs', value: st.kurs, onchange: e => { st.kurs = e.target.value; e.target.blur(); SV.render(); } }, h('option', { value: '' }, 'Alle'), kursvalg.map(k => h('option', { value: k.id }, SV.kursTittel(k))))) : null),
      h('div', { class: 'plan-to' },
        h('div', { class: 'sheet planflate' }, svgEl,
          h('p', { class: 'plan-fot small dim' }, [
            areal ? `${nb(rund(areal))} m² tegnet` : 'Ingen rom er lagt på plass ennå',
            ghosts ? `${ghosts} rom med stiplet kant er ikke plassert` : '',
            'én rute er 1 m'].filter(Boolean).join(' · '))),
        h('div', { class: 'plan-side' }, st.valgt ? panel(st.valgt) : hint(ghosts), bildeboks())))
  ];
}
function hint(ghosts) {
  if (ghosts && !st.rediger) return h('div', { class: 'sheet blk forst' }, h('h2', { text: 'Tegn etasjen' }),
    h('p', { class: 'small', text: 'Rommene er hentet fra journalen, men ingen har lagt inn hvor de ligger eller hvor store de er. Mål opp ett rom om gangen, eller last opp den gamle plantegningen og dra rommene oppå den.' }),
    rw(h('div', { class: 'acts' }, btn('Start', () => { st.rediger = true; SV.render(); }, 'primary'), btn('Nytt rom', () => SV.redigerRom()))));
  return h('div', { class: 'sheet blk forst' }, h('p', { class: 'small', text: 'Velg et rom i tegningen for å se mål, kurser og åpne saker.' }), rw(h('div', { class: 'acts' }, btn('Nytt rom', () => SV.redigerRom()))));
}
function panel(id) {
  const r = S.rom[id], p = harPlan(r) ? r.plan : null;
  const ps = liste('punkter').filter(q => q.romId === id).sort(SV.navnSort);
  const saker = liste('saker').filter(q => q.romId === id && q.status !== 'løst').sort(SV.sakSort);
  const nett = liste('nett').filter(q => q.romId === id), mal = SV.nett ? SV.nett.sisteFor(id) : null;
  return h('div', { class: 'sheet' },
    h('div', { class: 'blk forst' },
      h('h2', { text: r.navn || 'Rom' }),
      h('p', { class: 'meta', text: p ? `${nb(p.b)} × ${nb(p.d)} m, ${nb(rund(p.b * p.d))} m²` + (p.malt ? ' · målt opp' : ' · omtrentlige mål') : 'Ikke plassert på tegningen' }),
      r.notat ? h('p', { class: 'note', text: r.notat }) : null,
      rw(h('div', { class: 'acts' }, btn('Sett mål', () => redigerMal(id), 'mini'), btn('Nytt punkt', () => SV.redigerPunkt(null, { romId: id }), 'mini'), btn('Rediger rom', () => SV.redigerRom(id), 'mini ghost')))),
    saker.length ? h('div', { class: 'blk' }, h('h3', { text: 'Åpne saker' }), saker.map(q => h('a', { href: '#saker', class: 'plan-lenke', onclick: e => { e.preventDefault(); SV.go('saker', () => { ui.sakId = q.id; }); } }, q.tittel))) : null,
    h('div', { class: 'blk' }, h('h3', { text: 'Punkter' }),
      ps.length ? h('ul', { class: 'plan-liste' }, ps.map(q => { const k = S.kurser[q.kursId]; return h('li', null, h('span', { text: q.navn }), h('span', { class: 'dim', text: SV.erEl(q.type) ? (k ? SV.kursKort(k) : 'ukjent kurs') : q.type })); })) : h('p', { class: 'small dim', text: 'Ingen punkter lagt inn.' })),
    nett.length || mal ? h('div', { class: 'blk' }, h('h3', { text: 'Nett' }), nett.map(q => h('p', { class: 'small', text: q.navn })), mal ? h('p', { class: 'small', text: `Sist målt ${mal.dbm} dBm, ${nb(mal.ping)} ms til ruteren` }) : null) : null);
}
function redigerMal(id) {
  const r = S.rom[id], p = harPlan(r) ? r.plan : null;
  openForm({
    title: 'Mål: ' + (r.navn || 'rom'), values: p || { b: null, d: null, malt: false },
    fields: [
      { key: 'b', label: 'Bredde på arket (m)', type: 'number', required: true, half: true },
      { key: 'd', label: 'Dybde på arket (m)', type: 'number', required: true, half: true },
      { key: 'malt', label: 'Målt på stedet, ikke bare anslått', type: 'checkbox' }],
    onSave: v => {
      const g = oppsett(r.etasje).find(q => q.r.id === id);
      husk(id);
      lagrePlan(id, { x: rund(g.x), y: rund(g.y), b: Math.max(0.5, Math.min(40, rund(v.b))), d: Math.max(0.5, Math.min(40, rund(v.d))), malt: !!v.malt });
    },
    onDelete: p ? () => { husk(id); lagrePlan(id, null); toast('Rommet er tatt av tegningen.'); } : null
  });
}
function lagrePlan(id, plan) { const r = clone(S.rom[id]); if (plan) r.plan = plan; else delete r.plan; return write('rom', id, r); }
function husk(id) { st.angre.push({ rom: id, plan: S.rom[id].plan ? clone(S.rom[id].plan) : null }); if (st.angre.length > 30) st.angre.shift(); }
function angre() {
  const a = st.angre.pop(); if (!a) return;
  if (a.rom && S.rom[a.rom]) lagrePlan(a.rom, a.plan);
  if (a.punkt && S.punkter[a.punkt]) { const p = clone(S.punkter[a.punkt]); if (a.pos) p.pos = a.pos; else delete p.pos; write('punkter', a.punkt, p); }
  SV.render();
}

/* ---------- bilde å tegne etter ---------- */
function bildeboks() {
  if (!st.rediger) return null;
  const k = nokkel(st.etasje), b = S.plan[k];
  if (!SV.assets) return null;
  const inp = h('input', { type: 'file', id: 'plan_fil', accept: 'image/png,image/jpeg,image/webp', hidden: true, onchange: async e => {
    const f = e.target.files[0]; if (!f) return;
    toast('Laster opp bildet …');
    const r = await SV.lastOpp(f); if (!r) return;
    await write('plan', k, { bilde: r.id, x: 0, y: 0, b: b && b.b ? b.b : 10, styrke: 0.5 }); SV.render();
  } });
  const juster = f => { const d = clone(S.plan[k]); f(d); write('plan', k, d); };
  return h('div', { class: 'sheet blk forst' }, h('h3', { text: 'Bilde å tegne etter' }), inp,
    b && b.bilde ? [
      h('p', { class: 'small', text: 'Sett bredden så kjente mål på bildet stemmer med rutene.' }),
      h('label', { class: 'vfelt' }, h('span', { class: 'vlab', text: 'Hele bildet er så bredt (m)' }), h('input', { type: 'text', inputmode: 'decimal', id: 'plan_bb', value: nb(b.b), onchange: e => { const v = Number(e.target.value.replace(',', '.')); if (v > 0 && v < 200) juster(d => { d.b = v; }); e.target.blur(); } })),
      h('div', { class: 'acts' }, btn('Bytt bilde', () => inp.click(), 'mini'), SV.slettKnapp(() => { SV.slettFil(b.bilde); SV.remove('plan', k); SV.render(); }, 'Fjern bildet', 'mini'))
    ] : [h('p', { class: 'small', text: 'Har du plantegningen fra salgsoppgaven eller byggesaken? Last opp et bilde av den og dra rommene oppå.' }), h('div', { class: 'acts' }, btn('Last opp bilde', () => inp.click(), 'mini'))]);
}

/* ---------- tegning ---------- */
function tegn() {
  if (!svgEl) return;
  const os = oppsett(st.etasje).map(q => (drag && drag.id === q.r.id && drag.plan ? { ...q, ...drag.plan, ghost: false } : q));
  const bi = S.plan[nokkel(st.etasje)];
  if (!boks) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const q of os) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x + q.b); y1 = Math.max(y1, q.y + q.d); }
    if (bi && bi.bilde) { x0 = Math.min(x0, bi.x); y0 = Math.min(y0, bi.y); x1 = Math.max(x1, bi.x + bi.b); y1 = Math.max(y1, bi.y + bi.b * 0.7); }
    const pad = st.rediger ? 2 : 1;
    x0 = Math.floor(x0 - pad); y0 = Math.floor(y0 - pad); x1 = Math.ceil(x1 + pad); y1 = Math.ceil(y1 + pad);
    if (y1 - y0 < 7) y1 = y0 + 7;
    /* på bred skjerm er høyden begrenset, så arket gjøres bredt nok til å fylle flaten */
    const bmin = Math.max(11, innerWidth > 900 ? Math.ceil((y1 - y0) * 1.25) : 0);
    if (x1 - x0 < bmin) { const e = bmin - (x1 - x0); x0 -= Math.floor(e / 2); x1 += Math.ceil(e / 2); }
    boks = { x0, y0, x1, y1 };
    svgEl.setAttribute('viewBox', [x0 * M, y0 * M, (x1 - x0) * M, (y1 - y0) * M].join(' '));
  }
  const { x0, y0, x1, y1 } = boks, g = [];
  if (bi && bi.bilde) g.push(s('image', { href: '/_blob/' + encodeURIComponent(bi.bilde), x: bi.x * M, y: bi.y * M, width: bi.b * M, opacity: bi.styrke || 0.5 }));
  let d = ''; for (let x = x0; x <= x1; x++) d += `M${x * M} ${y0 * M}V${y1 * M}`; for (let y = y0; y <= y1; y++) d += `M${x0 * M} ${y * M}H${x1 * M}`;
  g.push(s('path', { d, class: 'p-rute' }));
  const inn = SV.sol.innst(), sol = SV.sol.pos(Date.now(), inn.lat, inn.lon), solOppe = SV.sol.synlig(sol, inn);
  for (const q of os) g.push(romTegn(q, os, st.lag.sol && solOppe && inn.forside != null ? sol : null, inn));
  if (st.lag.sol) g.push(solPil(sol, solOppe, inn));
  svgEl.replaceChildren(...g);
}
function romTegn(q, os, sol, inn) {
  const { r } = q, X = q.x * M, Y = q.y * M, B = q.b * M, D = q.d * M;
  const k = [];
  let kl = 'p-rom' + (q.ghost ? ' ghost' : '') + (r.del === 'Utleiedel' ? ' utleie' : '') + (st.valgt === r.id ? ' valgt' : '');
  const mal = st.lag.nett && SV.nett ? SV.nett.sisteFor(r.id) : null;
  if (mal) kl += ' sig-' + SV.nett.signal(mal.dbm).niva;
  k.push(s('rect', { x: X, y: Y, width: B, height: D, class: kl }));
  if (sol && !q.ghost) {
    /* yttervegger som vender mot sola akkurat nå. Arkets nederste kant er forsiden. */
    const inni = (x, y) => os.some(o => !o.ghost && o !== q && x > o.x && x < o.x + o.b && y > o.y && y < o.y + o.d);
    const v = [[inn.forside, q.x + q.b / 2, q.y + q.d + 0.35, X, Y + D, X + B, Y + D], [inn.forside + 90, q.x - 0.35, q.y + q.d / 2, X, Y, X, Y + D],
      [inn.forside + 180, q.x + q.b / 2, q.y - 0.35, X, Y, X + B, Y], [inn.forside + 270, q.x + q.b + 0.35, q.y + q.d / 2, X + B, Y, X + B, Y + D]];
    for (const [az, px, py, a, b, c, e] of v) if (!inni(px, py) && SV.sol.vinkel(sol.az, SV.sol.norm(az)) < 88) k.push(s('line', { x1: a, y1: b, x2: c, y2: e, class: 'p-solvegg' }));
  }
  /* 0,6 em per tegn er romslig nok for denne skrifta. Lange navn krympes til 12 før de kuttes. */
  const navn = r.navn || 'Rom', str = Math.max(12, Math.min(16, (B - 16) / (navn.length * 0.6)));
  k.push(s('text', { x: X + 9, y: Y + 21, class: 'p-navn', style: `font-size:${str.toFixed(1)}px` }, kort(navn, Math.max(3, Math.floor((B - 16) / (str * 0.6))))));
  if (D > 60) k.push(s('text', { x: X + 9, y: Y + 38, class: 'p-areal' }, q.ghost ? 'ikke plassert' : (mal ? `${mal.dbm} dBm · ${nb(mal.ping)} ms` : `${nb(rund(q.b * q.d))} m²`)));
  if (st.lag.el) {
    const ps = elPunkter(r.id);
    ps.forEach((p, i) => {
      const dp = drag && drag.punkt === p.id && drag.pos ? drag.pos : punktPos(p, i, ps.length);
      const ku = S.kurser[p.kursId], nr = ku ? (String(ku.nr || '').trim() || '•') : '?';
      const av = st.kurs && p.kursId !== st.kurs;
      k.push(s('g', { class: 'p-punkt' + (ku ? '' : ' ukjent') + (av ? ' av' : '') + (st.kurs && !av ? ' paa' : ''), 'data-punkt': p.id, 'data-rom': r.id },
        s('title', null, `${p.navn}: ${ku ? SV.kursTittel(ku) : 'ukjent kurs'}`),
        s('circle', { cx: X + dp.x * B, cy: Y + dp.y * D, r: 11 }), s('text', { x: X + dp.x * B, y: Y + dp.y * D + 4.5, 'text-anchor': 'middle' }, nr)));
    });
  }
  if (st.lag.nett) {
    const ns = liste('nett').filter(n => n.romId === r.id);
    ns.forEach((n, i) => {
      const x = X + B - 18, y = Y + D - 18 - i * 25;
      k.push(s('g', { class: 'p-nett' }, s('title', null, n.navn), s('rect', { x: x - 11, y: y - 9, width: 22, height: 18, rx: 4 }),
        n.type === 'Ruter' || n.type === 'Wifi-node' ? s('path', { d: `M${x - 6} ${y - 1}a8.5 8.5 0 0 1 12 0M${x - 3} ${y + 2.4}a4.2 4.2 0 0 1 6 0` }) : s('path', { d: `M${x - 5} ${y}h10` })));
    });
  }
  if (st.rediger && !q.ghost) k.push(s('path', { d: `M${X + B - 22} ${Y + D}L${X + B} ${Y + D - 22}V${Y + D}Z`, class: 'p-hjorne', 'data-hjorne': '1' }), s('rect', { x: X + B - 30, y: Y + D - 30, width: 40, height: 40, fill: 'transparent', class: 'p-hjornefelt', 'data-hjorne': '1' }));
  const a = { 'data-rom': r.id, class: 'p-gruppe', tabindex: '0', role: 'button', 'aria-label': `${r.navn}${q.ghost ? ', ikke plassert' : `, ${nb(rund(q.b * q.d))} kvadratmeter`}` };
  const el = s('g', a, k);
  el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); velg(r.id); } });
  return el;
}
function solPil(sol, oppe, inn) {
  const { x0, y0, x1 } = boks, X = (x1 - 0.2) * M, Y = (y0 + 0.75) * M;
  const t = inn.forside == null ? 'Sett husets retning under Sol først' : !oppe ? 'Sola er ikke oppe nå' : `Sola står i ${SV.sol.himmelnavn(sol.az)}, ${Math.round(sol.alt)}° opp`;
  return s('text', { x: X, y: Y, 'text-anchor': 'end', class: 'p-soltekst' }, t);
}
function velg(id) { st.valgt = st.valgt === id ? null : id; SV.render(); const g = svgEl.querySelector(`[data-rom="${CSS.escape(id)}"].p-gruppe`); if (g) g.focus({ preventScroll: true }); }

/* ---------- dra og slipp ---------- */
function tilArk(e) { const m = svgEl.getScreenCTM().inverse(), p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m); return { x: p.x / M, y: p.y / M }; }
function ned(e) {
  if (e.button) return;
  const pg = e.target.closest('[data-punkt]'), rg = e.target.closest('.p-gruppe');
  if (!rg) return;
  const id = rg.dataset.rom, a = tilArk(e), q = oppsett(st.etasje).find(o => o.r.id === id);
  drag = { id, start: a, fra: q, hjorne: !!e.target.closest('[data-hjorne]'), flyttet: false, punkt: st.rediger && pg ? pg.dataset.punkt : null, px: e.clientX, py: e.clientY };
  if (st.rediger) { ui.laas = true; try { svgEl.setPointerCapture(e.pointerId); } catch (x) { /* eldre nettlesere */ } e.preventDefault(); }
}
function flytt(e) {
  if (!drag || !st.rediger) return;
  if (!drag.flyttet && Math.hypot(e.clientX - drag.px, e.clientY - drag.py) < 5) return;
  drag.flyttet = true;
  const a = tilArk(e), f = drag.fra, dx = a.x - drag.start.x, dy = a.y - drag.start.y;
  if (drag.punkt) { const kl = v => Math.max(0.06, Math.min(0.94, v)); drag.pos = { x: kl((a.x - f.x) / f.b), y: kl((a.y - f.y) / f.d) }; }
  else {
    const p = drag.hjorne ? { x: f.x, y: f.y, b: Math.max(0.8, f.b + dx), d: Math.max(0.8, f.d + dy) } : { x: f.x + dx, y: f.y + dy, b: f.b, d: f.d };
    drag.plan = fest(p, drag.id, drag.hjorne);
  }
  tegn();
}
/* Fester kanter til naborom når de er nærmere enn 25 cm. */
function fest(p, id, hjorne) {
  const xs = [], ys = [];
  for (const o of oppsett(st.etasje)) if (!o.ghost && o.r.id !== id) { xs.push(o.x, o.x + o.b); ys.push(o.y, o.y + o.d); }
  const naer = (v, l) => { let b = null; for (const x of l) if (Math.abs(x - v) < 0.25 && (b == null || Math.abs(x - v) < Math.abs(b - v))) b = x; return b; };
  if (hjorne) {
    const hx = naer(p.x + p.b, xs), hy = naer(p.y + p.d, ys);
    return { x: p.x, y: p.y, b: rund((hx == null ? p.x + p.b : hx) - p.x), d: rund((hy == null ? p.y + p.d : hy) - p.y) };
  }
  const v = naer(p.x, xs), hh = naer(p.x + p.b, xs), t = naer(p.y, ys), u = naer(p.y + p.d, ys);
  return { x: rund(v != null ? v : hh != null ? hh - p.b : p.x), y: rund(t != null ? t : u != null ? u - p.d : p.y), b: p.b, d: p.d };
}
function opp(e) {
  if (!drag) return;
  const x = drag; drag = null; ui.laas = false;
  if (e.type === 'pointercancel') { boks = null; SV.render(); return; }
  if (!x.flyttet) { velg(x.id); return; }
  if (x.punkt && x.pos) {
    const p = clone(S.punkter[x.punkt]); st.angre.push({ punkt: x.punkt, pos: p.pos || null });
    p.pos = { x: Math.round(x.pos.x * 1000) / 1000, y: Math.round(x.pos.y * 1000) / 1000 }; write('punkter', x.punkt, p);
  } else if (x.plan) {
    husk(x.id); const gml = S.rom[x.id].plan;
    const sammeMal = gml && gml.b === x.plan.b && gml.d === x.plan.d;
    st.valgt = x.id; lagrePlan(x.id, { ...x.plan, malt: !!(gml && gml.malt && sammeMal) });
  }
  SV.render();
}

SV.views.plan = vPlan;
SV.apnePlan = etasje => SV.go('plan', () => { st.etasje = etasje; st.valgt = null; });
SV.eksport.push(D => {
  const rom = Object.entries(D.rom || {}).map(([id, r]) => ({ id, ...r })).filter(harPlan);
  if (!rom.length) return ['## Plantegning', 'Ingen rom er lagt på tegningen ennå. Ikke anta hvor rommene ligger i forhold til hverandre.'];
  const L = ['## Plantegning', 'Mål i meter. x går mot høyre og y nedover på arket, og nederste kant er husets forside.'];
  for (const r of rom.sort((a, b) => String(a.etasje).localeCompare(String(b.etasje), 'nb'))) L.push(`- ${r.navn} (${r.etasje}): ${nb(r.plan.b)} × ${nb(r.plan.d)} m, hjørne x ${nb(r.plan.x)}, y ${nb(r.plan.y)}, ${r.plan.malt ? 'målt' : 'omtrentlig'}.`);
  return L;
});
})();
