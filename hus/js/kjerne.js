(() => {
'use strict';

/* ---------- konstanter ---------- */
const COLLS = ['meta', 'skap', 'kurser', 'rom', 'punkter', 'saker', 'vedlikehold', 'plan', 'nett', 'nettmal', 'dokumenter'];
const VIEWS = ['oversikt', 'plan', 'sol', 'kurser', 'nett', 'rom', 'saker', 'vedlikehold', 'maling', 'dokumenter', 'ai'];
const LENKE = location.origin + location.pathname;
const KATEGORIER = ['Utvendig', 'Tak', 'El og brann', 'Vann og avløp', 'Varme og ventilasjon', 'Innvendig', 'Hage og uteområde', 'Annet'];
const MND = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
const MND_KORT = ['jan', 'feb', 'mar', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'des'];
const ETASJER = ['Kjeller / sokkel', '1. etasje', '2. etasje', 'Loft', 'Ute', 'Ikke plassert'];
const TYPER = [['Stikkontakt', 1], ['Lys', 1], ['Bryter', 1], ['Apparat', 1], ['Varme', 1], ['Vann', 0], ['Avløp', 0], ['Ventilasjon', 0], ['Smarthus', 0], ['Annet', 0]];
const NETT = ['IT 3×230 V', 'TN 3×400 V', 'TT 3×230 V', 'Ukjent'];
const KAR = ['B', 'C', 'D', 'Smeltesikring', 'Ukjent'];
const SYSTEMER = ['El', 'VVS', 'Fukt', 'Bygg', 'Nett', 'Smarthus', 'Annet'];
const ALVOR = ['kritisk', 'høy', 'middels', 'lav'];
const SAKSTATUS = ['åpen', 'pågår', 'løst'];
const LOGGTYPER = ['Observasjon', 'Måling', 'Tiltak', 'Notat'];
const HYPSTATUS = ['åpen', 'bekreftet', 'avkreftet'];
/* Tommelfingerregel for boliginstallasjoner: største vanlige sikring per tverrsnitt. */
const KABEL_MAKS = { 1.5: 13, 2.5: 16, 4: 25, 6: 32, 10: 50, 16: 63 };

/* ---------- tilstand ---------- */
const S = Object.fromEntries(COLLS.map(c => [c, {}]));
const ui = {
  view: 'oversikt', db: null, sample: null, downloads: null, mode: 'connecting', readOnly: false,
  loaded: {}, kartlegg: null, sakId: null, bareUkjent: false, visLoste: false, medLoste: false,
  maling: { l1: '', l2: '', l3: '', l12: '', l13: '', l23: '', av: '', avTekst: '', sak: '' },
  draft: { hyp: '', loggTekst: '', loggType: 'Observasjon', loggDato: '' },
  ai: {}, raf: 0, dirty: false, keep: false, alleUtfort: false, sisteView: '', laas: false
};
const pending = {};

/* ---------- hjelpere ---------- */
const $ = id => document.getElementById(id);
const clone = o => JSON.parse(JSON.stringify(o));
const nyId = () => Math.random().toString(36).slice(2, 10);
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const fmtDato = s => { const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(s || ''); return !m ? 'ukjent dato' : m[3] ? `${m[3]}.${m[2]}.${m[1]}` : `${MND_KORT[+m[2] - 1]} ${m[1]}`; };
const nbf = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 1 });
const nb = n => nbf.format(n);
const fmtA = a => nb(Math.round(a * 10) / 10) + ' A';
const fmtW = w => nb(Math.round(w)) + ' W';
const stor = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
const liste = c => Object.entries(S[c]).map(([id, d]) => ({ id, ...d }));
const erEl = t => { const x = TYPER.find(y => y[0] === t); return x ? x[1] === 1 : true; };
const klar = () => COLLS.every(c => ui.loaded[c]);
const navnSort = (a, b) => String(a.navn || '').localeCompare(String(b.navn || ''), 'nb');

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  let value;
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'value') value = v;
    else if (k === 'checked' || k === 'disabled' || k === 'hidden') el[k] = !!v;
    else if (k === 'dataset') { for (const [dk, dv] of Object.entries(v)) if (dv != null) el.dataset[dk] = dv; }
    else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false || kid === '') continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  if (value !== undefined) el.value = value;
  return el;
}
/* Som h, men for SVG: s('circle', { cx: 1 }, …barn). */
function s(tag, attrs, ...kids) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) el.setAttribute(k, v);
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false && kid !== '') el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}
const btn = (label, fn, cls) => h('button', { type: 'button', class: 'btn ' + (cls || ''), onclick: fn }, label);
const rw = node => ui.readOnly ? null : node;

function toast(t) {
  const el = $('toast'); el.textContent = t; el.dataset.on = '1';
  clearTimeout(toast.t); toast.t = setTimeout(() => { delete el.dataset.on; }, 3200);
}

function slettKnapp(fn, label, cls) {
  let armed = false, t;
  const b = h('button', { type: 'button', class: 'btn danger ' + (cls || '') }, label);
  b.addEventListener('click', () => {
    if (armed) { clearTimeout(t); fn(); return; }
    armed = true; b.textContent = 'Trykk igjen for å slette'; b.classList.add('armed');
    t = setTimeout(() => { armed = false; b.textContent = label; b.classList.remove('armed'); }, 4000);
  });
  return b;
}

/* ---------- beregninger ---------- */
function nrTekst(k) { const s = String(k.nr == null ? '' : k.nr).trim(); if (!s) return '?'; return /^\d$/.test(s) ? '0' + s : s; }
function kursTittel(k) { return (String(k.nr == null ? '' : k.nr).trim() ? 'Kurs ' + nrTekst(k) + ' ' : '') + (k.navn || 'uten navn'); }
function kursKort(k) { return String(k.nr == null ? '' : k.nr).trim() ? 'Kurs ' + nrTekst(k) : (k.navn || 'Kurs uten navn'); }
function sikringTekst(k) { if (!k.ampere) return '? A'; return /^[BCD]$/.test(k.kar) ? k.kar + k.ampere : k.ampere + ' A'; }
function jordTekst(j) { return j === 'ja' ? 'jordet' : j === 'nei' ? 'ujordet' : 'jord ukjent'; }
function kabelSjekk(k) {
  const maks = KABEL_MAKS[k.tverrsnitt];
  if (!k.ampere || !maks || k.ampere <= maks) return '';
  return `${k.ampere} A på ${nb(k.tverrsnitt)} mm² er over tommelfingerregelen (${maks} A). Riktig grense avhenger av hvordan kabelen ligger, så dette bør sjekkes.`;
}
function last(kursId) {
  let w = 0, n = 0; const navn = [];
  for (const p of Object.values(S.punkter)) {
    if (p.kursId !== kursId) continue;
    n++; navn.push(p.navn || 'uten navn');
    if (typeof p.watt === 'number' && p.watt > 0) w += p.watt;
  }
  return { w, a: w / 230, n, navn };
}
function kurserI(skapId) {
  const tall = k => { const m = /^\d+/.exec(String(k.nr == null ? '' : k.nr).trim()); return m ? Number(m[0]) : Infinity; };
  return liste('kurser').filter(k => k.skapId === skapId).sort((a, b) =>
    ((a.status === 'planlagt') - (b.status === 'planlagt')) || (tall(a) - tall(b)) || navnSort(a, b));
}
function skapSortert() { return liste('skap').sort((a, b) => ((a.sort || 0) - (b.sort || 0)) || navnSort(a, b)); }
function romSortert() {
  const ix = r => { const i = ETASJER.indexOf(r.etasje); return i < 0 ? ETASJER.length : i; };
  return liste('rom').sort((a, b) => (ix(a) - ix(b)) || ((a.del === 'Utleiedel') - (b.del === 'Utleiedel')) || navnSort(a, b));
}
function grupperEtasje(rom) {
  const ut = [];
  for (const r of rom) { const e = r.etasje || 'Ikke plassert'; let g = ut.find(x => x[0] === e); if (!g) ut.push(g = [e, []]); g[1].push(r); }
  return ut;
}
function sakSort(a, b) {
  const st = s => s.status === 'løst' ? 1 : 0;
  const al = s => { const i = ALVOR.indexOf(s.alvor); return i < 0 ? ALVOR.length : i; };
  return (st(a) - st(b)) || (al(a) - al(b)) || String(b.oppdatert || '').localeCompare(String(a.oppdatert || ''));
}

/* Tolker fase–jord-spenninger på IT-nett (3×230 V). Ren funksjon. */
function tolkIt(pe, ll) {
  const forventet = ll && ll.length ? (ll.reduce((a, b) => a + b, 0) / ll.length) / Math.sqrt(3) : 133;
  const min = Math.min(...pe), max = Math.max(...pe), spenn = max - min;
  const lav = pe.indexOf(min);
  const andre = pe.filter((_, i) => i !== lav);
  const f = 'L' + (lav + 1);
  const r0 = v => Math.round(v);
  if (max < 30) return { niva: 'warn', lav: -1, forventet, tittel: 'Ingen spenning mot jord', tekst: 'Alle tre ligger nær 0 V. Enten er anlegget spenningsløst, eller så måler du ikke mot en reell jord.' };
  if (min < 0.2 * forventet && andre.every(v => v > 1.45 * forventet))
    return { niva: 'crit', lav, forventet, tittel: 'Jordfeil på ' + f, tekst: `${f} ligger på ${r0(min)} V mot jord, mens de to andre ligger opp mot linjespenningen. Det er bildet av en fast jordfeil på ${f}, enten i huset eller ute på nettet.` };
  if (spenn <= 0.25 * forventet)
    return { niva: 'ok', lav: -1, forventet, tittel: 'Symmetrisk, ingen tegn til jordfeil', tekst: `Alle tre fasene ligger rundt ${r0(forventet)} V mot jord. Slik skal et friskt IT-nett se ut.` };
  if (spenn <= 0.6 * forventet)
    return { niva: 'warn', lav, forventet, tittel: 'Noe skjevt mot ' + f, tekst: `${f} ligger lavest (${r0(min)} V), og det skiller ${r0(spenn)} V mellom høyeste og laveste fase. Det kan være lekkasjestrøm fra utstyr eller en jordfeil med høy overgangsmotstand. Mål igjen med én og én kurs av.` };
  return { niva: 'crit', lav, forventet, tittel: 'Tydelig skjevt, sannsynlig jordfeil mot ' + f, tekst: `${f} ligger på ${r0(min)} V og det skiller ${r0(spenn)} V mellom fasene. Det tyder på jordfeil med overgangsmotstand på ${f}. Mål igjen med én og én kurs av for å finne kursen.` };
}

