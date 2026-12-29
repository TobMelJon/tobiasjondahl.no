// Årshjulet i Vedlikehold: året som en sirkel med januar øverst og en viser på dagen i dag.
// Hver prikk er en jobb i måneden den har frist. I midten står den neste jobben. Når den er utført, kommer den etter.
const SV = window.SV;
const { ui, h, s, btn, rw } = SV;
const C = 200, YTRE = 192, INNE = 112;
const p2 = (r, g) => { const a = (g - 90) * Math.PI / 180; return [(C + r * Math.cos(a)).toFixed(2), (C + r * Math.sin(a)).toFixed(2)]; };
const stykke = (i) => { const a = i * 30 + 0.7, b = a + 28.6; return `M${p2(YTRE, a)}A${YTRE} ${YTRE} 0 0 1 ${p2(YTRE, b)}L${p2(INNE, b)}A${INNE} ${INNE} 0 0 0 ${p2(INNE, a)}Z`; };
const niva = (o) => (o.f.niva === 'forfalt' ? 'crit' : o.f.niva === 'snart' ? 'warn' : '');

/* Jobbene i de neste tolv månedene. Det som er over fristen, hører til måneden vi er i. Er samme jobb flere ganger på en måned, telles den én gang. */
function fordel(alle, idag) {
  const nu = SV.parseIso(idag), base = nu.y * 12 + nu.m - 1, mnd = Array.from({ length: 12 }, (_, m) => ({ m, aar: m < nu.m - 1 ? nu.y + 1 : nu.y, jobber: [] }));
  for (const o of alle) {
    if (!o.f) continue;
    const n = Math.max(1, Math.round(Number(o.antall)) || 1); let forfalt = o.f.niva === 'forfalt', d = forfalt ? idag : o.f.dato, forst = true;
    for (let k = 0; k < 60; k++) {
      const p = SV.parseIso(d), ix = p.y * 12 + p.m - 1 - base; if (ix > 11) break;
      if (ix >= 0) { const l = mnd[p.m - 1].jobber; if (!l.some((x) => x.o.id === o.id)) l.push({ o, forst, d }); forst = false; }
      d = SV.leggTil(d, n, o.enhet || 'år');
    }
  }
  for (const x of mnd) x.jobber.sort((a, b) => b.forst - a.forst || a.d.localeCompare(b.d));
  return mnd;
}
SV.aarshjul = (alle) => {
  const idag = SV.today(), nu = SV.parseIso(idag), mnd = fordel(alle, idag), valgt = ui.aarMnd == null ? null : mnd[ui.aarMnd], neste = alle.find((o) => o.f);
  if (!neste) return null;
  const velg = (m) => { ui.aarMnd = ui.aarMnd === m ? null : m; SV.render(); const e = document.querySelector(`.hjul [data-mnd="${m}"]`); if (e) e.focus({ preventScroll: true }); };
  const viser = (nu.m - 1) * 30 + (nu.d - 0.5) / new Date(Date.UTC(nu.y, nu.m, 0)).getUTCDate() * 30;
  const del = (x) => {
    const midt = x.m * 30 + 15, navn = SV.MND[x.m], l = x.jobber, tall = l.length;
    /* tre i bredden, to rader. Resten blir et tall. */
    const vis = tall > 6 ? 5 : tall, antall = Math.min(6, tall), plass = Array.from({ length: antall }, (_, i) => { const rad = Math.floor(i / 3), iRad = Math.min(3, antall - rad * 3); return p2(153 - rad * 22, midt + ((i % 3) - (iRad - 1) / 2) * (rad ? 8.6 : 7.4)); });
    const g = s('g', { 'data-mnd': x.m, class: 'hjul-m' + (x.m === nu.m - 1 ? ' naa' : '') + (valgt === x ? ' valgt' : '') + (tall ? '' : ' tom'), ...(tall ? { role: 'button', tabindex: 0, 'aria-pressed': String(valgt === x), 'aria-label': `${navn} ${x.aar}: ${l.map((j) => j.o.tittel || 'Uten tittel').join(', ')}` } : { 'aria-hidden': 'true' }) },
      s('path', { d: stykke(x.m) }), s('text', { x: p2(177, midt)[0], y: p2(177, midt)[1], 'text-anchor': 'middle', 'dominant-baseline': 'central' }, SV.MND_KORT[x.m]),
      plass.slice(0, vis).map(([cx, cy], i) => s('circle', { cx, cy, r: l[i].o.id === neste.id && l[i].forst ? 8.5 : 6.5, class: 'hjul-p ' + (l[i].forst ? niva(l[i].o) : 'igjen') + (l[i].o.id === neste.id && l[i].forst ? ' neste' : '') })),
      tall > 6 ? s('text', { x: plass[5][0], y: plass[5][1], class: 'fler', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, '+' + (tall - 5)) : null);
    if (tall) { g.addEventListener('click', () => velg(x.m)); g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); velg(x.m); } }); }
    return g;
  };
  const [vx, vy] = p2(INNE - 3, viser), [wx, wy] = p2(YTRE + 5, viser);
  const midten = h('div', { class: 'hjul-midt', role: 'status' }, h('small', { text: neste.f.niva === 'forfalt' ? 'Over fristen' : 'Neste jobb' }), h('b', { text: neste.tittel || 'Uten tittel' }), h('span', { class: niva(neste), text: SV.statusTekst(neste.f) }), rw(btn('Utført', () => SV.registrerUtfort(neste.id), 'mini primary')));
  const l = valgt ? valgt.jobber : null;
  return h('section', { class: 'aarshjul' }, h('h2', { text: 'Året' }), h('div', { class: 'sheet hjulark' },
    h('div', { class: 'hjul' }, s('svg', { viewBox: '-6 -6 412 412', role: 'group', 'aria-label': 'Årshjul for vedlikehold' }, mnd.map(del), s('path', { d: `M${vx} ${vy}L${wx} ${wy}`, class: 'hjul-viser' })), midten),
    h('div', { class: 'hjul-liste' }, l && l.length ? [h('h3', { text: `${SV.stor(SV.MND[valgt.m])} ${valgt.aar}` }), l.map((j) => h('p', null, h('b', { text: j.o.tittel || 'Uten tittel' }), h('span', { class: 'meta', text: j.forst ? (j.o.f.niva === 'forfalt' ? SV.statusTekst(j.o.f) : SV.fristTekst(j.o.f)) : 'Kommer igjen, hvis den blir gjort i tide' }))), btn('Lukk', () => velg(valgt.m), 'mini ghost')]
      : h('ul', { class: 'hjul-tegn' }, [['warn', 'Bør gjøres nå'], ['crit', 'Over fristen'], ['', 'Frist senere'], ['igjen', 'Samme jobb igjen']].map(([c, t]) => h('li', null, s('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' }, s('circle', { cx: 8, cy: 8, r: 6, class: 'hjul-p ' + c })), t)), h('li', { class: 'dim', text: 'Trykk på en måned for å se jobbene.' })))));
};
