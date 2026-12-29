/* Hjem: bildet av huset med sola der den står nå, status per system, og nødinfo (meta/nod). */
(() => {
'use strict';
const SV = window.SV;
const { S, ui, $, h, s, btn, rw, openForm, write, liste, today, nb } = SV;

/* vegg, skygge, listverk */
const FARGER = {
  Hvit: ['#eef0ee', '#d3d8d8', '#ffffff'], Rød: ['#9c3327', '#7f271d', '#f4efe6'], Gul: ['#d9ab4a', '#bd9037', '#fbf6e9'], Grå: ['#8b949b', '#727b82', '#f2f4f5'],
  Svart: ['#33383d', '#24282c', '#dfe3e6'], Blå: ['#41627f', '#334e66', '#f0f4f7'], Grønn: ['#5c7257', '#495c45', '#f1f4ee'], Brun: ['#75543a', '#5d412c', '#f3ece4']
};
const bland = (a, b, t) => { const p = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const trinn = (v, a, b) => Math.max(0, Math.min(1, (v - a) / (b - a)));

function himmelFor(alt) {
  const natt = ['#0c1a35', '#24406b'], gry = ['#3a5487', '#efa873'], dag = ['#7fb7de', '#dceef6'];
  if (alt < -1) { const t = trinn(alt, -10, -1); return [bland(natt[0], gry[0], t), bland(natt[1], gry[1], t)]; }
  const t = trinn(alt, -1, 9); return [bland(gry[0], dag[0], t), bland(gry[1], dag[1], t)];
}
function bilde(p, smal) {
  const [topp, bunn] = himmelFor(p.alt), morke = 0.62 * (1 - trinn(p.alt, -8, 6)), lys = p.alt < 1;
  const [vegg, skygge, list] = FARGER[(S.meta.hus || {}).farge] || FARGER.Hvit;
  const mnd = Number(today().slice(5, 7)), g = [];
  g.push(s('defs', null, s('linearGradient', { id: 'himmel', x1: 0, y1: 0, x2: 0, y2: 1 }, s('stop', { offset: 0, 'stop-color': topp }), s('stop', { offset: 0.72, 'stop-color': bunn }))));
  g.push(s('rect', { x: 0, y: 0, width: 1040, height: 380, fill: 'url(#himmel)' }));
  if (p.alt < -5) for (const [x, y, r] of [[90, 60, 1.4], [170, 120, 1], [262, 44, 1.6], [330, 96, 1], [402, 58, 1.3], [470, 120, 1], [548, 40, 1.5], [622, 92, 1.1], [700, 52, 1.4], [742, 128, 1], [820, 74, 1.5], [905, 40, 1], [968, 110, 1.3]]) g.push(s('circle', { cx: x, cy: y, r, fill: '#fff', opacity: 0.85 }));
  if (p.alt > -1.5) {
    let x = 520 + (p.az - 180) / 90 * 400; x = smal ? Math.max(312, Math.min(728, x)) : Math.max(40, Math.min(1000, x));
    const y = 240 - 200 * Math.pow(Math.max(p.alt, 0) / 55, 0.42), c = bland('#ff9b54', '#fff3c4', trinn(p.alt, 0, 14));
    g.push(s('circle', { cx: x, cy: y, r: 58, fill: c, opacity: 0.22 }), s('circle', { cx: x, cy: y, r: 38, fill: c, opacity: 0.3 }), s('circle', { cx: x, cy: y, r: 23, fill: c }));
  }
  /* øyer, sjø og berg */
  g.push(s('path', { d: 'M0 232C60 214 120 210 190 224S330 236 400 220 540 206 640 222 820 238 900 214 1000 206 1040 212V270H0Z', fill: bland(bunn, '#5b7c93', 0.55) }));
  g.push(s('path', { d: 'M0 248C90 236 150 240 230 246S420 238 520 246 700 236 800 244 960 232 1040 240V280H0Z', fill: bland(bunn, '#3d5f70', 0.78) }));
  g.push(s('rect', { x: 0, y: 252, width: 1040, height: 70, fill: bland(bunn, '#2f6581', 0.62) }));
  g.push(s('path', { d: 'M60 266H190M250 276H330M720 268H860M900 282H1010M120 290H210M770 292H820', stroke: bland(bunn, '#ffffff', 0.5), 'stroke-width': 2, 'stroke-linecap': 'round', opacity: 0.6 }));
  g.push(s('path', { d: 'M0 322C70 298 160 292 260 304S420 326 520 322 720 292 830 300 990 316 1040 304V380H0Z', fill: '#6d7a6c' }));
  g.push(s('path', { d: 'M0 346C120 326 240 334 350 344S640 352 760 340 960 330 1040 338V380H0Z', fill: '#5f8a4a' }));
  /* furuer */
  for (const [x, y, k] of [[214, 338, 1], [246, 342, 0.72], [838, 334, 1.1], [806, 338, 0.7], [104, 332, 0.85], [946, 332, 0.8]]) g.push(s('g', { transform: `translate(${x} ${y}) scale(${k})` }, s('rect', { x: -3, y: -34, width: 6, height: 36, fill: '#5a4534' }), s('path', { d: 'M0 -112L25 -62H12L32 -26H-32L-12 -62H-25Z', fill: '#38583f' }), s('path', { d: 'M0 -112L25 -62H12L32 -26H0Z', fill: '#2c4834' })));
  /* huset */
  const vindu = (x, y, b, d) => s('g', null, s('rect', { x: x - 4, y: y - 4, width: b + 8, height: d + 8, fill: list }), s('rect', { x, y, width: b, height: d, class: 'vindu', fill: '#7f9fb4' }), b > 40 ? s('rect', { x: x + b / 2 - 2, y, width: 4, height: d, fill: list }) : null);
  const vinduer = [[372, 226, 62, 36], [456, 226, 30, 36], [552, 226, 50, 50], [628, 226, 44, 36]], nede = [[372, 304, 40, 26], [436, 304, 40, 26], [630, 304, 40, 26]];
  const pipe = s('g', null, s('rect', { x: 566, y: 146, width: 22, height: 40, fill: '#a8a29a' }), s('rect', { x: 562, y: 142, width: 30, height: 7, fill: '#7c776f' }));
  const lenke = (etasje, navn, ...k) => { const a = s('a', { href: '#plan', 'aria-label': 'Åpne plantegningen, ' + navn, class: 'husdel' }, s('title', null, 'Plantegning: ' + navn), k); a.addEventListener('click', e => { e.preventDefault(); SV.apnePlan(etasje); }); return a; };
  g.push(pipe,
    lenke('Kjeller / sokkel', 'sokkel', s('rect', { x: 354, y: 284, width: 332, height: 66, fill: '#c3c2bc' }), s('rect', { x: 354, y: 284, width: 332, height: 16, fill: '#8f8e89' }),
      s('rect', { x: 536, y: 298, width: 34, height: 52, fill: list }), s('rect', { x: 540, y: 302, width: 26, height: 48, fill: '#4a5f55' }), nede.map(v => vindu(...v))),
    lenke('2. etasje', '2. etasje', s('rect', { x: 350, y: 208, width: 340, height: 78, fill: vegg }), s('rect', { x: 350, y: 208, width: 340, height: 9, fill: skygge }),
      s('path', { d: Array.from({ length: 27 }, (_, i) => `M${362 + i * 12.4} 217V286`).join(''), stroke: skygge, 'stroke-width': 1, opacity: 0.7 }), vinduer.map(v => vindu(...v))),
    s('path', { d: 'M334 212L366 166H674L706 212Z', fill: '#4b4f55' }), s('path', { d: 'M334 212L336 205H704L706 212Z', fill: '#33373c' }),
    /* terrasse langs forsiden */
    s('rect', { x: 330, y: 284, width: 300, height: 7, fill: '#8a6a4c' }), s('path', { d: Array.from({ length: 26 }, (_, i) => `M${334 + i * 11.8} 262V284`).join(''), stroke: list, 'stroke-width': 2.4 }), s('rect', { x: 330, y: 258, width: 300, height: 5, fill: list }),
    s('path', { d: 'M338 291V350M480 291V350M622 291V350', stroke: '#76593f', 'stroke-width': 6 }));
  if (mnd >= 4 && mnd <= 10) g.push(s('g', { transform: 'translate(720 356)' }, s('path', { d: 'M0 8C0 -4 8 -8 20 -8S42 -4 42 8Z', fill: '#e07a1f' }), s('rect', { x: 4, y: 2, width: 34, height: 6, fill: '#2b2f33' }), s('circle', { cx: 10, cy: 9, r: 6, fill: '#1d2023' }), s('circle', { cx: 34, cy: 9, r: 5, fill: '#1d2023' })));
  if (morke > 0.02) g.push(s('rect', { x: 0, y: 200, width: 1040, height: 180, fill: '#0b1733', opacity: morke.toFixed(2), 'pointer-events': 'none' }), s('path', { d: 'M334 212L366 166H562V142H592V166H674L706 212Z', fill: '#0b1733', opacity: morke.toFixed(2), 'pointer-events': 'none' }));
  if (lys) for (const [x, y, b, d] of [vinduer[0], vinduer[2], vinduer[3], nede[1]]) g.push(s('rect', { x, y, width: b, height: d, fill: '#ffd98a', 'pointer-events': 'none' }), b > 40 ? s('rect', { x: x + b / 2 - 2, y, width: 4, height: d, fill: '#8c7a55', 'pointer-events': 'none' }) : null);
  return s('svg', { viewBox: '0 0 1040 380', preserveAspectRatio: 'xMidYMax slice', role: 'group', 'aria-label': 'Illustrasjon av huset med sola der den står nå' }, g.filter(Boolean));
}

function solTekst(p, t, inn) {
  if (!t.opp) return '';
  const n = Date.now(), kl = m => SV.sol.kl(SV.sol.veggMin(m));
  if (SV.sol.skjermet(inn)) {
    const H = SV.sol.solPaa(today(), inn), naa = H.perioder.find(q => n >= q[0] && n < q[1]), neste = H.perioder.find(q => q[0] > n);
    if (naa) return 'Sola er på huset til ' + kl(naa[1]);
    if (neste) return 'Sola når huset ' + kl(neste[0]);
    return H.ned ? 'Sola forsvant ' + kl(H.ned) : 'Sola når ikke fram til huset i dag';
  }
  if (n < t.opp) return 'Sola står opp ' + kl(t.opp);
  return n < t.ned ? 'Sola er oppe til ' + kl(t.ned) : 'Sola gikk ned ' + kl(t.ned);
}
function status() {
  const rom = liste('rom').filter(r => r.etasje !== 'Ute'), plass = rom.filter(r => r.plan && typeof r.plan.b === 'number').length;
  const inn = SV.sol.innst(), t = SV.sol.solPaa(today(), inn), kl = m => SV.sol.kl(SV.sol.veggMin(m));
  const k = liste('kurser').filter(x => x.status !== 'planlagt'), saker = liste('saker').filter(x => x.status !== 'løst'), hoy = saker.filter(x => x.alvor === 'høy' || x.alvor === 'kritisk').length;
  const mal = SV.nett.siste().filter(m => typeof m.ping === 'number' && !m.pingTil).sort((a, b) => b.ping - a.ping)[0];
  const ved = SV.oppgaver(), naa = ved.filter(o => o.f && o.f.niva !== 'senere').length, neste = ved.find(o => o.f && o.f.niva === 'senere');
  const dok = liste('dokumenter').length;
  return [
    ['saker', 'Saker', saker.length ? `${saker.length} åpne` + (hoy ? `, ${hoy} med høyt alvor` : '') : 'Ingen åpne', hoy ? 'crit' : ''],
    ['vedlikehold', 'Vedlikehold', naa ? `${naa} bør gjøres nå` : neste ? `Neste: ${neste.tittel}, ${SV.fristTekst(neste.f)}` : 'Ingen frister satt', naa ? 'warn' : ''],
    ['kurser', 'El', k.length ? (SV.runde.tekst() || 'Kurser lagt inn').replace(' testet', ' kurser testet') : 'Ingen kurser lagt inn'],
    ['nett', 'Nett', mal ? `Høyeste ping ${nb(mal.ping)} ms (${mal.sted})` : liste('nett').length ? `${liste('nett').length} enheter` : 'Ikke kartlagt'],
    ['sol', 'Sol', t.opp ? `${kl(t.opp)}–${kl(t.ned)}, ${SV.sol.varighet(t.lengde).replace(/ /g, '\u00a0')}` : t.himmel.opp ? 'Når ikke fram til huset i dag' : '–'],
    ['plan', 'Plantegning', rom.length ? `${plass} av ${rom.length} rom plassert` : 'Ingen rom ennå'],
    ['dokumenter', 'Dokumenter', dok ? `${dok} lagt inn` : 'Ingen ennå'],
    ['rom', 'Rom og punkter', `${liste('rom').length} rom, ${liste('punkter').length} punkter`]
  ];
}
SV.hjemBilde = () => {
  const inn = SV.sol.innst(), p = SV.sol.pos(Date.now(), inn.lat, inn.lon), t = SV.sol.tider(today(), inn.lat, inn.lon);
  const dato = new Intl.DateTimeFormat('nb-NO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Oslo' }).format(Date.now());
  const eget = SV.husbilde && SV.husbilde(p.alt < -1), him = himmelFor(p.alt);
  return h('div', { class: 'hjem-topp' }, h('section', { class: 'hero' + (p.alt < 3 ? ' mork' : '') + (eget ? ' eget' + (SV.husbildeBakke() ? ' bakke' : '') : ''), style: eget ? `background:linear-gradient(${him[0]},${him[1]})` : null }, eget ? h('img', { src: eget, alt: 'Huset slik det er tegnet inn', width: 1080, height: 460 }) : bilde(p, window.innerWidth < 760),
    h('div', { class: 'hero-tekst' }, h('h1', { text: (S.meta.hus || {}).navn || 'Huset' }), h('p', { text: SV.stor(dato) + '. ' + solTekst(p, t, inn) + '.' })), h('a', { class: 'hero-lenke', href: '#3d', 'aria-label': 'Se huset i 3D' }, h('span', { class: 'btn hero-3d', 'aria-hidden': 'true' }, 'Se huset i 3D'))),
  liste('rom').length ? h('button', { type: 'button', class: 'hjem-sok', onclick: () => SV.tilSok() }, s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'ik' }, s('path', { d: 'M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14M16 16l5 5' })), SV.paa('hvor') ? 'Hvor er …' : 'Søk i huset') : null, hasteRad());
};
SV.systemer = () => h('section', null, h('h2', { text: 'Status' }), h('nav', { class: 'sheet systemer', 'aria-label': 'Alt om huset' }, status().map(([v, navn, tekst, niva]) => h('a', { href: '#' + v, class: [niva, ['saker', 'kurser', 'plan', 'rom'].includes(v) ? 'pa-bunn' : ''].filter(Boolean).join(' ') || null }, h('b', { text: navn }), h('span', { text: tekst })))));