/* Bygger hele journalen som tekst en AI kan lese. Ren funksjon av dataene. */
function byggEksport(D, opt) {
  opt = opt || {};
  const L = [];
  const ent = c => Object.entries(D[c] || {}).map(([id, d]) => ({ id, ...d }));
  const hus = (D.meta || {}).hus || {};
  const kTittel = k => kursTittel(k);
  const lastFor = id => { let w = 0; for (const p of Object.values(D.punkter || {})) if (p.kursId === id && typeof p.watt === 'number') w += p.watt; return w; };
  L.push('# ' + (hus.navn || 'Huset'));
  const idag = opt.dato || today();
  L.push('Eksportert ' + idag + '.');
  L.push('');
  L.push('## Slik leser du journalen');
  L.push('Dette er huseierens egne notater om et norsk bolighus. Bruk dem som grunnlag når du hjelper til med kartlegging og feilsøking.');
  L.push('- «antatt» betyr at opplysningen ikke er kontrollert på stedet. «bekreftet» betyr at eieren har testet det selv.');
  L.push('- «planlagt» er kurser som ikke er montert ennå.');
  L.push('- Last er summen av effekten på punktene som er koblet til kursen, delt på 230 V. Det er verste fall, alt på samtidig.');
  L.push('- Spør etter målinger eller opplysninger som mangler før du konkluderer.');
  L.push('- Si tydelig fra når noe krever autorisert elektriker eller rørlegger.');
  L.push('');
  if (hus.fakta) { L.push('## Husfakta'); L.push(hus.fakta); L.push(''); }
  const skap = ent('skap').sort((a, b) => ((a.sort || 0) - (b.sort || 0)) || navnSort(a, b));
  if (skap.length) {
    L.push('## Sikringsskap og kurser');
    for (const s of skap) {
      L.push('### ' + [s.navn, [s.nett, s.hovedsikring ? 'hovedsikring ' + s.hovedsikring + ' A' : '', s.jfb ? 'jordfeilbryter ' + s.jfb : '', s.plassering].filter(Boolean).join(', ')].filter(Boolean).join(' – '));
      if (s.notat) L.push('Notat: ' + s.notat);
      const ks = ent('kurser').filter(k => k.skapId === s.id).sort((a, b) => ((a.status === 'planlagt') - (b.status === 'planlagt')) || String(a.nr || '').localeCompare(String(b.nr || ''), 'nb', { numeric: true }));
      if (!ks.length) L.push('- Ingen kurser lagt inn.');
      for (const k of ks) {
        const w = lastFor(k.id);
        const pts = ent('punkter').filter(p => p.kursId === k.id).map(p => p.navn + ((D.rom || {})[p.romId] ? ' (' + D.rom[p.romId].navn + (p.watt ? ', ' + fmtW(p.watt) : '') + ')' : ''));
        const deler = [
          k.ampere ? k.ampere + ' A' + (/^[BCD]$/.test(k.kar) ? ' (' + k.kar + ')' : '') : 'sikring ukjent',
          k.tverrsnitt ? nb(k.tverrsnitt) + ' mm²' : 'kabel ukjent', jordTekst(k.jord), k.status || 'antatt'];
        let linje = `- ${kTittel(k)}: ${deler.join(', ')}.`;
        if (w) linje += ` Last ${fmtA(w / 230)} (${fmtW(w)}).`;
        linje += pts.length ? ' Punkter: ' + pts.join('; ') + '.' : ' Ingen punkter koblet.';
        if (k.notat) linje += ' Notat: ' + k.notat;
        L.push(linje);
      }
      L.push('');
    }
  }
  const rom = ent('rom');
  if (rom.length) {
    L.push('## Rom og punkter');
    const ix = r => { const i = ETASJER.indexOf(r.etasje); return i < 0 ? ETASJER.length : i; };
    rom.sort((a, b) => (ix(a) - ix(b)) || navnSort(a, b));
    for (const r of rom) {
      L.push(`### ${r.navn} (${r.etasje || 'ikke plassert'}, ${r.del || 'Hoveddel'})`);
      if (r.notat) L.push('Notat: ' + r.notat);
      const ps = ent('punkter').filter(p => p.romId === r.id);
      if (!ps.length) L.push('- Ingen punkter lagt inn.');
      for (const p of ps) {
        const k = (D.kurser || {})[p.kursId];
        let linje = `- ${p.navn} [${p.type || 'Annet'}${p.watt ? ', ' + fmtW(p.watt) : ''}]`;
        if (erEl(p.type)) linje += k ? ` på ${kTittel(k)}${k.status === 'planlagt' ? ' (planlagt kurs)' : p.bekreftet ? ' (testet)' : ' (antatt)'}` : ' – kurs ukjent';
        if (p.notat) linje += '. ' + p.notat;
        L.push(linje);
      }
    }
    L.push('');
  }
  const saker = ent('saker').filter(s => opt.medLoste || s.status !== 'løst').sort(sakSort);
  L.push('## Saker');
  if (!saker.length) L.push('Ingen åpne saker.');
  for (const s of saker) {
    L.push('### ' + s.tittel);
    L.push(`Status: ${s.status || 'åpen'}. Alvor: ${s.alvor || 'ikke satt'}. System: ${s.system || 'Annet'}.${(D.rom || {})[s.romId] ? ' Sted: ' + D.rom[s.romId].navn + '.' : ''} Opprettet ${s.opprettet || 'ukjent'}, sist endret ${s.oppdatert || 'ukjent'}.`);
    if (s.symptom) L.push('Symptom: ' + s.symptom);
    if ((s.hypoteser || []).length) { L.push('Hypoteser:'); for (const x of s.hypoteser) L.push(`- [${x.status || 'åpen'}] ${x.tekst}`); }
    if ((s.logg || []).length) { L.push('Logg:'); for (const x of s.logg) L.push(`- ${x.dato || ''} (${x.type || 'Notat'}): ${String(x.tekst || '').replace(/\n+/g, ' ')}`); }
    if (s.nesteSteg) L.push('Neste steg: ' + s.nesteSteg);
    L.push('');
  }
  const ved = ent('vedlikehold');
  const faste = ved.filter(t => !t.engang).map(t => ({ ...t, f: frist(t, idag) })).sort((a, b) => (a.f ? a.f.dato : '9').localeCompare(b.f ? b.f.dato : '9'));
  if (faste.length) {
    L.push('## Vedlikehold');
    L.push('Faste jobber. Fristen er regnet fra sist jobben ble utført.');
    for (const t of faste) {
      const s = sistUtfort(t);
      let linje = `- ${t.tittel} (${t.kategori || 'Annet'}): ${intervallTekst(t).toLowerCase()}. Sist utført: ${s ? fmtDato(s) : 'ikke registrert'}.`;
      linje += t.f ? ` Neste frist: ${fristTekst(t.f)} (${statusTekst(t.f).toLowerCase()}).` : ' Ingen frist, fordi sist utført er ukjent.';
      if (t.forslag) linje += ' Forslag som eieren ikke har bekreftet.';
      if (t.notat) linje += ' Notat: ' + t.notat;
      L.push(linje);
    }
    L.push('');
  }
  const gjort = [];
  for (const t of ved) for (const x of t.historikk || []) gjort.push({ ...x, tittel: t.tittel });
  if (gjort.length) {
    gjort.sort((a, b) => String(b.dato || '').localeCompare(String(a.dato || '')));
    L.push('## Utført arbeid');
    for (const x of gjort.slice(0, 40)) L.push(`- ${fmtDato(x.dato)}: ${x.tittel}${x.kostnad ? ', ' + nb(x.kostnad) + ' kr' : ''}${x.notat ? '. ' + String(x.notat).replace(/\n+/g, ' ') : ''}`);
    L.push('');
  }
  for (const del of SV.eksport) { const x = del(D); if (x && x.length) L.push(...x, ''); }
  return L.join('\n').replace(/[  ]/g, ' ').trim() + '\n';
}

/* ---------- lagring ---------- */
function setSync() { renderChrome(); }
function write(coll, id, data) {
  data = clone(data);
  S[coll][id] = data;
  scheduleRender();
  if (!ui.db) return Promise.resolve();
  const path = coll + '/' + id;
  let ref;
  try { ref = ui.db.collection(coll).doc(id); } catch (e) { toast('Ugyldig navn på raden.'); return Promise.resolve(); }
  const p = (pending[path] || Promise.resolve()).then(() => ref.set(data));
  const done = p.then(() => {}, e => skrivefeil(e));
  pending[path] = done;
  done.then(() => { if (pending[path] === done) delete pending[path]; setSync(); });
  setSync();
  return done;
}
function remove(coll, id) {
  delete S[coll][id];
  scheduleRender();
  if (!ui.db) return Promise.resolve();
  const path = coll + '/' + id;
  const ref = ui.db.collection(coll).doc(id);
  const done = (pending[path] || Promise.resolve()).then(() => ref.delete()).then(() => {}, e => skrivefeil(e));
  pending[path] = done;
  done.then(() => { if (pending[path] === done) delete pending[path]; setSync(); });
  setSync();
  return done;
}
function skrivefeil(e) {
  const code = e && e.code;
  if (code === 'invalid_argument') { ui.readOnly = true; toast('Du har ikke skrivetilgang til journalen.'); scheduleRender(); }
  else if (code === 'quota_exceeded') toast('Lagringen er full. Slett noe før du legger til mer.');
  else toast('Fikk ikke lagret. Prøv igjen.');
}
function endreSak(id, fn) { const x = clone(S.saker[id]); fn(x); x.oppdatert = today(); return write('saker', id, x); }

function start(d) {
  if (d && d.maling) {
    Object.assign(ui.maling, d.maling); Object.assign(ui.draft, d.draft); ui.sakId = d.sakId || null;
    Object.assign(ui.sol, d.sol); Object.assign(ui.plan, d.plan); Object.assign(ui.dok, d.dok);
  }
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({
    maling: ui.maling, draft: ui.draft, sakId: ui.sakId, sol: { dato: ui.sol.dato, min: ui.sol.min },
    plan: { etasje: ui.plan.etasje, lag: ui.plan.lag, kurs: ui.plan.kurs, rediger: ui.plan.rediger }, dok: ui.dok
  }));
  ruteFraHash();
  render();
  const c = window.claude;
  if (!c || typeof c.use !== 'function') { lokalModus(); return; }
  setTimeout(() => { if (!klar() && ui.mode === 'connecting') { ui.mode = 'timeout'; render(); } }, 10000);
  Promise.resolve(c.use('db')).then(db => {
    if (!db) { lokalModus(); return; }
    ui.db = db;
    for (const coll of COLLS) {
      db.collection(coll).onSnapshot(snap => {
        const m = {};
        for (const d of snap.docs) { const v = d.data(); if (v) m[d.id] = v; }
        S[coll] = m; ui.loaded[coll] = true;
        if (klar() && ui.mode !== 'error') ui.mode = 'live';
        scheduleRender();
      }, () => { ui.mode = 'error'; ui.loaded[coll] = true; scheduleRender(); });
    }
  }, lokalModus);
  Promise.resolve(c.use('user')).then(async u => {
    if (!u) return;
    const kan = await u.can('data.write');
    if (kan === false) { ui.readOnly = true; scheduleRender(); }
  }).catch(() => {});
  Promise.resolve(c.use('sample')).then(s => { if (s) { ui.sample = s; scheduleRender(); } }).catch(() => {});
  Promise.resolve(c.use('downloads')).then(d => { if (d) { ui.downloads = d; scheduleRender(); } }).catch(() => {});
  for (const f of SV.oppstart) f(c);
}
function lokalModus() { ui.mode = 'local'; for (const c of COLLS) ui.loaded[c] = true; render(); }

