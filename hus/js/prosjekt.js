// Et prosjekt samler alt om en ombygging: bilder før veggen lukkes, huskeliste til håndverkerne, saker, før og etter.
// Prosjektet er én rad i meta, meta/prosjekt-<id>. Bildene er vanlige dokumenter med prosjektId, fase og flate.
import { ark, brikker } from './sak.js';
const SV = window.SV, { S, ui, $, h, btn, rw, liste, clone, write, remove, nyId, today, fmtDato, toast, slettKnapp } = SV;
const FORAN = 'prosjekt-', FLATER = ['Mot forsiden', 'Mot baksiden', 'Venstre vegg', 'Høyre vegg', 'Gulv', 'Tak'], FAG = ['Elektriker', 'Rørlegger', 'Snekker', 'Meg selv'];
const st = { flate: '', rom: '', fag: '' };
const grov = () => matchMedia('(pointer:coarse)').matches, romnavn = (id) => (S.rom[id] || {}).navn || '';
export const alle = () => Object.keys(S.meta).filter((k) => k.startsWith(FORAN)).map((k) => ({ ...S.meta[k], id: k })).sort((a, b) => (a.status === 'ferdig') - (b.status === 'ferdig') || String(b.oppdatert || '').localeCompare(String(a.oppdatert || '')));
const rommene = (p) => (p.romIder || []).filter((id) => S.rom[id]);
const papirene = (id) => liste('dokumenter').filter((d) => d.prosjektId === id), erBilde = (d) => !!d.fil && /^image\//.test(d.filtype || '');
const nyestSist = (a, b) => String(a.dato || '').localeCompare(String(b.dato || ''));
export const bakVeggen = (romId) => liste('dokumenter').filter((d) => d.romId === romId && d.fase === 'åpen').sort(nyestSist);
function endre(id, fn) { if (!S.meta[id]) return null; const x = clone(S.meta[id]); delete x.id; fn(x); x.oppdatert = today(); return write('meta', id, x); }
const til = (id) => SV.go('prosjekt/' + encodeURIComponent(id.slice(FORAN.length)));

