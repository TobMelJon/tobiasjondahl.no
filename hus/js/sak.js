// Siden om én sak: neste steg øverst, loggen under, og måling, notat og bilde på ett trykk nederst der tommelen er.
const SV = window.SV, { S, ui, $, h, btn, rw, liste, nyId, today, fmtDato, stor, toast, remove, taUt, slettKnapp, endreSak } = SV;
const st = { hele: new Set() }, ENHETER = { El: ['V', 'A', 'mA', 'Ω', 'MΩ', 'W'], Fukt: ['%', '°C'], VVS: ['bar', '°C', 'l/min'], Nett: ['ms', 'Mbit/s', 'dBm'] }, ALLE = ['V', 'A', 'mA', 'Ω', 'MΩ', 'W', '%', '°C', 'bar', 'l/min', 'ms', 'cm'];

/* Deler «neste steg» i enkeltsteg når den er en plan: nummerert, på egne linjer eller etter hverandre, eller med punkter. Det som står foran, gjelder hele planen og blir stående. */
export function stegene(tekst) {
  const t = String(tekst || ''), nr = []; for (const m of t.matchAll(/(^|\s)(\d{1,2})[.)]\s+(?=\S)/g)) { const n = Number(m[2]), linje = !m[1] || m[1] === '\n'; if (nr.length ? n === nr[nr.length - 1].n + 1 : true) nr.push({ n, linje, fra: m.index + m[1].length, inn: m.index + m[0].length }); else if (nr.length === 1 && !nr[0].linje) nr[0] = { n, linje, fra: m.index + m[1].length, inn: m.index + m[0].length }; }
  const kuler = [...t.matchAll(/(^|\n)[-•*]\s+(?=\S)/g)].map((m) => ({ fra: m.index + m[1].length, inn: m.index + m[0].length })), l = nr.length > 1 || (nr.length && nr[0].linje) ? nr : kuler;
  if (!l.length) return { foran: '', steg: t.trim() ? [{ nr: 1, fra: 0, til: t.length, tekst: t.trim() }] : [] };
  return { foran: t.slice(0, l[0].fra).trim(), steg: l.map((x, i) => { const til = l[i + 1] ? l[i + 1].fra : t.length; return { nr: x.n || i + 1, fra: x.fra, til, tekst: t.slice(x.inn, til).trim() }; }) };
}
/* Det som er gjort, går over i loggen, så ingenting blir borte. Alt er ett steg i Angre. */
function gjort(id, vist) {
  const t = String(S.saker[id].nesteSteg || ''), f = stegene(t).steg[0]; if (!f || f.tekst !== vist) { SV.render(); toast('Neste steg ble endret et annet sted. Se en gang til.'); return; }
  const g = endreSak(id, (x) => { (x.logg = x.logg || []).push({ id: nyId(), dato: today(), type: 'Tiltak', tekst: 'Gjort: ' + f.tekst }); x.nesteSteg = (t.slice(0, f.fra) + t.slice(f.til)).trim(); });
  SV.render(); if (g) toast('Flyttet til loggen.', g);
}
function loggfor(id, type, tekst, dato) { const g = endreSak(id, (x) => { (x.logg = x.logg || []).push({ id: nyId(), dato: dato || today(), type, tekst }); }); SV.render(); return g; }

