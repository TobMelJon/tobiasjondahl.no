(() => {
'use strict';

/* ---------- konstanter ---------- */
const COLLS = ['meta', 'skap', 'kurser', 'rom', 'punkter', 'apninger', 'uteplasser', 'saker', 'vedlikehold', 'plan', 'nett', 'nettmal', 'dokumenter'];
const VIEWS = ['oversikt', 'plan', 'sol', 'kurser', 'nett', 'rom', 'saker', 'vedlikehold', 'maling', 'dokumenter', 'ai', 'innstillinger', '3d', 'kartlegg', 'smart', 'utskrift', 'handverker'];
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
/* Fjerner x fra lista på id, eller på plass for gamle punkter uten id. Lista kan ha endret seg siden den ble tegnet. */
function taUt(l, x, i) { const n = x.id != null ? l.findIndex(y => y.id === x.id) : i; if (n >= 0) l.splice(n, 1); }
const HYPSTATUS = ['åpen', 'bekreftet', 'avkreftet'];
/* Tommelfingerregel for boliginstallasjoner: største vanlige sikring per tverrsnitt. */
const KABEL_MAKS = { 1.5: 13, 2.5: 16, 4: 25, 6: 32, 10: 50, 16: 63 };

/* ---------- tilstand ---------- */
const S = Object.fromEntries(COLLS.map(c => [c, {}]));
const ui = {
  view: 'oversikt', mode: 'starter', skjerm: null, readOnly: false, demo: false,
  kartlegg: null, sakId: null, bareUkjent: false, visLoste: false, medLoste: false,
  maling: { l1: '', l2: '', l3: '', l12: '', l13: '', l23: '', av: '', avTekst: '', sak: '' },
  draft: { hyp: '', loggTekst: '', loggType: 'Observasjon', loggDato: '' },
  raf: 0, dirty: false, keep: false, alleUtfort: false, sisteView: '', laas: false
};
/* Laget mot demo eller Supabase (lager.js). Settes i oppstart.js når noen er sluppet inn. */
let lager = null;

/* ---------- hjelpere ---------- */
const $ = id => document.getElementById(id);
const clone = o => JSON.parse(JSON.stringify(o));
const nyId = () => Math.random().toString(36).slice(2, 10);
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const fmtDato = s => { const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(s || ''); return !m ? 'ukjent dato' : m[3] ? `${m[3]}.${m[2]}.${m[1]}` : `${MND_KORT[+m[2] - 1]} ${m[1]}`; };
const nbf = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 1 });
const nb = n => nbf.format(n);
const nbf2 = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 2 });
const nb2 = n => nbf2.format(n);   /* mål i meter */
const fmtA = a => nb(Math.round(a * 10) / 10) + ' A';
const fmtW = w => nb(Math.round(w)) + ' W';
const stor = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
const liste = c => Object.entries(S[c]).map(([id, d]) => ({ id, ...d }));
const erEl = t => { const x = TYPER.find(y => y[0] === t); return x ? x[1] === 1 : true; };
const klar = () => ui.mode === 'klar';
/* «Rom 3» før «Rom 12» */
const rekke = new Intl.Collator('nb', { numeric: true }), navnSort = (a, b) => rekke.compare(String(a.navn || ''), String(b.navn || ''));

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