function rediger(id, start = {}) {
  const x = id ? S.meta[id] : { navn: '', romIder: [], ...start }, valgt = new Set(x.romIder || []), navn = h('input', { type: 'text', id: 'pr_navn', value: x.navn || '', autocomplete: 'off', placeholder: 'For eksempel Nytt kjøkken', 'aria-label': 'Navn på prosjektet' });
  const rom = SV.romSortert(), boks = h('div', { class: 'sak-brikker', role: 'group', 'aria-label': 'Rom' }), tegn = () => boks.replaceChildren(...rom.map((r) => h('button', { type: 'button', class: 'btn lagknapp', 'aria-pressed': String(valgt.has(r.id)), onclick: () => { if (!valgt.delete(r.id)) valgt.add(r.id); tegn(); } }, r.navn || 'Uten navn'))); tegn();
  const om = h('textarea', { id: 'pr_om', rows: 3, value: x.notat || '', 'aria-label': 'Hva skal gjøres', placeholder: 'Hva skal gjøres, og hvem gjør det?' });
  ark(id ? 'Rediger prosjektet' : 'Nytt prosjekt', [h('label', { class: 'pk-kurs' }, h('span', { text: 'Navn' }), navn), rom.length ? h('div', { class: 'pk-kurs' }, h('span', { text: 'Hvilke rom gjelder det?' }), boks) : null, h('label', { class: 'pk-kurs' }, h('span', { text: 'Om prosjektet' }), om)], () => {
    const n = navn.value.trim(); if (!n) { navn.focus(); return 'Gi prosjektet et navn.'; }
    const nid = id || FORAN + nyId(), felt = { navn: n, romIder: [...valgt], notat: om.value.trim() }; if (id) endre(id, (y) => Object.assign(y, felt)); else write('meta', nid, { ...felt, status: 'pågår', liste: [], opprettet: today(), oppdatert: today() });
    if (id) SV.render(); else til(nid); return '';
  }); if (!id) navn.focus();
}
const romFor = (p) => { const l = rommene(p); return l.includes(st.rom) ? st.rom : l[0] || ''; };
function taBilde(p, fase, { kamera = grov(), tittel } = {}) {
  const flate = fase === 'åpen' ? st.flate : '', romId = romFor(p);
  SV.taBilde({ tittel: tittel || [fase === 'åpen' ? 'Bak veggen' : fase === 'før' ? 'Før' : fase === 'etter' ? 'Etter' : 'Papir', romnavn(romId) || p.navn, flate].filter(Boolean).join(', '), romId, prosjektId: p.id, ...(fase ? { fase } : {}), ...(flate ? { flate } : {}) }, { kamera, mange: !kamera, straks: fase === 'åpen' ? (id, fil) => omBildet(id, fil) : null });
}
/* Det som ligger bak, skrives mens man står der. Målene er det man leter etter om ti år. */
function omBildet(id, nytt) {
  const d = S.dokumenter[id]; let flate = d.flate || ''; const u = nytt ? URL.createObjectURL(nytt) : SV.filUrl(d.fil), t = h('textarea', { id: 'pr_bak', rows: 4, value: d.notat || '', 'aria-label': 'Hva ligger her', placeholder: 'Kabel til komfyren, 42 cm fra hjørnet og 110 cm over gulvet' });
  ark('Hva ligger bak?', [u ? h('button', { type: 'button', class: 'pr-stor', 'aria-label': 'Se bildet stort', onclick: () => { $('dlg').close(); SV.visBilde(id); } }, h('img', { src: u, alt: '' })) : null, h('div', { class: 'pk-kurs' }, h('span', { text: 'Flate, sett på plantegningen' }), brikker('Flate', FLATER, flate, (f) => { flate = f; })), h('label', { class: 'pk-kurs' }, h('span', { text: 'Hva ligger her, og hvor? Mål fra hjørne og gulv.' }), t),
    nytt ? null : slettKnapp(() => { const g = remove('dokumenter', id); $('dlg').close(); SV.render(); toast('Bildet er slettet.', g); }, 'Slett bildet', 'mini')], () => {
    if (!S.dokumenter[id]) return 'Bildet er slettet et annet sted.'; const x = clone(S.dokumenter[id]); x.notat = t.value.trim(); if (flate) x.flate = flate; const g = write('dokumenter', id, x); SV.render(); if (g) toast('Lagret.', g); return '';
  }, nytt ? ['Hopp over', () => { $('dlg').close(); return ''; }] : null);
  if (nytt) $('dlg').addEventListener('close', () => URL.revokeObjectURL(u), { once: true });
}
const flis = (d, rediger_) => { const u = SV.filUrl(d.fil), kan = rediger_ && !ui.readOnly; return h('figure', { class: 'pr-bilde' }, h('button', { type: 'button', 'aria-label': kan ? 'Skriv hva som ligger bak' : 'Vis ' + (d.tittel || 'bildet'), onclick: () => (kan ? omBildet(d.id) : SV.visBilde(d.id)) }, u ? h('img', { src: u, alt: d.tittel || '', loading: 'lazy' }) : h('span', { class: 'chip', text: u === null ? 'Bildet mangler' : 'Henter …' }), SV.filMerke(d.fil)), h('figcaption', { class: d.notat ? '' : 'dim', text: d.notat || (kan ? 'Skriv mål' : fmtDato(d.dato)) })); };
/* Bildene fra før veggen ble lukket, etter flate. Brukes her og på rommet. */
export function bakBildene(l, rediger_) {
  return [...FLATER, ''].map((f) => [f, l.filter((d) => (FLATER.includes(d.flate) ? d.flate : '') === f)]).filter((x) => x[1].length).map(([f, b]) => h('div', { class: 'pr-flate' }, h('h4', { text: f || 'Flate ikke valgt' }), h('div', { class: 'pr-bilder' }, b.map((d) => flis(d, rediger_)))));
}
function lukkes(p) {
  const l = papirene(p.id).filter((d) => d.fase === 'åpen').sort(nyestSist), rom = rommene(p), uten = l.filter((d) => !d.notat).length, antall = (f) => l.filter((d) => d.flate === f && (rom.length < 2 || d.romId === romFor(p))).length;
  return h('section', { class: 'pr-lukkes' }, h('h2', { text: 'Før veggen lukkes' }), h('p', { class: 'small', text: 'Ta ett bilde av hele flaten og ett av hver boks og hvert rør. Legg en tommestokk i bildet. Dette får du ikke tatt om igjen.' }),
    ui.readOnly ? null : [rom.length > 1 ? h('div', { class: 'sak-brikker', role: 'group', 'aria-label': 'Rom' }, rom.map((id) => h('button', { type: 'button', class: 'btn lagknapp', 'aria-pressed': String(romFor(p) === id), onclick: () => { st.rom = id; SV.render(); } }, romnavn(id)))) : null,
      h('div', { class: 'pr-flater', role: 'group', 'aria-label': 'Hvilken flate' }, FLATER.map((f) => { const n = antall(f); return h('button', { type: 'button', class: 'btn', 'aria-pressed': String(st.flate === f), onclick: () => { st.flate = st.flate === f ? '' : f; SV.render(); } }, h('b', { text: f }), h('span', { class: 'meta', text: n ? `${n} ${n === 1 ? 'bilde' : 'bilder'}` : 'ingen bilder' })); })),
      h('div', { class: 'acts' }, btn(`Ta bilde${st.flate ? ': ' + st.flate.toLowerCase() : ''}`, () => taBilde(p, 'åpen'), 'primary'), grov() ? btn('Velg bilder', () => taBilde(p, 'åpen', { kamera: false })) : null)],
    l.length && uten ? h('p', { class: 'small dim', text: `${uten} ${uten === 1 ? 'bilde mangler' : 'bilder mangler'} mål. Trykk på bildet og skriv dem mens veggen er åpen.` }) : null, bakBildene(l, true));
}