/* ---------- hvis noe skjer ---------- */
/* Når det haster: rett ned til svaret i «Hvis noe skjer» lenger nede på siden */
/* et telefonnummer i teksten kan ringes */
const medTlf = x => String(x).split(/((?:\+47\s?)?\b\d(?:\s?\d){7}\b)/).map((d, i) => (i % 2 ? h('a', { href: 'tel:' + d.replace(/\s/g, '') }, d) : d));
const tilNod = k => { const el = document.getElementById('nod-' + k) || document.getElementById('nod-tlf'); if (!el) return; const ul = el.closest('details'); if (ul) ul.open = true; el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); el.tabIndex = -1; el.focus({ preventScroll: true }); el.classList.remove('blink'); void el.offsetWidth; el.classList.add('blink'); };
/* Er det ikke skrevet ned, sier vi det vi vet fra punktene og skapene. Den som har det travelt, skal ikke møte et skjema. */
function nodUkjent(k, tittel) {
  const vann = k === 'hovedkran', d = $('dlg'), rom = id => (S.rom[id] || {}).navn, vis = (c, id) => () => { d.close(); SV.visITegning(c, id); };
  const kjent = vann ? liste('punkter').filter(x => /hovedkran|stoppekran|hovedstoppe|stengeventil/i.test(x.navn || '')).sort((a, b) => /hoved/i.test(b.navn) - /hoved/i.test(a.navn) || SV.navnSort(a, b)).map(x => [x.navn, rom(x.romId), rom(x.romId) ? vis('punkter', x.id) : null])
    : SV.skapSortert().map(x => [x.navn || 'Sikringsskap', x.plassering || rom(x.romId), (r => (S.rom[r] ? vis('rom', r) : null))(x.romId || SV.hvor.romI(x.plassering)), x.id]);
  const om = vann && !kjent.length ? liste('saker').filter(x => /hovedkran|stoppekran/i.test(JSON.stringify(x))).sort((a, b) => /hovedkran/i.test(b.tittel || '') - /hovedkran/i.test(a.tittel || '') || String(b.oppdatert || '').localeCompare(String(a.oppdatert || '')))[0] : null, fakta = vann && !kjent.length ? String((S.meta.hus || {}).fakta || '').split('\n').filter(l => /hovedkran|stoppekran/i.test(l)).slice(0, 2) : [];
  const skrevet = (S.meta.nod || {})[k];
  d.replaceChildren(h('div', { class: 'form' }, h('header', { class: 'form-head' }, h('div', { class: 'grow' }, h('h2', { text: tittel })), btn('Lukk', () => d.close(), 'ghost')), h('div', { class: 'form-body nod-ukjent' },
    skrevet ? h('p', { class: 'pre nod-skrevet' }, medTlf(skrevet)) : null,
    kjent.length ? [h('p', { text: skrevet ? 'Sikringsskapene:' : vann ? 'Steng her:' : 'Slå av hovedbryteren i sikringsskapet:' }), h('ul', null, kjent.map(([navn, hvor, fn, skap]) => h('li', null, h('span', null, h('b', { text: hvor || navn }), hvor ? h('span', { class: 'meta', text: navn }) : skap ? h('span', { class: 'meta', text: 'Stedet er ikke skrevet ned.' }) : null), hvor || !skap ? (fn ? btn('Vis i kartet', fn, 'mini') : null) : rw(btn('Skriv hvor', () => { d.close(); skapHvor(skap); }, 'mini')))))] : h('p', { text: vann ? 'Det er ikke skrevet ned hvor vannet stenges i dette huset. Hovedkranen sitter ofte der vannrøret kommer inn, gjerne ved vannmåleren.' : 'Det er ikke skrevet ned hvor sikringsskapet er i dette huset. Hovedbryteren sitter i skapet, og er ofte større enn de andre.' }),
    fakta.length ? h('p', { class: 'note' }, h('b', { text: 'Fra husfakta: ' }), fakta.join(' ')) : null, om ? btn('Se saken om ' + (/hovedkran/i.test(JSON.stringify(om)) ? 'hovedkranen' : 'stoppekranen'), () => { d.close(); SV.apneSak(om.id); }) : null,
    skrevet ? null : rw(h('p', { class: 'small dim', text: 'Skriv det ned nå, så finner alle det neste gang.' })), rw(btn(skrevet ? 'Rediger teksten' : 'Skriv det ned', () => { d.close(); redigerNod(); }, kjent.length ? '' : 'primary'))))); d.showModal();
}
const skapHvor = id => openForm({ title: `Hvor er ${S.skap[id].navn || 'skapet'}?`, values: { romId: S.skap[id].romId || '', plassering: S.skap[id].plassering || '' },
  fields: [{ key: 'romId', label: 'Rom', type: 'select', options: [['', 'Ikke valgt'], ...SV.romSortert().map(r => [r.id, r.navn || 'Rom uten navn'])] }, { key: 'plassering', label: 'Hvor i rommet?', placeholder: 'Bak døra' }], onSave: v => write('skap', id, { ...S.skap[id], ...v }) });
