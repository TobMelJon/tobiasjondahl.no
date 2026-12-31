// «Skriv ut plan»: én etasje per ark i A4 eller A3, i riktig målestokk, uten knapper og punkter.
// Hele arket er én SVG i millimeter. Bare det som er tegnet i planen kommer med.
import './mobler.js';

const SV = window.SV, { S, s, h, liste, btn, nb } = SV, { hjorner, inni, areal } = SV.geo, M = SV.kart.M;
const MAAL = [20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 1000, 2000], ARK = { A4: [297, 210], A3: [420, 297] };
/* Valgene huskes på enheten. Adressen også: den ligger ikke i databasen. */
const NOKKEL = 'hus.utskrift', st = { ark: 'A4', mobler: true, mal: true, ute: null, etasje: '', adresse: '' };
try { const g = JSON.parse(localStorage.getItem(NOKKEL) || '{}'); if (ARK[g.ark]) st.ark = g.ark; for (const k of ['mobler', 'mal', 'ute']) if (typeof g[k] === 'boolean') st[k] = g[k]; if (typeof g.adresse === 'string') st.adresse = g.adresse.slice(0, 120); } catch { /* da gjelder standardvalgene */ }
const husk = () => { try { const { ark, mobler, mal, ute, adresse } = st; localStorage.setItem(NOKKEL, JSON.stringify({ ark, mobler, mal, ute, adresse })); } catch { /* huskes ikke */ } };

/* Ved utlogging: adressen skal ikke ligge igjen på enheten. Valgene for arket får stå. */
SV.glemUtskrift = () => { st.adresse = ''; husk(); };
export const adresse = () => st.adresse;
export const kortE = (e) => (e === 'Kjeller / sokkel' ? 'Sokkel' : e), harPlan = (r) => r.plan && ['x', 'y', 'b', 'd'].every((k) => Number.isFinite(r.plan[k])) && r.plan.b > 0 && r.plan.d > 0;
export const rommene = (e) => liste('rom').filter((r) => r.etasje === e && harPlan(r)).map((r) => ({ r, ...r.plan }));
export const etasjer = () => [...SV.ETASJER].reverse().filter((e) => e !== 'Ikke plassert' && (rommene(e).length || (e === 'Ute' && SV.ute.finnes())));
export function ramme(etasje, medUte = true) {
  const p = rommene(etasje).flatMap(hjorner), om = etasje === 'Ute' ? null : SV.kart.omrissFor(etasje), t = etasje === 'Ute' || om ? 0 : SV.kart.ytter(), u = medUte ? SV.ute.grenser(etasje) : null, hus = etasje === 'Ute' ? SV.ute.huset().flat() : [];
  p.push(...(om || []), ...hus); const g = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const [x, y] of p) { g.x0 = Math.min(g.x0, x - t); g.x1 = Math.max(g.x1, x + t); g.y0 = Math.min(g.y0, y - t); g.y1 = Math.max(g.y1, y + t); }
  if (u) { g.x0 = Math.min(g.x0, u.x0); g.x1 = Math.max(g.x1, u.x1); g.y0 = Math.min(g.y0, u.y0); g.y1 = Math.max(g.y1, u.y1); }
  return g;
}
const slaa = (l) => l.reduce((a, b) => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) }));

