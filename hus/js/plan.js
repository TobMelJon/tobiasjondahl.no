/* Plantegning: rommene fra journalen lagt ut på et rutenett, ett ark per etasje.
   Et plassert rom har feltet plan i rom/<id>: { x, y, b, d, malt } i meter fra øverste venstre hjørne. malt = true når
   målene er tatt på stedet, ellers er de omtrentlige. Nederst på arket er husets forside.
   hoyde er takhøyde, og hjorner gjør rommet til noe annet enn et rektangel. Et punkt og en nettenhet kan ha
   pos: { x, y, z } der x og y er andel (0–1) av rommet og z er meter over gulvet. Se DATAMODELL.md. Bilde til å tegne etter ligger i plan/<etasje-nøkkel>. */
(() => {
'use strict';
const SV = window.SV;
const { S, ui, h, s, btn, rw, openForm, write, remove, liste, clone, nyId, nb, nb2, toast, stor } = SV;

const M = 40;            /* tegneenheter per meter */
const GHOST = 3;         /* side på rom som ikke er plassert, i meter */
const st = ui.plan = { etasje: '', valgt: null, rediger: false, lag: { el: true, nett: false, sol: false }, kurs: '', angre: [] };
let drag = null, svgEl = null, boks = null;

const nokkel = e => ({ 'Kjeller / sokkel': 'sokkel', '1. etasje': 'etasje-1', '2. etasje': 'etasje-2', Loft: 'loft', Ute: 'ute' }[e] || 'annet');
const harPlan = r => r.plan && ['x', 'y', 'b', 'd'].every(k => typeof r.plan[k] === 'number');
const rund = v => Math.round(v * 10) / 10, cm = v => Math.round(v * 100) / 100;
const kort = (t, n) => (t.length > n ? t.slice(0, n - 1) + '…' : t);

/* ---------- form ---------- */
const hjorner = q => (Array.isArray(q.hjorner) && q.hjorner.length > 2 ? q.hjorner : [[q.x, q.y], [q.x + q.b, q.y], [q.x + q.b, q.y + q.d], [q.x, q.y + q.d]]);
const areal = q => { const p = hjorner(q); return Math.abs(p.reduce((a, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return a + x * v - u * y; }, 0)) / 2; };
function inni(q, x, y) { const p = hjorner(q); let ut = false; p.forEach(([a, b], i) => { const [c, d] = p[(i + 1) % p.length]; if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) ut = !ut; }); return ut; }
/* Veggene i et rom med retningen de vender ut: (0, 1) er mot forsiden. */
function vegger(q) {
  const p = hjorner(q);
  return p.map(([x1, y1], i) => {
    const [x2, y2] = p[(i + 1) % p.length], l = Math.hypot(x2 - x1, y2 - y1) || 1;
    let nx = (y2 - y1) / l, ny = -(x2 - x1) / l;
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    if (inni(q, mx + nx * 0.02, my + ny * 0.02)) { nx = -nx; ny = -ny; }
    /* fra venstre mot høyre, eller ovenfra og ned */
    const snu = Math.abs(x2 - x1) > 1e-6 ? x2 < x1 : y2 < y1;
    return { x1: snu ? x2 : x1, y1: snu ? y2 : y1, x2: snu ? x1 : x2, y2: snu ? y1 : y2, l, mx, my, nx, ny };
  });
}
const sideNavn = v => (Math.abs(v.ny) >= Math.abs(v.nx) ? (v.ny > 0 ? 'veggen mot forsiden' : 'veggen mot baksiden') : v.nx < 0 ? 'venstre vegg' : 'høyre vegg');
/* Samme rom på nytt sted eller med ny størrelse. Hjørnene følger med, og takhøyden beholdes. */
function medMal(gml, ny) {
  const ut = { ...gml, ...ny };
  if (gml && Array.isArray(gml.hjorner)) ut.hjorner = gml.hjorner.map(([x, y]) => [cm(ny.x + (x - gml.x) / gml.b * ny.b), cm(ny.y + (y - gml.y) / gml.d * ny.d)]);
  return ut;
}
const paaVegg = (a, v) => [[a.x1, a.y1], [a.x2, a.y2]].every(([x, y]) => Math.abs((x - v.x1) * (v.y2 - v.y1) - (y - v.y1) * (v.x2 - v.x1)) / v.l < 0.06 && ((x - v.x1) * (v.x2 - v.x1) + (y - v.y1) * (v.y2 - v.y1)) / v.l > -0.06 && ((x - v.x1) * (v.x2 - v.x1) + (y - v.y1) * (v.y2 - v.y1)) / v.l < v.l + 0.06);
const apningerI = etasje => liste('apninger').filter(a => a.etasje === etasje && ['x1', 'y1', 'x2', 'y2'].every(k => typeof a[k] === 'number'));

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
const harPos = p => !!p.pos && typeof p.pos.x === 'number' && typeof p.pos.y === 'number';
function punktPos(p, i, n) {
  if (harPos(p)) return p.pos;
  /* fordelt langs veggene til noen flytter dem */
  const t = ((i + 0.5) / n) * 4, k = Math.floor(t), f = 0.16 + 0.68 * (t - k);
  return [{ x: f, y: 0.8 }, { x: 0.86, y: Math.max(0.4, 1 - f) }, { x: 1 - f, y: 0.6 }, { x: 0.14, y: Math.max(0.4, f) }][k];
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
  const m2 = os.filter(q => !q.ghost).reduce((a, q) => a + areal(q), 0);
  const iEt = x => S.rom[x.romId] && S.rom[x.romId].etasje === st.etasje && !harPos(x);
  const losse = (st.lag.el ? liste('punkter').filter(p => SV.erEl(p.type) && iEt(p)).length : 0) + (st.lag.nett ? liste('nett').filter(iEt).length : 0);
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
        st.rediger ? null : h('a', { class: 'btn', href: '#3d' }, 'Se i 3D'),
        st.rediger && st.angre.length ? btn('Angre', angre) : null,
        st.rediger ? rw(btn('Høyder og tak', redigerBygg)) : null,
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
            m2 ? `${nb(rund(m2))} m² tegnet` : 'Ingen rom er lagt på plass ennå',
            losse ? `${losse} ${losse === 1 ? 'punkt' : 'punkter'} med stiplet kant: plassering ikke satt` : '',
            ghosts ? `${ghosts} rom med stiplet kant er ikke plassert` : '',
            'én rute er 1 m'].filter(Boolean).join(' · '))),
        h('div', { class: 'plan-side' }, st.valgt ? panel(st.valgt) : hint(ghosts), apningsboks(), bildeboks())))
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
      h('p', { class: 'meta', text: p ? `${nb2(p.b)} × ${nb2(p.d)} m, ${nb(rund(areal(p)))} m²` + (p.hoyde ? `, ${nb2(p.hoyde)} m under taket` : '') + (p.malt ? ' · målt opp' : ' · omtrentlige mål') : 'Ikke plassert på tegningen' }),
      r.notat ? h('p', { class: 'note', text: r.notat }) : null,
      rw(h('div', { class: 'acts' }, btn('Sett mål', () => redigerMal(id), 'mini'), btn('Nytt punkt', () => SV.redigerPunkt(null, { romId: id }), 'mini'), btn('Rediger rom', () => SV.redigerRom(id), 'mini ghost')))),
    saker.length ? h('div', { class: 'blk' }, h('h3', { text: 'Åpne saker' }), saker.map(q => h('a', { href: '#saker', class: 'plan-lenke', onclick: e => { e.preventDefault(); SV.go('saker', () => { ui.sakId = q.id; }); } }, q.tittel))) : null,
    h('div', { class: 'blk' }, h('h3', { text: 'Punkter' }),
      ps.length ? h('ul', { class: 'plan-liste' }, ps.map(q => { const k = S.kurser[q.kursId]; return h('li', null, h('span', { text: q.navn }), h('span', { class: 'dim', text: (SV.erEl(q.type) ? (k ? SV.kursKort(k) : 'ukjent kurs') : q.type) + (harPos(q) ? '' : ', plassering ikke satt') })); })) : h('p', { class: 'small dim', text: 'Ingen punkter lagt inn.' })),
    nett.length || mal ? h('div', { class: 'blk' }, h('h3', { text: 'Nett' }), nett.map(q => h('p', { class: 'small', text: q.navn })), mal ? h('p', { class: 'small', text: `Sist målt ${mal.dbm} dBm, ${nb(mal.ping)} ms til ruteren` }) : null) : null);
}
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
      spor ? { key: 'side', label: 'På hvilken side?', type: 'select', half: true, options: [['h', 'Til høyre for'], ['v', 'Til venstre for'], ['u', 'Nedenfor, mot forsiden'], ['o', 'Ovenfor, mot baksiden']] } : null,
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
      if (q) { x = v.side === 'h' ? q.x + q.b : v.side === 'v' ? q.x - v.b : q.x; y = v.side === 'u' ? q.y + q.d : v.side === 'o' ? q.y - v.d : q.y; }
      const ny = medMal(p ? clone(p) : null, { x: cm(x), y: cm(y), b: cm(v.b), d: cm(v.d) });
      ny.malt = !!v.malt; if (v.hoyde == null) delete ny.hoyde; else ny.hoyde = cm(v.hoyde);
      husk([['rom', id, 'plan']]); st.valgt = id; lagrePlan(id, ny);
    },
    slettTekst: 'Ta av tegningen',
    onDelete: p ? () => { husk([['rom', id, 'plan']]); toast('Rommet er tatt av tegningen.', lagrePlan(id, null)); } : null
  });
}
function lagrePlan(id, plan) { const r = clone(S.rom[id]); if (plan) r.plan = plan; else delete r.plan; return write('rom', id, r); }
/* Angre i tegningen: husker feltene slik de var. felter = [[samling, id, …felt]] */
function husk(felter) {
  st.angre.push(felter.filter(([c, id]) => S[c][id]).map(([c, id, ...f]) => [c, id, Object.fromEntries(f.map(k => [k, S[c][id][k] === undefined ? undefined : clone(S[c][id][k])]))]));
  if (st.angre.length > 30) st.angre.shift();
}
function angre() {
  for (const [c, id, f] of st.angre.pop() || []) if (S[c][id]) write(c, id, { ...clone(S[c][id]), ...f });
  boks = null; SV.render();
}