/* ---------- tegning ---------- */
function syncStatus() {
  if (ui.mode === 'connecting') return ['wait', 'Kobler til'];
  if (ui.mode === 'timeout') return ['error', 'Ingen kontakt med lagringen'];
  if (ui.mode === 'error') return ['error', 'Lagringen svarer ikke'];
  if (ui.mode === 'local') return ['wait', 'Lagres ikke her'];
  if (Object.keys(pending).length) return ['saving', 'Lagrer'];
  return ['live', ui.readOnly ? 'Kun lesing' : 'Lagret'];
}
function renderChrome() {
  for (const a of document.querySelectorAll('#tabs a')) {
    if (a.getAttribute('href') === '#' + (ui.view === 'maling' ? 'kurser' : ui.view)) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  $('husNavn').textContent = (S.meta.hus && S.meta.hus.navn) || 'Huset';
  const n = liste('saker').filter(s => s.status !== 'løst').length;
  const b = $('sakAntall'); b.textContent = n ? String(n) : ''; b.hidden = !n;
  const vn = oppgaver().filter(o => o.f && o.f.niva !== 'senere').length;
  const vb = $('vedAntall'); vb.textContent = vn ? String(vn) : ''; vb.hidden = !vn;
  const [st, txt] = syncStatus(); const s = $('sync'); s.dataset.s = st; s.textContent = txt;
}
function render() {
  if (ui.raf) { cancelAnimationFrame(ui.raf); ui.raf = 0; }
  ui.dirty = false;
  const view = $('view');
  const a = document.activeElement; const fid = a && view.contains(a) ? a.id : '';
  const fn = { oversikt: vOversikt, kurser: vKurser, rom: vRom, saker: vSaker, vedlikehold: vVedlikehold, maling: vMaling, ai: vAi, ...SV.views }[ui.view] || vOversikt;
  const nodes = [ui.mode === 'local' ? h('p', { class: 'banner', text: 'Denne visningen lagrer ikke endringer. Åpne siden i Claude for å lagre.' }) : null, klar() ? fn() : vLaster()].flat(Infinity).filter(Boolean);
  view.replaceChildren(...nodes);
  renderChrome();
  if (ui.sisteView !== ui.view) {
    ui.sisteView = ui.view;
    const t = $('tabs'), cur = t.querySelector('[aria-current]');
    if (cur) t.scrollLeft = cur.offsetLeft - t.offsetLeft - (t.clientWidth - cur.offsetWidth) / 2;
  }
  if (fid) { const el = $(fid); if (el && el !== document.activeElement) el.focus({ preventScroll: true }); }
}
function scheduleRender() {
  if (ui.laas) { ui.dirty = true; renderChrome(); return; }
  const a = document.activeElement;
  if (a && $('view').contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox') { ui.dirty = true; renderChrome(); return; }
  if (!ui.raf) ui.raf = requestAnimationFrame(render);
}
function ruteFraHash() { const hsh = location.hash.replace(/^#/, ''); ui.view = VIEWS.includes(hsh) ? hsh : 'oversikt'; }
function go(view, pre) {
  if (pre) pre();
  if (location.hash === '#' + view) { ui.view = view; render(); }
  else { ui.keep = true; location.hash = view; }
  window.scrollTo(0, 0);
}
function vLaster() {
  const sen = ui.mode === 'timeout';
  return h('div', { class: 'empty' },
    h('h2', { text: sen ? 'Får ikke kontakt med lagringen ennå' : 'Henter huset' }),
    h('p', { text: sen ? 'Siden prøver videre av seg selv. Kurser, rom og saker dukker opp her så snart lagringen svarer.' : 'Kurser, rom og saker dukker opp her om et øyeblikk.' }));
}
function sev(a) { return h('span', { class: 'sev', dataset: { a: a || 'lav' }, text: a || 'lav' }); }
function bar(ratio, niva) {
  return h('div', { class: 'bar', role: 'img', 'aria-label': Math.round(ratio * 100) + ' prosent av sikringen' },
    h('i', { class: niva, style: 'width:' + (Math.min(ratio, 1.25) / 1.25 * 100).toFixed(1) + '%' }), h('u'));
}
function fremdrift(n, av) {
  return h('div', { class: 'bar plain', role: 'img', 'aria-label': `${n} av ${av}` }, h('i', { class: 'ok', style: 'width:' + (av ? n / av * 100 : 0).toFixed(1) + '%' }), h('u'));
}

/* ---------- Oversikt ---------- */
function vOversikt() {
  const hus = S.meta.hus || {};
  const saker = liste('saker').filter(s => s.status !== 'løst').sort(sakSort);
  const kurser = liste('kurser'), punkter = liste('punkter');
  const elP = punkter.filter(p => erEl(p.type));
  const medKurs = elP.filter(p => p.kursId && S.kurser[p.kursId]);
  const montert = kurser.filter(k => k.status !== 'planlagt');
  const bekr = montert.filter(k => k.status === 'bekreftet');
  const tom = !liste('skap').length && !liste('rom').length && !liste('saker').length;
  const naa = oppgaver().filter(o => o.f && o.f.niva !== 'senere');
  const flagg = [];
  for (const k of kurser) {
    const l = last(k.id);
    if (k.ampere && l.a > k.ampere) flagg.push(`${kursTittel(k)}: ${fmtA(l.a)} hvis alt går samtidig, sikringen er på ${k.ampere} A.`);
    if (kabelSjekk(k)) flagg.push(`${kursTittel(k)}: ${k.ampere} A på ${nb(k.tverrsnitt)} mm² bør sjekkes.`);
    if (k.jord === 'nei') flagg.push(`${kursTittel(k)} er ujordet.`);
  }
  const ut = SV.hjemTopp();
  const husfakta = h('section', null,
    h('div', { class: 'vhead' },
      h('div', null, h('h2', { text: 'Husfakta' }),
        hus.fakta ? h('p', { class: 'pre lede', text: hus.fakta }) : h('p', { class: 'lede', text: 'Legg inn byggeår, konstruksjon og annet som er verdt å huske om huset.' })),
      rw(btn('Rediger husfakta', redigerHus))));
  if (tom) {
    ut.push(h('div', { class: 'empty' },
      h('h2', { text: 'Journalen er tom' }),
      h('ol', null,
        h('li', { text: 'Legg inn sikringsskapet og kursene slik de står i fortegnelsen i skapdøra.' }),
        h('li', { text: 'Legg inn rommene og punktene i hvert rom: stikk, lys, faste apparater, kraner og sluk.' }),
        h('li', { text: 'Slå av én sikring om gangen og merk hva som dør. Da vet du hva som faktisk henger på hver kurs.' })),
      rw(h('div', { class: 'acts' }, btn('Legg inn sikringsskap', () => redigerSkap(), 'primary'), btn('Legg inn rom', () => redigerRom()), btn('Ny sak', () => redigerSak())))));
    ut.push(SV.nodinfo(), husfakta);
    return ut;
  }
  ut.push(h('section', null,
    h('div', { class: 'vhead' }, h('div', null, h('h2', { text: 'Trenger oppmerksomhet' })), rw(btn('Ny sak', () => redigerSak()))),
    h('div', { class: 'sheet' },
      !saker.length && !naa.length && !flagg.length ? h('p', { class: 'sheet-empty', text: 'Ingenting som haster akkurat nå.' }) : null,
      saker.map((s, i) => sakRad(s, i === 0)),
      naa.map(o => h('button', { class: 'rad', type: 'button', onclick: () => go('vedlikehold') },
        h('span', { class: 'rad-main' }, h('b', { text: o.tittel || 'Uten tittel' }), h('span', { class: 'meta', text: 'Frist ' + fristTekst(o.f) + ' · ' + statusTekst(o.f).toLowerCase() })),
        h('span', { class: 'rad-side' }, h('span', { class: 'chip ' + (o.f.niva === 'forfalt' ? 'crit' : 'warn'), text: 'Vedlikehold' })))),
      flagg.map(t => h('button', { class: 'rad', type: 'button', onclick: () => go('kurser') }, h('span', { class: 'rad-main' }, h('b', { text: t })), h('span', { class: 'rad-side' }, h('span', { class: 'chip warn', text: 'Kurs' })))))));
  ut.push(SV.nodinfo());
  ut.push(h('section', null,
    h('div', { class: 'vhead' }, h('div', null, h('h2', { text: 'Kartlegging' })), h('a', { class: 'btn', href: '#kurser' }, 'Gå til kursene')),
    h('div', { class: 'sheet' },
      h('div', { class: 'stat' }, h('p', null, 'Kurser bekreftet ved å slå av sikringen: ', h('b', { text: `${bekr.length} av ${montert.length}` })), fremdrift(bekr.length, montert.length)),
      h('div', { class: 'stat' }, h('p', null, 'Elektriske punkter med kjent kurs: ', h('b', { text: `${medKurs.length} av ${elP.length}` })), fremdrift(medKurs.length, elP.length)),
      h('div', { class: 'stat' }, h('p', null, 'Lagt inn: ', h('b', { text: `${liste('rom').length} rom, ${punkter.length} punkter, ${kurser.length} kurser` })), h('span')))));
  ut.push(husfakta);
  return ut;
}
function sakRad(s, forste) {
  const r = S.rom[s.romId];
  return h('button', { class: 'rad sak-rad', type: 'button', style: forste ? 'border-top:0' : null, onclick: () => go('saker', () => { ui.sakId = s.id; nullDraft(); }) },
    sev(s.alvor),
    h('span', { class: 'rad-main' },
      h('b', { text: s.tittel || 'Uten tittel' }),
      h('span', { class: 'meta', text: [s.system, r && r.navn, `${(s.hypoteser || []).length} hypoteser`, `${(s.logg || []).length} i loggen`].filter(Boolean).join(' · ') }),
      s.nesteSteg ? h('span', { class: 'small', text: 'Neste: ' + s.nesteSteg }) : null),
    h('span', { class: 'rad-side' }, h('span', { class: 'chip' + (s.status === 'løst' ? ' ok' : s.status === 'pågår' ? ' accent' : ''), text: stor(s.status || 'åpen') })));
}

/* ---------- Kurser ---------- */
function vKurser() {
  if (ui.kartlegg && S.kurser[ui.kartlegg]) return vKartlegg(ui.kartlegg);
  ui.kartlegg = null;
  const skap = skapSortert();
  return [
    h('div', { class: 'vhead' },
      h('div', null, h('h1', { text: 'Sikringsskap og kurser' }),
        h('p', { class: 'lede', text: 'Kursfortegnelsen slik den faktisk er. Velg Kartlegg på en kurs, slå av sikringen og merk hva som dør.' })),
      h('div', { class: 'acts' }, h('a', { class: 'btn', href: '#maling' }, 'Jordfeilsjekk'), rw(btn('Nytt skap', () => redigerSkap())))),
    skap.length ? skap.map(vSkap) : h('div', { class: 'empty' },
      h('h2', { text: 'Ingen sikringsskap lagt inn' }),
      h('p', { text: 'Start med hovedskapet. Les av hovedsikring og jordfeilbryter, og legg inn kursene fra fortegnelsen i skapdøra.' }),
      rw(btn('Legg inn sikringsskap', () => redigerSkap(), 'primary')))
  ];
}
function vSkap(s) {
  const ks = kurserI(s.id);
  return h('section', { class: 'sheet' },
    h('header', { class: 'sheet-head' },
      h('div', { class: 'grow' },
        h('h2', { text: s.navn || 'Skap uten navn' }),
        h('p', { class: 'meta', text: [s.nett, s.hovedsikring ? `hovedsikring ${s.hovedsikring} A` : '', s.jfb ? `jordfeilbryter ${s.jfb}` : '', s.plassering].filter(Boolean).join(' · ') || 'Ingen detaljer lagt inn' }),
        s.notat ? h('p', { class: 'note', text: s.notat }) : null),
      rw(h('div', { class: 'acts' }, btn('Rediger', () => redigerSkap(s.id)), btn('Ny kurs', () => redigerKurs(null, s.id), 'primary')))),
    ks.length ? [
      h('div', { class: 'kurs kurs-h', 'aria-hidden': 'true' }, h('span', { text: 'Kurs' }), h('span', { text: 'Sikring' }), h('span', { text: 'Forbrukere' }), h('span', { text: 'Last, alt på samtidig' }), h('span')),
      ks.map(vKursRad)
    ] : h('p', { class: 'sheet-empty', text: 'Ingen kurser lagt inn i dette skapet.' }));
}
function vKursRad(k) {
  const l = last(k.id);
  const ratio = k.ampere ? l.a / k.ampere : 0;
  const niva = !k.ampere || !l.w ? '' : ratio > 1 ? 'crit' : ratio > 0.8 ? 'warn' : 'ok';
  const st = k.status || 'antatt';
  const kab = kabelSjekk(k);
  return h('div', { class: 'kurs', dataset: { st } },
    h('span', { class: 'tape', text: nrTekst(k) }),
    h('span', { class: 'brk', dataset: { st } }, h('i'), h('b', { text: sikringTekst(k) })),
    h('div', { class: 'kurs-main' },
      h('div', { class: 'kurs-navn' }, h('strong', { text: k.navn || 'Uten navn' }),
        h('span', { class: 'chip' + (st === 'bekreftet' ? ' ok' : st === 'planlagt' ? ' accent' : ''), text: stor(st) })),
      h('p', { class: 'meta', text: [k.tverrsnitt ? `${nb(k.tverrsnitt)} mm²` : 'kabel ukjent', jordTekst(k.jord), l.n ? `${l.n} ${l.n === 1 ? 'punkt' : 'punkter'}` : 'ingen punkter koblet'].join(' · ') }),
      l.navn.length ? h('p', { class: 'forbr', text: l.navn.join(', ') }) : null,
      k.notat ? h('p', { class: 'note', text: k.notat }) : null,
      kab ? h('p', { class: 'flag warn', text: kab }) : null,
      k.jord === 'nei' ? h('p', { class: 'flag warn', text: 'Kursen er ujordet.' }) : null),
    h('div', { class: 'kurs-last' }, l.w ? [
      k.ampere ? bar(ratio, niva) : null,
      h('p', { class: 'lasttxt' }, h('b', { text: fmtA(l.a) }), k.ampere ? ` av ${k.ampere} A` : '', h('span', { class: 'dim', text: ` · ${fmtW(l.w)}` }))
    ] : h('p', { class: 'dim small', text: 'Ingen effekt lagt inn' })),
    h('div', { class: 'kurs-act' }, rw([
      st !== 'planlagt' ? btn('Kartlegg', () => { ui.kartlegg = k.id; render(); window.scrollTo(0, 0); }) : null,
      btn('Rediger', () => redigerKurs(k.id), 'ghost')])));
}
function vKartlegg(kid) {
  const k = S.kurser[kid];
  const pts = liste('punkter').filter(p => erEl(p.type));
  const mine = pts.filter(p => p.kursId === kid).length;
  const rom = romSortert();
  const ferdig = () => {
    if (k.status !== 'bekreftet') { write('kurser', kid, { ...clone(k), status: 'bekreftet' }); toast(kursKort(k) + ' er merket som bekreftet.'); }
    ui.kartlegg = null; render(); window.scrollTo(0, 0);
  };
  return [
    h('section', { class: 'kart-top' },
      h('p', { class: 'eyebrow', text: 'Kartlegger' }),
      h('h1', null, h('span', { class: 'tape big', text: nrTekst(k) }), ' ', k.navn || 'Uten navn'),
      h('p', { class: 'lede', text: 'Slå av denne sikringen. Gå gjennom huset og trykk på alt som er dødt. Trykk en gang til for å angre.' }),
      h('div', { class: 'acts' },
        rw(btn(k.status === 'bekreftet' ? 'Ferdig' : 'Ferdig, kursen er kartlagt', ferdig, 'primary')),
        btn('Lukk uten å bekrefte', () => { ui.kartlegg = null; render(); window.scrollTo(0, 0); }),
        h('span', { class: 'dim small', text: `${mine} ${mine === 1 ? 'punkt' : 'punkter'} på kursen` }))),
    rom.length ? grupperEtasje(rom).map(([et, rs]) => h('section', null,
      h('h2', { class: 'etasje', text: et }),
      rs.map(r => h('div', { class: 'kart-rom' },
        h('h3', { text: r.navn + (r.del === 'Utleiedel' && !/utleie/i.test(r.navn || '') ? ' (utleiedel)' : '') }),
        h('div', { class: 'toggles' },
          pts.filter(p => p.romId === r.id).sort(navnSort).map(p => vToggle(p, kid)),
          rw(h('button', { class: 'pt-add', type: 'button', onclick: () => redigerPunkt(null, { romId: r.id, kursId: kid, bekreftet: true }) }, '+ Punkt'))))))) :
      h('div', { class: 'empty' }, h('h2', { text: 'Ingen rom ennå' }), h('p', { text: 'Legg inn rommene først, så kan du merke punktene etter hvert som du går runden.' })),
    rw(h('div', null, btn('Nytt rom', () => redigerRom())))
  ];
}
function vToggle(p, kid) {
  const on = p.kursId === kid;
  const annen = !on && p.kursId && S.kurser[p.kursId];
  return h('button', {
    class: 'pt-toggle', type: 'button', 'aria-pressed': String(on), disabled: ui.readOnly,
    onclick: () => { const d = clone(S.punkter[p.id]); if (on) { d.kursId = ''; d.bekreftet = false; } else { d.kursId = kid; d.bekreftet = true; } write('punkter', p.id, d); }
  }, h('i'), h('span', null, h('b', { text: p.navn || 'Uten navn' }),
    h('small', { text: on ? 'Dødt nå, hører til denne kursen' : annen ? 'Står på ' + kursKort(annen) : (p.type || 'Punkt') })));
}

/* ---------- Rom ---------- */
function vRom() {
  const rom = romSortert();
  return [
    h('div', { class: 'vhead' },
      h('div', null, h('h1', { text: 'Rom og punkter' }),
        h('p', { class: 'lede', text: 'Alt som er verdt å finne igjen: stikk, lys, faste apparater, kraner og sluk.' })),
      h('div', { class: 'acts' },
        h('label', { class: 'inline' }, h('input', { type: 'checkbox', id: 'bareUkjent', checked: ui.bareUkjent, onchange: e => { ui.bareUkjent = e.target.checked; render(); } }), 'Bare uten kjent kurs'),
        rw(btn('Nytt rom', () => redigerRom())))),
    rom.length ? grupperEtasje(rom).map(([et, rs]) => h('section', null, h('h2', { class: 'etasje', text: et }), rs.map(vRomArk))) :
      h('div', { class: 'empty' }, h('h2', { text: 'Ingen rom lagt inn' }),
        h('p', { text: 'Legg inn ett rom om gangen, og punktene i rommet etter hvert som du finner dem.' }),
        rw(btn('Legg inn rom', () => redigerRom(), 'primary')))
  ];
}
function vRomArk(r) {
  const tIx = p => { const i = TYPER.findIndex(t => t[0] === p.type); return i < 0 ? TYPER.length : i; };
  let ps = liste('punkter').filter(p => p.romId === r.id).sort((a, b) => (tIx(a) - tIx(b)) || navnSort(a, b));
  const alle = ps.length;
  if (ui.bareUkjent) ps = ps.filter(p => erEl(p.type) && !(p.kursId && S.kurser[p.kursId]));
  return h('div', { class: 'sheet' },
    h('header', { class: 'sheet-head' },
      h('div', { class: 'grow' },
        h('div', { class: 'chips' }, h('h3', { text: r.navn || 'Rom uten navn' }), r.del === 'Utleiedel' ? h('span', { class: 'chip accent', text: 'Utleiedel' }) : null),
        r.notat ? h('p', { class: 'note', text: r.notat }) : null),
      rw(h('div', { class: 'acts' }, btn('Rediger', () => redigerRom(r.id), 'ghost'), btn('Nytt punkt', () => redigerPunkt(null, { romId: r.id }))))),
    ps.length ? ps.map(vPunktRad) : h('p', { class: 'sheet-empty', text: alle && ui.bareUkjent ? 'Alle elektriske punkter her har kjent kurs.' : 'Ingen punkter lagt inn.' }));
}
function vPunktRad(p) {
  const k = S.kurser[p.kursId];
  const side = erEl(p.type)
    ? (k ? [h('span', { class: 'chip' + (k.status === 'planlagt' ? ' accent' : ''), text: kursKort(k) }), p.bekreftet ? h('span', { class: 'chip ok', text: 'Testet' }) : null]
      : h('span', { class: 'chip warn', text: 'Ukjent kurs' }))
    : null;
  const inn = [
    h('span', { class: 'rad-main' },
      h('b', { text: p.navn || 'Uten navn' }),
      h('span', { class: 'meta', text: [p.type || 'Annet', p.watt ? fmtW(p.watt) : '', p.notat].filter(Boolean).join(' · ') })),
    h('span', { class: 'rad-side' }, side)];
  return ui.readOnly ? h('div', { class: 'rad' }, inn) : h('button', { class: 'rad', type: 'button', onclick: () => redigerPunkt(p.id) }, inn);
}

/* ---------- Saker ---------- */
function nullDraft() { ui.draft = { hyp: '', loggTekst: '', loggType: 'Observasjon', loggDato: '' }; }
function vSaker() {
  if (ui.sakId && S.saker[ui.sakId]) return vSak(ui.sakId);
  ui.sakId = null;
  const alle = liste('saker').sort(sakSort);
  const vis = alle.filter(s => ui.visLoste || s.status !== 'løst');
  const loste = alle.length - alle.filter(s => s.status !== 'løst').length;
  return [
    h('div', { class: 'vhead' },
      h('div', null, h('h1', { text: 'Saker' }),
        h('p', { class: 'lede', text: 'Én sak per problem. Skriv ned symptomet, hva du tror det kommer av, og hva du har målt og sett.' })),
      h('div', { class: 'acts' },
        loste ? h('label', { class: 'inline' }, h('input', { type: 'checkbox', id: 'visLoste', checked: ui.visLoste, onchange: e => { ui.visLoste = e.target.checked; render(); } }), `Vis løste (${loste})`) : null,
        rw(btn('Ny sak', () => redigerSak(), 'primary')))),
    vis.length ? h('div', { class: 'sheet' }, vis.map((s, i) => sakRad(s, i === 0))) :
      h('div', { class: 'empty' }, h('h2', { text: alle.length ? 'Ingen åpne saker' : 'Ingen saker ennå' }),
        h('p', { text: 'Opprett en sak når noe ikke virker som det skal: en sikring som går, fukt, lukt, lyder eller noe som lekker.' }),
        rw(btn('Ny sak', () => redigerSak(), 'primary')))
  ];
}
function vSak(id) {
  const s = S.saker[id];
  const r = S.rom[s.romId];
  const d = ui.draft;
  const hyp = s.hypoteser || [];
  const logg = (s.logg || []).map((x, i) => ({ ...x, i })).sort((a, b) => String(b.dato || '').localeCompare(String(a.dato || '')) || (b.i - a.i));
  const leggHyp = () => {
    const t = d.hyp.trim(); if (!t) return;
    endreSak(id, x => { (x.hypoteser = x.hypoteser || []).push({ id: nyId(), tekst: t, status: 'åpen' }); });
    d.hyp = ''; render();
  };
  const leggLogg = () => {
    const t = d.loggTekst.trim(); if (!t) { toast('Skriv hva du så eller målte.'); return; }
    endreSak(id, x => { (x.logg = x.logg || []).push({ id: nyId(), dato: d.loggDato || today(), type: d.loggType || 'Observasjon', tekst: t }); });
    d.loggTekst = ''; render();
  };
  return [
    h('div', null, h('button', { class: 'btn ghost back', type: 'button', onclick: () => { ui.sakId = null; render(); window.scrollTo(0, 0); } }, '← Alle saker')),
    h('section', { class: 'sheet' },
      h('header', { class: 'sheet-head' },
        h('div', { class: 'grow' },
          h('div', { class: 'chips' }, sev(s.alvor), h('span', { class: 'chip', text: s.system || 'Annet' }), r ? h('span', { class: 'chip', text: r.navn }) : null,
            ui.readOnly ? h('span', { class: 'chip', text: stor(s.status || 'åpen') }) : null),
          h('h1', { text: s.tittel || 'Uten tittel' }),
          h('p', { class: 'meta', text: `Opprettet ${fmtDato(s.opprettet)} · sist endret ${fmtDato(s.oppdatert)}` })),
        rw(h('div', { class: 'acts' },
          h('label', { class: 'inline' }, 'Status',
            h('select', { id: 'sak_status', value: s.status || 'åpen', onchange: e => { const v = e.target.value; endreSak(id, x => { x.status = v; }); render(); } }, SAKSTATUS.map(x => h('option', { value: x }, stor(x))))),
          btn('Rediger', () => redigerSak(id))))),
      h('div', { class: 'blk' }, h('h3', { text: 'Symptom' }), h('p', { class: 'pre', text: s.symptom || 'Ikke beskrevet.' })),
      h('div', { class: 'blk' }, h('h3', { text: 'Neste steg' }), h('p', { class: 'pre', text: s.nesteSteg || 'Ikke bestemt.' }))),
    h('section', null,
      h('h2', { text: 'Hypoteser' }),
      h('div', { class: 'sheet' },
        hyp.length ? hyp.map((x, i) => h('div', { class: 'hyp', dataset: { s: x.status || 'åpen' }, style: i === 0 ? 'border-top:0' : null },
          ui.readOnly ? h('span', { class: 'chip', text: stor(x.status || 'åpen') }) :
            h('button', { type: 'button', class: 'btn mini hypst', title: 'Bytt status', onclick: () => endreSak(id, y => { const z = y.hypoteser[i]; z.status = HYPSTATUS[(HYPSTATUS.indexOf(z.status || 'åpen') + 1) % HYPSTATUS.length]; }) }, stor(x.status || 'åpen')),
          h('p', { text: x.tekst }),
          rw(slettKnapp(() => endreSak(id, y => { y.hypoteser.splice(i, 1); }), 'Fjern', 'mini')))) :
          h('p', { class: 'sheet-empty', style: 'border-top:0', text: 'Ingen hypoteser ennå. Skriv ned hva du tror kan være årsaken, så kan du krysse dem av etter hvert.' }),
        rw(h('form', { class: 'addrow', onsubmit: e => { e.preventDefault(); leggHyp(); } },
          h('input', { type: 'text', id: 'hyp_ny', placeholder: 'Mulig årsak', value: d.hyp, autocomplete: 'off', oninput: e => { d.hyp = e.target.value; } }),
          h('button', { type: 'submit', class: 'btn' }, 'Legg til'))))),
    h('section', null,
      h('h2', { text: 'Logg' }),
      h('div', { class: 'sheet' },
        rw(h('div', { class: 'logg-ny', style: 'border-top:0' },
          h('input', { type: 'date', id: 'logg_dato', 'aria-label': 'Dato', value: d.loggDato || today(), oninput: e => { d.loggDato = e.target.value; } }),
          h('select', { id: 'logg_type', 'aria-label': 'Type', value: d.loggType, onchange: e => { d.loggType = e.target.value; } }, LOGGTYPER.map(x => h('option', { value: x }, x))),
          h('span'),
          h('textarea', { id: 'logg_tekst', rows: 2, placeholder: 'Hva så, målte eller gjorde du?', value: d.loggTekst, oninput: e => { d.loggTekst = e.target.value; } }),
          h('div', { class: 'acts' }, btn('Loggfør', leggLogg, 'primary')))),
        logg.length ? logg.map(x => h('div', { class: 'logg' },
          h('time', { text: fmtDato(x.dato) }),
          h('div', { class: 'rad-main' }, h('span', { class: 'meta', text: x.type || 'Notat' }), h('p', { class: 'pre', text: x.tekst })),
          rw(slettKnapp(() => endreSak(id, y => { y.logg.splice(x.i, 1); }), 'Fjern', 'mini')))) :
          h('p', { class: 'sheet-empty', text: 'Ingenting loggført ennå.' }))),
    vAiBoks(id),
    rw(h('div', null, slettKnapp(() => { remove('saker', id); ui.sakId = null; render(); toast('Saken er slettet.'); }, 'Slett saken')))
  ];
}
function vAiBoks(id) {
  if (!ui.sample) return h('section', null, h('h2', { text: 'Spør en AI om saken' }),
    h('p', { class: 'lede' }, 'Kopier journalen under ', h('a', { href: '#ai' }, 'For AI'), ' og lim den inn sammen med spørsmålet ditt.'));
  const st = ui.ai[id];
  const jobber = st && (st.status === 'tenker' || st.status === 'skriver');
  return h('section', null,
    h('h2', { text: 'Spør Claude om saken' }),
    h('p', { class: 'lede', text: 'Claude får denne saken og resten av journalen, og foreslår hva du bør teste videre. Svaret bruker av din egen Claude-kvote.' }),
    h('div', { class: 'acts' },
      jobber ? btn('Stopp', () => { if (st.ctl) st.ctl.abort(); }) : btn(st && st.tekst ? 'Spør på nytt' : 'Foreslå neste steg', () => sporClaude(id), 'primary')),
    st ? h('div', { class: 'sheet' },
      h('div', { class: 'blk', style: 'border-top:0' },
        h('pre', { class: 'ai-out', id: 'ai_out', text: st.tekst || (jobber ? 'Tenker …' : '') }),
        st.feil ? h('p', { class: 'flag warn', text: st.feil }) : null,
        st.kuttet ? h('p', { class: 'flag warn', text: 'Svaret ble kuttet. Spør om mindre om gangen.' }) : null,
        st.status === 'ferdig' && st.tekst ? h('div', { class: 'acts' },
          rw(btn('Legg svaret i loggen', () => { const t = st.tekst; endreSak(id, x => { (x.logg = x.logg || []).push({ id: nyId(), dato: today(), type: 'Notat', tekst: 'Forslag fra Claude:\n' + t }); }); delete ui.ai[id]; render(); toast('Lagt i loggen.'); })),
          btn('Fjern svaret', () => { delete ui.ai[id]; render(); }, 'ghost')) : null)) : null);
}
function byggSporsmal(id) {
  const s = S.saker[id];
  return [
    'Du hjelper en huseier i Norge med å feilsøke et problem i eget hus. Svar på norsk, kort og konkret.',
    'Bygg bare på opplysningene under. Si fra hvis en måling eller opplysning mangler. Si tydelig når noe krever autorisert elektriker eller rørlegger, og foreslå ikke at eieren gjør slikt arbeid selv.',
    'Svar i dette formatet, uten annen innledning:',
    'Mest sannsynlig årsak: (1–2 setninger, og hvor sikker du er)',
    'Neste steg: (inntil 4 nummererte, konkrete tester eller målinger i den rekkefølgen de bør gjøres, med hva hvert resultat betyr)',
    'Stopp og ring fagperson hvis: (1–2 punkter)',
    '',
    'SAKEN DET GJELDER: ' + (s.tittel || ''),
    '',
    'HELE HUSJOURNALEN:',
    byggEksport(S, { medLoste: false })
  ].join('\n');
}
async function sporClaude(id) {
  const st = ui.ai[id] = { status: 'tenker', tekst: '' };
  const ctl = st.ctl = new AbortController();
  render();
  try {
    const r = await ui.sample(byggSporsmal(id), {
      signal: ctl.signal, cache: false,
      onText: ({ text }) => { st.status = 'skriver'; st.tekst = text; const el = $('ai_out'); if (el && ui.sakId === id) el.textContent = text; }
    });
    st.tekst = r.text; st.status = 'ferdig'; st.kuttet = !!r.truncated;
  } catch (e) {
    const code = e && e.code;
    if (code === 'cancelled') st.status = st.tekst ? 'ferdig' : 'av';
    else if (['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'].includes(code)) { ui.sample = null; delete ui.ai[id]; toast('Claude er ikke tilgjengelig i denne visningen.'); }
    else {
      st.status = 'feil'; st.tekst = code === 'refused' ? '' : ((e && e.text) || st.tekst);
      st.feil = code === 'rate_limited' ? 'For mange spørsmål på kort tid. Prøv igjen om litt.' : code === 'session_expired' ? 'Du må logge inn på nytt.' : code === 'refused' ? 'Claude svarte ikke på dette. Prøv å endre på saken.' : 'Noe gikk galt underveis. Prøv igjen.';
    }
  }
  delete st.ctl;
  if (ui.ai[id] === st && st.status === 'av') delete ui.ai[id];
  render();
}

/* ---------- Vedlikehold ---------- */
function parseIso(s) { const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(s || ''); return m ? { y: +m[1], m: +m[2], d: m[3] ? +m[3] : 1 } : null; }
function isoDato(y, m, d) { return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'); }
function dagerIMnd(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
function dagerMellom(a, b) { const A = parseIso(a), B = parseIso(b); return Math.round((Date.UTC(B.y, B.m - 1, B.d) - Date.UTC(A.y, A.m - 1, A.d)) / 86400000); }
function leggTil(dato, n, enhet) {
  const p = parseIso(dato); if (!p) return '';
  if (enhet === 'uker') { const t = new Date(Date.UTC(p.y, p.m - 1, p.d + 7 * n)); return isoDato(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()); }
  const tot = p.y * 12 + (p.m - 1) + (enhet === 'år' ? 12 * n : n);
  const y = Math.floor(tot / 12), m = tot % 12 + 1;
  return isoDato(y, m, Math.min(p.d, dagerIMnd(y, m)));
}
function sistUtfort(t) { let s = ''; for (const x of t.historikk || []) if (x.dato && x.dato > s) s = x.dato; return s; }
/* Neste frist for en fast jobb. Ren funksjon av oppgaven og dagens dato.
   Med fast måned (bare for intervaller i hele år) er fristen ut den måneden, og en jobb
   som gjøres litt for tidlig eller for sent blir stående i samme måned året etter. */
function frist(t, idag) {
  const n = Math.round(Number(t.antall)) || 0, enhet = t.enhet || 'år';
  if (t.engang || n < 1) return null;
  const nu = parseIso(idag), sist = sistUtfort(t), mnd = enhet === 'år' ? (Number(t.maaned) || 0) : 0;
  let dato = '';
  if (mnd) {
    let fra;
    if (sist) fra = parseIso(leggTil(leggTil(sist, n, 'år'), -6, 'måneder'));
    else if (n === 1) fra = nu;
    else return null;
    const y = fra.m > mnd ? fra.y + 1 : fra.y;
    dato = isoDato(y, mnd, dagerIMnd(y, mnd));
  } else if (sist) dato = leggTil(sist, n, enhet);
  else return null;
  const d = dagerMellom(idag, dato);
  const dager = enhet === 'uker' ? 7 * n : enhet === 'måneder' ? 30.44 * n : 365.25 * n;
  const vindu = Math.max(7, Math.min(90, Math.round(dager * 0.15)));
  const p = parseIso(dato);
  const denneMnd = !!mnd && p.y === nu.y && p.m === nu.m;
  return { dato, hele: !!mnd, d, denneMnd, niva: d < 0 ? 'forfalt' : (denneMnd || d <= vindu) ? 'snart' : 'senere' };
}
function relTid(n) { n = Math.abs(n); if (n === 1) return '1 dag'; if (n < 14) return n + ' dager'; if (n < 60) return Math.round(n / 7) + ' uker'; if (n < 730) return Math.round(n / 30.44) + ' måneder'; return Math.round(n / 365.25) + ' år'; }
function fristTekst(f) { const p = parseIso(f.dato); return f.hele ? MND_KORT[p.m - 1] + ' ' + p.y : fmtDato(f.dato); }
function statusTekst(f) {
  if (f.niva === 'forfalt') return relTid(f.d) + ' over fristen';
  if (f.denneMnd) return 'Denne måneden';
  return f.d === 0 ? 'I dag' : 'Om ' + relTid(f.d);
}
function intervallTekst(t) {
  const n = Math.round(Number(t.antall)) || 0, e = t.enhet || 'år';
  if (n < 1) return 'Uten intervall';
  const ord = e === 'år' ? ['Hvert år', `Hvert ${n}. år`] : e === 'måneder' ? ['Hver måned', `Hver ${n}. måned`] : ['Hver uke', `Hver ${n}. uke`];
  return (n === 1 ? ord[0] : ord[1]) + (e === 'år' && t.maaned ? ', i ' + MND[t.maaned - 1] : '');
}
function oppgaver() {
  const idag = today();
  const rang = o => !o.f ? 3 : o.f.niva === 'forfalt' ? 0 : o.f.niva === 'snart' ? 1 : 2;
  return liste('vedlikehold').filter(t => !t.engang).map(t => ({ ...t, f: frist(t, idag) }))
    .sort((a, b) => (rang(a) - rang(b)) || (a.f && b.f ? a.f.dato.localeCompare(b.f.dato) : 0) || String(a.tittel || '').localeCompare(String(b.tittel || ''), 'nb'));
}
function utfortListe() {
  const ut = [];
  for (const t of liste('vedlikehold')) (t.historikk || []).forEach((x, i) => ut.push({ ...x, i, oppgId: t.id, tittel: t.tittel, kategori: t.kategori }));
  return ut.sort((a, b) => String(b.dato || '').localeCompare(String(a.dato || '')));
}
function vVedlikehold() {
  const alle = oppgaver();
  const utfort = utfortListe();
  const vis = ui.alleUtfort ? utfort : utfort.slice(0, 8);
  const gruppe = (tittel, rader, hint) => rader.length ? h('section', null,
    h('h2', { text: tittel }), hint ? h('p', { class: 'lede small', text: hint }) : null,
    h('div', { class: 'sheet' }, rader.map(vOppgave))) : null;
  return [
    h('div', { class: 'vhead' },
      h('div', null, h('h1', { text: 'Vedlikehold' }),
        h('p', { class: 'lede', text: 'Jobber som kommer igjen. Fristen regnes fra sist jobben ble gjort, og alt du krysser av havner i historikken nederst.' })),
      rw(h('div', { class: 'acts' }, btn('Logg utført arbeid', loggArbeid), btn('Ny oppgave', () => redigerOppgave(), 'primary')))),
    alle.length ? null : h('div', { class: 'empty' },
      h('h2', { text: 'Ingen faste jobber ennå' }),
      h('p', { text: 'Legg inn det som må gjøres med jevne mellomrom: maling, takrenner, filtre og batterier. Sett hvor ofte, så regner journalen ut neste frist.' }),
      rw(btn('Ny oppgave', () => redigerOppgave(), 'primary'))),
    alle.some(o => o.f) ? vAarshjul(alle) : null,
    gruppe('Bør gjøres nå', alle.filter(o => o.f && o.f.niva !== 'senere')),
    gruppe('Senere', alle.filter(o => o.f && o.f.niva === 'senere')),
    gruppe('Uten dato', alle.filter(o => !o.f), 'Disse har ingen frist, fordi det ikke er registrert når de sist ble gjort. Trykk Utført og velg datoen, også om det er lenge siden.'),
    h('section', null,
      h('h2', { text: 'Utført' }),
      utfort.length ? h('div', { class: 'sheet' }, vis.map(vUtfortRad),
        utfort.length > 8 ? h('div', { class: 'fot' }, btn(ui.alleUtfort ? 'Vis færre' : `Vis alle ${utfort.length}`, () => { ui.alleUtfort = !ui.alleUtfort; render(); }, 'ghost')) : null) :
        h('p', { class: 'lede small', text: 'Ingenting registrert ennå. Bruk Logg utført arbeid for engangsjobber som ikke skal gjentas.' }))
  ];
}
function vAarshjul(alle) {
  const idag = today(), nu = parseIso(idag), base = nu.y * 12 + (nu.m - 1);
  const mnd = Array.from({ length: 12 }, () => []);
  for (const o of alle) {
    if (!o.f) continue;
    const n = Math.max(1, Math.round(Number(o.antall)) || 1), enhet = o.enhet || 'år';
    let forfalt = o.f.niva === 'forfalt', d = forfalt ? idag : o.f.dato;
    for (let k = 0; k < 60; k++) {
      const p = parseIso(d), ix = p.y * 12 + (p.m - 1) - base;
      if (ix > 11) break;
      if (ix >= 0) mnd[ix].push(forfalt ? 'crit' : '');
      forfalt = false; d = leggTil(d, n, enhet);
    }
  }
  const sum = mnd.reduce((a, m) => a + m.length, 0);
  return h('section', null,
    h('h2', { text: 'De neste 12 månedene' }),
    h('div', { class: 'sheet aarsark' },
      h('div', { class: 'aar', role: 'img', 'aria-label': `${sum} jobber fordelt på de neste 12 månedene` },
        mnd.map((m, i) => {
          const mi = (nu.m - 1 + i) % 12, y = nu.y + Math.floor((nu.m - 1 + i) / 12);
          return h('div', { class: 'aar-m' + (i === 0 ? ' naa' : '') },
            h('div', { class: 'aar-stack' }, m.slice(0, 5).map(c => h('i', { class: c })), m.length > 5 ? h('small', { text: '+' + (m.length - 5) }) : null),
            h('b', { text: MND_KORT[mi] }),
            h('small', { text: i === 0 || mi === 0 ? String(y) : ' ' }));
        })),
      h('p', { class: 'small dim', text: 'Én strek per jobb. Røde streker er jobber som har gått over fristen.' })));
}
function vOppgave(o) {
  const f = o.f, sist = sistUtfort(o), r = S.rom[o.romId];
  return h('div', { class: 'oppg' },
    h('span', { class: 'oppg-frist' + (f ? '' : ' dim'), text: f ? fristTekst(f) : 'uten dato' }),
    h('div', { class: 'rad-main' },
      h('div', { class: 'kurs-navn' }, h('strong', { text: o.tittel || 'Uten tittel' }),
        f ? h('span', { class: 'chip ' + (f.niva === 'forfalt' ? 'crit' : f.niva === 'snart' ? 'warn' : ''), text: statusTekst(f) }) : null,
        o.forslag ? h('span', { class: 'chip accent', text: 'Forslag' }) : null),
      h('p', { class: 'meta', text: [o.kategori, r && r.navn, intervallTekst(o), sist ? 'sist ' + fmtDato(sist) : 'ikke registrert utført'].filter(Boolean).join(' · ') }),
      o.notat ? h('p', { class: 'note', text: o.notat }) : null),
    h('div', { class: 'kurs-act' }, rw([btn('Utført', () => registrerUtfort(o.id)), btn('Rediger', () => redigerOppgave(o.id), 'ghost')])));
}
function vUtfortRad(x) {
  return h('div', { class: 'logg' },
    h('time', { text: fmtDato(x.dato) }),
    h('div', { class: 'rad-main' },
      h('b', { text: x.tittel || 'Uten tittel' }),
      h('span', { class: 'meta', text: [x.kategori, x.kostnad ? nb(x.kostnad) + ' kr' : ''].filter(Boolean).join(' · ') }),
      x.notat ? h('p', { class: 'pre', text: x.notat }) : null),
    rw(slettKnapp(() => {
      const t = clone(S.vedlikehold[x.oppgId] || {});
      (t.historikk = t.historikk || []).splice(x.i, 1);
      if (t.engang && !t.historikk.length) remove('vedlikehold', x.oppgId); else write('vedlikehold', x.oppgId, t);
    }, 'Fjern', 'mini')));
}
function registrerUtfort(id) {
  const t = S.vedlikehold[id]; if (!t) return;
  openForm({
    title: 'Utført: ' + (t.tittel || ''), values: { dato: today() },
    fields: [
      { key: 'dato', label: 'Når ble det gjort?', type: 'date', required: true, hint: 'Velg en tidligere dato hvis du registrerer i etterkant.' },
      { key: 'notat', label: 'Notat', type: 'textarea', rows: 2, hint: 'Produkt, farge, mengde eller hvem som gjorde jobben.' },
      { key: 'kostnad', label: 'Kostnad (kr)', type: 'number' }],
    onSave: v => {
      const x = clone(S.vedlikehold[id]);
      (x.historikk = x.historikk || []).push({ id: nyId(), dato: v.dato, notat: v.notat, kostnad: v.kostnad });
      delete x.forslag;
      write('vedlikehold', id, x);
      const f = frist(x, today());
      toast(f ? 'Registrert. Neste frist ' + fristTekst(f) + '.' : 'Registrert.');
    }
  });
}
function stedValg() { return [['', 'Hele huset'], ...romSortert().map(r => [r.id, r.navn])]; }
function redigerOppgave(id) {
  const old = id ? S.vedlikehold[id] : {};
  const harHist = (old.historikk || []).length > 0;
  openForm({
    title: id ? 'Rediger oppgave' : 'Ny vedlikeholdsoppgave',
    values: id ? { ...old, maaned: old.maaned ? String(old.maaned) : '' } : { kategori: 'Utvendig', antall: 1, enhet: 'år', maaned: '', romId: '' },
    fields: [
      { key: 'tittel', label: 'Hva skal gjøres?', required: true, placeholder: 'Male østveggen' },
      { key: 'kategori', label: 'Kategori', type: 'select', options: KATEGORIER, half: true },
      { key: 'romId', label: 'Sted', type: 'select', half: true, options: stedValg() },
      { key: 'antall', label: 'Gjentas etter', type: 'number', required: true, half: true },
      { key: 'enhet', label: 'Enhet', type: 'select', half: true, options: ['uker', 'måneder', 'år'] },
      { key: 'maaned', label: 'Fast måned', type: 'select', options: [['', 'Ingen, regn fra sist utført'], ...MND.map((m, i) => [String(i + 1), stor(m)])], hint: 'For jobber som gjentas i hele år og hører til en årstid, som takrenner i november.' },
      id ? null : { key: 'sist', label: 'Sist utført', type: 'date', hint: 'La stå tom hvis du ikke vet. En omtrentlig dato er bedre enn ingen.' },
      { key: 'notat', label: 'Notat', type: 'textarea', rows: 2, hint: 'Produkt, farge, filtertype eller hvor du kjøper det.' }].filter(Boolean),
    onSave: v => {
      const d = { ...clone(old), tittel: v.tittel, kategori: v.kategori, romId: v.romId, antall: Math.max(1, Math.round(v.antall)), enhet: v.enhet, maaned: v.maaned ? Number(v.maaned) : null, notat: v.notat, historikk: clone(old.historikk || []) };
      delete d.forslag;
      if (!id && v.sist) d.historikk.push({ id: nyId(), dato: v.sist, notat: '', kostnad: null });
      write('vedlikehold', id || nyId(), d);
    },
    onDelete: id ? () => {
      if (harHist) { write('vedlikehold', id, { ...clone(old), engang: true }); toast('Oppgaven er fjernet. Historikken står igjen under Utført.'); }
      else { remove('vedlikehold', id); toast('Oppgaven er slettet.'); }
    } : null
  });
}
function loggArbeid() {
  openForm({
    title: 'Logg utført arbeid', values: { kategori: 'Innvendig', dato: today(), romId: '' },
    fields: [
      { key: 'tittel', label: 'Hva ble gjort?', required: true, placeholder: 'Byttet hovedkran' },
      { key: 'kategori', label: 'Kategori', type: 'select', options: KATEGORIER, half: true },
      { key: 'romId', label: 'Sted', type: 'select', half: true, options: stedValg() },
      { key: 'dato', label: 'Dato', type: 'date', required: true, half: true },
      { key: 'kostnad', label: 'Kostnad (kr)', type: 'number', half: true },
      { key: 'notat', label: 'Notat', type: 'textarea', rows: 3, hint: 'Hvem som gjorde jobben, hva som ble brukt, og hvor dokumentasjonen ligger.' }],
    onSave: v => write('vedlikehold', nyId(), { engang: true, tittel: v.tittel, kategori: v.kategori, romId: v.romId, historikk: [{ id: nyId(), dato: v.dato, notat: v.notat, kostnad: v.kostnad }] })
  });
}

/* ---------- Måling ---------- */
function tall(s) { const t = String(s || '').trim().replace(/\s/g, '').replace(',', '.'); if (t === '') return null; const n = Number(t); return Number.isFinite(n) && n >= 0 ? n : NaN; }
function malingTilstand() {
  const m = ui.maling;
  if (m.av === 'annet') return m.avTekst.trim() || 'annen tilstand';
  if (m.av && S.kurser[m.av]) return kursTittel(S.kurser[m.av]) + ' av';
  return 'alle kurser på';
}
function malingResultat() {
  const m = ui.maling;
  const pe = [tall(m.l1), tall(m.l2), tall(m.l3)];
  const ll = [tall(m.l12), tall(m.l13), tall(m.l23)].filter(v => typeof v === 'number' && !Number.isNaN(v) && v > 0);
  if (pe.some(v => Number.isNaN(v))) return [h('div', { class: 'dom', dataset: { n: 'warn' } }, h('h3', { text: 'Skriv spenningene som tall' }), h('p', { text: 'Bruk bare siffer, for eksempel 131 eller 131,5.' }))];
  if (pe.some(v => v == null)) return [h('div', { class: 'dom' }, h('h3', { text: 'Fyll inn alle tre fasene mot jord' }), h('p', { class: 'dim', text: 'Tolkningen kommer her når L1, L2 og L3 mot jord er fylt inn.' }))];
  const t = tolkIt(pe, ll);
  const maks = 260;
  const apne = liste('saker').filter(s => s.status !== 'løst').sort(sakSort);
  const lagre = () => {
    const tekst = `Fase–jord (${malingTilstand()}): L1 ${nb(pe[0])} V, L2 ${nb(pe[1])} V, L3 ${nb(pe[2])} V.` + (ll.length ? ` Fase–fase i snitt ${nb(Math.round(ll.reduce((a, b) => a + b, 0) / ll.length))} V.` : '') + ` Tolkning: ${t.tittel}.`;
    const post = { id: nyId(), dato: today(), type: 'Måling', tekst };
    let id = m.sak && S.saker[m.sak] ? m.sak : (apne[0] && m.sak !== '__ny' ? apne[0].id : '');
    if (m.sak === '__ny' || !id) {
      id = nyId();
      write('saker', id, { tittel: 'Jordfeilsøk', system: 'El', romId: '', alvor: t.niva === 'crit' ? 'høy' : 'middels', status: 'åpen', symptom: '', nesteSteg: '', hypoteser: [], logg: [post], opprettet: today(), oppdatert: today() });
    } else endreSak(id, x => { (x.logg = x.logg || []).push(post); });
    m.sak = id; toast('Målingen er lagt i loggen.'); render();
  };
  return [h('div', { class: 'dom', dataset: { n: t.niva } },
    h('h2', { text: t.tittel }),
    h('p', { class: 'pre', text: t.tekst }),
    h('div', { class: 'vbars', role: 'img', 'aria-label': `L1 ${pe[0]} volt, L2 ${pe[1]} volt, L3 ${pe[2]} volt mot jord` },
      pe.map((v, i) => [
        h('span', { class: 'lbl' }, h('i', { class: 'fase l' + (i + 1) }), 'L' + (i + 1)),
        h('span', { class: 'vbar' }, h('i', { class: i === t.lav ? 'lav' : '', style: 'width:' + (Math.min(v, maks) / maks * 100).toFixed(1) + '%' }), h('u', { style: 'left:calc(' + (t.forventet / maks * 100).toFixed(1) + '% - 1px)' })),
        h('span', { class: 'val', text: nb(v) + ' V' })])),
    h('p', { class: 'small', text: `Streken står på ${Math.round(t.forventet)} V, som er det normale mot jord på et IT-nett. Skalaen går til ${maks} V.` }),
    rw(h('div', { class: 'lagre-m' },
      h('select', { id: 'm_sak', 'aria-label': 'Sak', value: m.sak && (S.saker[m.sak] || m.sak === '__ny') ? m.sak : (apne[0] ? apne[0].id : '__ny'), onchange: e => { m.sak = e.target.value; } },
        apne.map(s => h('option', { value: s.id }, s.tittel || 'Uten tittel')), h('option', { value: '__ny' }, 'Ny sak: Jordfeilsøk')),
      btn('Lagre målingen i saken', lagre, 'primary'))))];
}
function oppdaterMaling() { const el = $('m_res'); if (el) el.replaceChildren(...malingResultat()); }
function vMaling() {
  const m = ui.maling;
  const felt = (key, label, cls) => h('label', { class: 'vfelt' },
    h('span', { class: 'vlab' }, cls ? h('i', { class: 'fase ' + cls }) : null, label),
    h('span', { class: 'vinp' },
      h('input', { id: 'm_' + key, type: 'text', inputmode: 'decimal', autocomplete: 'off', value: m[key], oninput: e => { m[key] = e.target.value; oppdaterMaling(); } }),
      h('span', { class: 'enhet', text: 'V' })));
  const kurser = skapSortert().flatMap(s => kurserI(s.id)).filter(k => k.status !== 'planlagt');
  const itSkap = liste('skap').some(s => /^IT/.test(s.nett || ''));
  return [
    h('div', null, h('a', { class: 'btn ghost back', href: '#kurser' }, '← El')),
    h('div', { class: 'vhead' }, h('div', null,
      h('h1', { text: 'Jordfeilsjekk på IT-nett' }),
      h('p', { class: 'lede', text: 'Mål spenningen fra hver fase til jord. På et friskt 230 V IT-nett ligger alle tre rundt 133 V. Faller én fase mot null mens de andre stiger, ligger det en jordfeil på den fasen.' }),
      liste('skap').length && !itSkap ? h('p', { class: 'flag warn', text: 'Ingen av skapene er registrert med IT-nett. Verktøyet gjelder ikke for TN-nett (400 V).' }) : null)),
    h('section', null,
      h('h2', { text: 'Fase mot jord' }),
      h('div', { class: 'mgrid' }, felt('l1', 'L1 – jord', 'l1'), felt('l2', 'L2 – jord', 'l2'), felt('l3', 'L3 – jord', 'l3')),
      h('h2', { text: 'Fase mot fase (valgfritt)' }),
      h('div', { class: 'mgrid' }, felt('l12', 'L1 – L2'), felt('l13', 'L1 – L3'), felt('l23', 'L2 – L3')),
      h('div', { class: 'mgrid', style: 'grid-template-columns:repeat(auto-fit,minmax(220px,1fr))' },
        h('label', { class: 'vfelt' }, h('span', { class: 'vlab', text: 'Hva var slått av under målingen?' }),
          h('select', { id: 'm_av', value: m.av, onchange: e => { m.av = e.target.value; render(); } },
            h('option', { value: '' }, 'Ingenting, alle kurser på'),
            kurser.map(k => h('option', { value: k.id }, kursTittel(k) + ' av')),
            h('option', { value: 'annet' }, 'Noe annet'))),
        m.av === 'annet' ? h('label', { class: 'vfelt' }, h('span', { class: 'vlab', text: 'Beskriv' }),
          h('input', { id: 'm_avTekst', type: 'text', value: m.avTekst, placeholder: 'For eksempel: hovedbryter utleiedel av', oninput: e => { m.avTekst = e.target.value; } })) : null)),
    h('section', { id: 'm_res' }, malingResultat()),
    h('section', null,
      h('h2', { text: 'Slik finner du kursen' }),
      h('ol', { class: 'steg' },
        h('li', { text: 'Mål med alle kurser på. Er spenningene skjeve, ligger feilen enten i huset eller ute på nettet.' }),
        h('li', { text: 'Slå av én kurs om gangen og mål på nytt. Blir spenningene symmetriske når en kurs er av, ligger feilen på den kursen. Lagre hver måling i saken, så ser du mønsteret.' }),
        h('li', { text: 'Er det fortsatt skjevt med alle kursene av, ligger feilen foran kursene eller hos en nabo på samme trafo. Da er det nettselskapet som skal varsles.' })),
      h('p', { class: 'lede small', text: 'Bruk topolet spenningstester eller et multimeter med lavimpedant inngang (LoZ). Et vanlig multimeter kan vise spøkelsesspenning mot jord. Måler du inne i skapet, jobber du tett på spenningsførende deler.' }))
  ];
}

/* ---------- For AI ---------- */
function vAi() {
  const tekst = byggEksport(S, { medLoste: ui.medLoste });
  const kopierFra = id => {
    const ta = $(id);
    const ok = () => toast('Kopiert. Lim den inn i chatten.');
    const fallback = () => { ta.focus(); ta.select(); toast('Teksten er markert. Kopier den med Ctrl+C eller Kopier-menyen.'); };
    try { navigator.clipboard.writeText(ta.value).then(ok, fallback); } catch (e) { fallback(); }
  };
  const kopier = () => kopierFra('eksport');
  const instruks = `Alt om huset vårt, Huset, ligger i denne appen: ${LENKE}
Bruk den som eneste fasit når vi snakker om huset.

1. Les før du svarer. Hent siden, og les databasen til den. Start med dokumentet meta/veiledning, som forklarer samlingene og feltene.
2. Skriv tilbake i databasen når vi finner ut noe nytt: målinger, tiltak, utført arbeid, nye enheter og rettelser. Les raden på nytt før du endrer den, og behold feltene du ikke skal røre.
3. Merk det som ikke er kontrollert på stedet som antatt. Er to opplysninger uenige, si fra i stedet for å velge selv.
4. Ikke lag egne artefakter eller dokumenter om huset når det hører hjemme i appen.
5. Skriv aldri inn passord eller koder. Ikke slett noe uten at jeg ber om det.`;
  const lagre = (filnavn, data) => {
    ui.downloads.save({ filename: filnavn, data }).then(() => toast('Filen er lagret.'), e => { if (!e || e.code !== 'declined') toast('Fikk ikke lagret filen her. Bruk Kopier i stedet.'); });
  };
  return [
    h('div', { class: 'vhead' }, h('div', null,
      h('h1', { text: 'Én app, alle chatter' }),
      h('p', { class: 'lede', text: 'Lim instruksen inn i en ny chat om huset, eller legg den i prosjektinstruksene i Claude. Da leser chatten herfra og skriver det den finner tilbake hit.' }))),
    h('section', null,
      h('div', { class: 'vhead' }, h('div', null, h('h2', { text: 'Instruks til Claude' })), btn('Kopier instruksen', () => kopierFra('instruks'), 'primary')),
      h('textarea', { class: 'eksport instruks', id: 'instruks', style: 'white-space:pre-wrap;font-family:var(--font-body)', readonly: '', spellcheck: 'false', 'aria-label': 'Instruks til Claude', value: instruks })),
    h('div', { class: 'veier' },
      h('div', { class: 'vei' }, h('h3', { text: 'Andre AI-er' }), h('p', { class: 'small', text: 'De får ikke åpnet siden. Kopier hele teksten under, lim den inn og still spørsmålet ditt etterpå.' })),
      h('div', { class: 'vei' }, h('h3', { text: 'Her på siden' }), h('p', { class: 'small', text: ui.sample ? 'Åpne en sak og velg Foreslå neste steg. Da får Claude saken og journalen direkte.' : 'Åpne en sak for å se hypoteser og logg samlet før du spør.' }))),
    h('section', null,
      h('div', { class: 'vhead' },
        h('div', null, h('h2', { text: 'Alt som tekst' })),
        h('div', { class: 'acts' },
          h('label', { class: 'inline' }, h('input', { type: 'checkbox', id: 'medLoste', checked: ui.medLoste, onchange: e => { ui.medLoste = e.target.checked; render(); } }), 'Ta med løste saker'),
          btn('Kopier', kopier, 'primary'),
          ui.downloads ? btn('Last ned som .md', () => lagre('huset.md', tekst)) : null,
          ui.downloads ? btn('Sikkerhetskopi (.json)', () => lagre('huset.json', JSON.stringify({ eksportert: today(), ...S }, null, 2))) : null)),
      h('textarea', { class: 'eksport', id: 'eksport', readonly: '', spellcheck: 'false', 'aria-label': 'Journalen som tekst', value: tekst }))
  ];
}

/* ---------- skjema ---------- */
function kontroll(f, val) {
  const id = 'f_' + f.key;
  if (f.type === 'select') {
    const opts = f.options.map(o => Array.isArray(o) ? o : [o, o]);
    const v = val == null ? '' : String(val);
    if (v !== '' && !opts.some(o => String(o[0]) === v)) opts.push([v, v]);
    return h('select', { id, value: v }, opts.map(o => h('option', { value: o[0] }, o[1])));
  }
  if (f.type === 'textarea') return h('textarea', { id, rows: f.rows || 3, placeholder: f.placeholder, value: val == null ? '' : val });
  if (f.type === 'checkbox') return h('input', { id, type: 'checkbox', checked: !!val });
  if (f.type === 'date') return h('input', { id, type: 'date', value: val || '' });
  return h('input', { id, type: 'text', inputmode: f.type === 'number' ? 'decimal' : null, placeholder: f.placeholder, autocomplete: 'off', value: val == null ? '' : (f.type === 'number' ? String(val).replace('.', ',') : val) });
}
function les(f) {
  const el = $('f_' + f.key);
  if (f.type === 'checkbox') return el.checked;
  const raw = el.value.trim();
  if (f.type === 'number') { if (raw === '') return null; const n = Number(raw.replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : NaN; }
  return raw;
}
function openForm(cfg) {
  const dlg = $('dlg');
  const vals = cfg.values || {};
  const rows = cfg.fields.map(f => {
    const id = 'f_' + f.key;
    const ctl = kontroll(f, vals[f.key]);
    const lab = h('label', { for: id, text: f.label });
    return h('div', { class: 'field' + (f.half ? ' half' : '') + (f.type === 'checkbox' ? ' check' : '') },
      f.type === 'checkbox' ? [ctl, lab] : [lab, ctl],
      f.hint ? h('p', { class: 'hint', text: f.hint }) : null,
      h('p', { class: 'err', id: id + '_e', hidden: true }));
  });
  const form = h('form', { class: 'form', novalidate: '' },
    h('header', { class: 'form-head' }, h('h2', { text: cfg.title }), btn('Lukk', () => dlg.close(), 'ghost')),
    h('div', { class: 'form-body' }, rows),
    h('footer', { class: 'form-foot' },
      cfg.onDelete ? slettKnapp(() => { cfg.onDelete(); dlg.close(); }, 'Slett') : null,
      h('span', { class: 'spacer' }),
      btn('Avbryt', () => dlg.close()),
      h('button', { type: 'submit', class: 'btn primary' }, 'Lagre')));
  form.addEventListener('submit', e => {
    e.preventDefault();
    const out = {}; let bad = null;
    for (const f of cfg.fields) {
      const v = les(f); const e2 = $('f_' + f.key + '_e'); let msg = '';
      if (f.required && (v === '' || v == null)) msg = 'Må fylles ut.';
      else if (f.type === 'number' && Number.isNaN(v)) msg = 'Skriv et tall.';
      e2.textContent = msg; e2.hidden = !msg;
      if (msg && !bad) bad = f;
      out[f.key] = v;
    }
    if (bad) { $('f_' + bad.key).focus(); return; }
    cfg.onSave(out); dlg.close(); render();
  });
  dlg.replaceChildren(form);
  if (typeof dlg.showModal === 'function') { if (dlg.open) dlg.close(); dlg.showModal(); } else dlg.setAttribute('open', '');
  const first = form.querySelector('input:not([type=checkbox]),textarea,select');
  if (first && !('ontouchstart' in window)) first.focus();
}

function redigerHus() {
  openForm({
    title: 'Husfakta', values: { farge: 'Hvit', ...S.meta.hus },
    fields: [
      { key: 'navn', label: 'Navn på huset', required: true, half: true },
      { key: 'farge', label: 'Farge på huset (i tegningen)', type: 'select', options: SV.FARGER, half: true },
      { key: 'fakta', label: 'Fakta og særegenheter', type: 'textarea', rows: 8, hint: 'Byggeår, konstruksjon, hva som er gjort og når. Én opplysning per linje.' }],
    onSave: v => write('meta', 'hus', { ...clone(S.meta.hus || {}), ...v, oppdatert: today() })
  });
}
function redigerSkap(id) {
  const old = id ? S.skap[id] : {};
  openForm({
    title: id ? 'Rediger sikringsskap' : 'Nytt sikringsskap', values: id ? old : { nett: 'IT 3×230 V' },
    fields: [
      { key: 'navn', label: 'Navn', required: true, placeholder: 'Hovedskap' },
      { key: 'nett', label: 'Nettsystem', type: 'select', options: NETT, half: true },
      { key: 'hovedsikring', label: 'Hovedsikring (A)', type: 'number', half: true },
      { key: 'jfb', label: 'Jordfeilbryter', placeholder: '63 A / 30 mA', half: true },
      { key: 'plassering', label: 'Hvor står skapet?', half: true },
      { key: 'notat', label: 'Notat', type: 'textarea' }],
    onSave: v => write('skap', id || nyId(), { ...clone(old), ...v, sort: old.sort != null ? old.sort : liste('skap').reduce((m, s) => Math.max(m, s.sort || 0), 0) + 1 }),
    onDelete: id ? () => {
      for (const k of liste('kurser').filter(k => k.skapId === id)) slettKurs(k.id);
      remove('skap', id); toast('Skapet og kursene i det er slettet.');
    } : null
  });
}
function slettKurs(id) {
  for (const p of liste('punkter').filter(p => p.kursId === id)) write('punkter', p.id, { ...clone(S.punkter[p.id]), kursId: '', bekreftet: false });
  remove('kurser', id);
}
function redigerKurs(id, skapId) {
  const old = id ? S.kurser[id] : {};
  const skap = skapSortert();
  openForm({
    title: id ? 'Rediger kurs' : 'Ny kurs',
    values: id ? { ...old, tverrsnitt: old.tverrsnitt == null ? '' : String(old.tverrsnitt) } : { skapId, kar: 'Ukjent', jord: 'ukjent', status: 'antatt', tverrsnitt: '' },
    fields: [
      skap.length > 1 ? { key: 'skapId', label: 'Sikringsskap', type: 'select', options: skap.map(s => [s.id, s.navn]) } : null,
      { key: 'nr', label: 'Kursnummer', half: true, hint: 'Slik det står i skapet.' },
      { key: 'status', label: 'Status', type: 'select', half: true, options: [['antatt', 'Antatt'], ['bekreftet', 'Bekreftet'], ['planlagt', 'Planlagt']] },
      { key: 'navn', label: 'Hva forsyner kursen?', required: true, placeholder: 'Kjøkken, stikk og lys' },
      { key: 'ampere', label: 'Sikring (A)', type: 'number', half: true },
      { key: 'kar', label: 'Type', type: 'select', half: true, options: [['B', 'Automat B'], ['C', 'Automat C'], ['D', 'Automat D'], ['Smeltesikring', 'Smeltesikring'], ['Ukjent', 'Ukjent']] },
      { key: 'tverrsnitt', label: 'Kabel (mm²)', type: 'select', half: true, options: [['', 'Ukjent'], ['1.5', '1,5'], ['2.5', '2,5'], ['4', '4'], ['6', '6'], ['10', '10'], ['16', '16']] },
      { key: 'jord', label: 'Jord', type: 'select', half: true, options: [['ukjent', 'Ukjent'], ['ja', 'Jordet'], ['nei', 'Ujordet']] },
      { key: 'notat', label: 'Notat', type: 'textarea' }].filter(Boolean),
    onSave: v => {
      const tv = v.tverrsnitt === '' ? null : Number(v.tverrsnitt);
      write('kurser', id || nyId(), { ...clone(old), ...v, skapId: v.skapId || old.skapId || skapId, tverrsnitt: Number.isFinite(tv) ? tv : null });
    },
    onDelete: id ? () => { slettKurs(id); toast('Kursen er slettet.'); } : null
  });
}
function redigerRom(id) {
  const old = id ? S.rom[id] : {};
  openForm({
    title: id ? 'Rediger rom' : 'Nytt rom', values: id ? old : { etasje: '1. etasje', del: 'Hoveddel' },
    fields: [
      { key: 'navn', label: 'Navn', required: true, placeholder: 'Stue' },
      { key: 'etasje', label: 'Etasje', type: 'select', options: ETASJER, half: true },
      { key: 'del', label: 'Del av huset', type: 'select', options: ['Hoveddel', 'Utleiedel'], half: true },
      { key: 'notat', label: 'Notat', type: 'textarea' }],
    onSave: v => write('rom', id || nyId(), { ...clone(old), ...v }),
    onDelete: id ? () => {
      for (const p of liste('punkter').filter(p => p.romId === id)) remove('punkter', p.id);
      for (const s of liste('saker').filter(s => s.romId === id)) write('saker', s.id, { ...clone(S.saker[s.id]), romId: '' });
      for (const t of liste('vedlikehold').filter(t => t.romId === id)) write('vedlikehold', t.id, { ...clone(S.vedlikehold[t.id]), romId: '' });
      remove('rom', id); toast('Rommet og punktene i det er slettet.');
    } : null
  });
}
function redigerPunkt(id, preset) {
  const rom = romSortert();
  if (!rom.length) { toast('Legg inn et rom først.'); redigerRom(); return; }
  const old = id ? S.punkter[id] : {};
  const kursvalg = [['', 'Ukjent eller ikke aktuelt']];
  for (const s of skapSortert()) for (const k of kurserI(s.id)) kursvalg.push([k.id, `${s.navn}: ${kursTittel(k)}${k.status === 'planlagt' ? ' (planlagt)' : ''}`]);
  openForm({
    title: id ? 'Rediger punkt' : 'Nytt punkt',
    values: id ? old : { type: 'Stikkontakt', kursId: '', bekreftet: false, ...(preset || {}) },
    fields: [
      { key: 'navn', label: 'Navn', required: true, placeholder: 'Stikk ved vinduet' },
      { key: 'romId', label: 'Rom', type: 'select', half: true, options: rom.map(r => [r.id, r.navn + (r.del === 'Utleiedel' ? ' (utleiedel)' : '')]) },
      { key: 'type', label: 'Type', type: 'select', half: true, options: TYPER.map(t => t[0]) },
      { key: 'kursId', label: 'Kurs', type: 'select', options: kursvalg },
      { key: 'bekreftet', label: 'Testet: sikringen var av og punktet var dødt', type: 'checkbox' },
      { key: 'watt', label: 'Effekt (W)', type: 'number', hint: 'Påstemplet effekt. Brukes til å regne last på kursen.' },
      { key: 'notat', label: 'Notat', type: 'textarea', rows: 2 }],
    onSave: v => write('punkter', id || nyId(), { ...clone(old), ...v, bekreftet: v.kursId ? v.bekreftet : false }),
    onDelete: id ? () => { remove('punkter', id); toast('Punktet er slettet.'); } : null
  });
}
function redigerSak(id) {
  const old = id ? S.saker[id] : {};
  openForm({
    title: id ? 'Rediger sak' : 'Ny sak', values: id ? old : { system: 'El', alvor: 'middels', status: 'åpen', romId: '' },
    fields: [
      { key: 'tittel', label: 'Hva er problemet?', required: true, placeholder: 'Sikringen til badet går når vaskemaskinen sentrifugerer' },
      { key: 'system', label: 'System', type: 'select', options: SYSTEMER, half: true },
      { key: 'alvor', label: 'Alvor', type: 'select', half: true, options: ALVOR.map(a => [a, stor(a)]) },
      { key: 'status', label: 'Status', type: 'select', half: true, options: SAKSTATUS.map(a => [a, stor(a)]) },
      { key: 'romId', label: 'Sted', type: 'select', half: true, options: [['', 'Hele huset eller ukjent'], ...romSortert().map(r => [r.id, r.navn])] },
      { key: 'symptom', label: 'Symptom', type: 'textarea', rows: 4, hint: 'Hva skjer, når skjer det, og hva har du lagt merke til?' },
      { key: 'nesteSteg', label: 'Neste steg', type: 'textarea', rows: 2 }],
    onSave: v => {
      const nid = id || nyId();
      write('saker', nid, { hypoteser: [], logg: [], opprettet: today(), ...clone(old), ...v, oppdatert: today() });
      if (!id) { ui.sakId = nid; nullDraft(); if (ui.view !== 'saker') go('saker'); }
    }
  });
}

/* ---------- oppstart ---------- */
$('view').addEventListener('focusout', () => { if (ui.dirty) setTimeout(() => { if (ui.dirty) scheduleRender(); }, 0); });
$('dlg').addEventListener('click', e => { if (e.target === $('dlg')) $('dlg').close(); });
$('dlg').addEventListener('close', () => { $('dlg').replaceChildren(); });
window.addEventListener('hashchange', () => {
  if (!ui.keep) { ui.sakId = null; ui.kartlegg = null; }
  ui.keep = false; ruteFraHash(); render();
});
$('tabs').addEventListener('click', e => {
  const a = e.target.closest('a');
  if (a && a.getAttribute('href') === location.hash && (ui.sakId || ui.kartlegg)) { ui.sakId = null; ui.kartlegg = null; render(); window.scrollTo(0, 0); }
});
const SV = window.SV = {
  S, ui, $, h, s, btn, rw, toast, openForm, write, remove, render, scheduleRender, go, liste, clone, nyId, today, fmtDato, nb, stor,
  slettKnapp, navnSort, kursKort, kursTittel, erEl, ETASJER, romSortert, stedValg, skapSortert, kurserI, sakSort, oppgaver, fristTekst, statusTekst,
  redigerRom, redigerPunkt, redigerSak, start, views: {}, eksport: [], oppstart: []
};
})();
