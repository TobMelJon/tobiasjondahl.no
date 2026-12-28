// Inngangen til 3D-visningen. Selve modulen (3d/hus3d.js, se DATAMODELL.md) lastes først når noen åpner siden,
// og appen virker som før uten den.
const SV = window.SV;
const { S, ui, h, btn, rw, liste } = SV;

const vert = h('div', { class: 'tre-d-flate' });
const st = { hus: null, tilstand: 'av', feil: '', forsok: 0, tapt: 0, nr: -1, etasje: null, kurs: '', valgt: null, lag: { el: true, nett: false, saker: false, tak: true, sol: false, spreng: false } };
const LAG = [['el', 'El'], ['nett', 'Nett'], ['saker', 'Saker'], ['tak', 'Tak'], ['sol', 'Sol'], ['spreng', 'Del opp']];
/* Utseendet kan velges i adressen (?utseende=kveld), ellers det som sist ble valgt på denne enheten */
const NAVN = [['naturtro', 'Naturtro'], ['papp', 'Hvit modell'], ['strek', 'Strektegning'], ['blakopi', 'Blåkopi'], ['kveld', 'Kveld']];
const husket = (k, l) => { let v = new URLSearchParams(location.search).get(k); if (!l.some((q) => q[0] === v)) try { v = localStorage.getItem('hus.3d.' + k); } catch { v = null; } return l.some((q) => q[0] === v) ? v : l[0][0]; };
const husk = (k, v) => { try { localStorage.setItem('hus.3d.' + k, v); } catch { /* privat vindu */ } const u = new URL(location.href); if (u.searchParams.has(k)) { u.searchParams.delete(k); history.replaceState(history.state, '', u); } };
const FERD = [['snu', 'Snu huset'], ['kart', 'Kart'], ['gaa', 'Gå inne']];
st.utseende = husket('utseende', NAVN); st.ferd = husket('ferd', FERD);
/* Kart og gange viser én etasje. Er hele huset valgt, begynner vi i 1. etasje, eller den øverste. */
function settFerd(v) { st.ferd = v; if (!st.hus || !st.hus.settFerd) return; if (v !== 'snu' && !st.etasje) { const l = etasjene(); st.etasje = l.includes('1. etasje') ? '1. etasje' : l[0] || null; st.hus.settEtasje(st.etasje); } if (v !== 'snu') st.lag.spreng = false; st.hus.settLag({ ...st.lag }); st.ferd = st.hus.settFerd(v); }
const valg = (id, navn, l, verdi, klar, velg) => h('label', { class: 'tre-d-kurs ' + id }, h('span', { text: navn }), h('select', { id, 'aria-label': navn, disabled: !klar, value: verdi, onchange: (e) => { const v = e.target.value; e.target.blur(); velg(v); SV.render(); } }, l.map(([v, t]) => h('option', { value: v }, t))));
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
    st.hus = modul.lagHus3d(vert, { data: data(), utseende: st.utseende, onVelg: (v) => { st.valgt = v; SV.scheduleRender(); },
      /* gikk i trappa til en annen etasje */
      onEtasje: (e) => { st.etasje = e; SV.scheduleRender(); },
      /* skjermkortet kom ikke tilbake: start på nytt med samme etasje, kurs og lag */
      onTapt: () => { stopp(); if (st.tapt++ < 2) SV.scheduleRender(); else { st.tapt = 0; st.tilstand = 'feil'; SV.scheduleRender(); } } });
    st.nr = SV.dataNr; st.tilstand = 'klar';
    st.hus.settLag({ ...st.lag }); st.hus.settEtasje(st.etasje); st.hus.settKurs(st.kurs || null); if (st.ferd !== 'snu') settFerd(st.ferd);
    if (innerWidth > 760 && innerHeight < 520) setTimeout(() => vert.closest('.tre-d')?.scrollIntoView({ block: 'end' }), 0);
  } catch (e) { console.warn('3D-visningen startet ikke:', e); stopp(); st.tilstand = 'feil'; }
  SV.scheduleRender();
}
/* Kontrollene ligger oppå lerretet. På telefon fyller lerretet hele skjermen over menyen nederst. */
const CSS = `
.tre-d{height:max(420px,calc(100vh - 240px));container-type:size}
.tre-d-topp,.tre-d-bunn{position:absolute;left:0;right:0;z-index:4;display:flex;pointer-events:none}.tre-d-topp > *,.tre-d-bunn > *{pointer-events:auto}
.tre-d-topp{top:0;flex-wrap:wrap;gap:8px 10px;padding:10px;justify-content:space-between}.tre-d-bunn{bottom:0;padding:0 10px 10px;justify-content:center}
.tre-d .segment,.tre-d .lagknapp,.tre-d-kurs,.tre-d-kort{box-shadow:0 1px 3px rgba(0,0,0,.2)}
.tre-d-lag{display:flex;gap:6px;align-items:center;max-width:100%}.tre-d-lag > *{flex:none}
.tre-d .lagknapp{min-height:40px;border-color:transparent;background:var(--surface);color:var(--ink)}.tre-d .lagknapp[aria-pressed=true]{background:var(--accent);color:var(--accent-ink)}
.tre-d .segment{border-color:transparent}
.tre-d-kurs{display:flex;align-items:center;gap:7px;height:40px;padding:0 4px 0 11px;border-radius:6px;background:var(--surface);font-size:14px;font-weight:500}.tre-d-kurs i{width:11px;height:11px;border-radius:50%}
.tre-d-kurs select{width:auto;max-width:150px;min-height:0;height:36px;padding-block:0;border:0;background-color:transparent;font-size:14px;text-overflow:ellipsis;field-sizing:content}
.tre-d-kort{position:relative;width:min(440px,100%);padding:11px 52px 12px 15px;border-radius:10px;background:var(--surface)}.tre-d-kort h2{margin:0;font-size:18px;overflow-wrap:anywhere}.tre-d-kort p{margin:1px 0 9px}.tre-d-kort .acts{gap:8px}
.tre-d-lukk{position:absolute;right:4px;top:4px;width:44px;height:44px;border:0;background:none;color:var(--ink-2);font-size:22px;line-height:1}
.tre-d .bare-tlf{display:none}
@media (max-width:760px){
  html:has(.tre-d-full){overflow:hidden}.tre-d-full .top,.tre-d-full .banner{display:none}
  .tre-d-full .tre-d{position:fixed;z-index:8;left:0;right:0;top:0;bottom:calc(58px + env(safe-area-inset-bottom,0px));height:auto;min-height:0;border:0;border-radius:0}
  .tre-d-topp{padding:calc(8px + env(safe-area-inset-top,0px)) 8px 0;justify-content:center}.tre-d .segment{max-width:100%}
  .tre_ferd{order:-1}.tre_ferd span,.tre_utseende span{display:none}.tre_ferd select,.tre_utseende select{padding-left:4px}
  .tre-d-lag{position:absolute;left:0;right:0;top:calc(100cqh - 56px);padding:4px 8px 8px;overflow-x:auto;scrollbar-width:none;overscroll-behavior-x:contain}.tre-d-lag::-webkit-scrollbar{display:none}
  .tre-d .lagknapp,.tre-d-kurs{height:44px;min-height:44px}.tre-d-kurs select{max-width:118px}.tre-d-bunn{bottom:56px;padding:0 8px 2px}.tre-d .bare-tlf{display:inline-flex}
}
@media (max-height:520px) and (min-width:761px){.tre-d{height:calc(100vh - 84px);min-height:240px}}`;
document.head.append(h('style', { text: CSS }));
const full = (paa) => document.body.classList.toggle('tre-d-full', paa);
/* Sier fra til modellen hvor mye av lerretet knappene dekker */
function maalKant() {
  const boks = vert.closest('.tre-d'), hus = st.hus; if (!boks || !hus || !hus.settKant) return; const r = boks.getBoundingClientRect(), del = (k) => boks.querySelector(k), lag = del('.tre-d-lag'), kort = del('.tre-d-kort'), seg = del('.segment'); if (!r.height || !lag || !seg) return;
  const l = lag.getBoundingClientRect(), nede = l.top - r.top > r.height / 2;
  hus.settKant({ topp: Math.round((nede ? seg.getBoundingClientRect() : l).bottom - r.top), bunn: nede ? Math.round(r.bottom - l.top) : 0, kort: kort ? Math.round(kort.offsetHeight + 4) : 0 });
}
new ResizeObserver(maalKant).observe(vert);
/* Page Up og Page Down går opp og ned en etasje */
vert.addEventListener('keydown', (e) => {
  if (!['PageUp', 'PageDown'].includes(e.key) || !st.hus) return; e.preventDefault(); const l = [null, ...etasjene()], i = l.indexOf(st.etasje), n = l[i + (e.key === 'PageUp' ? -1 : 1)]; if (n !== undefined) velgEtasje(n);
  const f = vert.querySelector('canvas'); if (f) f.focus({ preventScroll: true });
});
const etasjene = () => SV.ETASJER.filter((e) => !['Ikke plassert', 'Ute'].includes(e) && liste('rom').some((r) => r.etasje === e && harPlan(r))).reverse();
const velgEtasje = (e) => { st.etasje = e; if (!e) st.ferd = 'snu'; if (st.hus) st.hus.settEtasje(e); SV.render(); };

