// «Ark til håndverker»: én side om en sak eller et rom, med kart, nummererte punkter, kurser, det som er prøvd og bilder.
// Skrives ut eller deles fra egen enhet. Ingenting lagres.
import { tegning } from './utskrift.js';

import { gjelder } from './kurssak.js';
const SV = window.SV, { S, ui, s, h, liste, btn, nb, nb2, stor, fmtDato } = SV, { hjorner, areal } = SV.geo, M = SV.kart.M;
const st = { beskjed: '', for: '' };
const harPlan = (r) => r && r.plan && ['x', 'y', 'b', 'd'].every((k) => Number.isFinite(r.plan[k])) && r.plan.b > 0 && r.plan.d > 0;
export const sikring = (k) => (!k.ampere ? 'ukjent' : /^[BCD]$/.test(k.kar) ? k.kar + k.ampere : `${k.ampere} A (${k.kar === 'Smeltesikring' ? 'smeltesikring' : 'type ukjent'})`), jord = (k) => ({ ja: 'jordet', nei: 'ujordet' }[k.jord] || 'ukjent');

/* Alt som skal på arket, samlet ett sted, så siden og teksten som deles sier det samme */
export function samle(slag, id) {
  const sak = slag === 'sak' ? S.saker[id] : null;
  /* kursene saken nevner. Mangler saken rom, og alt på kursen er i ett rom, er det rommet. */
  const nevnt = sak ? liste('kurser').filter((k) => gjelder({ ...sak, id }, k) === 'sikker') : [], paa = [...new Set(liste('punkter').filter((p) => nevnt.some((k) => k.id === p.kursId)).map((p) => p.romId))], rid = sak ? (S.rom[sak.romId] ? sak.romId : paa.length === 1 ? paa[0] : '') : id, r = S.rom[rid] ? { ...S.rom[rid], id: rid } : null; if (!sak && !r) return null;
  const alle = r ? liste('punkter').filter((p) => p.romId === r.id).sort(SV.navnSort) : [], lag = sak ? { El: 'el', Smarthus: 'el', VVS: 'vann', Fukt: 'vann' }[sak.system] : '', valgte = lag ? alle.filter((p) => SV.lagFor(p) === lag) : alle, ps = valgte.length ? valgte : alle;
  /* de med plass i kartet først, så numrene følger tegningen */
  const punkter = [...ps.filter((p) => harPlan(r) && SV.sted(p)), ...ps.filter((p) => !(harPlan(r) && SV.sted(p)))].map((p, i) => ({ p, nr: i + 1, sted: harPlan(r) ? SV.sted(p) : null, el: SV.erEl(p.type), k: S.kurser[p.kursId] ? { ...S.kurser[p.kursId], id: p.kursId } : null }));
  const kurser = [...new Map([...nevnt, ...punkter.filter((x) => x.k).map((x) => x.k)].map((k) => [k.id, k])).values()].sort((a, b) => String(a.nr).localeCompare(String(b.nr), 'nb', { numeric: true })), nod = S.meta.nod || {}, vann = punkter.some((x) => SV.lagFor(x.p) === 'vann') || lag === 'vann', el = punkter.some((x) => x.el) || lag === 'el';
  return { sak, r, punkter, kurser, tittel: sak ? sak.tittel || 'Uten tittel' : r.navn || 'Rom', av: [el && nod.hovedbryter ? ['Slå av strømmen', nod.hovedbryter] : null, vann && nod.hovedkran ? ['Stenge vannet', nod.hovedkran] : null].filter(Boolean),
    arsaker: (sak && sak.hypoteser) || [], logg: [...((sak && sak.logg) || [])].sort((a, b) => String(a.dato || '').localeCompare(String(b.dato || ''))), dok: liste('dokumenter').filter((d) => (sak ? d.sakId === id : d.romId === id) && d.fil && /^image\//.test(d.filtype || '')).slice(0, 6) };
}
export const romtekst = (r, navn = true) => [navn ? r.navn || 'Rom' : '', r.etasje === 'Kjeller / sokkel' ? 'Sokkel' : r.etasje || '', harPlan(r) ? `${nb2(r.plan.b)} × ${nb2(r.plan.d)} m, ${nb(Math.round(areal(r.plan) * 10) / 10)} m²` + (r.plan.hoyde ? `, ${nb2(r.plan.hoyde)} m under taket` : '') + (r.plan.malt ? '' : ' (omtrentlige mål)') : ''].filter(Boolean).join(' · ');
export const punktTekst = (x, ingen) => [x.p.type !== x.p.navn ? x.p.type : '', x.p.watt ? nb(x.p.watt) + ' W' : '', Number.isFinite(x.p.hoyde) ? `${nb2(x.p.hoyde)} m over gulvet` : '', x.sted || ingen ? '' : 'ikke i kartet', x.p.notat || ''].filter(Boolean).join(' · ');
const avTekst = (k) => SV.kursTittel(k) + (SV.runde.skalAv(k) ? ' (skal stå av, se saken)' : '');
export const kursTekst = (x) => (!x.el ? '' : x.k ? SV.kursTittel(x.k) + (x.p.bekreftet ? '' : ' (ikke testet)') : 'Ukjent kurs');

/* Rommet med litt av naborommene rundt. Merker som ville dekket hverandre, skyves fra hverandre med en strek til stedet. */
export function kart(o, hoyst = 0) {
  const { r } = o, p = hjorner(r.plan), xs = p.map((a) => a[0]), ys = p.map((a) => a[1]), luft = 0.7, x0 = Math.min(...xs) - luft, y0 = Math.min(...ys) - luft, b = Math.max(...xs) + luft - x0, d = Math.max(...ys) + luft - y0, mm = Math.min(180 / b, hoyst ? hoyst / d : (o.punkter.length + o.logg.length * 2 + o.arsaker.length < 8 && !o.dok.length ? 140 : 105) / d), W = b * mm, H = d * mm, dx = 0, R = 3.1;
  const l = o.punkter.filter((x) => x.sted).map((x) => { const ax = dx + (x.sted.x - x0) * mm, ay = (x.sted.y - y0) * mm; return { ...x, ax, ay, x: ax, y: ay }; });
  for (let n = 0; n < 60; n++) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
    const u = l[i], v = l[j], a = v.x - u.x || 0.01 * (j - i), c = v.y - u.y, m = Math.hypot(a, c), f = (2 * R + 0.8 - m) / 2; if (f > 0) { u.x -= a / m * f; u.y -= c / m * f; v.x += a / m * f; v.y += c / m * f; }
  }
  for (const q of l) { q.x = Math.max(dx + R, Math.min(W - dx - R, q.x)); q.y = Math.max(R, Math.min(H - R, q.y)); }
  return s('svg', { viewBox: `0 0 ${W.toFixed(2)} ${H.toFixed(2)}`, style: `--andel:${(W / 1.8).toFixed(1)}%;aspect-ratio:${W.toFixed(2)}/${H.toFixed(2)}`, class: 'planark kart-flate visark ha-kart', role: 'img', 'aria-label': `Kart over ${r.navn || 'rommet'} med ${l.length} nummererte punkter` }, s('rect', { width: W, height: H, class: 'va-papir' }),
    s('g', { transform: `translate(${(dx - x0 * mm).toFixed(3)} ${(-y0 * mm).toFixed(3)}) scale(${mm / M})` }, tegning(r.etasje, mm, { mobler: false, mal: true, skrift: 1.1, rundt: { x0, y0, x1: x0 + b, y1: y0 + d }, hindre: l.map((q) => ({ x0: x0 + (q.x - R) / mm, x1: x0 + (q.x + R) / mm, y0: y0 + (q.y - R) / mm, y1: y0 + (q.y + R) / mm })) }), s('path', { d: `M${x0 * M} ${y0 * M}h${b * M}v${d * M}h${-b * M}Z` + SV.kart.vei(p), 'fill-rule': 'evenodd', class: 'ha-slor' })),
    l.map((q) => (Math.hypot(q.x - q.ax, q.y - q.ay) > 0.8 ? [s('path', { d: `M${q.x} ${q.y}L${q.ax} ${q.ay}`, class: 'va-strek' }), s('circle', { cx: q.ax, cy: q.ay, r: 0.8, class: 'ha-sted' })] : [])).flat(),
    l.map((q) => s('g', { class: 'ha-merke' + (q.k ? '' : ' uten'), style: q.k ? `--mf:${SV.kursFarge(q.k.id)}` : null }, s('circle', { cx: q.x, cy: q.y, r: R }), s('text', { x: q.x, y: q.y + 1.2, 'text-anchor': 'middle' }, String(q.nr)))));
}
export const del = (tittel, ...inn) => h('section', null, h('h2', { text: tittel }), inn), fakta = (l) => h('dl', null, l.map(([a, b]) => h('div', null, h('dt', { text: a }), h('dd', { text: b }))));
export const tabell = (hode, rader, cls) => h('table', { class: cls || null }, h('thead', null, h('tr', null, hode.map((t) => h('th', { scope: 'col', text: t })))), h('tbody', null, rader.map((r) => h('tr', null, r.map((c, i) => h('td', { 'data-t': hode[i] }, c))))));
function arket(o) {
  const { sak, r } = o, ingen = o.punkter.length > 0 && !o.punkter.some((x) => x.sted), bilder = o.dok.map((d) => [d, SV.filUrl(d.fil)]).filter((x) => x[1]), skap = (k) => (S.skap[k.skapId] || {}), flere = new Set(o.kurser.map((k) => k.skapId)).size > 1;
  return h('article', { class: 'hark' }, h('header', null, h('h1', { text: o.tittel }), h('p', { text: [r ? romtekst(r, !!sak) : '', sak ? sak.system : ''].filter(Boolean).join(' · ') }), h('p', { class: 'svak', text: [(S.meta.hus || {}).navn, 'Skrevet ' + fmtDato(SV.today())].filter(Boolean).join(' · ') })),
    st.beskjed ? del('Beskjed', h('p', { class: 'pre', text: st.beskjed })) : null,
    sak && (sak.symptom || sak.nesteSteg) ? del('Hva som skjer', sak.symptom ? h('p', { class: 'pre', text: sak.symptom }) : null, sak.nesteSteg ? h('p', { class: 'pre' }, h('b', { text: 'Neste steg: ' }), sak.nesteSteg) : null) : null,
    o.logg.length ? del('Sett, målt og prøvd', fakta(o.logg.map((x) => [`${fmtDato(x.dato)}, ${(x.type || 'notat').toLowerCase()}`, x.tekst || '']))) : null,
    o.arsaker.length ? del('Mulige årsaker', fakta(o.arsaker.map((x) => [stor(x.status || 'åpen'), x.tekst || '']))) : null,
    !sak && r.notat ? del('Om rommet', h('p', { class: 'pre', text: r.notat })) : null,
    harPlan(r) ? del('Kart', kart(o)) : null,
    o.punkter.length ? del('Punkter', tabell(['Nr.', 'Punkt', 'Kurs'], o.punkter.map((x) => [String(x.nr), h('span', null, h('b', { text: x.p.navn || 'Uten navn' }), punktTekst(x, ingen) ? h('small', { text: punktTekst(x, ingen) }) : null), kursTekst(x)])), ingen ? h('p', { class: 'svak', text: 'Punktene er ikke plassert i kartet ennå.' }) : null) : null,
    o.kurser.length ? del('Kurser', tabell(['Kurs', 'Sikring', 'Kabel', 'Jord', ...(flere ? ['Skap'] : [])], o.kurser.map((k) => [avTekst(k), sikring(k), k.tverrsnitt ? nb(k.tverrsnitt) + ' mm²' : 'ukjent', jord(k), ...(flere ? [skap(k).navn || ''] : [])])),
      [...new Set(o.kurser.map((k) => k.skapId))].map((id) => S.skap[id]).filter(Boolean).map((k) => h('p', { class: 'svak', text: [k.navn, k.plassering, k.nett, k.hovedsikring ? `hovedsikring ${k.hovedsikring} A` : '', k.jfb ? `jordfeilbryter ${k.jfb}` : ''].filter(Boolean).join(' · ') }))) : null,
    o.av.length ? del('Før arbeidet', fakta(o.av)) : null,
    bilder.length ? del('Bilder', h('div', { class: 'ha-bilder' }, bilder.map(([d, u]) => h('figure', null, h('img', { src: u, alt: d.tittel || 'Bilde' }), h('figcaption', { text: [d.tittel, d.dato ? fmtDato(d.dato) : ''].filter(Boolean).join(' · ') }))))) : null);
}
function somTekst(o) {
  const l = [o.tittel, o.r ? romtekst(o.r, !!o.sak) : ''], bolk = (t, x) => { if (x.length) l.push('', t.toUpperCase(), ...x); };
  bolk('Beskjed', st.beskjed ? [st.beskjed] : []); if (o.sak) bolk('Hva som skjer', [o.sak.symptom, o.sak.nesteSteg ? 'Neste steg: ' + o.sak.nesteSteg : ''].filter(Boolean));
  bolk('Sett, målt og prøvd', o.logg.map((x) => `${fmtDato(x.dato)}: ${x.tekst || ''}`)); bolk('Mulige årsaker', o.arsaker.map((x) => `${x.tekst || ''} (${x.status || 'åpen'})`));
  bolk('Punkter', o.punkter.map((x) => `${x.nr}. ${[x.p.navn || 'Uten navn', punktTekst(x), kursTekst(x)].filter(Boolean).join(' · ')}`)); bolk('Kurser', o.kurser.map((k) => `${avTekst(k)}: ${sikring(k)}, ${k.tverrsnitt ? nb(k.tverrsnitt) + ' mm²' : 'ukjent kabel'}, ${jord(k) === 'ukjent' ? 'ukjent jord' : jord(k)}`)); bolk('Før arbeidet', o.av.map(([a, b]) => `${a}: ${b}`));
  return l.filter((x, i) => x || i > 1).join('\n');
}
async function delTekst(o) {
  const text = somTekst(o);
  try { if (navigator.share) await navigator.share({ title: o.tittel, text }); else { await navigator.clipboard.writeText(text); SV.toast('Teksten er kopiert.'); } }
  catch (e) { if (e.name !== 'AbortError') SV.toast('Fikk ikke delt teksten. Bruk «Skriv ut eller lagre PDF».'); }
}
SV.tilHandverker = (slag, id) => SV.go(`handverker/${slag}/${encodeURIComponent(id)}`);
SV.views.handverker = () => {
  const [slag, ...rest] = String(ui.sub || '').split('/'), id = rest.join('/'), o = samle(slag, id); if (st.for !== ui.sub) { st.for = ui.sub; st.beskjed = ''; }
  const bak = h('button', { class: 'btn ghost back', type: 'button', onclick: () => (o && o.sak ? SV.go('saker', () => { ui.sakId = id; }) : o ? SV.visITegning('rom', id) : SV.go('saker')) }, o && !o.sak ? '← ' + (o.r.navn || 'Rommet') : o ? '← Saken' : '← Saker');
  if (!o) return [h('div', null, bak), h('h1', { text: 'Ark til håndverker' }), h('p', { class: 'lede', text: 'Saken eller rommet finnes ikke lenger.' })];
  return [h('div', { class: 'vhead' }, h('div', null, bak, h('h1', { text: 'Ark til håndverker' })), h('div', { class: 'acts' }, btn('Del som tekst', () => delTekst(o)), btn('Skriv ut eller lagre PDF', () => SV.skrivUt(), 'primary'))),
    h('div', { class: 'ha-beskjed' }, h('label', { for: 'ha_beskjed', text: 'Beskjed til håndverkeren' }), h('textarea', { id: 'ha_beskjed', rows: 2, value: st.beskjed, placeholder: 'Hva vil du ha gjort, og når passer det?', onchange: (e) => { st.beskjed = e.target.value.trim(); e.target.blur(); SV.render(); } }), h('p', { class: 'small dim', text: 'Kommer øverst på arket. Lagres ikke.' }), !o.punkter.length && !harPlan(o.r) && !(o.sak && (o.sak.symptom || o.logg.length)) ? h('p', { class: 'flag warn', text: o.sak ? 'Arket er nesten tomt. Beskriv symptomet på saken, og velg hvilket rom det gjelder.' : 'Arket er nesten tomt. Sett mål på rommet og legg inn punktene, så kommer de med her.' }) : null),
    arket(o)];
};
