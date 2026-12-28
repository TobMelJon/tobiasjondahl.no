// Inngangen til 3D-visningen. Selve modulen (3d/hus3d.js, se DATAMODELL.md) lastes først når noen åpner siden,
// og appen virker som før uten den.
const SV = window.SV;
const { S, ui, h, btn, rw, liste } = SV;

const vert = h('div', { class: 'tre-d-flate' });
const st = { hus: null, tilstand: 'av', feil: '', forsok: 0, nr: -1, etasje: null, kurs: '', valgt: null, lag: { el: true, nett: false, saker: false, tak: true, sol: false, spreng: false } };
const LAG = [['el', 'El'], ['nett', 'Nett'], ['saker', 'Saker'], ['tak', 'Tak'], ['sol', 'Sol'], ['spreng', 'Del opp']];
const data = () => ({ meta: S.meta, rom: S.rom, punkter: S.punkter, kurser: S.kurser, nett: S.nett, nettmal: S.nettmal, saker: S.saker, apninger: S.apninger, uteplasser: S.uteplasser });
const harPlan = (r) => r.plan && ['x', 'y', 'b', 'd'].every((k) => typeof r.plan[k] === 'number');

/* Modulen lastes etter at siden er åpnet, og da gjelder verken vanlig oppdatering eller Ctrl+Shift+R for den: nettleseren
   kan vise en gammel utgave i ti minutter. Spør derfor tjeneren om nyere filer først. Uten nett brukes det som ligger der. */
async function fersk(url, sett = new Set()) {
  if (sett.has(url) || url.includes('/vendor/')) return; sett.add(url);
  try {
    const r = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(5000) }); if (!r.ok) return;
    await Promise.all([...(await r.text()).matchAll(/from\s*['"](\.[^'"]+)['"]/g)].map((m) => fersk(new URL(m[1], url).href, sett)));
  } catch { /* uten nett */ }
}
let sjekket = null;
async function last() {
  st.tilstand = 'laster';
  let modul;
  await (sjekket ||= fersk(new URL('../3d/hus3d.js', import.meta.url).href));
  try { modul = await import('../3d/hus3d.js' + (st.forsok ? '?forsok=' + st.forsok : '')); }
  catch (e) { st.tilstand = 'mangler'; st.forsok++; SV.scheduleRender(); return; }
  if (ui.view !== '3d' || !SV.klar()) { st.tilstand = 'av'; return; }
  try {
    st.hus = modul.lagHus3d(vert, { data: data(), onVelg: (v) => { st.valgt = v; SV.scheduleRender(); } });
    st.nr = SV.dataNr; st.tilstand = 'klar';
    st.hus.settLag({ ...st.lag }); st.hus.settEtasje(st.etasje); st.hus.settKurs(st.kurs || null);
  } catch (e) { console.warn('3D-visningen startet ikke:', e); stopp(); st.tilstand = 'feil'; }
  SV.scheduleRender();
}
function stopp() {
  const hus = st.hus; st.hus = null; st.valgt = null; st.tilstand = 'av';
  try { if (hus) hus.stopp(); } catch (e) { console.warn(e); }
  vert.replaceChildren();
}
SV.forlat['3d'] = stopp;