/* ---------- arkene ---------- */
export function ark(tittel, innhold, lagre, mer) {
  const d = $('dlg'), feil = h('p', { class: 'flag crit', role: 'alert' });
  d.replaceChildren(h('form', { class: 'form sak-ark', onsubmit: (e) => { e.preventDefault(); const f = lagre(); if (f) feil.textContent = f; else d.close(); } }, h('header', { class: 'form-head' }, h('div', { class: 'grow' }, h('h2', { text: tittel })), btn('Lukk', () => d.close(), 'ghost')), h('div', { class: 'form-body' }, innhold, feil, h('div', { class: 'acts' }, h('button', { type: 'submit', class: 'btn primary' }, 'Lagre'), mer ? btn(mer[0], () => { feil.textContent = mer[1]() || ''; }) : null))));
  d.showModal();
}
export const brikker = (navn, l, valgt, fn) => { const boks = h('div', { class: 'sak-brikker', role: 'group', 'aria-label': navn }), tegn = () => boks.replaceChildren(...l.map((x) => h('button', { type: 'button', class: 'btn lagknapp', 'aria-pressed': String(x === valgt), onclick: () => { valgt = x; fn(x); tegn(); } }, x))); tegn(); return boks; };
function maling(id) {
  const x = S.saker[id], for_ = (x.logg || []).filter((y) => y.type === 'Måling').reverse(), sist = for_.map((y) => /^(?:.*: )?[<>]?\s*[\d.,\s−-]+\s*(\S+)/.exec(y.tekst || '')).find((m) => m && ALLE.includes(m[1])), l = ENHETER[x.system] || ALLE; let enhet = sist ? sist[1] : l[0];
  const steder = [...new Set(for_.map((y) => (/^([^:\n]{2,40}): /.exec(y.tekst || '') || [])[1]).filter(Boolean))].slice(0, 5), verdi = h('input', { type: 'text', id: 'maal_verdi', inputmode: 'decimal', autocomplete: 'off', placeholder: '0', 'aria-label': 'Verdi' }), hvor = h('input', { type: 'text', id: 'maal_hvor', autocomplete: 'off', placeholder: 'For eksempel L1 mot jord' });
  const lagre = () => { const v = verdi.value.trim().replace('.', ','); if (!/\d/.test(v)) { verdi.focus(); return 'Skriv det du leste av.'; } const g = loggfor(id, 'Måling', `${hvor.value.trim() ? hvor.value.trim() + ': ' : ''}${v} ${enhet}`); if (g) toast(`${v} ${enhet} er loggført.`, g); return ''; };
  ark('Ny måling', [h('div', { class: 'maal-verdi' }, verdi, h('output', { id: 'maal_enhet', text: enhet })), brikker('Enhet', l.includes(enhet) ? l : [enhet, ...l], enhet, (e) => { enhet = e; $('maal_enhet').textContent = e; }), h('label', { class: 'pk-kurs' }, h('span', { text: 'Hvor målte du?' }), hvor), steder.length ? h('div', { class: 'sak-brikker' }, steder.map((t) => btn(t, () => { hvor.value = t; verdi.focus(); }, 'mini'))) : null], lagre, ['Lagre, og mål en til', () => { const f = lagre(); if (!f) { verdi.value = ''; hvor.value = ''; } verdi.focus(); return f; }]);
  verdi.focus();
}
function notat(id) {
  const d = ui.draft, typer = ['Observasjon', 'Tiltak', 'Notat']; if (!typer.includes(d.loggType)) d.loggType = typer[0];
  const t = h('textarea', { id: 'logg_tekst', rows: 4, 'aria-label': 'Notat', placeholder: 'Hva så eller gjorde du?', value: d.loggTekst, oninput: (e) => { d.loggTekst = e.target.value; } });
  ark('Nytt i loggen', [brikker('Type', typer, d.loggType, (x) => { d.loggType = x; }), t, h('label', { class: 'pk-kurs' }, h('span', { text: 'Dato' }), h('input', { type: 'date', id: 'logg_dato', value: d.loggDato || today(), oninput: (e) => { d.loggDato = e.target.value; } }))], () => {
    const v = d.loggTekst.trim(); if (!v) { t.focus(); return 'Skriv hva du så eller gjorde.'; } const g = loggfor(id, d.loggType, v, d.loggDato); d.loggTekst = d.loggDato = ''; if (g) toast('Loggført.', g); return '';
  }); t.focus();
}
function endreSteg(id) {
  const t = h('textarea', { id: 'steg_tekst', rows: 6, 'aria-label': 'Neste steg', value: S.saker[id].nesteSteg || '', placeholder: 'Ett steg, eller en plan med 1. 2. 3.' });
  ark('Neste steg', [t, h('p', { class: 'small dim', text: 'Skriver du en plan med 1. 2. 3., får du ett steg om gangen.' })], () => { const g = endreSak(id, (x) => { x.nesteSteg = t.value.trim(); }); SV.render(); if (g) toast('Neste steg er lagret.', g); return ''; }); t.focus();
}

