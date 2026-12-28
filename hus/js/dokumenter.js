/* Dokumenter: kvitteringer, samsvarserklæringer, bilder og lenker.
   dokumenter/<id>: { tittel, kategori, dato, romId, sakId, fil (id i fillageret), filtype, storrelse, lenke (https), notat } */
(() => {
'use strict';
const SV = window.SV;
const { S, ui, h, btn, rw, openForm, write, remove, liste, clone, nyId, toast, slettKnapp, today } = SV;

const KAT = ['Bilde', 'Kvittering', 'Samsvarserklæring', 'Tegning', 'Takst og salgsoppgave', 'Garanti', 'Bruksanvisning', 'Rapport', 'Annet'];
const TYPER = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', pdf: 'application/pdf', mp4: 'video/mp4', webm: 'video/webm', csv: 'text/csv', md: 'text/markdown', json: 'application/json', txt: 'text/plain' };
const st = ui.dok = { sok: '', kat: '' };

SV.assets = null;
SV.oppstart.push(c => Promise.resolve(c.use('assets')).then(a => { if (a) { SV.assets = a; SV.scheduleRender(); } }).catch(() => {}));

SV.lastOpp = async f => {
  const ext = (/\.([a-z0-9]+)$/i.exec(f.name || '') || [])[1], type = TYPER[(ext || '').toLowerCase()] || f.type;
  if (/heic|heif/i.test(ext + ' ' + f.type)) { toast('HEIC-bilder går ikke. Ta et skjermbilde av det, eller lagre det som JPEG først.'); return null; }
  try { return await SV.assets.upload(f, type ? { type } : undefined); }
  catch (e) {
    const k = e && e.code;
    toast(k === 'too_large' ? 'Filen er for stor. Grensen er 32 MB.' : k === 'unsupported_type' ? (e.message || 'Filtypen støttes ikke.') : k === 'quota_or_state' ? 'Lagringen er full.' : 'Fikk ikke lastet opp filen. Prøv igjen.');
    return null;
  }
};
SV.slettFil = id => { if (SV.assets && id) SV.assets.delete(id).catch(() => toast('Raden er borte, men filen ble liggende i lageret.')); };

const trygg = u => /^https:\/\//i.test(u || '');
const mb = n => (n > 1048576 ? SV.nb(Math.round(n / 104857.6) / 10) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' kB');

function treff() {
  const q = st.sok.trim().toLowerCase();
  return liste('dokumenter').filter(d => (!st.kat || d.kategori === st.kat) && (!q || [d.tittel, d.notat, d.kategori, (S.rom[d.romId] || {}).navn].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => String(b.dato || '').localeCompare(String(a.dato || '')) || String(a.tittel || '').localeCompare(String(b.tittel || ''), 'nb'));
}
function rad(d) {
  const r = S.rom[d.romId], sak = S.saker[d.sakId], url = d.fil ? '/_blob/' + encodeURIComponent(d.fil) : trygg(d.lenke) ? d.lenke : '';
  const erBilde = d.fil && /^image\//.test(d.filtype || '');
  return h('div', { class: 'dok' },
    erBilde ? h('a', { href: url, target: '_blank', rel: 'noopener', class: 'dok-bilde' }, h('img', { src: url, alt: d.tittel || 'Bilde', loading: 'lazy' })) : h('span', { class: 'dok-bilde dok-type', 'aria-hidden': 'true', text: d.fil ? ((d.filtype || '').split('/')[1] || 'fil').slice(0, 4) : 'lenke' }),
    h('div', { class: 'rad-main' },
      url ? h('a', { href: url, target: '_blank', rel: 'noopener', class: 'dok-navn' }, d.tittel || 'Uten tittel') : h('b', { text: d.tittel || 'Uten tittel' }),
      h('span', { class: 'meta', text: [d.kategori, d.dato ? SV.fmtDato(d.dato) : '', r && r.navn, sak && 'sak: ' + sak.tittel, d.storrelse ? mb(d.storrelse) : ''].filter(Boolean).join(' · ') }),
      d.notat ? h('p', { class: 'note', text: d.notat }) : null),
    rw(btn('Rediger', () => rediger(d.id), 'ghost mini')));
}
function tegnListe() {
  const el = SV.$('dok_liste'); if (!el) return;
  const t = treff();
  el.replaceChildren(...(t.length ? t.map(rad) : [h('p', { class: 'sheet-empty', text: liste('dokumenter').length ? 'Ingen treff.' : 'Ingen dokumenter ennå.' })]));
}
function vDokumenter() {
  const alle = liste('dokumenter'), har = KAT.filter(k => alle.some(d => d.kategori === k));
  const inp = h('input', { type: 'file', id: 'dok_fil', multiple: true, hidden: true, accept: Object.keys(TYPER).map(x => '.' + x).join(','), onchange: async e => {
    const filer = [...e.target.files]; e.target.value = '';
    let sist = null, n = 0;
    for (const f of filer) {
      toast(`Laster opp ${f.name} …`);
      const r = await SV.lastOpp(f); if (!r) continue;
      sist = nyId(); n++;
      await write('dokumenter', sist, { tittel: f.name.replace(/\.[^.]+$/, ''), kategori: /^image\//.test(r.contentType) ? 'Bilde' : 'Annet', dato: today(), romId: '', sakId: '', fil: r.id, filtype: r.contentType, storrelse: r.sizeBytes, lenke: '', notat: '' });
    }
    if (n) toast(n === 1 ? 'Filen er lastet opp.' : n + ' filer er lastet opp.');
    if (n === 1) rediger(sist);
  } });
  queueMicrotask(tegnListe);
  return [
    h('div', { class: 'vhead' },
      h('div', null, h('h1', { text: 'Dokumenter' }), h('p', { class: 'lede', text: 'Kvitteringer, samsvarserklæringer, bilder av åpne vegger og alt annet du kommer til å lete etter om fem år.' })),
      rw(h('div', { class: 'acts' }, inp, btn('Legg til lenke', () => rediger()), SV.assets ? btn('Last opp', () => inp.click(), 'primary') : null))),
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
    onDelete: id ? () => { remove('dokumenter', id); SV.slettFil(old.fil); toast('Dokumentet er slettet.'); } : null
  });
}
SV.views.dokumenter = vDokumenter;
SV.eksport.push(D => {
  const d = Object.values(D.dokumenter || {}); if (!d.length) return [];
  return ['## Dokumenter', ...d.sort((a, b) => String(b.dato || '').localeCompare(String(a.dato || ''))).map(x => `- ${x.tittel} (${x.kategori || 'Annet'}${x.dato ? ', ' + SV.fmtDato(x.dato) : ''})${trygg(x.lenke) ? ': ' + x.lenke : x.fil ? ': opplastet fil ' + x.fil : ''}${x.notat ? '. ' + String(x.notat).replace(/\n+/g, ' ') : ''}`)];
});
})();
