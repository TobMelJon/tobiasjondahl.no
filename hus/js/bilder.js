// «Bilder fra runden» (#bilder): ta mange bilder i huset, og si etterpå hvilket rom og punkt de hører til.
// Et bilde er en vanlig rad i dokumenter. Det er usortert så lenge det ikke har rom, punkt, sak eller nettutstyr, så ingenting nytt lagres i databasen.
const SV = window.SV, { S, h, btn, rw, liste, clone, nyId, toast, fmtDato } = SV;
const NOKKEL = 'hus.bilder.ligger'; let ligger = new Set();
try { const g = JSON.parse(localStorage.getItem(NOKKEL)); if (Array.isArray(g)) ligger = new Set(g); } catch { /* ingen er satt til side */ }
const st = { valgt: new Set(), rom: '', punkt: '', laster: null };
const usortert = () => liste('dokumenter').filter((d) => d.fil && /^image\//.test(d.filtype || '') && !d.romId && !d.sakId && !d.punktId && !d.nettId && !ligger.has(d.id)).sort((a, b) => String(b.dato || '').localeCompare(String(a.dato || '')) || SV.navnSort({ navn: a.tittel }, { navn: b.tittel }));
SV.usorterteBilder = () => usortert().length;
const flere = (n) => (n === 1 ? '1 bilde' : n + ' bilder');

async function last(filer) {
  if (!filer.length || st.laster) return; let n = 0; const svar = []; st.laster = [0, filer.length]; SV.render();
  try {
    for (const f of filer) {
      st.laster[0]++; SV.scheduleRender(); const r = await SV.lastOpp(f, { ko: true, tatt: (r) => {
      const t = new Date(f.lastModified || Date.now()), d = t > new Date() ? new Date() : t, dato = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      SV.write('dokumenter', nyId(), { tittel: 'Bilde ' + String(d.getHours()).padStart(2, '0') + '.' + String(d.getMinutes()).padStart(2, '0'), kategori: 'Bilde', dato, romId: '', sakId: '', fil: r.id, filtype: r.contentType, storrelse: r.sizeBytes, lenke: '', notat: '' });
      } }); if (r) { n++; svar.push(r); }
    }
  } finally { st.laster = null; }
  if (n) toast(svar.some((x) => x.venter) ? SV.sendtTekst(svar) : n < filer.length ? `${n} av ${filer.length} bilder er lagret.` : `${flere(n)} er lagret.`); SV.render();
}
function velgere() {
  const inp = (id, kamera) => h('input', { type: 'file', id, accept: 'image/*', hidden: true, multiple: !kamera, capture: kamera ? 'environment' : null, onchange: (e) => { const l = [...e.target.files]; e.target.value = ''; last(l); } }), a = inp('bilder_kamera', true), b = inp('bilder_fil', false);
  return rw(h('div', { class: 'acts' }, a, b, matchMedia('(pointer:coarse)').matches ? btn('Ta bilde', () => a.click()) : null, btn('Velg bilder', () => b.click(), 'primary')));
}
function legg() {
  const l = [...st.valgt].filter((id) => S.dokumenter[id]); if (!l.length) return;
  if (st.rom === '-') { for (const id of l) ligger.add(id); try { localStorage.setItem(NOKKEL, JSON.stringify([...ligger])); } catch { /* huskes ikke */ } st.valgt.clear(); SV.render(); toast(`${flere(l.length)} ligger i Dokumenter uten rom.`, null, ['Angre', () => { for (const id of l) ligger.delete(id); try { localStorage.setItem(NOKKEL, JSON.stringify([...ligger])); } catch { /* huskes ikke */ } SV.render(); }]); return; }
  const r = S.rom[st.rom]; if (!r) return; const p = S.punkter[st.punkt], paa = p && p.romId === st.rom ? p : null; let g = null;
  for (const id of l) { const d = clone(S.dokumenter[id]); d.romId = st.rom; if (paa) d.punktId = st.punkt; if (/^Bilde \d\d\.\d\d$/.test(d.tittel || '')) d.tittel = paa ? paa.navn : r.navn; g = SV.write('dokumenter', id, d) || g; }
  st.valgt.clear(); st.punkt = ''; st.ett = ''; SV.render(); toast(`${flere(l.length)} lagt i ${r.navn}${paa ? ', ' + paa.navn : ''}.`, g);
}
function slett() { let g = null; const l = [...st.valgt]; for (const id of l) g = SV.remove('dokumenter', id) || g; st.valgt.clear(); SV.render(); toast(`${flere(l.length)} slettet.`, g); }
function panel() {
  const n = st.valgt.size; if (!n || SV.ui.readOnly) return null; const ps = liste('punkter').filter((p) => p.romId === st.rom).sort(SV.navnSort);
  return h('div', { class: 'bi-panel', role: 'group', 'aria-label': 'Hvor bildene hører til' }, h('b', { text: `${n} valgt` }),
    h('select', { id: 'bi_rom', 'aria-label': 'Rom', value: st.rom, onchange: (e) => { st.rom = e.target.value; st.punkt = ''; e.target.blur(); SV.render(); } }, h('option', { value: '' }, 'Velg rom'), SV.romSortert().map((r) => h('option', { value: r.id }, r.navn || 'Rom')), h('option', { value: '-' }, 'Ikke noe rom')),
    ps.length ? h('select', { id: 'bi_punkt', 'aria-label': 'Punkt i rommet', value: st.punkt, onchange: (e) => { st.punkt = e.target.value; e.target.blur(); SV.render(); } }, h('option', { value: '' }, 'Hele rommet'), ps.map((p) => h('option', { value: p.id }, p.navn || 'Uten navn'))) : null,
    h('button', { type: 'button', class: 'btn primary', id: 'bi_legg', disabled: !st.rom, onclick: legg }, 'Legg her'),
    h('span', { class: 'bi-mer' }, n === 1 ? btn('Se stort', () => SV.visBilde([...st.valgt][0]), 'ghost mini') : null, btn('Slett', slett, 'ghost mini'), btn('Velg ingen', () => { st.valgt.clear(); SV.render(); }, 'ghost mini')));
}
SV.views.bilder = () => {
  const l = usortert(); for (const id of st.valgt) if (!l.some((d) => d.id === id)) st.valgt.delete(id); if (st.rom && st.rom !== '-' && !S.rom[st.rom]) st.rom = '';
  /* er det bare ett, er det det du skal sortere. Velger du det bort, står det slik. */
  if (l.length === 1 && !st.laster && st.ett !== l[0].id) { st.ett = l[0].id; st.valgt.add(l[0].id); }
  const topp = h('div', { class: 'vhead' }, h('div', null, h('h1', { text: 'Bilder fra runden' }), h('p', { class: 'lede', text: 'Ta bildene nå, og si hvor de hører til når du setter deg ned.' })), velgere());
  const status = st.laster ? h('p', { class: 'small', role: 'status', text: `Lagrer bilde ${st.laster[0]} av ${st.laster[1]} …` }) : null;
  if (!l.length) return [topp, status, st.laster ? null : h('div', { class: 'empty' }, h('h2', { text: 'Ingen bilder venter' }), h('p', { text: 'Gå rundt og ta bilde av skapdøra, merkeplatene og rør som vanligvis er skjult. Si hvor de hører til når du setter deg ned, så ligger de på rommet neste gang du lurer.' }))];
  const dager = new Map(); for (const d of l) { const k = d.dato || ''; if (!dager.has(k)) dager.set(k, []); dager.get(k).push(d); }
  const rute = (d) => { const u = SV.filUrl(d.fil), paa = st.valgt.has(d.id), navn = d.tittel || 'Bilde'; return h('button', { type: 'button', class: 'bi' + (paa ? ' valgt' : ''), id: 'bi_' + d.id, 'aria-pressed': String(paa), 'aria-label': navn, disabled: SV.ui.readOnly, onclick: () => { if (!st.valgt.delete(d.id)) st.valgt.add(d.id); SV.render(); } }, u ? h('img', { src: u, alt: '', loading: 'lazy' }) : h('span', { text: u === null ? 'Mangler' : 'Henter …' }), SV.filMerke(d.fil)); };
  return [topp, status, h('p', { class: 'small dim', text: `${flere(l.length)} uten rom. Trykk på dem som hører sammen.` }),
    [...dager].map(([k, x]) => { const alle = x.every((d) => st.valgt.has(d.id)); return h('section', { class: 'bi-dag' }, h('div', { class: 'vhead' }, h('h2', { text: k ? fmtDato(k) : 'Uten dato' }), rw(x.length > 1 ? btn(alle ? 'Velg ingen' : 'Velg alle', () => { for (const d of x) if (alle) st.valgt.delete(d.id); else st.valgt.add(d.id); SV.render(); }, 'mini') : null)), h('div', { class: 'bi-ruter' }, x.map(rute))); }), panel()];
};