/* gruppe: det write() eller remove() ga tilbake. Da får meldingen en Angre-knapp. */
/* knapp: [tekst, fn] i stedet for Angre */
function toast(t, gruppe, knapp) {
  const el = $('toast'), k = knapp || (gruppe ? ['Angre', () => (SV.steg.bak(gruppe) || SV.angre(gruppe))] : null);
  el.replaceChildren(h('span', { text: t }), k ? h('button', { type: 'button', onclick: () => { delete el.dataset.on; k[1](); } }, k[0]) : '');
  el.dataset.on = k ? 'knapp' : '1'; toast.tid = Date.now();
  clearTimeout(toast.t); toast.t = setTimeout(() => { delete el.dataset.on; }, k ? 8000 : 3200);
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
/* Lasten per kurs regnes ut én gang per endring, ikke én gang per rad på skjermen */
let lastNr = -1, lastene = null;
function last(kursId) {
  if (lastNr !== SV.dataNr) {
    lastNr = SV.dataNr; lastene = new Map();
    for (const p of Object.values(S.punkter)) {
      if (!p.kursId) continue; let l = lastene.get(p.kursId); if (!l) lastene.set(p.kursId, l = { w: 0, a: 0, n: 0, navn: [] });
      l.n++; l.navn.push(p.navn || 'uten navn'); if (typeof p.watt === 'number' && p.watt > 0) { l.w += p.watt; l.a = l.w / 230; }
    }
  }
  return lastene.get(kursId) || { w: 0, a: 0, n: 0, navn: [] };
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
/* Et skjema bygger på radene slik de var da det ble åpnet. Har noen andre lagret i mellomtiden, flettes det (lager.js). */
let grunnlag = null;
const bilde = () => Object.fromEntries(COLLS.map(c => [c, { ...S[c] }]));
function lagre(coll, id, data) {
  if (!lager || ui.readOnly) { toast('Du kan bare lese her.'); return null; }
  const fra = (grunnlag || S)[coll][id] || null, g = lager.skriv(coll, id, data, fra);
  if (g && SV.steg) SV.steg.noter(coll, id, fra, data, g);
  return g;
}
/* Begge gir gruppen endringen havnet i. Den kan angres med toast(tekst, gruppe). */
const write = (coll, id, data) => lagre(coll, id, data);
const remove = (coll, id) => (S[coll][id] ? lagre(coll, id, null) : null);
/* Kalles av laget når en rad skal vises annerledes: egne endringer med en gang, andres når de kommer. */
function settRad(coll, id, data) {
  if (!S[coll]) return;
  if (data) S[coll][id] = data; else delete S[coll][id];
  SV.dataNr++;
  if (klar()) scheduleRender();
}
function kobleTil(l) { lager = SV.lager = l; }
function tomAlt() { for (const c of COLLS) S[c] = {}; SV.dataNr++; ui.sakId = null; ui.kartlegg = null; if (SV.steg) SV.steg.nullstill(); }
function endreSak(id, fn) { const x = clone(S.saker[id]); fn(x); x.oppdatert = today(); return write('saker', id, x); }

/* ---------- tegning ---------- */
function syncStatus() {
  if (!klar() || !lager) return ['wait', ''];
  const st = lager.status();
  if (st === 'venter') return ['error', 'Venter på nett'];
  if (st === 'frakoblet') return ['error', 'Ingen kontakt'];
  if (st === 'lagrer') return ['saving', 'Lagrer'];
  return ['live', ui.readOnly ? 'Kun lesing' : ui.demo ? 'Lagret her' : 'Lagret'];
}
/* «kl. 14.05», eller med dato når det ikke er i dag */
const naarHentet = t => { const d = new Date(t), kl = `kl. ${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`, dag = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-'); return dag === today() ? kl : `${fmtDato(dag)} ${kl}`; };
const utenNettTekst = () => (klar() && lager && lager.uteAvKontakt && lager.sistHentet && !ui.demo ? `Uten nett. Du ser huset slik det var ${naarHentet(lager.sistHentet)}.${ui.readOnly ? '' : ' Det du endrer, sendes når nettet er tilbake.'}` : '');
function renderChrome() {
  const un = $('utennett'); if (un) { const t = utenNettTekst(); if (un.textContent !== t) un.textContent = t; un.hidden = !t; }
  document.body.classList.toggle('stengt', !klar());
  for (const a of document.querySelectorAll('#tabs a, #bunn a')) {
    if (a.getAttribute('href') === '#' + (ui.view === 'maling' ? 'kurser' : ui.view)) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  if (SV.steg) SV.steg.vis();
  $('husNavn').textContent = (S.meta.hus && S.meta.hus.navn) || 'Huset';
  const n = liste('saker').filter(s => s.status !== 'løst').length;
  const b = $('sakAntall'); b.textContent = n ? String(n) : ''; b.hidden = !n;
  const vn = oppgaver().filter(o => o.f && o.f.niva !== 'senere').length;
  const vb = $('vedAntall'); vb.textContent = vn ? String(vn) : ''; vb.hidden = !vn;
  for (const [id, n2] of [['sakAntall2', n], ['vedAntall2', vn]]) { const x = $(id); if (x) { x.textContent = n2 ? String(n2) : ''; x.hidden = !n2; } }
  const iBunn = [...document.querySelectorAll('#bunn a')].some(a => a.hasAttribute('aria-current'));
  const ekstra = document.querySelector('#tabs a.ekstra[aria-current]'); $('mer2').classList.toggle('i', !!ekstra);
  if (iBunn || !klar()) $('mer').removeAttribute('aria-current'); else $('mer').setAttribute('aria-current', 'page');
  document.body.classList.toggle('helkart', klar() && ui.view === 'plan' && !!document.querySelector('.kart'));
  document.body.classList.toggle('fullskjerm', klar() && ui.view === 'kartlegg' && !!document.querySelector('.kl-rom'));
  const [st, txt] = syncStatus(); for (const s of [$('sync'), $('kl_sync')]) if (s) { s.dataset.s = st; s.textContent = txt; s.hidden = !txt; }
}
/* Feiler én side, skal resten av huset virke, og det skal stå hva man gjør. */
function tegnSide(fn) {
  try { return fn(); } catch (e) {
    console.error(e);
    return h('div', { class: 'empty', role: 'alert' }, h('h1', { text: 'Siden kunne ikke vises' }),
      h('p', { text: 'Alt du har lagt inn, ligger trygt. De andre sidene virker som før. Prøv å laste siden på nytt. Hjelper ikke det, kan du angre den siste endringen.' }),
      h('p', { class: 'meta', text: 'Feilen: ' + (e && e.message || e) }),
      h('div', { class: 'acts' }, btn('Last siden på nytt', () => location.reload(), 'primary'), h('a', { class: 'btn', href: '#innstillinger' }, 'Se siste endringer')));
  }
}
function render() {
  if (ui.raf) { cancelAnimationFrame(ui.raf); ui.raf = 0; }
  ui.dirty = false;
  const aktiv = klar() ? ui.view : '';
  if (SV.aktiv !== aktiv) { const f = SV.forlat[SV.aktiv]; SV.aktiv = aktiv; if (f) f(); }
  const view = $('view');
  const a = document.activeElement; const fid = a && view.contains(a) ? a.id : '';
  /* knapper uten id kjennes igjen på teksten, så tastaturet ikke mister plassen sin når siden tegnes på nytt */
  const merke = e => e.tagName + '|' + (e.getAttribute('aria-label') || e.textContent), fm = a && !fid && view.contains(a) && a.matches('button,a') ? merke(a) : '';
  const fn = { oversikt: vOversikt, kurser: vKurser, rom: vRom, saker: vSaker, vedlikehold: vVedlikehold, maling: vMaling, ai: vAi, ...SV.views }[ui.view] || vOversikt;
  const nodes = [klar() && ui.demo ? demoBanner() : null, klar() ? tegnSide(fn) : (ui.skjerm || vLaster())].flat(Infinity).filter(Boolean);
  /* etasjekartet er samme element hver gang, og skal ikke tas ut og inn igjen */
  if (nodes.length !== view.children.length || nodes.some((n, i) => n !== view.children[i])) view.replaceChildren(...nodes);
  renderChrome();
  if (ui.sisteView !== ui.view) {
    ui.sisteView = ui.view;
    const t = $('tabs'), cur = t.querySelector('[aria-current]');
    /* sidetittelen følger med, så skjermleser, historikk og faner sier hvor du er */
    const side = cur ? [...cur.childNodes].filter(n => n.nodeType === 3).map(n => n.data.trim()).join('') : ''; document.title = (side && side !== 'Hjem' ? side + ' – ' : '') + (ui.demo ? 'Eksempelhuset' : 'Huset');
    if (cur) t.scrollLeft = cur.offsetLeft - t.offsetLeft - (t.clientWidth - cur.offsetWidth) / 2;
  }
  if (fid) { const el = $(fid); if (el && el !== document.activeElement) el.focus({ preventScroll: true }); }
  else if (fm && !view.contains(document.activeElement)) { const l = [...view.querySelectorAll('button,a')].filter(e => merke(e) === fm); if (l.length === 1) l[0].focus({ preventScroll: true }); }
}
function scheduleRender() {
  if (ui.laas) { ui.dirty = true; renderChrome(); return; }
  const a = document.activeElement;
  if (a && $('view').contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox') { ui.dirty = true; renderChrome(); return; }
  if (!ui.raf) ui.raf = requestAnimationFrame(render);
}
/* «#kartlegg/stue» er visningen kartlegg med ui.sub = 'stue' */
function ruteFraHash() {
  const [v, ...sub] = location.hash.replace(/^#/, '').split('/'); ui.view = VIEWS.includes(v) ? v : 'oversikt';
  try { ui.sub = decodeURIComponent(sub.join('/')); } catch { ui.sub = ''; }
}
function go(view, pre) {
  if (pre) pre();
  if (location.hash === '#' + view) { ruteFraHash(); render(); }
  else { ui.keep = true; location.hash = view; }
  window.scrollTo(0, 0);
}
function vLaster() {
  return h('div', { class: 'empty' }, h('h2', { text: 'Henter huset' }), h('p', { text: 'Kurser, rom og saker dukker opp her om et øyeblikk.' }));
}
function demoBanner() {
  return h('p', { class: 'banner' }, 'Et oppdiktet eksempelhus. Endringer lagres bare her. ', h('a', { href: location.pathname }, 'Logg inn'));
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
    if (k.ampere && l.a > k.ampere) flagg.push([k.id, `${kursTittel(k)}: ${fmtA(l.a)} hvis alt går samtidig, sikringen er på ${k.ampere} A.`]);
    if (kabelSjekk(k)) flagg.push([k.id, `${kursTittel(k)}: ${k.ampere} A på ${nb(k.tverrsnitt)} mm² bør sjekkes.`]);
    if (k.jord === 'nei') flagg.push([k.id, `${kursTittel(k)} er ujordet.`]);
  }
  const husfakta = h('section', null,
    h('div', { class: 'vhead' }, h('h2', { text: 'Husfakta' }), rw(btn('Rediger husfakta', redigerHus, 'mini'))),
    hus.fakta ? h('p', { class: 'pre lede', text: hus.fakta }) : h('p', { class: 'lede', text: 'Legg inn byggeår, konstruksjon og annet som er verdt å huske om huset.' }));
  if (tom) {
    return [SV.hjemBilde(), h('div', { class: 'empty' },
      h('h2', { text: 'Kom i gang' }),
      h('ol', null,
        h('li', { text: 'Legg inn rommene. Bredde og dybde er nok til at de kan tegnes.' }),
        h('li', { text: 'Legg inn sikringsskapet og kursene slik de står i fortegnelsen i skapdøra.' }),
        h('li', { text: 'Gå rundt med telefonen og trykk inn stikk, brytere og lys.' })),
      rw(h('div', { class: 'acts' }, btn('Legg inn rom', () => SV.nyttRom(), 'primary'), btn('Legg inn sikringsskap', () => redigerSkap()), btn('Ny sak', () => redigerSak())))), SV.nodinfo(), husfakta];
  }
  /* det som haster mest, står først. Resten ett trykk unna. */
  const haster = saker.filter(x => ['kritisk', 'høy'].includes(x.alvor)), andre = saker.filter(x => !haster.includes(x));
  const rader = [...haster.map(x => sakRad(x)),
    ...naa.map(o => h('div', { class: 'oppg' }, h('button', { class: 'rad-main oppg-navn', type: 'button', onclick: () => go('vedlikehold') },
      h('span', { class: 'kurs-navn' }, h('b', { text: o.tittel || 'Uten tittel' }), h('span', { class: 'chip ' + (o.f.niva === 'forfalt' ? 'crit' : 'warn'), text: statusTekst(o.f) })), h('span', { class: 'meta', text: 'Frist ' + fristTekst(o.f) + (o.kategori ? ' · ' + o.kategori : '') })),
      rw(btn('Utført', () => registrerUtfort(o.id))))),
    ...flagg.map(([kid, t]) => h('button', { class: 'rad', type: 'button', onclick: () => kursArk(kid) }, h('span', { class: 'rad-main' }, h('b', { text: t })), h('span', { class: 'rad-side' }, h('span', { class: 'chip warn', text: 'El' })))), ...andre.map(x => sakRad(x))];
  const maks = ui.altNaa ? rader.length : 5, neste = oppgaver().find(o => o.f && o.f.niva === 'senere');
  const kartl = kurser.length || rader.length ? [montert.length ? [bekr.length, montert.length, 'kurser er bekreftet ved å slå av sikringen', '#kurser'] : null, elP.length ? [medKurs.length, elP.length, 'elektriske punkter har kjent kurs', '#rom'] : null].filter(Boolean) : [];
  return [SV.hjemBilde(), h('div', { class: 'hjem' },
    h('div', { class: 'hjem-spalte' },
      h('section', null, h('div', { class: 'vhead' }, h('h2', { text: rader.length ? 'Bør gjøres nå' : 'Ingenting haster' }), rw(btn('Ny sak', () => redigerSak(), 'mini'))),
        rader.length ? h('div', { class: 'sheet' }, rader.slice(0, maks), rader.length > 5 ? h('div', { class: 'fot' }, btn(ui.altNaa ? 'Vis færre' : `Vis alle ${rader.length}`, () => { ui.altNaa = !ui.altNaa; render(); }, 'ghost')) : null) : null,
        neste ? h('p', { class: 'small dim' }, 'Neste vedlikehold: ', h('a', { class: 'neste-lenke', href: '#vedlikehold' }, `${neste.tittel}, ${fristTekst(neste.f)}`)) : null),
      SV.kartleggKort() || kartl.length ? h('section', null, h('h2', { text: 'Hvor godt huset er kjent' }), SV.kartleggKort(), kartl.length ? h('div', { class: 'sheet' }, kartl.map(([n, av, t2, mot]) => h('a', { class: 'stat', href: mot }, h('p', null, h('b', { text: `${n} av ${av}` }), ' ' + t2), fremdrift(n, av)))) : null) : null),
    h('div', { class: 'hjem-spalte' }, SV.nodinfo(), SV.systemer(), husfakta))];
}
function sakRad(s, forste) {
  const r = S.rom[s.romId];
  return h('button', { class: 'rad sak-rad', type: 'button', style: forste ? 'border-top:0' : null, onclick: () => go('saker', () => { ui.sakId = s.id; nullDraft(); }) },
    sev(s.alvor),
    h('span', { class: 'rad-main' },
      h('b', { text: s.tittel || 'Uten tittel' }),
      h('span', { class: 'meta', text: [s.system, r && r.navn, `${(s.hypoteser || []).length} ${(s.hypoteser || []).length === 1 ? 'hypotese' : 'hypoteser'}`, `${(s.logg || []).length} i loggen`].filter(Boolean).join(' · ') }),
      s.nesteSteg ? h('span', { class: 'small', text: 'Neste: ' + s.nesteSteg }) : null),
    h('span', { class: 'rad-side' }, h('span', { class: 'chip' + (s.status === 'løst' ? ' ok' : s.status === 'pågår' ? ' accent' : ''), text: stor(s.status || 'åpen') })));
}

/* ---------- Kurser ---------- */
/* Kurser som ikke hører til et skap som finnes, skal ikke bli borte */
function vUtenSkap() {
  const l = liste('kurser').filter(k => !S.skap[k.skapId]).sort(navnSort); if (!l.length) return null;
  return h('section', { class: 'sheet skap' }, h('header', { class: 'sheet-head' }, h('div', { class: 'grow' }, h('h2', { text: 'Uten sikringsskap' }), h('p', { class: 'meta', text: skapSortert().length ? 'Trykk på kursen, velg Rediger og sett den i riktig skap.' : 'Legg inn skapet først. Så kan kursene settes i det.' }))), l.map(vKursRad));
}
function vKurser() {
  if (ui.kartlegg && S.kurser[ui.kartlegg]) return vKartlegg(ui.kartlegg);
  ui.kartlegg = null;
  const skap = skapSortert();
  return [
    h('div', { class: 'vhead' },
      h('div', null, h('h1', { text: 'Sikringsskap og kurser' }),
        h('p', { class: 'lede', text: 'Trykk på en sikring for å se hva som henger på den, finne det i kartet, eller slå den av og merke hva som dør.' })),
      h('div', { class: 'acts' }, h('a', { class: 'btn', href: '#maling' }, 'Jordfeilsjekk'), rw(btn('Nytt skap', () => redigerSkap())))),
    vUtenSkap(),
    skap.length ? skap.map(vSkap) : h('div', { class: 'empty' },
      h('h2', { text: 'Ingen sikringsskap lagt inn' }),
      h('p', { text: 'Start med hovedskapet. Les av hovedsikring og jordfeilbryter, og legg inn kursene fra fortegnelsen i skapdøra.' }),
      rw(btn('Legg inn sikringsskap', () => redigerSkap(), 'primary')))
  ];
}
function vSkap(s) {
  const ks = kurserI(s.id);
  return h('section', { class: 'sheet skap' },
    h('header', { class: 'sheet-head' },
      h('div', { class: 'grow' },
        h('h2', { text: s.navn || 'Skap uten navn' }),
        h('p', { class: 'meta', text: [s.nett, s.hovedsikring ? `hovedsikring ${s.hovedsikring} A` : '', s.jfb ? `jordfeilbryter ${s.jfb}` : '', s.plassering].filter(Boolean).join(' · ') || 'Ingen detaljer lagt inn' }),
        s.notat ? h('p', { class: 'note', text: s.notat }) : null),
      rw(h('div', { class: 'acts' }, btn('Rediger', () => redigerSkap(s.id), 'ghost mini'), btn('Ny kurs', () => redigerKurs(null, s.id), 'mini')))),
    ks.length ? [vSkinne(ks), ks.map(vKursRad)] : h('p', { class: 'sheet-empty', text: 'Ingen kurser lagt inn i dette skapet.' }));
}
/* Sikringene slik de står på rad i skapet. Fargen er den samme som kursen har i etasjekartet. */
function vSkinne(ks) {
  return h('div', { class: 'skinne', role: 'group', 'aria-label': 'Sikringene i skapet' }, ks.map(k => h('button', { type: 'button', class: 'sikring ' + (k.status || 'antatt'), style: `--kf:${SV.kursFarge(k.id)}`, 'aria-label': kursTittel(k) + ', ' + sikringTekst(k), onclick: () => kursArk(k.id) },
    h('b', { text: nrTekst(k) }), h('i'), h('span', { text: sikringTekst(k) }))));
}
const lastNiva = (k, l) => (!k.ampere || !l.w ? '' : l.a / k.ampere > 1 ? 'crit' : l.a / k.ampere > 0.8 ? 'warn' : 'ok');
const kursStatus = k => h('span', { class: 'chip' + (k.status === 'bekreftet' ? ' ok' : k.status === 'planlagt' ? ' accent' : ''), text: stor(k.status || 'antatt') });
function vKursRad(k) {
  const l = last(k.id), niva = lastNiva(k, l), varsel = [kabelSjekk(k) ? 'Kabelen bør sjekkes' : '', k.jord === 'nei' ? 'Ujordet' : ''].filter(Boolean).join('. ');
  return h('button', { type: 'button', class: 'rad kursrad', onclick: () => kursArk(k.id) },
    h('i', { class: 'merke', style: `background:${SV.kursFarge(k.id)}`, text: nrTekst(k) }),
    h('span', { class: 'rad-main' }, h('span', { class: 'kurs-navn' }, h('b', { text: k.navn || 'Uten navn' }), k.status === 'bekreftet' ? null : kursStatus(k)),
      h('span', { class: 'meta', text: l.navn.length ? l.navn.join(', ') : 'Ingen punkter koblet til' }), varsel ? h('span', { class: 'flag warn', text: varsel }) : null),
    h('span', { class: 'kurs-tall' }, h('b', { text: sikringTekst(k) }), l.w ? h('span', { class: niva === 'crit' ? 'flag crit' : niva === 'warn' ? 'flag warn' : 'dim', text: fmtA(l.a) + ' last' }) : null, k.ampere && l.w ? bar(l.a / k.ampere, niva) : null));
}
/* Alt om én kurs, med veien til kartet og til testen */
function kursArk(id) {
  const k = S.kurser[id]; if (!k) return; const l = last(id), niva = lastNiva(k, l), dlg = $('dlg'), lukk = fn => () => { dlg.close(); fn(); }, kab = kabelSjekk(k);
  const ps = liste('punkter').filter(p => p.kursId === id), rom = romSortert().filter(r => ps.some(p => p.romId === r.id)), rad = (a, b) => h('p', { class: 'ark-fakta' }, h('span', { text: a }), h('b', { text: b }));
  dlg.replaceChildren(h('div', { class: 'form kursark' }, h('header', { class: 'form-head' }, h('i', { class: 'merke stor', style: `background:${SV.kursFarge(id)}`, text: nrTekst(k) }), h('div', { class: 'grow' }, h('h2', { text: k.navn || 'Uten navn' }), kursStatus(k)), btn('Lukk', () => dlg.close(), 'ghost')),
    h('div', { class: 'form-body' },
      h('div', { class: 'acts' }, ps.some(p => S.rom[p.romId]) ? btn('Vis i kartet', lukk(() => SV.visITegning('kurser', id)), 'primary') : null, rw([k.status !== 'planlagt' ? btn('Slå av og test', lukk(() => { ui.kartlegg = id; if (ui.view !== 'kurser') { ui.keep = true; location.hash = 'kurser'; } else { render(); window.scrollTo(0, 0); } })) : null, btn('Rediger', () => { dlg.close(); redigerKurs(id); })])),
      h('div', { class: 'faktablokk' }, rad('Sikring', sikringTekst(k)), rad('Kabel', k.tverrsnitt ? nb(k.tverrsnitt) + ' mm²' : 'ukjent'), rad('Jord', { ja: 'jordet', nei: 'ujordet' }[k.jord] || 'ukjent'),
        l.w ? [rad('Alt på samtidig', `${fmtA(l.a)}${k.ampere ? ` av ${k.ampere} A` : ''}, ${fmtW(l.w)}`), k.ampere ? bar(l.a / k.ampere, niva) : null] : null),
      kab ? h('p', { class: 'flag warn', text: kab }) : null, k.jord === 'nei' ? h('p', { class: 'flag warn', text: 'Kursen er ujordet.' }) : null, k.notat ? h('p', { class: 'note', text: k.notat }) : null,
      ps.length ? rom.map(r => h('div', null, h('h3', { text: `${r.navn}, ${String(r.etasje).toLowerCase()}` }), ps.filter(p => p.romId === r.id).sort(navnSort).map(p => h('button', { type: 'button', class: 'ark-rad', onclick: lukk(() => SV.visITegning('punkter', p.id)) }, h('i', { class: 'merke', style: `background:${SV.kursFarge(id)}` }, SV.ikon(p)), h('span', { class: 'ark-navn' }, h('b', { text: p.navn || 'Uten navn' }), h('span', { class: 'meta', text: [p.type, p.watt ? fmtW(p.watt) : '', p.bekreftet ? 'testet' : 'ikke testet'].filter(Boolean).join(' · ') }))))))
        : h('p', { class: 'small dim', text: 'Ingen punkter er koblet til. Slå av sikringen, og merk det som dør.' }))));
  dlg.showModal();
}
function vKartlegg(kid) {
  const k = S.kurser[kid];
  const pts = liste('punkter').filter(p => erEl(p.type));
  const mine = pts.filter(p => p.kursId === kid).length;
  /* rommene kursen sto i da du begynte, først. Rekkefølgen ligger fast, så ingenting flytter seg mens du trykker. */
  if (!vKartlegg.start || vKartlegg.start.kid !== kid) vKartlegg.start = { kid, rom: new Set(pts.filter(p => p.kursId === kid).map(p => p.romId)) };
  const rom = romSortert(), mineRom = rom.filter(r => vKartlegg.start.rom.has(r.id));
  const ferdig = () => {
    vKartlegg.start = null;
    if (S.kurser[kid] && S.kurser[kid].status !== 'bekreftet') { write('kurser', kid, { ...clone(S.kurser[kid]), status: 'bekreftet' }); toast(kursKort(k) + ' er merket som bekreftet.'); }
    ui.kartlegg = null; render(); window.scrollTo(0, 0);
  };
  return [
    h('section', { class: 'kart-top' },
      h('p', { class: 'eyebrow', text: 'Kartlegger' }),
      h('h1', null, h('span', { class: 'tape big', text: nrTekst(k) }), ' ', k.navn || 'Uten navn'),
      h('p', { class: 'lede', text: 'Slå av denne sikringen. Gå gjennom huset og trykk på alt som er dødt. Trykk en gang til for å angre.' }),
      h('div', { class: 'acts' },
        btn('Lukk uten å bekrefte', () => { vKartlegg.start = null; ui.kartlegg = null; render(); window.scrollTo(0, 0); }),
        ui.readOnly ? h('span', { class: 'dim small', text: `${mine} ${mine === 1 ? 'punkt' : 'punkter'} på kursen` }) : null)),
    rom.length ? [...(mineRom.length ? [['Her er kursen fra før', mineRom]] : []), ...grupperEtasje(rom.filter(r => !mineRom.includes(r)))].map(([et, rs]) => h('section', null,
      h('h2', { class: 'etasje', text: et }),
      rs.map(r => h('div', { class: 'kart-rom' },
        h('h3', { text: r.navn + (r.del === 'Utleiedel' && !/utleie/i.test(r.navn || '') ? ' (utleiedel)' : '') }),
        h('div', { class: 'toggles' },
          pts.filter(p => p.romId === r.id).sort(navnSort).map(p => vToggle(p, kid)),
          rw(h('button', { class: 'pt-add', type: 'button', onclick: () => redigerPunkt(null, { romId: r.id, kursId: kid, bekreftet: true }) }, '+ Punkt'))))))) :
      h('div', { class: 'empty' }, h('h2', { text: 'Ingen rom ennå' }), h('p', { text: 'Legg inn rommene først, så kan du merke punktene etter hvert som du går runden.' })),
    rw(h('div', null, btn('Nytt rom', () => SV.nyttRom()))),
    /* 5: knappen er med nederst på skjermen hele runden */
    rw(h('div', { class: 'kart-bunn' }, h('span', { text: `${mine} ${mine === 1 ? 'punkt' : 'punkter'} på ${kursKort(k)}` }), btn(k.status === 'bekreftet' ? 'Ferdig' : 'Ferdig, bekreft', ferdig, 'primary')))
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
/* Skjuler rommene som ikke passer. Treffer søket bare et punkt, står punktet under romnavnet. */
function romFilter(rot) {
  const t = String(ui.romSok || '').trim().toLowerCase(), har = x => String(x || '').toLowerCase().includes(t); let n = 0;
  for (const a of rot.querySelectorAll('.romark')) {
    const id = a.querySelector('.rom-hode').id.slice(4), pt = t && !har((S.rom[id] || {}).navn) ? liste('punkter').filter(p => p.romId === id && (har(p.navn) || har(p.type))) : [], vis = !t || pt.length || har((S.rom[id] || {}).navn);
    a.hidden = !vis; if (vis) n++; const gml = a.querySelector('.rom-treff'); if (gml) gml.remove();
    if (pt.length) a.querySelector('.ark-navn').append(h('span', { class: 'meta rom-treff', text: pt.slice(0, 3).map(p => p.navn || p.type).join(', ') + (pt.length > 3 ? ` og ${pt.length - 3} til` : '') }));
  }
  for (const l of rot.querySelectorAll('.romliste')) l.hidden = ![...l.querySelectorAll('.romark')].some(a => !a.hidden);
  const f = rot.querySelector('#romSok'); if (f) { let m = $('romTomt'); if (!m) { m = h('p', { id: 'romTomt', class: 'dim', role: 'status' }); f.after(m); } m.textContent = n || !t ? '' : 'Ingen rom eller punkter passer.'; m.hidden = !!n || !t; }
}
function vRom() {
  const rom = romSortert();
  if (ui.romSok) queueMicrotask(() => { if (ui.view === 'rom') romFilter($('view')); });
  return [
    h('div', { class: 'vhead' },
      h('div', null, h('h1', { text: 'Rom og punkter' }),
        h('p', { class: 'lede', text: 'Alt som er verdt å finne igjen: stikk, lys, faste apparater, kraner og sluk.' })),
      !rom.length ? null : h('div', { class: 'acts' },
        h('label', { class: 'inline' }, h('input', { type: 'checkbox', id: 'bareUkjent', checked: ui.bareUkjent, onchange: e => { ui.bareUkjent = e.target.checked; render(); } }), 'Bare uten kjent kurs'),
        rw(btn('Nytt rom', () => SV.nyttRom())))),
    rom.length > 8 ? h('input', { type: 'search', id: 'romSok', class: 'rom-sok', placeholder: 'Finn rom eller punkt', 'aria-label': 'Finn rom eller punkt', value: ui.romSok || '', oninput: e => { ui.romSok = e.target.value; romFilter($('view')); } }) : null,
    rom.length ? grupperEtasje(rom).map(([et, rs]) => { const l = rs.map(vRomArk).filter(Boolean); return l.length ? h('section', { class: 'romliste' }, h('h2', { class: 'etasje', text: et }), l) : null; }).concat(ui.bareUkjent && !liste('punkter').some(p => erEl(p.type) && !(p.kursId && S.kurser[p.kursId])) ? h('p', { class: 'lede', text: 'Alle elektriske punkter har kjent kurs.' }) : null) :
      h('div', { class: 'empty' }, h('h2', { text: 'Ingen rom lagt inn' }),
        h('p', { text: 'Legg inn ett rom om gangen, og punktene i rommet etter hvert som du finner dem.' }),
        rw(btn('Legg inn rom', () => SV.nyttRom(), 'primary')))
  ];
}
/* Rommet i smått, med sin egen form. Et rom uten mål får en stiplet rute. */
function romForm(r) {
  const har = r.plan && typeof r.plan.b === 'number' && typeof r.plan.d === 'number', q = har ? r.plan : { x: 0, y: 0, b: 4, d: 3 }, p = SV.geo.hjorner(q);
  const xs = p.map(a => a[0]), ys = p.map(a => a[1]), x = Math.min(...xs), y = Math.min(...ys), b = Math.max(...xs) - x || 1, d = Math.max(...ys) - y || 1, m = 26 / Math.max(b, d, 3.5);
  return s('svg', { viewBox: '0 0 30 30', class: 'romform g-' + (har ? SV.kart.gulv(r) : 'uten'), 'aria-hidden': 'true' }, s('polygon', { points: p.map(a => `${((a[0] - x - b / 2) * m + 15).toFixed(1)},${((a[1] - y - d / 2) * m + 15).toFixed(1)}`).join(' ') }));
}
function vRomArk(r) {
  const tIx = p => { const i = TYPER.findIndex(t => t[0] === p.type); return i < 0 ? TYPER.length : i; };
  let ps = liste('punkter').filter(p => p.romId === r.id).sort((a, b) => (tIx(a) - tIx(b)) || navnSort(a, b));
  const alle = ps.length;
  if (ui.bareUkjent) { ps = ps.filter(p => erEl(p.type) && !(p.kursId && S.kurser[p.kursId])); if (!ps.length) return null; }
  /* mange rom: ett trykk åpner rommet. Få rom: alt står åpent. */
  const apen = ui.bareUkjent || (ui.apneRom && r.id in ui.apneRom ? ui.apneRom[r.id] : romSortert().length <= 4), saker = liste('saker').filter(x => x.romId === r.id && x.status !== 'løst').length;
  return h('div', { class: 'sheet romark' },
    h('header', { class: 'sheet-head' },
      h('button', { type: 'button', class: 'rom-hode', id: 'rom_' + r.id, 'aria-expanded': String(!!apen), onclick: () => { (ui.apneRom = ui.apneRom || {})[r.id] = !apen; render(); } },
        romForm(r), h('span', { class: 'ark-navn' }, h('span', { class: 'chips' }, h('h3', { text: r.navn || 'Rom uten navn' }), r.del === 'Utleiedel' ? h('span', { class: 'chip accent', text: 'Utleiedel' }) : null, saker ? h('span', { class: 'chip warn', text: saker === 1 ? '1 sak' : saker + ' saker' }) : null),
          h('span', { class: 'meta', text: [r.plan && typeof r.plan.b === 'number' ? nb(Math.round(SV.geo.areal(r.plan) * 10) / 10) + ' m²' : 'ikke tegnet', alle ? `${alle} ${alle === 1 ? 'punkt' : 'punkter'}` : 'ingen punkter'].join(' · ') })))),
    apen ? [r.notat || !ui.readOnly || SV.geo.harPlan(r) ? h('div', { class: 'rom-mer' }, r.notat ? h('p', { class: 'note', text: r.notat }) : null, h('div', { class: 'acts' }, SV.geo.harPlan(r) ? btn('Vis i kartet', () => SV.apneRom(r.id), 'mini') : null, rw([btn('Nytt punkt', () => redigerPunkt(null, { romId: r.id }), 'mini'), btn('Rediger', () => redigerRom(r.id), 'mini')]))) : null,
      ps.length ? ps.map(vPunktRad) : h('p', { class: 'sheet-empty', text: 'Ingen punkter lagt inn.' })] : null);
}
function vPunktRad(p) {
  const k = S.kurser[p.kursId], el = erEl(p.type);
  const side = el
    ? (k ? [h('span', { class: 'chip' + (k.status === 'planlagt' ? ' accent' : ''), text: kursKort(k) }), p.bekreftet ? h('span', { class: 'chip ok', text: 'Testet' }) : null]
      : h('span', { class: 'chip warn', text: 'Ukjent kurs' }))
    : null;
  const farge = el ? SV.kursFarge(p.kursId) : p.type === 'Vann' || p.type === 'Avløp' ? 'var(--k-vann)' : 'var(--ink-2)';
  const inn = [h('i', { class: 'merke' + (farge ? '' : ' uten'), style: farge ? `background:${farge}` : null }, SV.ikon(p)),
    h('span', { class: 'rad-main' },
      h('b', { text: p.navn || 'Uten navn' }),
      h('span', { class: 'meta', text: [p.type || 'Annet', p.watt ? fmtW(p.watt) : '', p.notat].filter(Boolean).join(' · ') })),
    h('span', { class: 'rad-side' }, side)];
  return ui.readOnly ? h('div', { class: 'rad medmerke' }, inn) : h('button', { class: 'rad medmerke', type: 'button', onclick: () => redigerPunkt(p.id) }, inn);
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
        vis.length ? rw(btn('Ny sak', () => redigerSak(), 'primary')) : null)),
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
          btn('Rediger', () => redigerSak(id)), btn('Ta bilde', () => SV.taBilde({ tittel: s.tittel || 'Sak', sakId: id, romId: s.romId || '' })), btn('Ark til håndverker', () => SV.tilHandverker('sak', id))))),
      h('div', { class: 'blk' }, h('h3', { text: 'Symptom' }), h('p', { class: 'pre', text: s.symptom || 'Ikke beskrevet.' })),
      h('div', { class: 'blk' }, h('h3', { text: 'Neste steg' }), h('p', { class: 'pre', text: s.nesteSteg || 'Ikke bestemt.' }))),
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
          rw(slettKnapp(() => endreSak(id, y => { taUt(y.logg, x, x.i); }), 'Fjern', 'mini')))) :
          h('p', { class: 'sheet-empty', text: 'Ingenting loggført ennå.' }))),
    h('section', null,
      h('h2', { text: 'Hypoteser' }),
      h('div', { class: 'sheet' },
        hyp.length ? hyp.map((x, i) => h('div', { class: 'hyp', dataset: { s: x.status || 'åpen' }, style: i === 0 ? 'border-top:0' : null },
          ui.readOnly ? h('span', { class: 'chip', text: stor(x.status || 'åpen') }) :
            h('button', { type: 'button', class: 'btn mini hypst', title: 'Bytt status', onclick: () => endreSak(id, y => { const z = (x.id != null && y.hypoteser.find(q => q.id === x.id)) || y.hypoteser[i]; z.status = HYPSTATUS[(HYPSTATUS.indexOf(z.status || 'åpen') + 1) % HYPSTATUS.length]; }) }, stor(x.status || 'åpen')),
          h('p', { text: x.tekst }),
          rw(slettKnapp(() => endreSak(id, y => { taUt(y.hypoteser, x, i); }), 'Fjern', 'mini')))) :
          h('p', { class: 'sheet-empty', style: 'border-top:0', text: 'Ingen hypoteser ennå. Skriv ned hva du tror kan være årsaken, så kan du krysse dem av etter hvert.' }),
        rw(h('form', { class: 'addrow', onsubmit: e => { e.preventDefault(); leggHyp(); } },
          h('input', { type: 'text', id: 'hyp_ny', placeholder: 'Mulig årsak', value: d.hyp, autocomplete: 'off', oninput: e => { d.hyp = e.target.value; } }),
          h('button', { type: 'submit', class: 'btn' }, 'Legg til'))))),
    (() => { const dok = liste('dokumenter').filter(x => x.sakId === id); return dok.length || !ui.readOnly ? h('section', null, h('div', { class: 'vhead' }, h('h2', { text: 'Bilder og dokumenter' }), rw(btn('Ta bilde', () => SV.taBilde({ tittel: s.tittel || 'Sak', sakId: id, romId: s.romId || '' }), 'mini'))),
      dok.length ? h('div', { class: 'sheet blk' }, SV.bildene(dok)) : h('p', { class: 'small dim', text: 'Et bilde av det du ser, er til hjelp når du skal vise saken til en fagperson.' })) : null; })(),
    rw(h('div', null, slettKnapp(() => { const g = remove('saker', id); ui.sakId = null; render(); toast('Saken er slettet.', g); }, 'Slett saken')))
  ];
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
      rw(h('div', { class: 'acts' }, btn('Logg utført arbeid', loggArbeid), alle.length ? btn('Ny oppgave', () => redigerOppgave(), 'primary') : null))),
    alle.length ? null : h('div', { class: 'empty' },
      h('h2', { text: 'Ingen faste jobber ennå' }),
      h('p', { text: 'Legg inn det som må gjøres med jevne mellomrom: maling, takrenner, filtre og batterier. Sett hvor ofte, så regner journalen ut neste frist.' }),
      rw(btn('Ny oppgave', () => redigerOppgave(), 'primary'))),
    gruppe('Bør gjøres nå', alle.filter(o => o.f && o.f.niva !== 'senere')),
    gruppe('Senere', alle.filter(o => o.f && o.f.niva === 'senere')),
    gruppe('Uten dato', alle.filter(o => !o.f), 'Disse har ingen frist, fordi det ikke er registrert når de sist ble gjort. Trykk Utført og velg datoen, også om det er lenge siden.'),
    alle.some(o => o.f) ? vAarshjul(alle) : null,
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
            h('small', { text: mi === 0 || (i === 0 && mi !== 11) ? String(y) : ' ' }));
        })),
      h('p', { class: 'small dim', text: 'Én strek per jobb. Røde streker er jobber som har gått over fristen.' })));
}
function vOppgave(o) {
  const f = o.f, sist = sistUtfort(o), r = S.rom[o.romId];
  const inn = [h('span', { class: 'kurs-navn' }, h('b', { text: o.tittel || 'Uten tittel' }),
    f ? h('span', { class: 'chip ' + (f.niva === 'forfalt' ? 'crit' : f.niva === 'snart' ? 'warn' : ''), text: statusTekst(f) }) : null,
    o.forslag ? h('span', { class: 'chip accent', text: 'Forslag' }) : null),
  h('span', { class: 'meta', text: [f ? 'Frist ' + fristTekst(f) : 'Uten dato', intervallTekst(o), sist ? 'sist ' + fmtDato(sist) : 'ikke registrert utført', o.kategori, r && r.navn].filter(Boolean).join(' · ') }),
  o.notat ? h('span', { class: 'note', text: o.notat }) : null];
  return h('div', { class: 'oppg' }, ui.readOnly ? h('div', { class: 'rad-main' }, inn) : h('button', { type: 'button', class: 'rad-main oppg-navn', 'aria-label': 'Rediger ' + (o.tittel || 'oppgaven'), onclick: () => redigerOppgave(o.id) }, inn), rw(btn('Utført', () => registrerUtfort(o.id))));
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
      taUt(t.historikk = t.historikk || [], x, x.i);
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
      if (harHist) { toast('Oppgaven er fjernet. Historikken står igjen under Utført.', write('vedlikehold', id, { ...clone(old), engang: true })); }
      else { toast('Oppgaven er slettet.', remove('vedlikehold', id)); }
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
  const kopier = () => {
    const ta = $('eksport');
    const ok = () => toast('Kopiert. Lim den inn i chatten.');
    const fallback = () => { ta.focus(); ta.select(); toast('Teksten er markert. Kopier den fra menyen.'); };
    try { navigator.clipboard.writeText(ta.value).then(ok, fallback); } catch (e) { fallback(); }
  };
  return [
    h('div', { class: 'vhead' }, h('div', null,
      h('h1', { text: 'For AI' }),
      h('p', { class: 'lede', text: 'Hele journalen som tekst. Kopier den, lim den inn i en chat og still spørsmålet ditt etterpå. Da har AI-en det samme grunnlaget som du har her.' }))),
    h('section', null,
      h('div', { class: 'vhead' },
        h('div', null, h('h2', { text: 'Alt som tekst' })),
        h('div', { class: 'acts' },
          h('label', { class: 'inline' }, h('input', { type: 'checkbox', id: 'medLoste', checked: ui.medLoste, onchange: e => { ui.medLoste = e.target.checked; render(); } }), 'Ta med løste saker'),
          btn('Kopier', kopier, 'primary'),
          btn('Last ned som .md', () => lastNed('huset.md', tekst, 'text/markdown')),
          btn('Last ned som .json', () => lastNed('huset.json', jsonKopi(), 'application/json')))),
      h('textarea', { class: 'eksport', id: 'eksport', readonly: '', spellcheck: 'false', 'aria-label': 'Journalen som tekst', value: tekst }),
      h('p', { class: 'small dim', text: 'Teksten inneholder alt du har skrevet inn, også nødinfo og dokumentlenker. Tenk over hvor du limer den inn.' }))
  ];
}
/* Sikkerhetskopien har samme form som i den gamle appen: { eksportert, meta: { id: rad }, rom: { … }, … } */
const jsonKopi = () => JSON.stringify({ eksportert: today(), ...S }, null, 2);
function lastNed(navn, tekst, type) {
  const url = URL.createObjectURL(new Blob([tekst], { type: type + ';charset=utf-8' })), a = h('a', { href: url, download: navn });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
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
let skjemaLukkes = null;
function openForm(cfg) {
  const dlg = $('dlg'), saa = bilde();
  const medGrunnlag = fn => { grunnlag = saa; try { return fn(); } finally { grunnlag = null; } };
  const vals = cfg.values || {}; let lagret = false;
  const rows = cfg.fields.map(f => {
    const id = 'f_' + f.key;
    const ctl = kontroll(f, vals[f.key]);
    const lab = h('label', { for: id, text: f.label });
    return h('div', { class: 'field' + (f.half ? ' half' : '') + (f.half && f.type === 'number' ? ' talfelt' : '') + (f.type === 'checkbox' ? ' check' : '') },
      f.type === 'checkbox' ? [ctl, lab] : [lab, ctl],
      f.hint ? h('p', { class: 'hint', text: f.hint }) : null,
      h('p', { class: 'err', id: id + '_e', hidden: true }));
  });
  const form = h('form', { class: 'form', novalidate: '' },
    h('header', { class: 'form-head' }, h('h2', { text: cfg.title }), btn('Lukk', () => dlg.close(), 'ghost')),
    h('div', { class: 'form-body' }, rows),
    h('footer', { class: 'form-foot' },
      cfg.onDelete ? slettKnapp(() => { lagret = true; medGrunnlag(cfg.onDelete); dlg.close(); render(); }, cfg.slettTekst || 'Slett') : null,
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
    /* cfg.sjekk(verdier) kan gi { felt: melding } for regler som gjelder flere felt */
    if (!bad && cfg.sjekk) for (const [k, msg] of Object.entries(cfg.sjekk(out) || {})) {
      const e2 = $('f_' + k + '_e'); e2.textContent = msg; e2.hidden = false; bad = bad || { key: k };
    }
    if (bad) { $('f_' + bad.key).focus(); return; }
    lagret = true; dlg.close(); medGrunnlag(() => cfg.onSave(out)); render();
  });
  /* lukkes skjemaet uten å lagre etter at du har skrevet i det, kan det hentes tilbake */
  const lesAlle = () => Object.fromEntries(cfg.fields.map(f => [f.key, les(f)])), start = {};
  dlg.replaceChildren(form); Object.assign(start, { v: JSON.stringify(lesAlle()) });
  skjemaLukkes = () => {
    if (lagret || !dlg.contains(form)) return;
    const naa = lesAlle(); if (JSON.stringify(naa) !== start.v) toast('Ikke lagret.', null, ['Hent tilbake', () => { for (const f of cfg.fields) if (f.type === 'number' && Number.isNaN(naa[f.key])) naa[f.key] = null; openForm({ ...cfg, values: { ...vals, ...naa } }); }]);
  };
  if (!dlg.open) dlg.showModal();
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
      toast('Skapet og kursene i det er slettet.', remove('skap', id));
    } : null
  });
}
function slettKurs(id) {
  for (const p of liste('punkter').filter(p => p.kursId === id)) write('punkter', p.id, { ...clone(S.punkter[p.id]), kursId: '', bekreftet: false });
  return remove('kurser', id);
}
/* Neste ledige nummer i skapet, skrevet på samme måte som de andre: 07 etter 06. Tomt når numrene ikke er tall. */
function nesteNr(skapId) {
  const l = liste('kurser').filter(k => k.skapId === skapId).map(k => String(k.nr || '').trim()); if (!l.length) return '1';
  const t = l.filter(n => /^\d+$/.test(n)); if (!t.length) return '';
  return String(Math.max(...t.map(Number)) + 1).padStart(t.some(n => /^0\d/.test(n)) ? 2 : 1, '0');
}
function redigerKurs(id, skapId) {
  const old = id ? S.kurser[id] : {};
  const skap = skapSortert();
  openForm({
    title: id ? 'Rediger kurs' : 'Ny kurs',
    values: id ? { ...old, skapId: S.skap[old.skapId] ? old.skapId : (skap[0] || {}).id, tverrsnitt: old.tverrsnitt == null ? '' : String(old.tverrsnitt) } : { skapId, nr: nesteNr(skapId), kar: 'Ukjent', jord: 'ukjent', status: 'antatt', tverrsnitt: '' },
    fields: [
      skap.length > 1 || (id && skap.length && !S.skap[old.skapId]) ? { key: 'skapId', label: 'Sikringsskap', type: 'select', options: skap.map(s => [s.id, s.navn]) } : null,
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
      const sk = v.skapId || old.skapId || skapId;
      write('kurser', id || nyId(), { ...clone(old), ...v, skapId: sk, tverrsnitt: Number.isFinite(tv) ? tv : null });
      if (!id) toast(`${v.navn} er lagt inn.`, null, ['Neste kurs', () => redigerKurs(null, sk)]);
    },
    onDelete: id ? () => toast('Kursen er slettet.', slettKurs(id)) : null
  });
}
function redigerRom(id, preset, medMaal) {
  const old = id ? S.rom[id] : {};
  openForm({
    title: id ? 'Rediger rom' : 'Nytt rom', values: id ? old : { etasje: '1. etasje', del: 'Hoveddel', ...preset },
    fields: [
      { key: 'navn', label: 'Navn', required: true, placeholder: 'Stue' },
      ...(medMaal && !id ? [{ key: 'b', label: 'Bredde (m)', type: 'number', half: true, hint: 'Mot høyre på tegningen. Kan settes senere.' }, { key: 'd', label: 'Dybde (m)', type: 'number', half: true, hint: 'Nedover, mot forsiden av huset.' }] : []),
      { key: 'etasje', label: 'Etasje', type: 'select', options: ETASJER, half: true },
      { key: 'del', label: 'Del av huset', type: 'select', options: ['Hoveddel', 'Utleiedel'], half: true },
      { key: 'notat', label: 'Notat', type: 'textarea' }],
    sjekk: v => { const f = {}; if (!medMaal || id) return f; for (const k of ['b', 'd']) if (v[k] != null && (v[k] < 0.3 || v[k] > 40)) f[k] = 'Skriv et mål mellom 0,3 og 40 meter.'; if ((v.b == null) !== (v.d == null)) f[v.b == null ? 'b' : 'd'] = 'Skriv begge målene, eller ingen.'; return f; },
    onSave: v => {
      const { b, d, ...rad } = v;
      if (b != null && d != null) {
        /* legges til høyre for det som alt er tegnet i etasjen, og kan dras på plass */
        const andre = liste('rom').filter(r => r.etasje === rad.etasje && r.plan && typeof r.plan.b === 'number');
        rad.plan = { x: andre.length ? SV.geo.cm(Math.max(...andre.map(r => r.plan.x + r.plan.b)) + SV.kart.inner()) : 0, y: andre.length ? Math.min(...andre.map(r => r.plan.y)) : 0, b: SV.geo.cm(b), d: SV.geo.cm(d), malt: false };
      }
      const ny = id || nyId(); write('rom', ny, { ...clone(old), ...rad });
      if (!id) toast(rad.navn + ' er lagt inn.', null, rad.plan ? ['Vis i kartet', () => SV.apneRom(ny)] : ['Sett mål', () => SV.redigerMal(ny)]);
    },
    onDelete: id ? () => {
      for (const p of liste('punkter').filter(p => p.romId === id)) remove('punkter', p.id);
      for (const s of liste('saker').filter(s => s.romId === id)) write('saker', s.id, { ...clone(S.saker[s.id]), romId: '' });
      for (const t of liste('vedlikehold').filter(t => t.romId === id)) write('vedlikehold', t.id, { ...clone(S.vedlikehold[t.id]), romId: '' });
      for (const c of ['nett', 'nettmal', 'dokumenter']) for (const x of liste(c).filter(x => x.romId === id)) write(c, x.id, { ...clone(S[c][x.id]), romId: '' });
      toast('Rommet og punktene i det er slettet.', remove('rom', id));
    } : null
  });
}
/* Høyden ligger i pos.z, og gir bare mening når punktet er plassert i rommet. */
const harPos = x => !!x.pos && typeof x.pos.x === 'number' && typeof x.pos.y === 'number';
const hoydefelt = old => harPos(old) ? { key: 'z', label: 'Høyde over gulvet (m)', type: 'number', hint: 'Tomt gir vanlig høyde: stikk 0,3, bryter 1,1, lys i taket, alt annet 0,8.' } : null;
function medHoyde(old, v) {
  const { z, ...rad } = v;
  if (harPos(old)) { rad.pos = { ...old.pos }; if (z == null) delete rad.pos.z; else rad.pos.z = z; }
  return rad;
}
function redigerPunkt(id, preset) {
  const rom = romSortert();
  if (!rom.length) { toast('Legg inn et rom først.'); SV.nyttRom(); return; }
  const old = id ? S.punkter[id] : {};
  const kursvalg = [['', 'Ukjent eller ikke aktuelt']];
  for (const s of skapSortert()) for (const k of kurserI(s.id)) kursvalg.push([k.id, `${s.navn}: ${kursTittel(k)}${k.status === 'planlagt' ? ' (planlagt)' : ''}`]);
  openForm({
    title: id ? 'Rediger punkt' : 'Nytt punkt',
    values: id ? { ...old, z: harPos(old) ? old.pos.z : null } : { type: 'Stikkontakt', kursId: '', bekreftet: false, ...(preset || {}) },
    fields: [
      { key: 'navn', label: 'Navn', required: true, placeholder: 'Stikk ved vinduet' },
      { key: 'romId', label: 'Rom', type: 'select', half: true, options: rom.map(r => [r.id, r.navn + (r.del === 'Utleiedel' ? ' (utleiedel)' : '')]) },
      { key: 'type', label: 'Type', type: 'select', half: true, options: TYPER.map(t => t[0]) },
      { key: 'kursId', label: 'Kurs', type: 'select', options: kursvalg },
      { key: 'bekreftet', label: 'Testet: sikringen var av og punktet var dødt', type: 'checkbox' },
      { key: 'watt', label: 'Effekt (W)', type: 'number', hint: 'Påstemplet effekt. Brukes til å regne last på kursen.' },
      hoydefelt(old),
      { key: 'notat', label: 'Notat', type: 'textarea', rows: 2 }].filter(Boolean),
    onSave: v => write('punkter', id || nyId(), { ...clone(old), ...medHoyde(v.romId === old.romId ? old : {}, v), ...(v.romId === old.romId ? {} : { pos: undefined, uteplassId: undefined }), bekreftet: v.kursId ? v.bekreftet : false }),
    onDelete: id ? () => toast('Punktet er slettet.', remove('punkter', id)) : null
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
      id ? { key: 'status', label: 'Status', type: 'select', half: true, options: SAKSTATUS.map(a => [a, stor(a)]) } : null,
      { key: 'romId', label: 'Sted', type: 'select', half: true, options: [['', 'Hele huset eller ukjent'], ...romSortert().map(r => [r.id, r.navn])] },
      { key: 'symptom', label: 'Symptom', type: 'textarea', rows: 4, hint: 'Hva skjer, når skjer det, og hva har du lagt merke til?' },
      { key: 'nesteSteg', label: 'Neste steg', type: 'textarea', rows: 2 }].filter(Boolean),
    onSave: v => {
      const nid = id || nyId();
      write('saker', nid, { hypoteser: [], logg: [], opprettet: today(), status: 'åpen', ...clone(old), ...v, oppdatert: today() });
      if (!id) { ui.sakId = nid; nullDraft(); if (ui.view !== 'saker') go('saker'); }
    }
  });
  if (id) return;
  /* system og sted følger det du skriver, til du velger selv */
  const valgt = {}; for (const k of ['system', 'romId']) $('f_' + k).addEventListener('change', () => { valgt[k] = true; });
  $('f_tittel').addEventListener('input', e => { const g = gjettSak(e.target.value); for (const k of ['system', 'romId']) if (!valgt[k]) $('f_' + k).value = g[k]; });
}
const SAKORD = [['Nett', /wifi|wi-fi|internett|ruter|nettverk|fiber/], ['Smarthus', /homey|smart|føler|automat/], ['Fukt', /fukt|mugg|råte|kondens/], ['VVS', /lekk|drypp|avløp|sluk|kran|vann|toalett|dusj|rør(?!lig)|tett/], ['El', /sikring|kurs|strøm|jordfeil|stikk|lys|bryter|varmekabel|kortslut/], ['Bygg', /vindu|dør|tak|gulv|vegg|sprekk|trapp|terrasse|panel/]];
function gjettSak(tekst) {
  const t = String(tekst || '').toLowerCase(), ord = t.split(/[^\p{L}\p{N}]+/u), treff = SAKORD.find(([, r]) => r.test(t));
  /* «badet» og «på badet» er Bad. Det lengste navnet vinner, så «gang oppe» slår «gang». */
  const rom = liste('rom').filter(r => { const n = String(r.navn || '').trim().toLowerCase(); return n.length > 1 && (n.includes(' ') ? t.includes(n) : ord.some(o => o === n || (o.startsWith(n) && /^(et|en|a|ene|met)$/.test(o.slice(n.length))))); }).sort((a, b) => b.navn.length - a.navn.length)[0];
  return { system: treff ? treff[0] : 'El', romId: rom ? rom.id : '' };
}

