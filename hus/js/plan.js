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
const st = ui.plan = { etasje: '', valgt: null, rediger: false, stokk: false, lag: { el: true, nett: false, sol: false }, kurs: '', angre: [] };
const { harPlan, cm, hjorner, areal, inni, vegger, sideNavn, medMal, paaVegg, innvendig, halvVegg } = SV.geo;
let drag = null, svgEl = null, boks = null;

const nokkel = e => ({ 'Kjeller / sokkel': 'sokkel', '1. etasje': 'etasje-1', '2. etasje': 'etasje-2', Loft: 'loft', Ute: 'ute' }[e] || 'annet');
const rund = v => Math.round(v * 10) / 10;
const kort = (t, n) => (t.length > n ? t.slice(0, n - 1) + '…' : t);

const apningerI = etasje => liste('apninger').filter(a => a.etasje === etasje && ['x1', 'y1', 'x2', 'y2'].every(k => typeof a[k] === 'number'));

function etasjer() {
  const ut = [];
  for (const e of [...SV.ETASJER].reverse()) if (e !== 'Ikke plassert' && (liste('rom').some(r => r.etasje === e) || (e === 'Ute' && SV.ute.finnes()))) ut.push(e);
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
const elPunkter = romId => liste('punkter').filter(p => p.romId === romId && SV.erEl(p.type)).sort(SV.navnSort);

/* ---------- visning ---------- */
function vPlan() {
  const et = etasjer();
  if (!et.length) return [h('div', { class: 'vhead' }, h('div', null, h('h1', { text: 'Plantegning' }))),
    h('div', { class: 'empty' }, h('h2', { text: 'Ingen rom ennå' }), h('p', { text: 'Legg inn rommene først. Da kan du dra dem på plass her.' }), rw(btn('Legg inn rom', () => SV.redigerRom(), 'primary')))];
  if (!et.includes(st.etasje)) st.etasje = et.includes('2. etasje') ? '2. etasje' : et[0];
  if (st.valgt && !(S.rom[st.valgt] && S.rom[st.valgt].etasje === st.etasje)) st.valgt = null;
  const os = oppsett(st.etasje), ghosts = os.filter(q => q.ghost).length;
  const uterom = st.etasje === 'Ute' ? liste('rom').filter(SV.ute.uten) : [];
  const m2 = os.filter(q => !q.ghost).reduce((a, q) => a + areal(q), 0) + (st.etasje === 'Ute' ? SV.ute.flater().reduce((a, q) => a + areal(q.plan), 0) : 0);
  const iEt = x => S.rom[x.romId] && S.rom[x.romId].etasje === st.etasje && !SV.sted(x);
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
        st.rediger ? null : rw(h('a', { class: 'btn', href: '#kartlegg' }, 'Kartlegg')),
        st.rediger && st.angre.length ? btn('Angre', angre) : null,
        st.rediger ? rw(btn('Høyder og tak', redigerBygg)) : null,
        st.rediger && !st.stokk ? rw(btn('Juster målestokken', () => { st.stokk = true; SV.render(); })) : null,
        rw(btn(st.rediger ? 'Ferdig' : 'Rediger plan', () => { st.rediger = !st.rediger; st.stokk = false; st.angre = []; SV.render(); }, st.rediger ? 'primary' : '')))),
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
        h('div', { class: 'plan-side' }, st.rediger && st.stokk ? SV.malestokk(st.etasje, () => { st.stokk = false; st.angre = []; boks = null; SV.render(); }) : null, st.etasje === 'Ute' ? SV.ute.panel() : null, st.valgt ? panel(st.valgt) : uterom.length ? uterom.map(r => panel(r.id)) : hint(ghosts), apningsboks(), bildeboks())))
  ];
}
function hint(ghosts) {
  if (ghosts && !st.rediger) return h('div', { class: 'sheet blk forst' }, h('h2', { text: 'Tegn etasjen' }),
    h('p', { class: 'small', text: 'Rommene er hentet fra journalen, men ingen har lagt inn hvor de ligger eller hvor store de er. Mål opp ett rom om gangen, eller last opp den gamle plantegningen og dra rommene oppå den.' }),
    rw(h('div', { class: 'acts' }, btn('Start', () => { st.rediger = true; SV.render(); }, 'primary'), btn('Nytt rom', () => SV.redigerRom()))));
  return h('div', { class: 'sheet blk forst' }, h('p', { class: 'small', text: 'Velg et rom i tegningen for å se mål, kurser og åpne saker.' }), rw(h('div', { class: 'acts' }, btn('Nytt rom', () => SV.redigerRom()))));
}
function panel(id) {
  const r = S.rom[id], p = harPlan(r) ? r.plan : null, uten = SV.ute.uten(r);
  const ps = liste('punkter').filter(q => q.romId === id).sort(SV.navnSort);
  const saker = liste('saker').filter(q => q.romId === id && q.status !== 'løst').sort(SV.sakSort);
  const nett = liste('nett').filter(q => q.romId === id), mal = SV.nett ? SV.nett.sisteFor(id) : null;
  return h('div', { class: 'sheet' },
    h('div', { class: 'blk forst' },
      h('h2', { text: r.navn || 'Rom' }),
      h('p', { class: 'meta', text: p ? `${nb2(p.b)} × ${nb2(p.d)} m, ${nb(rund(areal(p)))} m²` + (p.hoyde ? `, ${nb2(p.hoyde)} m under taket` : '') + (p.malt ? ' · målt opp' : ' · omtrentlige mål') : uten ? 'Punktene plasseres på uteplassene' : 'Ikke plassert på tegningen' }),
      r.notat ? h('p', { class: 'note', text: r.notat }) : null,
      rw(h('div', { class: 'acts' }, uten ? null : btn('Sett mål', () => redigerMal(id), 'mini'), p || uten ? btn('Sett ut punkter', () => SV.kartlegg(id), 'mini primary') : null, btn('Nytt punkt', () => SV.redigerPunkt(null, { romId: id }), 'mini'), btn('Rediger rom', () => SV.redigerRom(id), 'mini ghost')))),
    saker.length ? h('div', { class: 'blk' }, h('h3', { text: 'Åpne saker' }), saker.map(q => h('a', { href: '#saker', class: 'plan-lenke', onclick: e => { e.preventDefault(); SV.go('saker', () => { ui.sakId = q.id; }); } }, q.tittel))) : null,
    h('div', { class: 'blk' }, h('h3', { text: 'Punkter' }),
      ps.length ? h('ul', { class: 'plan-liste' }, ps.map(q => { const k = S.kurser[q.kursId]; return h('li', null, h('span', { text: q.navn }), h('span', { class: 'dim', text: (SV.erEl(q.type) ? (k ? SV.kursKort(k) : 'ukjent kurs') : q.type) + (SV.sted(q) ? '' : ', plassering ikke satt') })); })) : h('p', { class: 'small dim', text: 'Ingen punkter lagt inn.' })),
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
      const t = veggtykk(r.etasje); if (q) { x = v.side === 'h' ? q.x + q.b + t : v.side === 'v' ? q.x - v.b - t : q.x; y = v.side === 'u' ? q.y + q.d + t : v.side === 'o' ? q.y - v.d - t : q.y; }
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
  const fra = paa ? cm(Math.min(...[[old.x1, old.y1], [old.x2, old.y2]].map(([x, y]) => ((x - paa.x1) * (paa.x2 - paa.x1) + (y - paa.y1) * (paa.y2 - paa.y1)) / paa.l))) : null;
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
    const u = SV.ute.grenser(st.etasje);
    if (u) { x0 = Math.min(x0, u.x0); y0 = Math.min(y0, u.y0); x1 = Math.max(x1, u.x1); y1 = Math.max(y1, u.y1); }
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
  g.push(...SV.ute.tegn(st.etasje, M, st.rediger, forstorr()));
  for (const q of os) g.push(romTegn(q, os, st.lag.sol && solOppe && inn.forside != null ? sol : null, inn));
  for (const a of apningerI(st.etasje)) {
    const k = { x1: a.x1 * M, y1: a.y1 * M, x2: a.x2 * M, y2: a.y2 * M };
    const el = s('g', { class: 'p-apning ' + (a.type === 'dør' ? 'dor' : a.type === 'vindu' ? 'vindu' : 'hull') }, s('title', null, stor(a.type || 'åpning') + (a.notat ? ': ' + a.notat : '')), s('line', { ...k, class: 'p-hull' }), a.type === 'dør' || a.type === 'vindu' ? s('line', { ...k, class: 'p-blad' }) : null, st.rediger ? s('line', { ...k, class: 'p-treff' }) : null);
    if (st.rediger) el.addEventListener('click', () => redigerApning(a.id));
    g.push(el);
  }
  /* punktene ligger over dørene, så de alltid kan leses og dras */
  for (const q of os) g.push(...tingTegn(q));
  if (st.etasje === 'Ute') for (const r of liste('rom').filter(SV.ute.uten)) g.push(...tingTegn({ r, ...SV.ute.samleflate().plan, ute: true }));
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
  if (st.rediger && !q.ghost) k.push(s('path', { d: `M${X + B - 22} ${Y + D}L${X + B} ${Y + D - 22}V${Y + D}Z`, class: 'p-hjorne', 'data-hjorne': '1' }), s('rect', { x: X + B - 30, y: Y + D - 30, width: 40, height: 40, fill: 'transparent', class: 'p-hjornefelt', 'data-hjorne': '1' }));
  const a = { 'data-rom': r.id, class: 'p-gruppe', tabindex: '0', role: 'button', 'aria-label': `${r.navn}${q.ghost ? ', ikke plassert' : `, ${nb(rund(areal(q)))} kvadratmeter`}` };
  const el = s('g', a, k);
  el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); velg(r.id); } });
  return el;
}
/* Hvor mye merker og tekst må forstørres for å kunne leses på en smal skjerm */
const forstorr = () => Math.max(1, Math.min(1.8, 0.95 / (Math.min(innerWidth - 32, 694) / ((boks.x1 - boks.x0) * M))));
const tingI = romId => [...(st.lag.el ? elPunkter(romId).map(x => ({ c: 'punkter', x })) : []), ...(st.lag.nett ? liste('nett').filter(x => x.romId === romId).map(x => ({ c: 'nett', x })) : [])];
/* Finner plass til navnet og til merkene som ikke er plassert, uten at de dekker hverandre eller merkene som står fast.
   De uplasserte samles i en egen ramme, så det ikke ser ut som om de står et bestemt sted. */
