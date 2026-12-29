// «Husboka»: hele huset som ett dokument til å skrive ut eller lagre som PDF. Du velger selv hva som skal med.
// Alt hentes fra det som er lagt inn. Mangler noe, står det ikke noe om det. Ingenting lagres andre steder enn valgene, som ligger på enheten.
import { tegning, etasjer, ramme, rommene, kortE, adresse } from './utskrift.js';
import { samle, kart, romtekst, punktTekst, kursTekst, sikring, jord, del, fakta, tabell } from './handverker.js';

const SV = window.SV, { S, s, h, liste, btn, nb, stor, fmtDato } = SV, M = SV.kart.M;
const DELER = [['nod', 'Hvis noe skjer'], ['plan', 'Planer'], ['rom', 'Rom for rom'], ['bilder', 'Bilder'], ['el', 'Sikringsskap og kurser'], ['nett', 'Nettverk'], ['vedlikehold', 'Vedlikehold'], ['saker', 'Saker'], ['dokumenter', 'Dokumenter']];
const NOKKEL = 'hus.husbok'; let av = new Set();
try { const g = JSON.parse(localStorage.getItem(NOKKEL)); if (Array.isArray(g)) av = new Set(g.filter((k) => DELER.some(([d]) => d === k))); } catch { /* da er alt med */ }
/* Bare deler det finnes noe til, kan velges */
const finnes = { nod: () => SV.NOD.some(([k]) => (S.meta.nod || {})[k]), plan: () => etasjer().length, rom: () => liste('rom').length, bilder: () => liste('dokumenter').some((d) => d.romId && d.fil && /^image\//.test(d.filtype || '')), el: () => liste('skap').length || liste('kurser').length, nett: () => liste('nett').length, vedlikehold: () => liste('vedlikehold').length, saker: () => liste('saker').length, dokumenter: () => liste('dokumenter').some((d) => !/^image\//.test(d.filtype || '')) };
const med = (k) => !av.has(k), hus = () => (S.meta.hus || {}).navn || 'Huset', tekst = (l) => l.filter(Boolean).join(' · ');
const romNavn = (id) => (S.rom[id] || {}).navn || '', svak = (t) => (t ? h('p', { class: 'svak', text: t }) : null);

/* En etasje i full bredde. Papiret er 184 mm bredt innenfor margene. */
function plan(e, hoyst) {
  const r = ramme(e), b = r.x1 - r.x0, d = r.y1 - r.y0, k = 5, mm = Math.min((184 - k) / b, (hoyst - k) / d, 40), W = b * mm + k, H = d * mm + k;
  return s('svg', { viewBox: `0 0 ${W.toFixed(2)} ${H.toFixed(2)}`, class: 'planark kart-flate visark ha-kart bok-plan', role: 'img', 'aria-label': `Plan av ${kortE(e)}`, style: `--andel:${(W / 1.84).toFixed(1)}%;aspect-ratio:${W.toFixed(2)}/${H.toFixed(2)}` }, s('rect', { width: W, height: H, class: 'va-papir' }),
    s('g', { transform: `translate(${(k / 2 - r.x0 * mm).toFixed(3)} ${(k / 2 - r.y0 * mm).toFixed(3)}) scale(${mm / M})` }, tegning(e, mm, { mobler: false, mal: true, skrift: 1.05, minst: 5 })));
}
function forside(kapitler) {
  const inne = etasjer().filter((e) => e !== 'Ute'), bilde = SV.husbilde ? SV.husbilde(false) : null, m2 = inne.flatMap(rommene).reduce((a, q) => a + SV.geo.areal(q), 0), n = inne.flatMap(rommene).length, forst = inne.includes('1. etasje') ? '1. etasje' : inne[0];
  return h('article', { class: 'hark bok-forside' }, h('div', null, h('h1', { text: hus() }), adresse() ? h('p', { class: 'bok-adr', text: adresse() }) : null), bilde ? h('img', { src: bilde, alt: 'Huset slik det er tegnet', class: 'bok-hus' }) : forst ? plan(forst, 110) : null,
    h('div', { class: 'bok-om' }, h('p', { text: tekst([n ? `${n} rom på ${inne.length} ${inne.length === 1 ? 'etasje' : 'etasjer'}` : '', m2 ? `${nb(Math.round(m2))} m² tegnet inne` : '']) }), h('p', { class: 'svak', text: 'Husboka, ' + fmtDato(SV.today()) })), h('ol', { class: 'bok-innhold' }, kapitler.map((k) => h('li', { text: k }))));
}
function romside(r) {
  const o = samle('rom', r.id), ingen = o.punkter.length > 0 && !o.punkter.some((x) => x.sted), bilder = med('bilder') ? o.dok.map((d) => [d, SV.filUrl(d.fil)]).filter((x) => x[1]) : [], alle = liste('dokumenter').filter((d) => d.romId === r.id && d.fil && /^image\//.test(d.filtype || '')).length;
  const gjort = SV.utfortListe().filter((x) => (S.vedlikehold[x.oppgId] || {}).romId === r.id).slice(0, 5);
  if (!o.punkter.length && !bilder.length && !r.notat && !gjort.length) return null;
  return h('section', { class: 'bok-rom' }, h('h3', { text: r.navn || 'Rom' }), svak(romtekst(r, false)), r.notat ? h('p', { class: 'pre', text: r.notat }) : null, h('div', { class: 'bok-to' + (r.plan && r.plan.b > r.plan.d * 1.6 ? ' over' : '') }, SV.geo.harPlan(r) ? kart(o, o.punkter.some((x) => x.sted) ? 62 : 44) : null,
    o.punkter.length ? tabell(['Nr.', 'Punkt', 'Kurs'], o.punkter.map((x) => [String(x.nr), h('span', null, h('b', { text: x.p.navn || 'Uten navn' }), punktTekst(x, ingen) ? h('small', { text: punktTekst(x, ingen) }) : null), kursTekst(x)])) : null),
    gjort.length ? logg(gjort.map((x) => [fmtDato(x.dato), tekst([x.tittel, x.notat])])) : null,
    bilder.length ? h('div', { class: 'ha-bilder' }, bilder.map(([d, u]) => h('figure', null, h('img', { src: u, alt: d.tittel || 'Bilde' }), h('figcaption', { text: tekst([d.tittel, d.dato ? fmtDato(d.dato) : '']) })))) : null, bilder.length && alle > bilder.length ? svak(`${alle - bilder.length} bilder til ligger i appen.`) : null);
}
/* Dato i en smal kolonne, teksten i resten */
const logg = (l) => { const d = fakta(l); d.className = 'bok-logg'; return d; };
/* Rom det ikke er lagt noe i, får én linje hver til slutt */
const tomme = (l) => h('section', { class: 'del' }, h('h3', { text: 'Rom uten noe lagt inn' }), h('ul', { class: 'bok-tomme' }, l.map((r) => h('li', null, h('b', { text: r.navn || 'Rom' }), ' ', romtekst(r, false)))));
/* Kursene med notatet på egen linje over hele bredden */
function kurstabell(l, paa) {
  const hode = ['Kurs', 'Sikring', 'Kabel', 'Jord', 'Går til'];
  return h('table', { class: 't-kurs' }, h('thead', null, h('tr', null, hode.map((t) => h('th', { scope: 'col', text: t })))), l.map((x) => h('tbody', null, h('tr', null, [h('span', null, h('b', { text: SV.kursTittel(x) }), x.status ? h('small', { text: x.status }) : null), sikring(x), x.tverrsnitt ? nb(x.tverrsnitt) + ' mm²' : 'ukjent', jord(x), paa(x.id).join('; ') || 'ingen punkter lagt inn'].map((c) => h('td', null, c))), x.notat ? h('tr', { class: 'notat' }, h('td', { colspan: hode.length, text: x.notat })) : null)));
}
/* Hvert kapittel: [navn, innhold]. Er det tomt, er det ikke med. */
const KAP = {
  nod: () => { const n = S.meta.nod || {}, l = SV.NOD.filter(([k]) => n[k]); return l.length ? [h('p', { class: 'bok-tlf' }, [['110', 'Brann'], ['112', 'Politi'], ['113', 'Ambulanse']].map(([a, b]) => h('span', null, h('b', { text: a }), ' ' + b))), fakta(l.map(([k, t]) => [t, n[k]]))] : null; },
  plan: () => { const e = etasjer().sort((a, b) => (a === 'Ute') - (b === 'Ute')); const inne = e.filter((x) => x !== 'Ute'), ute = e.length > inne.length, siste = inne.length % 2 === 0 ? inne.slice(-2) : [], mm = (x) => (x === 'Ute' ? 50 : ute && siste.includes(x) ? 72 : 98); /* to etasjer på siden, tre når uteplassen ellers ville fått en side alene */
    return e.length ? e.map((x) => { const l = rommene(x), a = l.reduce((m, q) => m + SV.geo.areal(q), 0); return h('section', { class: 'bok-et' }, h('h3', { text: kortE(x) }), svak(l.length ? `${l.length} rom, ${nb(Math.round(a * 10) / 10)} m²` : ''), plan(x, mm(x))); }) : null; },
  rom: () => { const a = SV.romSortert(), l = a.map((r) => [r, romside(r)]), t = l.filter((x) => !x[1]).map((x) => x[0]); return a.length ? [...l.map((x) => x[1]), t.length ? tomme(t) : null].filter(Boolean) : null; },
  el: () => {
    const skap = SV.skapSortert(), uten = liste('punkter').filter((p) => SV.erEl(p.type) && !S.kurser[p.kursId]).sort(SV.navnSort); if (!skap.length && !liste('kurser').length) return null;
    const paa = (id) => liste('punkter').filter((p) => p.kursId === id).sort(SV.navnSort).map((p) => tekst([p.navn, romNavn(p.romId)]).replace(' · ', ', '));
    return [...skap.map((k) => h('section', { class: 'del bok-skap' }, h('h3', { text: k.navn || 'Skap' }), svak(tekst([k.plassering, k.nett, k.hovedsikring ? `hovedsikring ${k.hovedsikring} A` : '', k.jfb ? `jordfeilbryter ${k.jfb}` : ''])), k.notat ? h('p', { class: 'pre', text: k.notat }) : null,
      SV.kurserI(k.id).length ? kurstabell(SV.kurserI(k.id), paa) : h('p', { text: 'Ikke kartlagt ennå.' }))),
      uten.length ? h('section', null, h('h3', { text: 'Punkter uten kjent kurs' }), h('p', { text: uten.map((p) => tekst([p.navn, romNavn(p.romId)]).replace(' · ', ', ')).join('; ') })) : null];
  },
  nett: () => { const l = liste('nett').sort((a, b) => (a.sort || 0) - (b.sort || 0) || SV.navnSort(a, b)); return l.length ? [tabell(['Utstyr', 'Rom', 'Koblet til'], l.map((n) => [h('span', null, h('b', { text: n.navn || 'Uten navn' }), h('small', { text: tekst([n.type !== n.navn ? n.type : '', n.merke]) })), romNavn(n.romId), (S.nett[n.forelderId] || {}).navn || '']))] : null; },
  vedlikehold: () => {
    const l = SV.oppgaver(), u = SV.utfortListe(); if (!l.length && !u.length) return null;
    return [l.length ? h('section', { class: 'del' }, h('h3', { text: 'Faste jobber' }), tabell(['Jobb', 'Hvor ofte', 'Sist', 'Neste'], l.map((o) => [h('span', null, h('b', { text: o.tittel || 'Uten tittel' }), h('small', { text: tekst([romNavn(o.romId), o.notat]) })), SV.intervallTekst(o), o.historikk && o.historikk.length ? fmtDato(SV.sistUtfort(o)) : 'ikke registrert', o.f ? SV.fristTekst(o.f) : '']), 't-jobb')) : null,
      u.length ? h('section', { class: 'del' }, h('h3', { text: 'Historikk' }), tabell(['Dato', 'Jobb', 'Notat', 'Kostnad'], u.map((x) => [fmtDato(x.dato), x.tittel || '', x.notat || '', x.kostnad ? nb(x.kostnad) + ' kr' : '']), 't-hist')) : null];
  },
  saker: () => {
    const l = SV.sakSort ? liste('saker').sort(SV.sakSort) : liste('saker'), a = l.filter((x) => x.status !== 'løst'), f = l.filter((x) => x.status === 'løst'); if (!l.length) return null;
    return [...a.map((x) => h('section', null, h('h3', { text: x.tittel || 'Uten tittel' }), svak(tekst([stor(x.status || 'åpen'), x.alvor ? 'alvor: ' + x.alvor : '', x.system, romNavn(x.romId)])), x.symptom ? h('p', { class: 'pre', text: x.symptom }) : null, x.nesteSteg ? h('p', null, h('b', { text: 'Neste steg: ' }), x.nesteSteg) : null, (x.logg || []).length ? logg([...x.logg].sort((p, q) => String(p.dato || '').localeCompare(String(q.dato || ''))).map((p) => [fmtDato(p.dato), p.tekst || ''])) : null)),
      f.length ? h('section', null, h('h3', { text: 'Løst' }), logg(f.map((x) => [x.oppdatert ? fmtDato(x.oppdatert) : '', tekst([x.tittel, romNavn(x.romId)])]))) : null];
  },
  dokumenter: () => { const l = liste('dokumenter').filter((d) => !/^image\//.test(d.filtype || '')).sort((a, b) => String(b.dato || '').localeCompare(String(a.dato || ''))); return l.length ? [tabell(['Dato', 'Dokument', 'Gjelder'], l.map((d) => [d.dato ? fmtDato(d.dato) : '', h('span', null, h('b', { text: d.tittel || 'Uten tittel' }), h('small', { text: tekst([d.kategori, d.notat]) })), romNavn(d.romId)]), 't-hist')] : null; }
};
/* Boka bygges bare på nytt når noe i den er endret */
let sist = null;
function boka() {
  const n = [SV.dataNr, SV.ui.mode, [...av].join(), SV.valg.les('kart'), adresse(), SV.husbilde ? (SV.husbilde(false) || '').length : 0].join('|'); if (sist && sist.n === n) return sist.l;
  const kap = DELER.filter(([k]) => KAP[k] && med(k)).map(([k, t]) => [k, t, KAP[k]()]).filter((x) => x[2]);
  const l = [forside(kap.map((x) => x[1])), ...kap.map(([k, t, inn]) => h('article', { class: 'hark bok-kap', id: 'bok_' + k }, h('h2', { class: 'bok-tittel', text: t }), inn))]; sist = { n, l }; return l;
}
SV.views.husboka = () => {
  const kan = DELER.filter(([k]) => finnes[k]());
  if (!kan.length) return [h('div', { class: 'vhead' }, h('h1', { text: 'Husboka' })), h('div', { class: 'empty' }, h('h2', { text: 'Ingenting å skrive i boka ennå' }), h('p', { text: 'Husboka lages av det du legger inn. Begynn med rommene.' }), h('a', { class: 'btn primary', href: '#rom' }, 'Til rommene'))];
  const l = boka(), mangler = DELER.filter(([k]) => !finnes[k]());
  return [h('div', { class: 'vhead' }, h('div', null, h('h1', { text: 'Husboka' }), h('p', { class: 'lede', text: 'Alt om huset i ett dokument. Velg hva som skal med.' })), h('div', { class: 'acts' }, btn('Skriv ut eller lagre PDF', () => SV.skrivUt(), 'primary'))),
    h('div', { class: 'chips bok-valg', role: 'group', 'aria-label': 'Med i boka' }, kan.map(([k, t]) => h('button', { type: 'button', class: 'btn mini' + (med(k) ? ' paa' : ''), id: 'bok_v_' + k, 'aria-pressed': String(med(k)), onclick: () => { if (!av.delete(k)) av.add(k); try { localStorage.setItem(NOKKEL, JSON.stringify([...av])); } catch { /* huskes ikke */ } SV.render(); } }, t))),
    mangler.length ? h('p', { class: 'small dim bok-mangler' }, `Kommer med når det er lagt inn: ${mangler.map(([, t]) => t.toLowerCase()).join(', ')}. `, finnes.nod() ? null : SV.rw(btn('Fyll ut «Hvis noe skjer»', () => SV.redigerNod(), 'mini'))) : null,
    h('div', { class: 'bok' }, l)];
};