/* ---------- på Hjem ---------- */
const tilSak = SV.apneSak;
/* Neste steg på én linje. Innledningen til en plan er med, så noe som bare vurderes, ikke leses som bestemt. */
SV.nesteKort = (x) => {
  const { foran, steg } = stegene(x.nesteSteg); if (!steg.length) return foran ? 'Neste: ' + foran : 'Neste steg er ikke bestemt';
  const n = steg[steg.length - 1].nr, del = n > 1 ? `teg ${steg[0].nr} av ${n}: ` : '', [setning] = foran.split(/(?<=[.!?])\s|[:\n]/), kort = setning.length > 70 ? setning.slice(0, 68).replace(/\s+\S*$/, '') + ' …' : setning, slutt = /[.!?…]$/.test(kort);
  return kort ? kort + (del ? (slutt ? ' S' : ', s') + del : slutt ? ' ' : ': ') + steg[0].tekst : (del ? 'Neste, s' + del : 'Neste: ') + steg[0].tekst;
};
/* Én linje om hva saken gjelder, og én om hva som er neste. Kurser som skal stå av, står først. */
SV.sakKort = (x) => { const av = SV.runde.avFor(x);
  return h('button', { type: 'button', class: 'rad hjem-sak' + (av.length ? ' av' : ''), 'data-sak': x.id, onclick: () => tilSak(x.id) }, h('span', { class: 'rad-main' }, av.length ? h('span', { class: 'flag crit', text: `${stor(av.join(' og '))} skal stå av` }) : null, h('b', { text: x.tittel || 'Uten tittel' }), h('span', { class: 'meta', text: SV.nesteKort(x) })), av.length ? null : SV.sev(x.alvor)); };
/* Loggfør i den eneste åpne saken, eller velg hvilken. Den du sist skrev i, står øverst. */
SV.loggforSak = () => {
  const l = liste('saker').filter((x) => x.status !== 'løst').sort((a, b) => String(b.oppdatert || '').localeCompare(String(a.oppdatert || '')) || SV.sakSort(a, b)); if (l.length === 1) { tilSak(l[0].id); return; }
  const d = $('dlg'); d.replaceChildren(h('div', { class: 'form' }, h('header', { class: 'form-head' }, h('div', { class: 'grow' }, h('h2', { text: 'Hvilken sak?' })), btn('Lukk', () => d.close(), 'ghost')), h('div', { class: 'form-body' }, l.slice(0, 8).map((x) => h('button', { type: 'button', class: 'ark-rad', onclick: () => { d.close(); tilSak(x.id); } }, h('span', { class: 'ark-navn' }, h('b', { text: x.tittel || 'Uten tittel' }), h('span', { class: 'meta', text: `Sist endret ${fmtDato(x.oppdatert)}` }))))))); d.showModal();
};

