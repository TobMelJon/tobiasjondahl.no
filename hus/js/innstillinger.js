// Innstillinger: hvem som har tilgang, siste endringer (med Angre), filer og utlogging.
import { gruppelinjer, hvem } from './endringer.js';
const SV = window.SV;
const { S, ui, h, btn, toast, slettKnapp } = SV;

let app = null;
const st = { logg: null, flere: false, tilgang: null, ubrukte: null, epost: '', rolle: 'medlem' };
export function brukInnstillinger(a) { app = a; Object.assign(st, { logg: null, flere: false, tilgang: null, ubrukte: null }); }
export const friskOpp = () => { st.logg = null; if (ui.view === 'innstillinger') SV.scheduleRender(); };

const ROLLER = [['eier', 'Eier: alt, også tilgang'], ['medlem', 'Medlem: lese og endre'], ['leser', 'Leser: bare lese']];
const feil = (e) => toast(e.message || 'Noe gikk galt. Prøv igjen.');
async function hent(k, fn) {
  const a = app; st[k] = 'henter';
  try { const v = await fn(); if (a === app) st[k] = v; } catch (e) { if (a === app) st[k] = { feil: e.message }; }
  if (ui.view === 'innstillinger') SV.scheduleRender();
}
const tid = new Intl.DateTimeFormat('nb-NO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Angrer en gruppe endringer. Sender først det som står i kø, så det er der å angre. */
SV.angre = async (gruppe) => {
  try {
    if (!await app.lager.ferdig()) { toast('Dette kan angres når du har nett igjen.'); return; }
    const r = await app.api.angre(gruppe);
    await app.lager.oppdater();
    toast(r.ok ? 'Angret.' : 'Kan ikke angres: noe av dette er endret etterpå. Angre de nyere endringene først.');
    st.logg = null; SV.render();
  } catch (e) { feil(e); }
};

function vLogg() {
  if (!st.logg) hent('logg', () => app.api.hentLogg(20).then((l) => { st.flere = l.length === 20; return l; }));
  const l = st.logg;
  return h('section', null, h('h2', { text: 'Siste endringer' }), h('p', { class: 'lede small', text: 'Det som ble gjort i ett trykk, angres samlet. Også en angring kan angres.' }),
    h('div', { class: 'sheet' }, l === 'henter' ? h('p', { class: 'sheet-empty', text: 'Henter …' }) : l.feil ? h('p', { class: 'sheet-empty', text: l.feil })
      : !l.length ? h('p', { class: 'sheet-empty', text: 'Ingen endringer ennå.' }) : l.map((g) => {
        const rader = gruppelinjer(g), vis = rader.slice(0, 3), resten = g.antall - vis.length;
        return h('div', { class: 'endr' },
          h('div', { class: 'rad-main' }, h('span', { class: 'meta', text: `${tid.format(new Date(g.tid))} · ${hvem(g.bruker)}${g.angrer ? ' · angret en endring' : ''}` }),
            vis.map((r) => [h('b', { text: r.tekst }), r.detaljer.map((d) => h('span', { class: 'small', text: d }))]), resten > 0 ? h('span', { class: 'small dim', text: `og ${resten} rader til` }) : null),
          g.angret ? h('span', { class: 'chip', text: 'Angret' }) : ui.readOnly ? null : btn('Angre', () => SV.angre(g.gruppe), 'mini'));
      }),
    Array.isArray(l) && st.flere ? h('div', { class: 'fot' }, btn('Vis eldre', async (e) => {
      e.target.disabled = true;
      try { const n = await app.api.hentLogg(20, l[l.length - 1].nr); l.push(...n); st.flere = n.length === 20; SV.render(); } catch (x) { feil(x); e.target.disabled = false; }
    }, 'ghost')) : null));
}

async function endreTilgang(fn, tekst) {
  try { const r = await fn(); st.tilgang = null; toast(typeof tekst === 'function' ? tekst(r) : tekst); SV.render(); } catch (e) { st.tilgang = null; feil(e); SV.render(); }
}
function vTilgang() {
  if (app.meg.rolle !== 'eier' || app.api.erDemo) return null;
  if (!st.tilgang) hent('tilgang', () => app.hentTilgang());
  const t = st.tilgang, lenke = location.origin + location.pathname + '?invitert';
  const rad = (m, venter) => {
    const meg = !venter && m.brukerId === app.bruker.id;
    return h('div', { class: 'tilg' },
      h('div', { class: 'rad-main' }, h('b', { text: m.epost }), h('span', { class: 'meta', text: meg ? 'Deg' : venter ? 'Har ikke logget inn ennå' : 'Har tilgang' })),
      h('select', { 'aria-label': 'Rolle for ' + m.epost, value: m.rolle, onchange: (e) => { const v = e.target.value; e.target.blur(); endreTilgang(() => app.api.settTilgang(m.epost, v), 'Rollen er endret.'); } }, ROLLER.map(([v]) => h('option', { value: v }, SV.stor(v)))),
      meg ? h('span') : slettKnapp(() => endreTilgang(() => app.api.fjernTilgang(m.epost), 'Tilgangen er fjernet.'), 'Fjern', 'mini'));
  };
  return h('section', null, h('h2', { text: 'Hvem har tilgang' }), h('p', { class: 'lede small', text: 'Bare de som står her, ser noe om huset. Listen er helt adskilt fra slektstreet.' }),
    h('div', { class: 'sheet' }, t === 'henter' ? h('p', { class: 'sheet-empty', text: 'Henter …' }) : t.feil ? h('p', { class: 'sheet-empty', text: t.feil })
      : [t.medlemmer.map((m) => rad(m)), t.venter.map((m) => rad(m, true))],
    h('form', { class: 'tilg-ny', onsubmit: (e) => {
      e.preventDefault(); const epost = st.epost.trim(); if (!epost) return;
      endreTilgang(() => app.api.settTilgang(epost, st.rolle), (r) => { st.epost = ''; return r === 'venter' ? 'Lagt til. Send dem lenken under.' : 'Lagt til. De har tilgang nå.'; });
    } },
    h('input', { type: 'email', id: 'tilg_epost', 'aria-label': 'E-post', placeholder: 'E-post', autocomplete: 'off', required: true, value: st.epost, oninput: (e) => { st.epost = e.target.value; } }),
    h('select', { id: 'tilg_rolle', 'aria-label': 'Rolle', value: st.rolle, onchange: (e) => { st.rolle = e.target.value; } }, ROLLER.map((r) => h('option', { value: r[0] }, r[1]))),
    h('button', { type: 'submit', class: 'btn' }, 'Gi tilgang'))),
    h('p', { class: 'small' }, 'Lenke til dem som ikke har logget inn før: ', h('code', { text: lenke }), ' ', btn('Kopier', () => navigator.clipboard.writeText(lenke).then(() => toast('Kopiert.'), () => toast('Marker lenken og kopier den selv.')), 'mini')));
}

/* Filene slettes ikke sammen med raden, så sletting kan angres. Eieren rydder her. */
function vFiler() {
  if (app.meg.rolle !== 'eier') return null;
  const sjekk = () => hent('ubrukte', async () => {
    await app.lager.ferdig(); await app.lager.oppdater();
    const brukt = new Set([...Object.values(S.dokumenter).map((d) => d.fil), ...Object.values(S.plan).map((p) => p.bilde)]);
    return (await app.api.listFiler()).filter((id) => !brukt.has(id));
  });
  const u = st.ubrukte;
  return h('section', null, h('h2', { text: 'Filer' }), h('p', { class: 'lede small', text: 'Når du sletter et dokument, blir filen liggende så du kan angre. Her kan du slette slike filer for godt.' }),
    h('div', { class: 'acts' }, u && Array.isArray(u) ? [h('span', { class: 'small', text: u.length ? `${u.length} ${u.length === 1 ? 'fil er' : 'filer er'} ikke i bruk.` : 'Alle filene er i bruk.' }),
      u.length ? slettKnapp(async () => { try { await app.api.slettFiler(u); st.ubrukte = null; toast('Filene er slettet.'); SV.render(); } catch (e) { feil(e); } }, 'Slett dem for godt') : null]
      : btn(u === 'henter' ? 'Leter …' : 'Finn filer som ikke er i bruk', sjekk)), u && u.feil ? h('p', { class: 'flag warn', text: u.feil }) : null);
}

SV.views.innstillinger = () => [
  h('div', { class: 'vhead' }, h('div', null, h('h1', { text: 'Innstillinger' }),
    h('p', { class: 'lede', text: app.api.erDemo ? 'Du ser på eksempelhuset.' : `Logget inn som ${app.bruker.epost}${ui.readOnly ? ', med bare lesetilgang' : ''}.` })),
  h('div', { class: 'acts' }, app.api.erDemo ? slettKnapp(() => { app.api.nullstill(); location.reload(); }, 'Nullstill eksempelet') : btn('Logg ut', app.loggUt))),
  ...hopp([...(SV.innstillingDeler || []).map((f) => f()), vTilgang(), vLogg(), vFiler()])
];
/* Snarveier øverst, laget av overskriftene på siden */
function hopp(deler) {
  const l = deler.flat().filter(Boolean).map((d) => [d, d.querySelector && d.querySelector('h2')]).filter(([, o]) => o);
  return [l.length > 2 ? h('nav', { class: 'hopp-rad', 'aria-label': 'På denne siden' }, l.map(([d, o]) => h('button', { type: 'button', class: 'btn mini', onclick: () => { o.tabIndex = -1; o.focus({ preventScroll: true }); d.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } }, o.textContent))) : null, ...deler];
}