/* ---------- huskelista ---------- */
function husk(p) {
  const t = h('input', { type: 'text', id: 'pr_husk', autocomplete: 'off', placeholder: 'For eksempel eget uttak til oppvaskmaskinen', 'aria-label': 'Hva må huskes' }); let fag = st.fag || FAG[0];
  const lagre = () => { const v = t.value.trim(); if (!v) { t.focus(); return 'Skriv hva som må huskes.'; } st.fag = fag; endre(p.id, (x) => { (x.liste = x.liste || []).push({ id: nyId(), tekst: v, fag }); }); SV.render(); return ''; };
  ark('Husk dette', [t, brikker('Hvem gjelder det?', FAG, fag, (f) => { fag = f; })], lagre, ['Lagre, og skriv en til', () => { const f = lagre(); if (!f) t.value = ''; t.focus(); return f; }]); t.focus();
}
async function del(p, fag, l) {
  const text = [`${p.navn}: ${fag.toLowerCase()}`, rommene(p).length ? 'Rom: ' + rommene(p).map(romnavn).join(', ') : '', ...l.map((x) => '- ' + x.tekst)].filter(Boolean).join('\n');
  try { if (navigator.share) await navigator.share({ title: p.navn, text }); else { await navigator.clipboard.writeText(text); toast('Lista er kopiert.'); } } catch (e) { if (e.name !== 'AbortError') toast('Fikk ikke delt lista.'); }
}
function huskeliste(p) {
  const l = p.liste || [], grupper = [...FAG, ''].map((f) => [f, l.filter((x) => (FAG.includes(x.fag) ? x.fag : '') === f)]).filter((x) => x[1].length), finn = (y, x) => (y.liste || []).find((z) => z.id === x.id);
  return h('section', null, h('div', { class: 'vhead' }, h('h2', { text: 'Huskeliste' }), l.length ? rw(btn('Husk dette', () => husk(p), 'mini')) : null),
    !l.length ? h('div', { class: 'sheet dok-tom' }, h('p', { text: 'Skriv ned det du vil si til elektrikeren eller rørleggeren når du kommer på det. Så kan du sende hver av dem sin liste.' }), rw(btn('Husk dette', () => husk(p), 'primary')))
      : grupper.map(([f, x]) => { const igjen = x.filter((y) => !y.gjort); return h('div', { class: 'sheet pr-liste' }, h('header', { class: 'sheet-head' }, h('div', { class: 'grow' }, h('h3', { text: f || 'Andre' }), h('p', { class: 'meta', text: igjen.length ? `${igjen.length} igjen` : 'Alt er gjort' })), igjen.length && f !== 'Meg selv' ? btn('Del', () => del(p, f || 'Andre', igjen), 'mini') : null),
        x.map((y) => h('div', { class: 'pr-punkt' + (y.gjort ? ' gjort' : '') }, h('label', null, h('input', { type: 'checkbox', checked: !!y.gjort, disabled: ui.readOnly, onchange: (e) => { const paa = e.target.checked; endre(p.id, (z) => { const q = finn(z, y); if (q) { if (paa) q.gjort = today(); else delete q.gjort; } }); SV.render(); } }), h('span', { text: y.tekst })), rw(btn('Fjern', () => { const g = endre(p.id, (z) => { z.liste = (z.liste || []).filter((q) => q.id !== y.id); }); SV.render(); toast('Fjernet.', g); }, 'mini ghost'))))); }));
}
function forEtter(p) {
  const l = papirene(p.id).filter(erBilde); return h('section', null, h('h2', { text: 'Før og etter' }), h('div', { class: 'pr-to' }, [['før', 'Før'], ['etter', 'Etter']].map(([f, navn]) => { const b = l.filter((d) => d.fase === f).sort(nyestSist); return h('div', { class: 'sheet' }, h('header', { class: 'sheet-head' }, h('h3', { class: 'grow', text: navn }), rw(btn('Bilde', () => taBilde(p, f, { kamera: false }), 'mini'))), b.length ? h('div', { class: 'pr-bilder' }, b.map((d) => flis(d))) : h('p', { class: 'sheet-empty', text: f === 'før' ? 'Et bilde av rommet slik det var.' : 'Et bilde fra samme sted når det er ferdig.' })); })));
}
function side(p) {
  const rom = rommene(p), saker = liste('saker').filter((x) => x.status !== 'løst' && rom.includes(x.romId)).sort(SV.sakSort), papir = papirene(p.id).filter((d) => !['før', 'åpen', 'etter'].includes(d.fase)), ferdig = p.status === 'ferdig';
  return [h('div', null, h('a', { class: 'btn ghost back', href: '#prosjekt' }, '← Alle prosjekter')),
    h('div', { class: 'vhead' }, h('div', null, h('h1', { text: p.navn || 'Uten navn' }), h('p', { class: 'meta', text: [ferdig ? 'Ferdig' : 'Pågår', rom.map(romnavn).join(', ') || 'Ingen rom valgt', p.opprettet ? 'startet ' + fmtDato(p.opprettet) : ''].filter(Boolean).join(' · ') })), rw(h('div', { class: 'acts' }, btn('Rediger', () => rediger(p.id)), btn(ferdig ? 'Åpne igjen' : 'Merk som ferdig', () => { const g = endre(p.id, (x) => { x.status = ferdig ? 'pågår' : 'ferdig'; }); SV.render(); toast(ferdig ? 'Prosjektet er åpnet igjen.' : 'Prosjektet er merket som ferdig.', g); })))),
    p.notat ? h('p', { class: 'pre pr-om', text: p.notat }) : null,
    lukkes(p), huskeliste(p), forEtter(p),
    saker.length ? h('section', null, h('h2', { text: rom.length > 1 ? 'Åpne saker i rommene' : 'Åpne saker i rommet' }), h('div', { class: 'sheet' }, saker.map((x) => SV.sakKort(x)))) : null,
    h('section', null, h('div', { class: 'vhead' }, h('h2', { text: 'Papirer' }), rw(btn('Ta bilde av papir', () => taBilde(p, ''), 'mini'))), papir.length ? h('div', { class: 'sheet blk' }, SV.bildene(papir)) : h('p', { class: 'small dim', text: 'Tilbud, kvitteringer og samsvarserklæringen for arbeidet.' })),
    rom.length ? h('p', { class: 'pr-ark' }, rom.map((id) => btn(`Ark til håndverker: ${romnavn(id)}`, () => SV.tilHandverker('rom', id), 'mini'))) : null,
    rw(h('div', null, slettKnapp(() => { const g = remove('meta', p.id); SV.go('prosjekt'); toast('Prosjektet er slettet. Bildene ligger fortsatt under Dokumenter.', g); }, 'Slett prosjektet'))),
    ui.readOnly || ferdig ? null : h('div', { class: 'kart-bunn sak-bunn pr-bunn' }, btn('Bilde av vegg', () => taBilde(p, 'åpen')), btn('Husk dette', () => husk(p)))];
}
SV.views.prosjekt = () => {
  const p = ui.sub && alle().find((x) => x.id === FORAN + ui.sub); if (p) return side(p);
  const l = alle(), topp = h('div', { class: 'vhead' }, h('h1', { text: 'Prosjekter' }), l.length ? rw(h('div', { class: 'acts' }, btn('Nytt prosjekt', () => rediger(), 'primary'))) : null);
  if (!l.length) return [topp, h('div', { class: 'empty' }, h('h2', { text: 'Bygger du om?' }), h('p', { text: 'Samle bildene du tar før veggen lukkes, med mål til kabler og rør. Neste gang noen skal bore, ser du hva som er bak. Her ligger også huskelista til elektriker og rørlegger.' }), rw(btn('Nytt prosjekt', () => rediger(), 'primary')))];
  return [topp, h('div', { class: 'sheet' }, l.map((x) => { const d = papirene(x.id).filter((y) => y.fase === 'åpen').length, n = (x.liste || []).filter((y) => !y.gjort).length; return h('button', { type: 'button', class: 'rad', onclick: () => til(x.id) }, h('span', { class: 'rad-main' }, h('b', { text: x.navn || 'Uten navn' }), h('span', { class: 'meta', text: [rommene(x).map(romnavn).join(', '), `${d} ${d === 1 ? 'bilde' : 'bilder'} bak veggen`, n ? `${n} å huske` : ''].filter(Boolean).join(' · ') })), h('span', { class: 'rad-side' }, h('span', { class: 'chip' + (x.status === 'ferdig' ? ' ok' : ' accent'), text: x.status === 'ferdig' ? 'Ferdig' : 'Pågår' }))); }))];
};
/* På Hjem mens arbeidet pågår */
SV.prosjektKort = () => { const l = alle().filter((x) => x.status !== 'ferdig'); return l.length ? h('section', null, h('h2', { text: l.length > 1 ? 'Prosjekter' : 'Prosjekt' }), h('div', { class: 'sheet' }, l.slice(0, 3).map((p) => h('div', { class: 'oppg' }, h('button', { type: 'button', class: 'rad-main oppg-navn', onclick: () => til(p.id) }, h('b', { text: p.navn || 'Uten navn' }), h('span', { class: 'meta', text: 'Ta bilder før veggen lukkes' })), rw(btn('Ta bilde', () => { st.flate = ''; taBilde(p, 'åpen'); })))))) : null; };
/* Foreslås én gang når et rom har åpne saker og det ikke finnes noe prosjekt. «Ikke nå» huskes på denne enheten. */
const NEI = () => 'hus.prosjekt.nei' + (ui.demo ? '.demo' : '');
SV.prosjektForslag = () => {
  let nei = false; try { nei = !!localStorage.getItem(NEI()); } catch { /* da spør vi igjen */ } if (nei || ui.readOnly || alle().length) return null;
  const antall = new Map(); for (const x of liste('saker')) if (x.status !== 'løst' && S.rom[x.romId]) antall.set(x.romId, (antall.get(x.romId) || 0) + 1); const [id] = [...antall].sort((a, b) => b[1] - a[1])[0] || []; if (!id) return null;
  return h('p', { class: 'small dim pr-forslag' }, h('span', { text: 'Bygger du om? Samle bilder, saker og huskeliste i et prosjekt.' }), h('span', null, btn('Lag prosjekt', () => rediger(null, { romIder: [id] }), 'mini'), btn('Ikke nå', () => { try { localStorage.setItem(NEI(), '1'); } catch { /* huskes ikke */ } SV.render(); }, 'mini ghost')));
};
SV.bakVeggen = (romId) => { const l = SV.paa('prosjekt') ? bakVeggen(romId) : []; return l.length ? h('div', { class: 'blk' }, h('h3', { text: 'Bak veggene' }), bakBildene(l, true)) : null; };
SV.eksport.push((D) => {
  const m = D.meta || {}, dok = Object.values(D.dokumenter || {}), rom = (id) => ((D.rom || {})[id] || {}).navn || '', l = Object.keys(m).filter((k) => k.startsWith(FORAN)), ett = (t) => String(t || '').replace(/\n+/g, ' '); if (!l.length) return [];
  return ['## Prosjekter', ...l.flatMap((k) => { const p = m[k]; return [`- ${p.navn} (${p.status || 'pågår'})${(p.romIder || []).length ? ': ' + p.romIder.map(rom).filter(Boolean).join(', ') : ''}${p.notat ? '. ' + ett(p.notat) : ''}`, ...(p.liste || []).map((x) => `  - ${x.fag || 'Andre'}: ${ett(x.tekst)}${x.gjort ? ' (gjort)' : ''}`), ...dok.filter((d) => d.prosjektId === k && d.fase === 'åpen' && d.notat).map((d) => `  - Bak veggen${d.flate ? ', ' + d.flate.toLowerCase() : ''}: ${ett(d.notat)}`)]; })];
});