/* ---------- siden ---------- */
SV.sakside = (id) => {
  const x = S.saker[id], r = S.rom[x.romId], d = ui.draft, hyp = x.hypoteser || [], logg = (x.logg || []).map((y, i) => ({ ...y, i })).sort((a, b) => String(b.dato || '').localeCompare(String(a.dato || '')) || b.i - a.i), { foran, steg } = stegene(x.nesteSteg), lost = x.status === 'løst', bilde = () => SV.taBilde({ tittel: x.tittel || 'Sak', sakId: id, romId: x.romId || '' });
  const leggHyp = () => { const t = d.hyp.trim(); if (!t) return; endreSak(id, (y) => { (y.hypoteser = y.hypoteser || []).push({ id: nyId(), tekst: t, status: 'åpen' }); }); d.hyp = ''; SV.render(); }, dok = liste('dokumenter').filter((y) => y.sakId === id), alt = st.hele.has(id), vis = alt ? logg : logg.slice(0, 8);
  const hypRad = (y, i) => h('div', { class: 'hyp', dataset: { s: y.status || 'åpen' }, style: i === 0 ? 'border-top:0' : null }, ui.readOnly ? h('span', { class: 'chip', text: stor(y.status || 'åpen') }) : h('button', { type: 'button', class: 'btn mini hypst', title: 'Bytt status', onclick: () => endreSak(id, (z) => { const q = (y.id != null && z.hypoteser.find((w) => w.id === y.id)) || z.hypoteser[i]; q.status = SV.HYPSTATUS[(SV.HYPSTATUS.indexOf(q.status || 'åpen') + 1) % SV.HYPSTATUS.length]; }) }, stor(y.status || 'åpen')), h('p', { text: y.tekst }), rw(slettKnapp(() => endreSak(id, (z) => { taUt(z.hypoteser, y, i); }), 'Fjern', 'mini')));
  return [h('div', null, h('button', { class: 'btn ghost back', type: 'button', onclick: SV.alleSaker }, '← Alle saker')),
    h('section', { class: 'sheet' }, h('header', { class: 'sheet-head' }, h('div', { class: 'grow' }, h('div', { class: 'chips' }, SV.sev(x.alvor), h('span', { class: 'chip', text: x.system || 'Annet' }), r ? h('span', { class: 'chip', text: r.navn || 'Rom uten navn' }) : null, ui.readOnly ? h('span', { class: 'chip', text: stor(x.status || 'åpen') }) : null), h('h1', { text: x.tittel || 'Uten tittel' }), h('p', { class: 'meta', text: `Opprettet ${fmtDato(x.opprettet)} · sist endret ${fmtDato(x.oppdatert)}` })),
      rw(h('div', { class: 'acts' }, h('label', { class: 'inline' }, 'Status', h('select', { id: 'sak_status', value: x.status || 'åpen', onchange: (e) => { const v = e.target.value; endreSak(id, (y) => { y.status = v; }); SV.render(); } }, SV.SAKSTATUS.map((y) => h('option', { value: y }, stor(y))))), btn('Rediger', () => SV.redigerSak(id)), btn('Ark til håndverker', () => SV.tilHandverker('sak', id))))),
      x.symptom ? h('div', { class: 'blk' }, h('h2', { class: 'sak-liten', text: 'Symptom' }), h('p', { class: 'pre', text: x.symptom })) : null),
    lost && !steg.length ? null : h('section', { class: 'sheet sak-steg' }, h('h2', { class: 'sak-liten', text: 'Neste steg' }), foran ? h('p', { class: 'pre dim', text: foran }) : null, steg.length ? h('p', { class: 'pre sak-naa', text: steg[0].tekst }) : h('p', { class: 'dim', text: 'Ikke bestemt. Skriv det minste du kan gjøre for å komme videre.' }),
      rw(h('div', { class: 'acts' }, steg.length ? btn('Gjort', () => gjort(id, steg[0].tekst), 'primary') : null, btn(steg.length ? 'Endre' : 'Skriv neste steg', () => endreSteg(id), steg.length ? '' : 'primary'))), steg.length > 1 ? h('details', { open: st.plan === id, ontoggle: (e) => { st.plan = e.target.open ? id : st.plan === id ? '' : st.plan; } }, h('summary', { text: `${steg.length - 1} steg til etter dette` }), h('ol', null, steg.slice(1).map((y) => h('li', { text: y.tekst })))) : null),
    h('section', null, h('h2', { text: 'Logg' }), h('div', { class: 'sheet' }, vis.length ? vis.map((y) => h('div', { class: 'logg' + (y.type === 'Måling' ? ' maalt' : '') }, h('time', { text: fmtDato(y.dato) }), h('div', { class: 'rad-main' }, h('span', { class: 'meta', text: y.type || 'Notat' }), h('p', { class: 'pre', text: y.tekst })), rw(slettKnapp(() => endreSak(id, (z) => { taUt(z.logg, y, y.i); }), 'Fjern', 'mini')))) : h('p', { class: 'sheet-empty', text: ui.readOnly ? 'Ingenting loggført ennå.' : 'Ingenting loggført ennå. Bruk knappene nederst. Det du måler og ser nå, er det du trenger når feilen kommer igjen.' }), logg.length > 8 ? h('div', { class: 'fot' }, btn(alt ? 'Vis færre' : `Vis alle ${logg.length}`, () => { if (alt) st.hele.delete(id); else st.hele.add(id); SV.render(); }, 'ghost')) : null)),
    dok.length ? h('section', null, h('h2', { text: 'Bilder og dokumenter' }), h('div', { class: 'sheet blk' }, SV.bildene(dok))) : null,
    h('section', null, h('h2', { text: 'Hypoteser' }), h('div', { class: 'sheet' }, hyp.length ? hyp.map(hypRad) : h('p', { class: 'sheet-empty', style: 'border-top:0', text: 'Ingen hypoteser ennå. Skriv ned hva du tror kan være årsaken, så kan du krysse dem av etter hvert.' }),
      rw(h('form', { class: 'addrow', onsubmit: (e) => { e.preventDefault(); leggHyp(); } }, h('input', { type: 'text', id: 'hyp_ny', 'aria-label': 'Mulig årsak', placeholder: 'Mulig årsak', value: d.hyp, autocomplete: 'off', oninput: (e) => { d.hyp = e.target.value; } }), h('button', { type: 'submit', class: 'btn' }, 'Legg til'))))),
    rw(h('div', null, slettKnapp(() => { const g = remove('saker', id); SV.alleSaker(); toast('Saken er slettet.', g); }, 'Slett saken'))),
    lost ? null : rw(h('div', { class: 'kart-bunn sak-bunn', role: 'group', 'aria-label': 'Legg til i saken' }, btn('Måling', () => maling(id)), btn('Notat', () => notat(id)), btn('Bilde', bilde)))];
};