/* Navnet står så nær midten som mulig, helst utenom møblene. b og h i meter. */
function navneplass(q, b, hh, mob) {
  const p = hjorner(q), xs = p.map((a) => a[0]), ys = p.map((a) => a[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), mx = (x0 + x1) / 2, my = (y0 + y1) / 2; let best = null;
  for (let i = 0; i <= 16; i++) for (let j = 0; j <= 16; j++) {
    const x = x0 + (x1 - x0) * i / 16, y = y0 + (y1 - y0) * j / 16; let ute = 0;
    for (const u of [-0.5, 0, 0.5]) for (const v of [-0.5, 0, 0.5]) if (!inni(q, x + u * b, y + v * hh)) ute++;
    const paa = mob.reduce((a, m) => a + Math.max(0, Math.min(x + b / 2, m.x1) - Math.max(x - b / 2, m.x0)) * Math.max(0, Math.min(y + hh / 2, m.y1) - Math.max(y - hh / 2, m.y0)), 0) / (b * hh), u = ute * 20 + (paa > 0.01 ? 6 + paa * 20 : 0) + Math.hypot(x - mx, y - my);
    if (!best || u < best.u) best = { x, y, u, paa: paa > 0.01 };
  }
  return best;
}

/** Tegningen av en etasje, i kartets enheter. mm: millimeter på arket per meter. */
export function tegning(etasje, mm, { mobler = true, mal = true, skrift = 1, hindre = [], uteplass = true, rundt = null, minst = 0 } = {}) {
  const os = rommene(etasje), F = 2.5 * skrift / 11 * M / mm, g = [SV.kart.monstre(), ...SV.kart.murer(etasje, os)], ute = etasje === 'Ute';
  /* er bare et utsnitt synlig, tegnes bare rommene som er i det */
  const syns = rundt ? os.filter((q) => { const p = hjorner(q), xs = p.map((a) => a[0]), ys = p.map((a) => a[1]); return Math.max(...xs) > rundt.x0 && Math.min(...xs) < rundt.x1 && Math.max(...ys) > rundt.y0 && Math.min(...ys) < rundt.y1; }) : os;
  if (ute) g.push(...SV.ute.tegn(etasje, M, false, F));
  for (const q of syns) { const d = SV.kart.vei(hjorner(q)), gulv = SV.kart.gulv(q.r); g.push(s('path', { d, class: `p-rom g-${gulv} b-${SV.kart.bruk(q.r)}` })); if (gulv !== 'rolig') g.push(s('path', { d, class: 'p-monster', fill: `url(#m-${gulv})` })); if (SV.valg.les('kart') === 'akvarell') g.push(...SV.kart.akvarell(q)); }
  g.push(...SV.kart.delevegger(etasje, os)); if (mobler) g.push(...SV.moblerTegn(etasje, ''));
  for (const a of liste('apninger')) if (a.etasje === etasje && ['x1', 'y1', 'x2', 'y2'].every((k) => typeof a[k] === 'number')) g.push(SV.kart.apning(a, os, false));
  /* uten uteplass er bare trappene inne med */
  if (!ute) g.push(...SV.ute.tegn(etasje, M, false, F).filter((el) => uteplass || el.classList.contains('inne')));
  const snudd = SV.kartSnudd; SV.kartSnudd = false; if (mal) g.push(...SV.kart.maal(etasje, os, F, minst)); SV.kartSnudd = snudd;
  for (const q of syns) {
    const navn = q.r.navn || 'Rom', plass = q.b * mm - 3, str = Math.max(1.9 * skrift, Math.min(3.8 * skrift, plass / (navn.length * 0.56))), as = Math.min(3 * skrift, str * 0.8), n = Math.floor(plass / (str * 0.56)), ord = navn.split(' ');
    const linjer = navn.length <= n ? [navn] : ord.length > 1 ? [ord[0], ord.slice(1).join(' ')].map((l) => (l.length > n + 1 ? l.slice(0, Math.max(2, n)) + '…' : l)) : [navn.slice(0, Math.max(2, n)) + '…'];
    const m2 = `${nb(Math.round(areal(q) * 10) / 10)} m²`, b = Math.max(...linjer.map((l) => l.length * str * 0.56), m2.length * as * 0.54) / mm, hh = (linjer.length * str * 1.15 + as * 1.25) / mm, p = navneplass(q, b, hh, [...(mobler ? SV.moblerFlater(etasje, q.r.id) : []), ...hindre]), e = M / mm;
    g.push(s('g', { class: 'p-tekst', style: `--u:${(str / 14 * e).toFixed(4)}` }, p.paa ? s('rect', { x: (p.x - b / 2) * M - e, y: (p.y - hh / 2) * M - e * 0.5, width: b * M + 2 * e, height: hh * M + e, rx: 1.4 * e, class: `p-navnbunn g-${SV.kart.gulv(q.r)} b-${SV.kart.bruk(q.r)}` }) : null,
      linjer.map((l, i) => s('text', { x: p.x * M, y: (p.y - hh / 2) * M + str * e * (0.9 + i * 1.15), 'text-anchor': 'middle', class: 'p-navn', style: `font-size:${(str * e).toFixed(2)}px` }, l)),
      s('text', { x: p.x * M, y: (p.y - hh / 2) * M + (linjer.length * str * 1.15 + as) * e, 'text-anchor': 'middle', class: 'p-areal', style: `font-size:${(as * e).toFixed(2)}px` }, m2)));
  }
  return s('g', { style: `--u:${F.toFixed(4)}` }, g);
}

/* Papiret legges den veien huset blir størst. Alle etasjene inne får samme målestokk og plass, så de kan legges oppå hverandre. */
const harUteplass = () => etasjer().some((e) => e !== 'Ute' && SV.ute.tegn(e, M, false, 1).some((el) => !el.classList.contains('inne')));
/* Har du ikke valgt selv, er uteplassen med så lenge huset ikke krymper mer enn ett trinn i målestokken */
const medUteplass = (ark = st.ark) => (st.ute != null ? st.ute : MAAL.indexOf(oppsett('', ark, true).n) - MAAL.indexOf(oppsett('', ark, false).n) <= 1);
export function oppsett(etasje, ark = st.ark, uteplass = medUteplass(ark)) {
  const r = etasje === 'Ute' ? ramme('Ute') : slaa(etasjer().filter((e) => e !== 'Ute').map((e) => ramme(e, uteplass))), sk = ark === 'A3' ? 1.3 : 1, kant = 9 * sk, felt = 29 * sk, luft = 4 * sk, linje = st.mal && etasje !== 'Ute' ? 9 * sk : 0;
  const valg = [ARK[ark], [...ARK[ark]].reverse()].map(([W, H]) => { const w = W - 2 * kant - 2 * luft - linje, hh = H - 2 * kant - felt - 2 * luft - linje; return { W, H, w, hh, n: MAAL.find((n) => (r.x1 - r.x0) * 1000 / n <= w && (r.y1 - r.y0) * 1000 / n <= hh) || MAAL.at(-1), fyll: Math.min(w / (r.x1 - r.x0), hh / (r.y1 - r.y0)) }; });
  const v = valg[0].n < valg[1].n || (valg[0].n === valg[1].n && valg[0].fyll >= valg[1].fyll) ? valg[0] : valg[1], mm = 1000 / v.n;
  /* huset midt på arket, så langt carport og terrasse får plass */
  const k = etasje === 'Ute' ? r : slaa(etasjer().filter((e) => e !== 'Ute').map((e) => ramme(e, false))), midt = (a, b, c, d, plass) => { const ledig = plass - (b - a) * mm; return Math.max(0, Math.min(ledig, plass / 2 - ((c + d) / 2 - a) * mm)); };
  return { ...v, uteplass, mm, sk, kant, felt, r, x: kant + luft + linje + midt(r.x0, r.x1, k.x0 - linje / mm, k.x1, v.w), y: kant + luft + linje + midt(r.y0, r.y1, k.y0 - linje / mm, k.y1, v.hh) };
}
function arket(etasje) {
  const o = oppsett(etasje), { W, H, mm, sk, kant, felt, r } = o, os = rommene(etasje), hus = (S.meta.hus || {}).navn || 'Huset', y = H - kant - felt, T = (x, yy, str, t, cls = '', anker) => s('text', { x, y: yy, class: 'va-t ' + cls, style: `font-size:${str.toFixed(2)}px`, 'text-anchor': anker || null }, t);
  const midt = kant + (W - 2 * kant) * 0.42, hoyre = W - kant - (SV.sol.innst().forside == null ? 9 : 5) * sk, pass = (t, str, b) => Math.min(str, b / Math.max(1, t.length * 0.54)), f = SV.sol.innst().forside, m2 = os.reduce((a, q) => a + areal(q), 0);
  /* målelinja: et rundt antall meter, 25–50 mm på arket */
  const meter = [0.5, 1, 2, 5, 10, 20, 50].filter((m) => m * mm <= 42 * sk).at(-1) || 0.5, lb = meter * mm, nord = f == null ? 0 : 20 * sk, lx = hoyre - nord - lb, ly = y + 17 * sk, uten = liste('rom').filter((x) => x.etasje === etasje && !harPlan(x) && !SV.ute.uten(x)).length;
  const fot = [st.mobler ? SV.mobler.tekst(etasje) : '', uten ? `${uten} rom uten mål er ikke med.` : ''].filter(Boolean).join(' ');
  return s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'planark kart-flate visark', role: 'img', 'aria-label': `${hus}, ${kortE(etasje)}, målestokk 1:${o.n} på ${st.ark}`, 'data-n': o.n, style: `--w:${W}mm;--hh:${H}mm;aspect-ratio:${W}/${H}` },
    s('rect', { width: W, height: H, class: 'va-papir' }), s('g', { transform: `translate(${(o.x - r.x0 * mm).toFixed(3)} ${(o.y - r.y0 * mm).toFixed(3)}) scale(${mm / M})`, class: 'va-hus' }, tegning(etasje, mm, { mobler: st.mobler, mal: st.mal, skrift: sk, uteplass: o.uteplass })),
    s('rect', { x: kant, y: y, width: W - 2 * kant, height: felt, class: 'va-felt' }), s('rect', { x: kant, y: kant, width: W - 2 * kant, height: H - 2 * kant, class: 'va-ramme' }), s('path', { d: `M${kant} ${y}H${W - kant}M${midt} ${y}V${H - kant}`, class: 'va-strek' }),
    T(kant + 5 * sk, y + (st.adresse ? 11 : 13.5) * sk, pass(hus, 7.2 * sk, midt - kant - 10 * sk), hus, 'stor'), st.adresse ? T(kant + 5 * sk, y + 18 * sk, pass(st.adresse, 4.3 * sk, midt - kant - 10 * sk), st.adresse) : null, T(kant + 5 * sk, y + 24.6 * sk, 3.3 * sk, 'Skrevet ut ' + SV.fmtDato(SV.today()), 'svak'),
    T(midt + 5 * sk, y + 11 * sk, 7.2 * sk, kortE(etasje), 'stor'), os.length ? T(midt + 5 * sk, y + 18 * sk, 4.3 * sk, `${nb(Math.round(m2 * 10) / 10)} m²${etasje === 'Ute' ? '' : ` · ${os.length} rom`}`) : null, fot ? T(midt + 5 * sk, y + 24.6 * sk, pass(fot, 3.3 * sk, lx - midt - 8 * sk), fot, 'svak') : null,
    T(lx + lb, y + 10.5 * sk, 4.3 * sk, `1:${o.n} på ${st.ark}`, 'fet', 'end'), s('path', { d: `M${lx} ${ly}H${lx + lb}M${lx} ${ly - 1.4 * sk}V${ly + 1.4 * sk}M${lx + lb} ${ly - 1.4 * sk}V${ly + 1.4 * sk}M${lx + lb / 2} ${ly - 0.9 * sk}V${ly + 0.9 * sk}`, class: 'va-strek' }), T(lx, ly + 5.6 * sk, 3.3 * sk, '0', '', 'middle'), T(lx + lb, ly + 5.6 * sk, 3.3 * sk, `${nb(meter)} m`, '', 'middle'),
    f == null ? null : s('g', { transform: `translate(${hoyre - 7 * sk} ${y + felt / 2}) scale(${sk})` }, s('circle', { r: 7.6, class: 'va-ring' }), s('g', { transform: `rotate(${-f - 180})` }, s('path', { d: 'M0 -6.6L2.2 1.6L0 .2L-2.2 1.6Z', class: 'va-nord' }), s('text', { y: 5.6, 'text-anchor': 'middle', class: 'va-t fet', style: 'font-size:3.4px', transform: `rotate(${f + 180} 0 4.4)` }, 'N'))));
}