function stopp() {
  full(false);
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
  return h('div', { class: 'tre-d-bunn' }, h('div', { class: 'tre-d-kort' }, h('h2', { text: x.navn || 'Uten navn' }), h('p', { class: 'meta', text: linje }),
    h('button', { type: 'button', class: 'tre-d-lukk', 'aria-label': 'Lukk', onclick: () => { st.valgt = null; if (st.hus) st.hus.velg(null); SV.render(); } }, '×'),
    h('div', { class: 'acts' }, r ? btn('Vis i planen', () => SV.apneRom(v.type === 'rom' ? v.id : x.romId)) : null,
      rw(btn('Rediger', () => (v.type === 'rom' ? SV.redigerRom(v.id) : v.type === 'punkt' ? SV.redigerPunkt(v.id) : SV.redigerEnhet(v.id)), 'ghost')))));
}
SV.views['3d'] = () => {
  if (st.tilstand === 'av') queueMicrotask(last);
  if (st.hus && st.nr !== SV.dataNr) { st.nr = SV.dataNr; st.hus.oppdater(data()); }
  const etasjer = etasjene();
  const borte = liste('rom').filter((r) => !harPlan(r) && r.etasje !== 'Ute').sort(SV.navnSort), kurser = SV.skapSortert().flatMap((k) => SV.kurserI(k.id));
  const klar = st.tilstand === 'klar';
  const borteFra = st.tilstand === 'mangler' || st.tilstand === 'feil', farge = st.kurs && st.hus && st.hus.kursfarge && st.hus.kursfarge(st.kurs);
  full(!borteFra); let lagRad; requestAnimationFrame(() => { if (lagRad && st.rull) lagRad.scrollLeft = st.rull; maalKant(); });
  return [
    h('div', { class: 'vhead' }, h('div', null, h('h1', { text: 'Huset i 3D' }), h('p', { class: 'lede', text: 'Bygget av målene på plantegningen. Dra for å snu, og trykk på noe for å gå dit.' }))),
    !etasjer.length ? h('div', { class: 'empty' }, h('h2', { text: 'Ingen rom har mål ennå' }), h('p', { text: 'Legg inn mål på rommene i plantegningen, så dukker de opp her.' })) : null,
    borteFra ? h('div', { class: 'empty' }, h('h2', { text: st.tilstand === 'feil' ? '3D virker ikke i denne nettleseren' : 'Får ikke åpnet 3D-visningen' }),
      h('p', { text: st.tilstand === 'feil' ? 'Resten av appen virker som vanlig. Prøv en annen nettleser eller enhet.' : 'Den er ikke på plass ennå, eller nettet er borte. Resten av appen virker som vanlig.' }), btn('Prøv igjen', () => { st.tilstand = 'av'; SV.render(); })) : null,
    h('section', { hidden: borteFra },
      h('div', { class: 'tre-d' }, vert, klar ? null : h('p', { class: 'tre-d-venter', text: 'Bygger huset …' }),
        h('div', { class: 'tre-d-topp' },
          h('div', { class: 'segment', role: 'group', 'aria-label': 'Etasje' }, [[null, 'Hele'], ...etasjer.map((e) => [e, e === 'Kjeller / sokkel' ? 'Sokkel' : e])].map(([e, n]) => h('button', { type: 'button', disabled: !klar, 'aria-pressed': String(st.etasje === e), onclick: () => velgEtasje(e) }, n))),
          lagRad = h('div', { class: 'tre-d-lag', role: 'group', 'aria-label': 'Vis', onscroll: (e) => { st.rull = e.target.scrollLeft; } }, LAG.flatMap(([k, n]) => [h('button', { type: 'button', class: 'btn mini lagknapp', disabled: !klar, 'aria-pressed': String(st.lag[k]), onclick: () => { st.lag[k] = !st.lag[k]; if (k === 'spreng' && st.lag.spreng && (st.etasje || st.ferd !== 'snu')) { st.ferd = 'snu'; st.etasje = null; st.hus.settEtasje(null); } st.hus.settLag({ ...st.lag }); SV.render(); } }, n),
            k === 'el' && kurser.length ? h('label', { class: 'tre-d-kurs' }, farge ? h('i', { style: `background:${farge}` }) : null, 'Kurs', h('select', { id: 'tre_kurs', disabled: !klar, value: st.kurs, onchange: (e) => { st.kurs = e.target.value; e.target.blur(); st.hus.settKurs(st.kurs || null); SV.render(); } }, h('option', { value: '' }, 'Alle'), kurser.map((q) => h('option', { value: q.id }, SV.kursTittel(q))))) : null]),
            valg('tre_ferd', 'Bevegelse', FERD, st.ferd, klar, (v) => { settFerd(v); husk('ferd', v); }),
            valg('tre_utseende', 'Utseende', NAVN, st.utseende, klar, (v) => { st.utseende = v; husk('utseende', v); if (st.hus.settUtseende) st.hus.settUtseende(v); }),
            rw(btn('Høyder og tak', () => SV.redigerBygg(), 'mini lagknapp bare-tlf')))),
        valgtKort()),
      borte.length ? h('p', { class: 'small' }, h('b', { text: 'Ikke plassert: ' }), borte.map((r) => r.navn).join(', ') + '. Rom uten mål vises ikke i modellen.') : null),
    h('div', { class: 'acts' }, h('a', { class: 'btn', href: '#plan' }, 'Til plantegningen'), rw(btn('Høyder og tak', () => SV.redigerBygg())))
  ];
};