/* ---------- dører og vinduer ---------- */
/* Rommene en dør eller et vindu hører til, så like linjer i lista kan skilles fra hverandre */
const iRom = a => { const n = oppsett(st.etasje).filter(q => !q.ghost && vegger(q).some(v => paaVegg(a, v))).map(q => q.r.navn); return n.length ? ', ' + n.join(' og ') : ''; };
function apningsboks() {
  if (!st.rediger) return null;
  const a = apningerI(st.etasje);
  return h('div', { class: 'sheet blk forst' }, h('h3', { text: 'Dører og vinduer' }),
    a.length ? h('ul', { class: 'plan-liste' }, a.map(x => h('li', null, h('button', { type: 'button', class: 'plan-lenke knapplenke', onclick: () => redigerApning(x.id) }, stor(x.type || 'åpning') + (x.notat ? ': ' + x.notat : iRom(x))), h('span', { class: 'dim', text: nb2(cm(Math.hypot(x.x2 - x.x1, x.y2 - x.y1))) + ' m' })))) : h('p', { class: 'small dim', text: 'Ingen lagt inn i denne etasjen.' }),
    rw(h('div', { class: 'acts' }, btn('Ny dør eller vindu', () => redigerApning(), 'mini'))));
}
function redigerApning(id) {
  const old = id ? S.apninger[id] : {};
  const rom = oppsett(st.etasje).filter(q => !q.ghost).sort((a, b) => (b.r.id === st.valgt) - (a.r.id === st.valgt));
  if (!rom.length) { toast('Legg inn mål på et rom i etasjen først.'); return; }
  const alle = rom.flatMap(q => vegger(q).map((v, i) => ({ ...v, id: q.r.id + '#' + i, navn: `${q.r.navn}: ${sideNavn(v)} (${nb2(cm(v.l))} m)` })));
  const paa = id ? alle.find(v => paaVegg(old, v)) : null;
  /* av de to endene er den til venstre eller øverst nærmest hjørnet */
  const fra = paa ? cm(Math.min(...[[old.x1, old.y1], [old.x2, old.y2]].map(([x, y]) => Math.hypot(x - paa.x1, y - paa.y1)))) : null;
  const standard = { dør: [0.9, 0, 2.05], vindu: [1.2, 0.9, 2.1], åpning: [1.2, 0, 2.1] };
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
      if (w) { const ux = (w.x2 - w.x1) / w.l, uy = (w.y2 - w.y1) / w.l; Object.assign(d, { x1: cm(w.x1 + ux * v.fra), y1: cm(w.y1 + uy * v.fra), x2: cm(w.x1 + ux * (v.fra + br)), y2: cm(w.y1 + uy * (v.fra + br)) }); }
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
  if (!st.rediger) return null;
  const k = nokkel(st.etasje), b = S.plan[k];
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
      h('div', { class: 'acts' }, btn('Bytt bilde', () => inp.click(), 'mini'), SV.slettKnapp(() => { toast('Bildet er fjernet.', SV.remove('plan', k)); SV.render(); }, 'Fjern bildet', 'mini'))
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
  const bu = bi && bi.bilde ? SV.filUrl(bi.bilde) : null;
  if (bu) g.push(s('image', { href: bu, x: bi.x * M, y: bi.y * M, width: bi.b * M, opacity: bi.styrke || 0.5 }));
  let d = ''; for (let x = x0; x <= x1; x++) d += `M${x * M} ${y0 * M}V${y1 * M}`; for (let y = y0; y <= y1; y++) d += `M${x0 * M} ${y * M}H${x1 * M}`;
  g.push(s('path', { d, class: 'p-rute' }));
  const inn = SV.sol.innst(), sol = SV.sol.pos(Date.now(), inn.lat, inn.lon), solOppe = SV.sol.synlig(sol, inn);
  for (const q of os) g.push(romTegn(q, os, st.lag.sol && solOppe && inn.forside != null ? sol : null, inn));
  for (const a of apningerI(st.etasje)) {
    const k = { x1: a.x1 * M, y1: a.y1 * M, x2: a.x2 * M, y2: a.y2 * M };
    const el = s('g', { class: 'p-apning ' + (a.type === 'dør' ? 'dor' : a.type === 'vindu' ? 'vindu' : 'hull') }, s('title', null, stor(a.type || 'åpning') + (a.notat ? ': ' + a.notat : '')), s('line', { ...k, class: 'p-hull' }), a.type === 'dør' || a.type === 'vindu' ? s('line', { ...k, class: 'p-blad' }) : null, st.rediger ? s('line', { ...k, class: 'p-treff' }) : null);
    if (st.rediger) el.addEventListener('click', () => redigerApning(a.id));
    g.push(el);
  }
  /* punktene ligger over dørene, så de alltid kan leses og dras */
  for (const q of os) g.push(...tingTegn(q));
  if (st.lag.sol) g.push(solPil(sol, solOppe, inn));
  svgEl.replaceChildren(...g);
}
function romTegn(q, os, sol, inn) {
  const { r } = q, X = q.x * M, Y = q.y * M, B = q.b * M, D = q.d * M;
  const k = [];
  let kl = 'p-rom' + (q.ghost ? ' ghost' : '') + (r.del === 'Utleiedel' ? ' utleie' : '') + (st.valgt === r.id ? ' valgt' : '');
  const mal = st.lag.nett && SV.nett ? SV.nett.sisteFor(r.id) : null;
  if (mal) kl += ' sig-' + SV.nett.signal(mal.dbm).niva;
  k.push(s('path', { d: 'M' + hjorner(q).map(([x, y]) => `${x * M} ${y * M}`).join('L') + 'Z', class: kl }));
  if (sol && !q.ghost) {
    /* yttervegger som vender mot sola akkurat nå. Arkets nederste kant er forsiden. */
    const andre = (x, y) => os.some(o => !o.ghost && o !== q && inni(o, x, y));
    for (const v of vegger(q)) {
      const az = inn.forside + Math.atan2(-v.nx, v.ny) * 180 / Math.PI;
      if (!andre(v.mx + v.nx * 0.35, v.my + v.ny * 0.35) && SV.sol.vinkel(sol.az, SV.sol.norm(az)) < 88) k.push(s('line', { x1: v.x1 * M, y1: v.y1 * M, x2: v.x2 * M, y2: v.y2 * M, class: 'p-solvegg' }));
    }
  }
  /* 0,6 em per tegn er romslig nok for denne skrifta. Lange navn krympes til 12 før de kuttes. */
  const navn = r.navn || 'Rom', str = Math.max(12, Math.min(16, (B - 16) / (navn.length * 0.6)));
  k.push(s('text', { x: X + 9, y: Y + 21, class: 'p-navn', style: `font-size:${str.toFixed(1)}px` }, kort(navn, Math.max(3, Math.floor((B - 16) / (str * 0.6))))));
  if (D > 60) k.push(s('text', { x: X + 9, y: Y + 38, class: 'p-areal' }, q.ghost ? 'ikke plassert' : (mal ? `${mal.dbm} dBm · ${nb(mal.ping)} ms` : `${nb(rund(areal(q)))} m²`)));
  if (st.rediger && !q.ghost) k.push(s('path', { d: `M${X + B - 22} ${Y + D}L${X + B} ${Y + D - 22}V${Y + D}Z`, class: 'p-hjorne', 'data-hjorne': '1' }), s('rect', { x: X + B - 30, y: Y + D - 30, width: 40, height: 40, fill: 'transparent', class: 'p-hjornefelt', 'data-hjorne': '1' }));
  const a = { 'data-rom': r.id, class: 'p-gruppe', tabindex: '0', role: 'button', 'aria-label': `${r.navn}${q.ghost ? ', ikke plassert' : `, ${nb(rund(areal(q)))} kvadratmeter`}` };
  const el = s('g', a, k);
  el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); velg(r.id); } });
  return el;
}
/* Punktene og nettutstyret i et rom. Stiplet kant: plasseringen er ikke satt, så de står bare et sted i rommet. */
function tingTegn(q) {
  const { r } = q, X = q.x * M, Y = q.y * M, B = q.b * M, D = q.d * M, k = [];
  const dras = (c, id) => (drag && drag.ting && drag.ting.samling === c && drag.ting.id === id && drag.pos ? drag.pos : null);
  if (st.lag.el) {
    const ps = elPunkter(r.id);
    ps.forEach((p, i) => {
      const dp = dras('punkter', p.id) || punktPos(p, i, ps.length);
      const ku = S.kurser[p.kursId], nr = ku ? (String(ku.nr || '').trim() || '•') : '?';
      const av = st.kurs && p.kursId !== st.kurs;
      k.push(s('g', { class: 'p-punkt' + (ku ? '' : ' ukjent') + (av ? ' av' : '') + (st.kurs && !av ? ' paa' : '') + (harPos(p) ? '' : ' los'), 'data-ting': 'punkter', 'data-id': p.id, 'data-rom': r.id },
        s('title', null, `${p.navn}: ${ku ? SV.kursTittel(ku) : 'ukjent kurs'}${harPos(p) ? '' : ' (plassering ikke satt)'}`),
        s('circle', { cx: X + dp.x * B, cy: Y + dp.y * D, r: 11 }), s('text', { x: X + dp.x * B, y: Y + dp.y * D + 4.5, 'text-anchor': 'middle' }, nr)));
    });
  }
  if (st.lag.nett) {
    let los = 0;
    for (const n of liste('nett').filter(x => x.romId === r.id)) {
      const dp = dras('nett', n.id) || (harPos(n) ? n.pos : null);
      const x = dp ? X + dp.x * B : X + B - 18, y = dp ? Y + dp.y * D : Y + D - 18 - los++ * 25;
      k.push(s('g', { class: 'p-nett' + (dp ? '' : ' los'), 'data-ting': 'nett', 'data-id': n.id, 'data-rom': r.id }, s('title', null, n.navn + (dp ? '' : ' (plassering ikke satt)')), s('rect', { x: x - 11, y: y - 9, width: 22, height: 18, rx: 4 }),
        n.type === 'Ruter' || n.type === 'Wifi-node' ? s('path', { d: `M${x - 6} ${y - 1}a8.5 8.5 0 0 1 12 0M${x - 3} ${y + 2.4}a4.2 4.2 0 0 1 6 0` }) : s('path', { d: `M${x - 5} ${y}h10` })));
    }
  }
  return k;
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
  const pg = e.target.closest('[data-ting]'), rg = pg || e.target.closest('.p-gruppe');
  if (!rg) return;
  const id = rg.dataset.rom, a = tilArk(e), q = oppsett(st.etasje).find(o => o.r.id === id);
  drag = { id, start: a, fra: q, hjorne: !!e.target.closest('[data-hjorne]'), flyttet: false, ting: st.rediger && pg ? { samling: pg.dataset.ting, id: pg.dataset.id } : null, px: e.clientX, py: e.clientY };
  if (st.rediger) { ui.laas = true; try { svgEl.setPointerCapture(e.pointerId); } catch (x) { /* eldre nettlesere */ } e.preventDefault(); }
}
function flytt(e) {
  if (!drag || !st.rediger) return;
  if (!drag.flyttet && Math.hypot(e.clientX - drag.px, e.clientY - drag.py) < 5) return;
  drag.flyttet = true;
  const a = tilArk(e), f = drag.fra, dx = a.x - drag.start.x, dy = a.y - drag.start.y;
  if (drag.ting) { const kl = v => Math.max(0.06, Math.min(0.94, v)); drag.pos = { x: kl((a.x - f.x) / f.b), y: kl((a.y - f.y) / f.d) }; }
  else {
    const p = drag.hjorne ? { x: f.x, y: f.y, b: Math.max(0.8, f.b + dx), d: Math.max(0.8, f.d + dy) } : { x: f.x + dx, y: f.y + dy, b: f.b, d: f.d };
    drag.plan = medMal(f.ghost ? null : S.rom[drag.id].plan, fest(p, drag.id, drag.hjorne));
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
    return { x: p.x, y: p.y, b: hx == null ? rund(p.b) : cm(hx - p.x), d: hy == null ? rund(p.d) : cm(hy - p.y) };
  }
  const v = naer(p.x, xs), hh = naer(p.x + p.b, xs), t = naer(p.y, ys), u = naer(p.y + p.d, ys);
  return { x: v != null ? cm(v) : hh != null ? cm(hh - p.b) : rund(p.x), y: t != null ? cm(t) : u != null ? cm(u - p.d) : rund(p.y), b: p.b, d: p.d };
}
function opp(e) {
  if (!drag) return;
  const x = drag; drag = null; ui.laas = false;
  if (e.type === 'pointercancel') { boks = null; SV.render(); return; }
  if (!x.flyttet) { velg(x.id); return; }
  if (x.ting && x.pos) {
    const { samling, id } = x.ting, p = S[samling][id] && clone(S[samling][id]);
    if (p) { husk([[samling, id, 'pos']]); p.pos = { ...(p.pos || {}), x: Math.round(x.pos.x * 1000) / 1000, y: Math.round(x.pos.y * 1000) / 1000 }; write(samling, id, p); }
  } else if (x.plan && S.rom[x.id]) {
    const gml = harPlan(S.rom[x.id]) ? S.rom[x.id].plan : null, dx = gml ? x.plan.x - gml.x : 0, dy = gml ? x.plan.y - gml.y : 0;
    const sammeMal = gml && gml.b === x.plan.b && gml.d === x.plan.d;
    /* dører og vinduer som bare hører til dette rommet, blir med når det flyttes */
    const andre = oppsett(st.etasje).filter(q => !q.ghost && q.r.id !== x.id).flatMap(vegger);
    const med = sammeMal ? apningerI(st.etasje).filter(a => vegger(gml).some(v => paaVegg(a, v)) && !andre.some(v => paaVegg(a, v))) : [];
    husk([['rom', x.id, 'plan'], ...med.map(a => ['apninger', a.id, 'x1', 'y1', 'x2', 'y2'])]);
    for (const a of med) write('apninger', a.id, { ...clone(S.apninger[a.id]), x1: cm(a.x1 + dx), y1: cm(a.y1 + dy), x2: cm(a.x2 + dx), y2: cm(a.y2 + dy) });
    st.valgt = x.id; lagrePlan(x.id, { ...x.plan, malt: !!(gml && gml.malt && sammeMal) });
  }
  SV.render();
}