const hasteRad = () => h('div', { class: 'haster', role: 'group', 'aria-label': 'Hvis det haster' }, [['hovedkran', 'Stopp vannet'], ['hovedbryter', 'Slå av strømmen'], ['tlf', 'Nødnumre']].map(([k, t]) => h('button', { type: 'button', onclick: () => (k === 'tlf' || ((S.meta.nod || {})[k] && !(k === 'hovedbryter' && liste('skap').length)) ? tilNod(k) : nodUkjent(k, t)) }, t)));
const NOD = [['hovedkran', 'Stoppe vannet'], ['hovedbryter', 'Slå av strømmen'], ['slukkere', 'Brannslukkere'], ['nettselskap', 'Strømbrudd, nettselskap'], ['rorlegger', 'Rørlegger'], ['elektriker', 'Elektriker'], ['forsikring', 'Forsikring']];
let nodApen = null;
SV.nodinfo = () => {
  const n = S.meta.nod || {}, fylt = NOD.filter(([k]) => n[k]), mangler = NOD.filter(([k]) => !n[k]);
  return h('section', null,
    h('div', { class: 'vhead' }, h('h2', { text: 'Hvis noe skjer' }), rw(btn(fylt.length ? 'Rediger' : 'Fyll ut', redigerNod, 'mini'))),
    h('div', { class: 'sheet nod' },
      h('div', { class: 'nod-tlf', id: 'nod-tlf' }, [['110', 'Brann'], ['112', 'Politi'], ['113', 'Ambulanse']].map(([nr, t]) => h('a', { href: 'tel:' + nr }, h('b', { text: nr }), h('span', { text: t })))),
      fylt.length ? h('details', { class: 'nod-mer', open: nodApen == null ? innerWidth > 760 : nodApen, ontoggle: e => { nodApen = e.target.open; } }, h('summary', { text: 'Kran, bryter, slukkere og telefonnumre' }), h('dl', null, fylt.map(([k, t]) => h('div', { id: 'nod-' + k }, h('dt', { text: t }), h('dd', null, medTlf(n[k])))))) : null,
      mangler.length && !ui.readOnly ? h('p', { class: 'nod-mangler', text: fylt.length ? 'Ikke fylt ut: ' + mangler.map(([, t]) => t.toLowerCase()).join(', ') + '.' : 'Skriv hvor hovedkranen og hovedbryteren er, så alle i huset finner dem når det haster.' }) : !fylt.length && ui.readOnly ? h('p', { class: 'nod-mangler', text: 'Det er ikke skrevet ned hvor vannet og strømmen slås av. Spør en som bor her.' }) : null));
};
function redigerNod() {
  const hint = { hovedkran: 'Hvor er hovedkranen, og hvilken vei stenges den?', hovedbryter: 'Hvor står skapet, og hvilken bryter tar alt? Husk utleiedelen.', nettselskap: 'Navn og telefonnummer.' };
  openForm({
    title: 'Hvis noe skjer', values: S.meta.nod || {},
    fields: NOD.map(([k, t]) => ({ key: k, label: t, type: 'textarea', rows: 2, hint: hint[k] })),
    onSave: v => write('meta', 'nod', { ...v, oppdatert: today() })
  });
}
SV.redigerNod = redigerNod; SV.NOD = NOD; SV.tilNod = tilNod;
SV.FARGER = Object.keys(FARGER);
SV.eksport.push(D => {
  const n = (D.meta || {}).nod || {}, L = NOD.filter(([k]) => n[k]).map(([k, t]) => `- ${t}: ${String(n[k]).replace(/\n+/g, ' ')}`);
  return L.length ? ['## Hvis noe skjer', ...L] : [];
});
})();