function valgtKort() {
  const v = st.valgt; if (!v) return null;
  const x = (S[{ rom: 'rom', punkt: 'punkter', nett: 'nett' }[v.type]] || {})[v.id]; if (!x) return null;
  const r = v.type === 'rom' ? x : S.rom[x.romId], k = S.kurser[x.kursId];
  const linje = v.type === 'rom' ? (harPlan(x) ? `${SV.nb2(x.plan.b)} × ${SV.nb2(x.plan.d)} m${x.plan.malt ? '' : ', omtrentlig'}` : 'Ikke plassert') : [x.type, r && r.navn, v.type === 'punkt' && SV.erEl(x.type) ? (k ? SV.kursTittel(k) : 'ukjent kurs') : '', x.pos && typeof x.pos.x === 'number' ? '' : 'plassering ikke satt'].filter(Boolean).join(' · ');
  return h('div', { class: 'sheet blk forst' }, h('h2', { text: x.navn || 'Uten navn' }), h('p', { class: 'meta', text: linje }), h('div', { class: 'acts' },
    r ? btn('Vis i planen', () => SV.apneRom(v.type === 'rom' ? v.id : x.romId)) : null,
    rw(btn('Rediger', () => (v.type === 'rom' ? SV.redigerRom(v.id) : v.type === 'punkt' ? SV.redigerPunkt(v.id) : SV.redigerEnhet(v.id)), 'ghost'))));
}
SV.views['3d'] = () => {
  if (st.tilstand === 'av') queueMicrotask(last);
  if (st.hus && st.nr !== SV.dataNr) { st.nr = SV.dataNr; st.hus.oppdater(data()); }
  const etasjer = SV.ETASJER.filter((e) => e !== 'Ikke plassert' && liste('rom').some((r) => r.etasje === e && harPlan(r))).reverse();
  const borte = liste('rom').filter((r) => !harPlan(r) && r.etasje !== 'Ute').sort(SV.navnSort), kurser = SV.skapSortert().flatMap((k) => SV.kurserI(k.id));
  const settEtasje = (e) => { st.etasje = e; if (st.hus) st.hus.settEtasje(e); SV.render(); };
  const klar = st.tilstand === 'klar';
  return [
    h('div', { class: 'vhead' }, h('div', null, h('h1', { text: 'Huset i 3D' }), h('p', { class: 'lede', text: 'Bygget av målene på plantegningen. Trykk på noe for å se hva det er.' }))),
    !etasjer.length ? h('div', { class: 'empty' }, h('h2', { text: 'Ingen rom har mål ennå' }), h('p', { text: 'Legg inn mål på rommene i plantegningen, så dukker de opp her.' })) : null,
    st.tilstand === 'mangler' || st.tilstand === 'feil' ? h('div', { class: 'empty' }, h('h2', { text: st.tilstand === 'feil' ? '3D virker ikke i denne nettleseren' : 'Får ikke åpnet 3D-visningen' }),
      h('p', { text: st.tilstand === 'feil' ? 'Resten av appen virker som vanlig. Prøv en annen nettleser eller enhet.' : 'Den er ikke på plass ennå, eller nettet er borte. Resten av appen virker som vanlig.' }), btn('Prøv igjen', () => { st.tilstand = 'av'; SV.render(); })) : null,
    h('section', { hidden: st.tilstand === 'mangler' || st.tilstand === 'feil' },
      h('div', { class: 'plan-verktoy' },
        h('div', { class: 'segment', role: 'group', 'aria-label': 'Etasje' }, [[null, 'Hele'], ...etasjer.map((e) => [e, e === 'Kjeller / sokkel' ? 'Sokkel' : e])].map(([e, n]) => h('button', { type: 'button', disabled: !klar, 'aria-pressed': String(st.etasje === e), onclick: () => settEtasje(e) }, n))),
        h('div', { class: 'acts' }, LAG.map(([k, n]) => h('button', { type: 'button', class: 'btn mini lagknapp', disabled: !klar, 'aria-pressed': String(st.lag[k]), onclick: () => { st.lag[k] = !st.lag[k]; st.hus.settLag({ ...st.lag }); SV.render(); } }, n))),
        kurser.length ? h('label', { class: 'inline' }, 'Kurs', h('select', { id: 'tre_kurs', disabled: !klar, value: st.kurs, onchange: (e) => { st.kurs = e.target.value; e.target.blur(); st.hus.settKurs(st.kurs || null); SV.render(); } }, h('option', { value: '' }, 'Alle'), kurser.map((k) => h('option', { value: k.id }, SV.kursTittel(k))))) : null),
      h('div', { class: 'tre-d' }, vert, klar ? null : h('p', { class: 'tre-d-venter', text: 'Bygger huset …' })),
      valgtKort(),
      borte.length ? h('p', { class: 'small' }, h('b', { text: 'Ikke plassert: ' }), borte.map((r) => r.navn).join(', ') + '. Rom uten mål vises ikke i modellen.') : null),
    h('div', { class: 'acts' }, h('a', { class: 'btn', href: '#plan' }, 'Til plantegningen'), rw(btn('Høyder og tak', () => SV.redigerBygg())))
  ];
};