SV.views.plan = vPlan;
SV.redigerBygg = redigerBygg;
SV.apneRom = id => SV.go('plan', () => { st.etasje = S.rom[id].etasje; st.valgt = id; });
SV.apnePlan = etasje => SV.go('plan', () => { st.etasje = etasje; st.valgt = null; });
SV.eksport.push(D => {
  const rom = Object.entries(D.rom || {}).map(([id, r]) => ({ id, ...r })).filter(harPlan);
  if (!rom.length) return ['## Plantegning', 'Ingen rom er lagt på tegningen ennå. Ikke anta hvor rommene ligger i forhold til hverandre.'];
  const L = ['## Plantegning', 'Mål i meter. x går mot høyre og y nedover på arket, og nederste kant er husets forside.'];
  for (const r of rom.sort((a, b) => String(a.etasje).localeCompare(String(b.etasje), 'nb'))) L.push(`- ${r.navn} (${r.etasje}): ${nb2(r.plan.b)} × ${nb2(r.plan.d)} m, hjørne x ${nb2(r.plan.x)}, y ${nb2(r.plan.y)}${r.plan.hoyde ? `, takhøyde ${nb2(r.plan.hoyde)} m` : ''}${r.plan.hjorner ? `, hjørner ${r.plan.hjorner.map(p => p.join('/')).join(' ')}` : ''}, ${r.plan.malt ? 'målt' : 'omtrentlig'}.`);
  const ute = Object.values(D.rom || {}).filter(r => !harPlan(r)).map(r => r.navn);
  if (ute.length) L.push('Ikke plassert på tegningen: ' + ute.join(', ') + '.');
  const by = (D.meta || {}).bygg;
  if (by) {
    for (const e of by.etasjer || []) L.push(`- ${e.navn}: ${[e.gulv != null ? `gulv på ${nb2(e.gulv)} m` : '', e.hoyde != null ? `takhøyde ${nb2(e.hoyde)} m` : ''].filter(Boolean).join(', ')}.`);
    if (by.tak && by.tak.form && by.tak.form !== 'ukjent') L.push(`- Tak: ${by.tak.form}${by.tak.vinkel != null ? `, ${nb(by.tak.vinkel)} grader` : ''}.`);
    if (!by.malt) L.push('Høydene og taket er anslått, ikke målt.');
  }
  const ap = Object.values(D.apninger || {});
  if (ap.length) { L.push('Dører og vinduer (x/y til x/y, underkant–overkant over gulvet):'); for (const a of ap) L.push(`- ${stor(a.type || 'åpning')} i ${a.etasje}: ${a.x1}/${a.y1} til ${a.x2}/${a.y2}, ${nb2(a.bunn)}–${nb2(a.topp)} m${a.notat ? '. ' + a.notat : ''}`); }
  return L;
});
})();