/* Ved utskrift flyttes arkene ut av siden, så bare de kommer med. Virker også når utskriften startes fra nettleserens meny. */
let papir = null;
function klarTilPapir() {
  if (papir) return; const plan = SV.ui.view === 'utskrift', l = [...document.querySelectorAll(plan ? '.va-sider .visark' : '#view .hark')]; if (!l.length) return; const ark = plan ? l[0].viewBox.baseVal : null;
  papir = h('div', { id: 'papir' }, h('style', { text: ark ? `@page{size:${ark.width}mm ${ark.height}mm;margin:0}` : '@page{size:A4;margin:13mm' + (SV.ui.view === 'husboka' ? ' 13mm 16mm;@bottom-right{content:counter(page);font:9pt Inter,sans-serif;color:#465564}}@page:first{@bottom-right{content:""}}' : '}') }), l); document.body.append(papir); document.documentElement.classList.add('skriver');
}
function etterPapir() { if (!papir) return; papir.remove(); papir = null; document.documentElement.classList.remove('skriver'); SV.render(); }
addEventListener('beforeprint', klarTilPapir); addEventListener('afterprint', etterPapir);

/* Bilder som ikke er kommet ennå, ville blitt hvite på papiret. Er alt på plass, skrives det ut med en gang. */
let venterBilder = false;
SV.skrivUt = async () => {
  if (venterBilder) return;
  const mangler = [...document.querySelectorAll('.hark img')].filter((b) => !b.complete), her = location.hash;
  if (mangler.length) {
    venterBilder = true; SV.toast('Henter bildene først …');
    await Promise.race([Promise.all(mangler.map((b) => new Promise((ok) => { b.onload = b.onerror = ok; }))), new Promise((ok) => setTimeout(ok, 8000))]); venterBilder = false;
    if (location.hash !== her) return;
    if (mangler.some((b) => !b.naturalWidth)) SV.toast('Noen bilder kom ikke, og mangler på arket.');
  }
  klarTilPapir(); window.print();
};
SV.skrivUtPlan = (etasje) => SV.go('utskrift', () => { st.etasje = etasje || ''; });
SV.views.utskrift = () => {
  const et = etasjer(), topp = h('div', { class: 'vhead' }, h('div', null, h('a', { href: '#plan', class: 'va-bak' }, '← Plan'), h('h1', { text: 'Skriv ut plan' })), et.length ? h('div', { class: 'acts' }, btn('Skriv ut eller lagre PDF', () => SV.skrivUt(), 'primary')) : null);
  if (!et.length) return [topp, h('div', { class: 'empty' }, h('h2', { text: 'Ingen rom har mål ennå' }), h('p', { text: SV.tegner() ? 'Sett mål på rommene i planen, så kan den skrives ut.' : 'Planen kan skrives ut når rommene har mål.' }), h('a', { class: 'btn primary', href: '#plan' }, 'Til planen'))];
  if (st.etasje !== 'alle' && !et.includes(st.etasje)) { const inne = et.filter((e) => e !== 'Ute'), sto = (SV.ui.plan || {}).etasje; st.etasje = inne.includes(sto) ? sto : inne[0] || et[0]; } /* etasjen du sto på i kartet, ellers den øverste inne */
  const sett = (k, v) => { st[k] = v; husk(); SV.render(); }, valg = (k, navn, l, naa = st[k], gjor = (v) => sett(k, v)) => h('div', { class: 'va-valg' }, h('span', { class: 'va-navn', text: navn }), h('div', { class: 'segment', role: 'group', 'aria-label': navn }, l.map(([v, t]) => h('button', { type: 'button', id: `va_${k}_${v}`, 'aria-pressed': String(naa === v), onclick: () => gjor(v) }, t))));
  /* ute kan få papiret den andre veien, og alle arkene i en utskrift må ha samme retning */
  const vist = st.etasje === 'alle' ? et.filter((e) => e !== 'Ute') : [st.etasje];
  return [topp, h('div', { class: 'va-flate' }, h('div', { class: 'va-sider' }, vist.map(arket)), h('div', { class: 'va-verktoy' }, valg('etasje', 'Etasje', [...et.map((e) => [e, kortE(e)]), ...(et.filter((e) => e !== 'Ute').length > 1 ? [['alle', 'Alle inne']] : [])]), valg('ark', 'Papir', [['A4', 'A4'], ['A3', 'A3']]),
    valg('kart', 'Tegnemåte', SV.valg.VALG.kart.l.map(([v, t]) => [v, t]), SV.valg.les('kart'), (v) => SV.valg.velg('kart', v)),
    h('div', { class: 'va-valg' }, h('span', { class: 'va-navn', text: 'Vis' }), h('div', { class: 'va-av' }, [['mobler', SV.mobler.noen() ? 'Møbler' : 'Eksempelmøbler', st.mobler], ['mal', 'Mål', st.mal], st.etasje !== 'Ute' && harUteplass() ? ['ute', 'Uteplass', medUteplass()] : null].filter(Boolean).map(([k, t, paa]) => h('button', { type: 'button', class: 'btn mini', id: 'va_' + k, 'aria-pressed': String(paa), onclick: () => sett(k, !paa) }, t)))),
    h('div', { class: 'va-valg' }, h('label', { class: 'va-navn', for: 'va_adresse', text: 'Adresse på arket' }), h('input', { type: 'text', id: 'va_adresse', maxlength: 120, value: st.adresse, autocomplete: 'street-address', 'aria-describedby': 'va_hint', onchange: (e) => { st.adresse = e.target.value.trim(); husk(); e.target.blur(); SV.render(); } })),
    h('p', { class: 'small dim', id: 'va_hint', text: 'Velg 100 % i utskriften, så stemmer målestokken. Adressen lagres bare på denne enheten.' })))];
};
