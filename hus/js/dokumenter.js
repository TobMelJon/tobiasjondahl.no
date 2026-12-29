/* Dokumenter: kvitteringer, samsvarserklæringer, bilder og lenker.
   dokumenter/<id>: { tittel, kategori, dato, romId, sakId, fil (id i fillageret), filtype, storrelse, lenke (https), notat } */
(() => {
'use strict';
const SV = window.SV;
const { S, ui, h, btn, rw, openForm, write, remove, liste, clone, nyId, toast, slettKnapp, today } = SV;

const KAT = ['Bilde', 'Kvittering', 'Samsvarserklæring', 'Tegning', 'Takst og salgsoppgave', 'Garanti', 'Bruksanvisning', 'Rapport', 'Annet'];
const GJETT = [['Samsvarserklæring', /samsvar/i], ['Kvittering', /kvittering|faktura|regning/i], ['Bruksanvisning', /bruksanvisning|manual|veiledning/i], ['Garanti', /garanti/i], ['Tegning', /tegning/i], ['Takst og salgsoppgave', /takst|salgsoppgave|prospekt/i], ['Rapport', /rapport|måling|tilsyn/i]];
SV.FILTYPER = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', pdf: 'application/pdf', mp4: 'video/mp4', webm: 'video/webm', csv: 'text/csv', md: 'text/markdown', json: 'application/json', txt: 'text/plain' };
const st = ui.dok = { sok: '', kat: '' };

/* SV.filUrl(id), SV.lastOpp(fil) og SV.harFil(id) kommer fra filer.js. Filen slettes ikke sammen med raden, så sletting kan angres. */
const trygg = u => /^https:\/\//i.test(u || '');
const mb = n => (n > 1048576 ? SV.nb(Math.round(n / 104857.6) / 10) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' kB');

function treff() {
  const q = st.sok.trim().toLowerCase();
  return liste('dokumenter').filter(d => (!st.kat || d.kategori === st.kat) && (!q || [d.tittel, d.notat, d.kategori, (S.rom[d.romId] || {}).navn].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => String(b.dato || '').localeCompare(String(a.dato || '')) || String(a.tittel || '').localeCompare(String(b.tittel || ''), 'nb'));
}
function rad(d) {
  const r = S.rom[d.romId], sak = S.saker[d.sakId], filUrl = d.fil ? SV.filUrl(d.fil) : null, url = d.fil ? filUrl || '' : trygg(d.lenke) ? d.lenke : '';
  const erBilde = filUrl && /^image\//.test(d.filtype || '');
  return h('div', { class: 'dok' },
    erBilde ? h('a', { href: url, target: '_blank', rel: 'noopener', class: 'dok-bilde' }, h('img', { src: url, alt: d.tittel || 'Bilde', loading: 'lazy' })) : h('span', { class: 'dok-bilde dok-type', 'aria-hidden': 'true', text: d.fil ? ((d.filtype || '').split('/')[1] || 'fil').slice(0, 4) : 'lenke' }),
    h('div', { class: 'rad-main' },
      url ? h('a', { href: url, target: '_blank', rel: 'noopener', class: 'dok-navn' }, d.tittel || 'Uten tittel') : h('b', { text: d.tittel || 'Uten tittel' }),
      h('span', { class: 'meta', text: [d.kategori, d.dato ? SV.fmtDato(d.dato) : '', r && r.navn, sak && 'sak: ' + sak.tittel, d.storrelse ? mb(d.storrelse) : ''].filter(Boolean).join(' · ') }),
      d.fil && filUrl === null ? h('p', { class: 'flag warn', text: 'Filen ligger ikke her. Last den opp på nytt.' }) : null,
      d.notat ? h('p', { class: 'note', text: d.notat }) : null, d.fil ? SV.filMerke(d.fil) : null),
    rw(h('div', { class: 'kurs-act' }, d.fil && filUrl === null ? btn('Last opp', () => lastPaaNytt(d.id), 'mini') : null, btn('Rediger', () => rediger(d.id), 'ghost mini'))));
}
/* Raden finnes, men ikke filen. Slik er det for dokumenter som er hentet fra en sikkerhetskopi. */
const filTekst = l => { const n = l.length, v = l.some(x => x.venter); return n === 1 ? (v ? 'Filen ligger på telefonen eller PC-en, og sendes så snart det går.' : 'Filen er lastet opp.') : v ? `${n} filer ligger her, og sendes så snart det går.` : n + ' filer er lastet opp.'; };
function lastPaaNytt(id) {
  const inp = h('input', { type: 'file', onchange: async () => {
    const f = inp.files[0]; if (!f) return;
    toast(`Laster opp ${f.name} …`);
    const r = await SV.lastOpp(f, { ko: true, tatt: x => { if (S.dokumenter[id]) write('dokumenter', id, { ...clone(S.dokumenter[id]), fil: x.id, filtype: x.contentType, storrelse: x.sizeBytes }); } }); if (!r) return; SV.render(); toast(filTekst([r]));
  } });
  inp.click();
}
function tegnListe() {
  const el = SV.$('dok_liste'); if (!el) return;
  const t = treff();
  el.replaceChildren(...(t.length ? t.map(rad) : [liste('dokumenter').length ? h('p', { class: 'sheet-empty', text: 'Ingen treff.' }) : h('div', { class: 'dok-tom' }, h('h2', { text: 'Ingen dokumenter ennå' }), h('p', { text: 'Ta bilde av en samsvarserklæring eller en kvittering, så har du den når forsikringen, en elektriker eller en kjøper spør.' }), rw(btn('Ta bilde av det første', () => SV.taBilde({ tittel: 'Dokument' }), 'primary')))]));
}
function vDokumenter() {
  const alle = liste('dokumenter'), har = KAT.filter(k => alle.some(d => d.kategori === k));
  const inp = h('input', { type: 'file', id: 'dok_fil', multiple: true, hidden: true, accept: Object.keys(SV.FILTYPER).map(x => '.' + x).join(','), onchange: async e => {
    const filer = [...e.target.files]; e.target.value = '';
    let sist = null; const svar = [];
    for (const f of filer) {
      toast(`Laster opp ${f.name} …`);
      const r = await SV.lastOpp(f, { ko: true, tatt: r => { sist = nyId(); write('dokumenter', sist, { tittel: f.name.replace(/\.[^.]+$/, ''), kategori: /^image\//.test(r.contentType) ? 'Bilde' : 'Annet', dato: today(), romId: '', sakId: '', fil: r.id, filtype: r.contentType, storrelse: r.sizeBytes, lenke: '', notat: '' }); } }); if (r) svar.push(r);
    }
    if (svar.length) toast(filTekst(svar));
    if (svar.length === 1) rediger(sist);
  } });
  queueMicrotask(tegnListe);
  return [
    h('div', { class: 'vhead' },
      h('div', null, h('h1', { text: 'Dokumenter' }), h('p', { class: 'lede', text: 'Kvitteringer, samsvarserklæringer, bilder av åpne vegger og alt annet du kommer til å lete etter om fem år.' })),
      rw(h('div', { class: 'acts' }, inp, btn('Legg til lenke', () => rediger()), btn('Last opp', () => inp.click(), 'primary')))),
    SV.usorterteBilder && SV.usorterteBilder() ? h('p', { class: 'small' }, h('a', { href: '#bilder' }, 'Sorter bilder uten rom (' + SV.usorterteBilder() + ')')) : null,
    h('section', null,
      alle.length > 4 ? h('div', { class: 'plan-verktoy' },
        h('input', { type: 'text', id: 'dok_sok', placeholder: 'Søk i dokumentene', 'aria-label': 'Søk', value: st.sok, oninput: e => { st.sok = e.target.value; tegnListe(); } }),
        h('select', { id: 'dok_kat', 'aria-label': 'Kategori', value: st.kat, onchange: e => { st.kat = e.target.value; tegnListe(); } }, h('option', { value: '' }, 'Alle kategorier'), har.map(k => h('option', { value: k }, k)))) : null,
      h('div', { class: 'sheet', id: 'dok_liste' }))
  ];
}
function rediger(id) {
  const old = id ? S.dokumenter[id] : {};
  openForm({
    title: id ? 'Rediger dokument' : 'Ny lenke', values: id ? old : { kategori: 'Annet', dato: today() },
    fields: [
      { key: 'tittel', label: 'Tittel', required: true },
      { key: 'kategori', label: 'Kategori', type: 'select', options: KAT, half: true },
      { key: 'dato', label: 'Dato', type: 'date', half: true },
      { key: 'romId', label: 'Rom', type: 'select', half: true, options: SV.stedValg() },
      { key: 'sakId', label: 'Hører til sak', type: 'select', half: true, options: [['', 'Ingen'], ...liste('saker').sort(SV.sakSort).map(x => [x.id, x.tittel])] },
      old.fil ? null : { key: 'lenke', label: 'Lenke', required: true, placeholder: 'https://', hint: 'Må starte med https://' },
      { key: 'notat', label: 'Notat', type: 'textarea', rows: 2 }].filter(Boolean),
    onSave: v => {
      if (v.lenke && !trygg(v.lenke)) { v.lenke = 'https://' + v.lenke.replace(/^[a-z]+:\/*/i, ''); }
      write('dokumenter', id || nyId(), { ...clone(old), ...v });
    },
    onDelete: id ? () => toast('Dokumentet er slettet.', remove('dokumenter', id)) : null
  });
  /* kategori og rom følger tittelen til du velger selv, men bare når de ikke er satt fra før */
  const rort = { kategori: id && !['Annet', 'Bilde'].includes(old.kategori || 'Annet'), romId: !!old.romId }; for (const k of ['kategori', 'romId']) SV.$('f_' + k).addEventListener('change', () => { rort[k] = true; });
  const start = { kategori: SV.$('f_kategori').value, romId: '' };
  SV.$('f_tittel').addEventListener('input', e => { const t = e.target.value, k = GJETT.find(([, re]) => re.test(t)); if (!rort.kategori) SV.$('f_kategori').value = k ? k[0] : start.kategori; if (!rort.romId) SV.$('f_romId').value = SV.hvor.romI(t) || start.romId; });
}
/* Ett bilde i stort, med veien videre */
function visBilde(id) {
  const d = S.dokumenter[id], u = d && d.fil && SV.filUrl(d.fil), dlg = SV.$('dlg'); if (!u) { toast('Bildet er ikke hentet ennå. Prøv igjen om litt.'); return; }
  dlg.replaceChildren(h('div', { class: 'form bildevisning' }, h('header', { class: 'form-head' }, h('div', null, h('h2', { text: d.tittel || 'Bilde' }), h('p', { class: 'meta', text: [d.dato ? SV.fmtDato(d.dato) : '', (S.rom[d.romId] || {}).navn].filter(Boolean).join(' · ') })), btn('Lukk', () => dlg.close(), 'ghost')),
    h('a', { href: u, target: '_blank', rel: 'noopener', 'aria-label': 'Åpne bildet i full størrelse' }, h('img', { src: u, alt: d.tittel || 'Bilde' })), d.notat ? h('p', { class: 'note', text: d.notat }) : null,
    h('div', { class: 'form-foot' }, rw(btn('Rediger', () => { dlg.close(); rediger(id); })))));
  dlg.showModal();
}
/* Bildene og dokumentene som hører til noe: et punkt, et rom eller en sak */
SV.bildene = l => {
  const erBilde = d => d.fil && /^image\//.test(d.filtype || ''), b = l.filter(erBilde), andre = l.filter(d => !erBilde(d));
  return l.length ? h('div', { class: 'bildene' }, b.length ? h('div', { class: 'ark-bilder' }, b.map(d => { const u = SV.filUrl(d.fil); return u ? h('button', { type: 'button', 'aria-label': 'Vis ' + (d.tittel || 'bildet'), onclick: () => visBilde(d.id) }, h('img', { src: u, alt: '', loading: 'lazy' }), SV.filMerke(d.fil)) : h('span', { class: 'chip', text: u === null ? (d.tittel || 'Bilde') + ' mangler' : 'Henter …' }); })) : null,
    andre.map(d => { const u = d.fil ? SV.filUrl(d.fil) : trygg(d.lenke) ? d.lenke : ''; return h('a', u ? { class: 'plan-lenke', href: u, target: '_blank', rel: 'noopener' } : { class: 'plan-lenke', href: '#dokumenter' }, d.tittel || 'Uten navn'); })) : null;
};
/* Tar eller velger et bilde og knytter det til mal: { romId, sakId, punktId, nettId, tittel }. Uten nett ligger det på telefonen til det kan sendes. */
/* straks(id, fil) kalles når ett enkelt bilde ligger trygt på telefonen, før det er sendt. */
SV.taBilde = (mal, { kamera = false, mange = false, ferdig, straks } = {}) => {
  const inp = h('input', { type: 'file', accept: 'image/*', capture: kamera ? 'environment' : null, multiple: mange, onchange: async () => {
    const filer = [...inp.files], { tittel, ...hvor } = mal; if (!filer.length) return; const svar = [];
    for (const f of filer) {
      toast(filer.length > 1 ? `Lagrer bilde ${filer.indexOf(f) + 1} av ${filer.length} …` : 'Lagrer bildet …');
      const r = await SV.lastOpp(f, { ko: true, tatt: x => { const id = nyId(); write('dokumenter', id, { tittel: tittel || 'Bilde', kategori: 'Bilde', dato: today(), romId: '', sakId: '', ...hvor, fil: x.id, filtype: x.contentType, storrelse: x.sizeBytes, lenke: '', notat: '' }); if (straks && filer.length === 1) straks(id, f); } }); if (r) svar.push(r);
    }
    if (!svar.length) return;
    const m = SV.sendtTekst(svar); toast(m); if (ferdig) ferdig(m); SV.render();
  } });
  inp.click();
};
/* Sier bare «lagret» når alt er oppe */
SV.sendtTekst = svar => { const n = svar.length, hva = n === 1 ? 'Bildet er' : `${n} bilder er`, v = svar.map(x => x.venter).filter(Boolean); return !v.length ? `${hva} lagret.` : v.includes('nett') ? `${hva} husket, og sendes når nettet er tilbake.` : v.includes('feil') ? `${hva} husket på telefonen, men ikke sendt ennå.` : `${hva} på telefonen, og sendes nå.`; };
SV.visBilde = visBilde;
SV.views.dokumenter = vDokumenter;
SV.eksport.push(D => {
  const d = Object.values(D.dokumenter || {}); if (!d.length) return [];
  return ['## Dokumenter', ...d.sort((a, b) => String(b.dato || '').localeCompare(String(a.dato || ''))).map(x => `- ${x.tittel} (${x.kategori || 'Annet'}${x.dato ? ', ' + SV.fmtDato(x.dato) : ''})${trygg(x.lenke) ? ': ' + x.lenke : x.fil ? ': opplastet fil ' + x.fil : ''}${x.notat ? '. ' + String(x.notat).replace(/\n+/g, ' ') : ''}`)];
});
})();