function fordel(q, F) {
  const { r } = q, X = q.x * M, Y = q.y * M, B = q.b * M, D = q.d * M, R = 11 * F, alle = tingI(r.id);
  const faste = alle.map(t => SV.sted(t.x)).filter(Boolean).map(p => ({ x: p.x * M, y: p.y * M })), losse = alle.filter(t => !SV.sted(t.x));
  const inne = b => [[0, 0], [1, 0], [1, 1], [0, 1], [0.5, 0], [0.5, 1]].every(([u, v]) => inni(q, (b.x + 1 + u * (b.b - 2)) / M, (b.y + 1 + v * (b.h - 2)) / M));
  /* hvor stor del av teksten som havner utenfor rommet */
  const utenfor = b => { let n = 0; for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) if (!inni(q, (b.x + (i + 0.5) / 7 * b.b) / M, (b.y + (j + 0.5) / 3 * b.h) / M)) n++; return n / 21; };
  const dekker = (b, l) => l.reduce((a, c) => a + (c.b ? Math.max(0, Math.min(b.x + b.b, c.x + c.b) - Math.max(b.x, c.x)) * Math.max(0, Math.min(b.y + b.h, c.y + c.h) - Math.max(b.y, c.y)) : (() => { const dx = c.x - Math.max(b.x, Math.min(c.x, b.x + b.b)), dy = c.y - Math.max(b.y, Math.min(c.y, b.y + b.h)); return Math.max(0, R + 2 - Math.hypot(dx, dy)) * 20; })()), 0);
  /* den første plassen som er helt fri. Finnes ingen, er det bedre å stikke litt utenfor rommet enn å dekke noe */
  const finn = (b, h, hinder, nedenfra) => {
    let best = null; const ys = [], xs = [];
    for (let y = Y + 5; y <= Y + D - h - 5; y += 6) ys.push(y); if (!ys.length) ys.push(Y + 3); if (nedenfra) ys.reverse();
    for (let x = X + 8; x <= X + B - b - 5; x += 12) xs.push(x); if (!xs.length) xs.push(X + 5);
    for (const y of ys) for (const x of xs) { const f = { x, y, b, h }, u = dekker(f, hinder) + (inne(f) ? 0 : 10 + utenfor(f) * 60); if (!u) return f; if (!best || u < best.u) best = { ...f, u }; }
    return best;
  };
  /* navnet: krympes litt, så deles det på to linjer, så kuttes det */
  const navn = r.navn || 'Rom', plass = B - 14, bredde = (s0, l) => Math.max(...l.map(x => x.length)) * s0 * 0.58, ord = navn.split(' ');
  const delt = ord.length > 1 ? ord.slice(1).map((_, i) => [ord.slice(0, i + 1).join(' '), ord.slice(i + 1).join(' ')]).sort((a, b) => bredde(1, a) - bredde(1, b))[0] : null;
  const liten = 12 * F; let str = 16 * F, linjer = [navn];
  while (str > liten && bredde(str, linjer) > plass) str = Math.max(liten, str - 1);
  if (bredde(str, linjer) > plass) { if (delt && D > 95) linjer = delt; const n = Math.max(3, Math.floor(plass / (str * 0.58))); linjer = linjer.map(l => kort(l, n)); }
  const mal = st.lag.nett && SV.nett ? SV.nett.sisteFor(r.id) : null, as = 12.5 * F;
  let under = q.ghost ? 'ikke plassert' : mal ? `${mal.dbm} dBm · ${nb(mal.ping)} ms` : `${nb(rund(areal(q)))} m²`;
  if (q.ghost && under.length * as * 0.56 > plass) under = 'uplassert';
  if (mal && under.length * as * 0.56 > plass) under = `${mal.dbm} dBm`;
  /* er det trangt, viker arealet først, og så blir navnet på én linje */
  const steg = 2 * R + 4, prRad = Math.max(1, Math.min(losse.length, Math.floor((B - 18) / steg))), rader = Math.ceil(losse.length / prRad);
  const legg = (l, u) => {
    const tekst = { linjer: l, str, as, under: u, ...finn(Math.max(bredde(str, l), u.length * as * 0.56), l.length * str * 1.15 + (u ? as * 1.3 : 0) + 3, faste, false) };
    const ramme = losse.length ? finn(prRad * steg + 4, rader * steg + 4, [...faste, tekst], true) : null;
    return { tekst, ramme, u: (tekst.u || 0) + (ramme ? ramme.u || 0 : 0) };
  };
  const en = [kort(navn, Math.max(3, Math.floor(plass / (str * 0.58))))];
  let valg = null; for (const [l, u] of [[linjer, under], [linjer, ''], [en, '']]) { const v = legg(l, u); if (!valg || v.u < valg.u) valg = v; if (!v.u) break; }
  let { tekst, ramme } = valg; const los = new Map();
  /* uteplassene har alt navnet sitt på midten */
  if (q.ute) { const n = { x: X + B * 0.2, y: Y + D / 2 - 10 * F, b: B * 0.6, h: 20 * F }; tekst = { linjer: [], under: '' }; ramme = losse.length ? finn(prRad * steg + 4, rader * steg + 4, [...faste, n], true) : null; }
  losse.forEach((t, i) => los.set(t.x.id, { x: ramme.x + 4 + R + (i % prRad) * steg, y: ramme.y + 4 + R + Math.floor(i / prRad) * steg }));
  return { tekst, ramme, los, R };
}
/* Punktene, nettutstyret og navnet i et rom. Stiplet kant: plasseringen er ikke satt. */
function tingTegn(q) {
  const { r } = q, k = [], F = forstorr(), { tekst, ramme, los, R } = fordel(q, F);
  if (ramme) k.push(s('rect', { x: ramme.x, y: ramme.y, width: ramme.b, height: ramme.h, rx: R + 4, class: 'p-losse' }));
  for (const { c, x: p } of tingI(r.id)) {
    const dp = drag && drag.ting && drag.ting.samling === c && drag.ting.id === p.id && drag.pos ? SV.sted({ ...p, ...drag.pos }) : SV.sted(p);
    const { x, y } = dp ? { x: dp.x * M, y: dp.y * M } : los.get(p.id), felles = { 'data-ting': c, 'data-id': p.id, 'data-rom': r.id }, ikke = SV.sted(p) ? '' : ' (plassering ikke satt)';
    if (c === 'punkter') {
      const ku = S.kurser[p.kursId], nr = ku ? (String(ku.nr || '').trim() || '•') : '?', av = st.kurs && p.kursId !== st.kurs;
      k.push(s('g', { class: 'p-punkt' + (ku ? '' : ' ukjent') + (av ? ' av' : '') + (st.kurs && !av ? ' paa' : '') + (dp ? '' : ' los'), ...felles },
        s('title', null, `${p.navn}: ${ku ? SV.kursTittel(ku) : 'ukjent kurs'}${ikke}`),
        s('circle', { cx: x, cy: y, r: R }), s('text', { x, y: y + 4.5 * F, 'text-anchor': 'middle', style: `font-size:${(12 * F).toFixed(1)}px` }, nr)));
    } else k.push(s('g', { class: 'p-nett' + (dp ? '' : ' los'), ...felles, transform: `translate(${x} ${y}) scale(${F})` }, s('title', null, p.navn + ikke), s('rect', { x: -11, y: -9, width: 22, height: 18, rx: 4 }),
      p.type === 'Ruter' || p.type === 'Wifi-node' ? s('path', { d: 'M-6 -1a8.5 8.5 0 0 1 12 0M-3 2.4a4.2 4.2 0 0 1 6 0' }) : s('path', { d: 'M-5 0h10' })));
  }
  /* navnet tegnes sist med en lys kant, så det kan leses også der rommet er fullt */
  k.push(s('g', { class: 'p-tekst', 'data-navn': r.id }, tekst.linjer.map((l, i) => s('text', { x: tekst.x, y: tekst.y + tekst.str * (0.9 + i * 1.15), class: 'p-navn', style: `font-size:${tekst.str.toFixed(1)}px` }, l)),
    tekst.under ? s('text', { x: tekst.x, y: tekst.y + tekst.linjer.length * tekst.str * 1.15 + tekst.as, class: 'p-areal', style: `font-size:${tekst.as.toFixed(1)}px` }, tekst.under) : null));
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
  if (drag.ting) {
    /* ute følger punktet den flaten det slippes på, ellers den nærmeste */
    const kl = v => Math.max(0.06, Math.min(0.94, v)), av = p => Math.hypot(a.x - Math.max(p.x, Math.min(p.x + p.b, a.x)), a.y - Math.max(p.y, Math.min(p.y + p.d, a.y)));
    const u = f ? null : SV.ute.flater().sort((p, q) => inni(q.plan, a.x, a.y) - inni(p.plan, a.x, a.y) || av(p.plan) - av(q.plan))[0], q = f || u.plan;
    drag.pos = { pos: { x: kl((a.x - q.x) / q.b), y: kl((a.y - q.y) / q.d) }, uteplassId: u ? u.id : undefined };
  } else if (!f) return;
  else {
    const p = drag.hjorne ? { x: f.x, y: f.y, b: Math.max(0.8, f.b + dx), d: Math.max(0.8, f.d + dy) } : { x: f.x + dx, y: f.y + dy, b: f.b, d: f.d };
    drag.plan = medMal(f.ghost ? null : S.rom[drag.id].plan, fest(p, drag.id, drag.hjorne));
  }
  tegn();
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
function opp(e) {
  if (!drag) return;
  const x = drag; drag = null; ui.laas = false;
  if (e.type === 'pointercancel') { boks = null; SV.render(); return; }
  if (!x.flyttet) { velg(x.id); return; }
  if (x.ting && x.pos) {
    const { samling, id } = x.ting, p = S[samling][id] && clone(S[samling][id]);
    if (p) { husk([[samling, id, 'pos', 'uteplassId']]); const { pos, uteplassId } = x.pos; p.pos = { ...(p.pos || {}), x: Math.round(pos.x * 1000) / 1000, y: Math.round(pos.y * 1000) / 1000 }; p.uteplassId = uteplassId; write(samling, id, p); }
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
SV.redigerMal = id => { st.etasje = S.rom[id].etasje; redigerMal(id); };
SV.apneRom = id => SV.go('plan', () => { st.etasje = S.rom[id].etasje; st.valgt = id; });
SV.apnePlan = etasje => SV.go('plan', () => { st.etasje = etasje; st.valgt = null; });
SV.eksport.push(D => {
  const rom = Object.entries(D.rom || {}).map(([id, r]) => ({ id, ...r })).filter(harPlan);
  if (!rom.length) return ['## Plantegning', 'Ingen rom er lagt på tegningen ennå. Ikke anta hvor rommene ligger i forhold til hverandre.'];
  const L = ['## Plantegning', 'Mål i meter. x går mot høyre og y nedover på arket, og nederste kant er husets forside.'];
  for (const r of rom.sort((a, b) => String(a.etasje).localeCompare(String(b.etasje), 'nb'))) L.push(`- ${r.navn} (${r.etasje}): ${nb2(r.plan.b)} × ${nb2(r.plan.d)} m, hjørne x ${nb2(r.plan.x)}, y ${nb2(r.plan.y)}${r.plan.hoyde ? `, takhøyde ${nb2(r.plan.hoyde)} m` : ''}${r.plan.hjorner ? `, hjørner ${r.plan.hjorner.map(p => p.join('/')).join(' ')}` : ''}, ${r.plan.malt ? 'målt' : 'omtrentlig'}.`);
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