/* ---------- oppstart ---------- */
$('view').addEventListener('focusout', () => { if (ui.dirty) setTimeout(() => { if (ui.dirty) scheduleRender(); }, 0); });
$('dlg').addEventListener('click', e => { if (e.target === $('dlg')) $('dlg').close(); });
$('dlg').addEventListener('close', () => { if ($('dlg').open) return; const f = skjemaLukkes; skjemaLukkes = null; if (f) f(); $('dlg').replaceChildren(); });
const visMer = () => {
  /* de samme lenkene som øverst, i grupper, så alt i huset er ett trykk unna */
  const grupper = new Map(); for (const a of document.querySelectorAll('#tabs a[data-gruppe]')) { const g = a.dataset.gruppe; if (!g) continue; const b = a.cloneNode(true); b.querySelectorAll('[id]').forEach(x => x.removeAttribute('id')); b.addEventListener('click', () => $('dlg').close()); if (!grupper.has(g)) grupper.set(g, []); grupper.get(g).push(b); }
  $('dlg').replaceChildren(h('div', { class: 'form' }, h('header', { class: 'form-head' }, h('h2', { text: 'Alt om huset' }), btn('Lukk', () => $('dlg').close(), 'ghost')), h('nav', { class: 'mer-liste', 'aria-label': 'Alle visninger' }, [...grupper].map(([g, l]) => h('section', null, h('h3', { text: g }), h('div', null, l))),
    h('section', null, h('h3', { text: 'Rett til' }), h('div', { class: 'mer-rett' }, [['Skriv ut plan', '#utskrift'], ['Kveld', '#smart/kveld']].map(([t, href]) => h('a', { href, onclick: () => $('dlg').close() }, t)))))));
  $('dlg').showModal();
};
$('mer').addEventListener('click', visMer); $('mer2').addEventListener('click', visMer);
$('hopp').addEventListener('click', e => { e.preventDefault(); $('view').tabIndex = -1; $('view').focus(); });
window.addEventListener('hashchange', () => {
  if ($('dlg').open && !ui.keep) $('dlg').close();
  if (!ui.keep) { ui.sakId = null; ui.kartlegg = null; }
  ui.keep = false; ruteFraHash(); render();
  /* meldinger hører til siden de kom på. Er den helt fersk, gjelder den byttet selv. Angring finnes også under Siste endringer. */
  if (Date.now() - toast.tid > 600) delete $('toast').dataset.on;
});
$('tabs').addEventListener('click', e => {
  const a = e.target.closest('a');
  if (a && a.getAttribute('href') === location.hash && (ui.sakId || ui.kartlegg)) { ui.sakId = null; ui.kartlegg = null; render(); window.scrollTo(0, 0); }
});
const SV = window.SV = {
  S, ui, $, h, s, btn, rw, toast, openForm, write, remove, render, scheduleRender, go, liste, clone, nyId, today, fmtDato, nb, stor,
  slettKnapp, navnSort, kursKort, kursTittel, erEl, ETASJER, romSortert, stedValg, skapSortert, kurserI, sakSort, oppgaver, fristTekst, statusTekst,
  redigerRom, redigerPunkt, redigerSak, fremdrift, views: {}, forlat: {}, eksport: [], nb2, dataNr: 0, aktiv: '', hoydefelt, medHoyde,
  COLLS, klar, utenNettTekst, renderChrome, ruteFraHash, settRad, kobleTil, tomAlt, bilde, lastNed, jsonKopi, taUt, lager: null, angre: () => {}
};
})();
