// Juster målestokken: når én lengde er målt på ordentlig, rettes hele tegningen i forhold til den.
// Høyder røres ikke. Rom som er merket målt, beholder målene sine.
const SV = window.SV;
const { S, h, btn, nb, nb2, write, toast, clone } = SV;
const { cm, harPlan, vegger, paaVegg, sideNavn, hjorner } = SV.geo;
const tall = (v) => typeof v === 'number' && Number.isFinite(v);

/* Hvor langt det er mellom vegger som vender mot hverandre i to rom */
function naboer(rom) {
  const ut = [];
  for (let i = 0; i < rom.length; i++) for (let j = i + 1; j < rom.length; j++) {
    if (rom[i].etasje !== rom[j].etasje) continue;
    vegger(rom[i].plan).forEach((v, vi) => vegger(rom[j].plan).forEach((w, wi) => {
      if (v.nx * w.nx + v.ny * w.ny > -0.99) return;
      const t = (q) => [q.x1, q.x2].map((x, n) => x * -v.ny + [q.y1, q.y2][n] * v.nx).sort((a, b) => a - b), a = t(v), b = t(w);
      const mellom = (w.mx - v.mx) * v.nx + (w.my - v.my) * v.ny;
      if (Math.min(a[1], b[1]) - Math.max(a[0], b[0]) >= 0.3 && mellom > -0.3 && mellom < 0.5) ut.push({ i, j, vi, wi });
    }));
  }
  return ut;
}
const mellom = (a, b, n) => { const v = vegger(a)[n.vi], w = vegger(b)[n.wi]; return (w.mx - v.mx) * v.nx + (w.my - v.my) * v.ny; };

/** { endringer: [[samling, id, ny rad]], rom: [{ id, navn, for, etter, beholdt }], advarsler: [{ type, a, b, m }] }. Ren funksjon av dataene. */
export function juster(D, f) {
  const x = (v) => cm(v * f), xy = (p) => (Array.isArray(p) ? p.map((v, i) => (i < 2 && tall(v) ? x(v) : v)) : p), endringer = [], alle = Object.entries(D.rom || {}).filter(([, r]) => harPlan(r)), ny = {};
  const rom = alle.map(([id, r]) => ({ id, navn: r.navn, etasje: r.etasje, plan: r.plan })), par = naboer(rom);
  /* målte rom som ligger inntil hverandre, flyttes samlet, så det ikke blir hull mellom dem */
  const klynge = rom.map((_, i) => i), topp = (i) => (klynge[i] === i ? i : topp(klynge[i]));
  for (const n of par) if (rom[n.i].plan.malt && rom[n.j].plan.malt) klynge[topp(n.j)] = topp(n.i);
  const skift = (i) => { const l = rom.filter((_, j) => topp(j) === topp(i)), a = Math.min(...l.map((r) => r.plan.x)), b = Math.min(...l.map((r) => r.plan.y)); return [cm(x(a) - a), cm(x(b) - b)]; };
  for (const [i, [id, r]] of alle.entries()) {
    const p = r.plan, s = p.malt ? skift(i) : null, q = { ...clone(p), x: s ? cm(p.x + s[0]) : x(p.x), y: s ? cm(p.y + s[1]) : x(p.y) };
    if (p.malt) { if (Array.isArray(p.hjorner)) q.hjorner = p.hjorner.map(([a, b]) => [cm(q.x + a - p.x), cm(q.y + b - p.y)]); }
    else {
      /* kantene rundes av, ikke bredden, så rom som ligger inntil hverandre fortsatt gjør det */
      q.b = cm(x(p.x + p.b) - q.x); q.d = cm(x(p.y + p.d) - q.y);
      if (Array.isArray(p.hjorner)) q.hjorner = p.hjorner.map(xy);
    }
    ny[id] = q; endringer.push(['rom', id, { ...clone(r), plan: q }]);
  }
  for (const [id, a] of Object.entries(D.apninger || {})) {
    if (!['x1', 'y1', 'x2', 'y2'].every((k) => tall(a[k]))) continue;
    /* står åpningen bare i et rom som er målt, flyttes den med rommet og beholder bredden */
    const i = alle.filter(([, r]) => r.etasje === a.etasje && vegger(r.plan).some((v) => paaVegg(a, v))), fast = i.length && i.every(([, r]) => r.plan.malt) ? i[0] : null;
    const dx = fast && ny[fast[0]].x - fast[1].plan.x, dy = fast && ny[fast[0]].y - fast[1].plan.y;
    endringer.push(['apninger', id, { ...clone(a), ...(fast ? { x1: cm(a.x1 + dx), x2: cm(a.x2 + dx), y1: cm(a.y1 + dy), y2: cm(a.y2 + dy) } : { x1: x(a.x1), y1: x(a.y1), x2: x(a.x2), y2: x(a.y2) }) }]);
  }
  for (const [id, u] of Object.entries(D.uteplasser || {})) {
    const n = clone(u);
    for (const k of ['hjorner', 'stolper']) if (Array.isArray(u[k])) n[k] = u[k].map(xy);
    if (Array.isArray(u.rekkverk)) n.rekkverk = u.rekkverk.map((r) => ({ ...r, fra: xy(r.fra), til: xy(r.til) }));
    for (const k of ['fra', 'til']) if (u[k]) n[k] = xy(u[k]);
    if (tall(u.bredde)) n.bredde = x(u.bredde);
    endringer.push(['uteplasser', id, n]);
  }
  const bygg = (D.meta || {}).bygg;
  if (bygg && (bygg.omriss || bygg.pipe)) {
    const n = clone(bygg);
    if (bygg.omriss) n.omriss = Object.fromEntries(Object.entries(bygg.omriss).map(([e, l]) => [e, Array.isArray(l) ? l.map(xy) : l]));
    if (bygg.pipe) for (const k of ['x', 'y', 'b', 'd']) if (tall(bygg.pipe[k])) n.pipe[k] = x(bygg.pipe[k]);
    endringer.push(['meta', 'bygg', n]);
  }
  /* bildet du tegner etter, må ha samme målestokk som tegningen */
  for (const [id, p] of Object.entries(D.plan || {})) if (tall(p.b)) endringer.push(['plan', id, { ...clone(p), ...Object.fromEntries(['x', 'y', 'b'].filter((k) => tall(p[k])).map((k) => [k, x(p[k])])) }]);

  const verst = new Map();
  for (const n of par) {
    const a = rom[n.i], b = rom[n.j]; if (!!a.plan.malt === !!b.plan.malt && (!a.plan.malt || topp(n.i) === topp(n.j))) continue;
    const naa = mellom(ny[a.id], ny[b.id], n), endret = naa - mellom(a.plan, b.plan, n) * f, type = endret > 0.03 ? 'hull' : endret < -0.03 && naa < -0.01 ? 'overlapp' : null;
    if (!type) continue;
    const k = n.i + '/' + n.j, m = cm(Math.abs(type === 'hull' ? endret : naa)); if (!verst.has(k) || verst.get(k).m < m) verst.set(k, { type, a: a.navn, b: b.navn, m });
  }
  return { endringer, advarsler: [...verst.values()].sort((a, b) => b.m - a.m), rom: rom.map((r) => ({ id: r.id, navn: r.navn, etasje: r.etasje, for: r.plan, etter: ny[r.id], beholdt: !!r.plan.malt })) };
}

/* ---------- panelet i plantegningen ---------- */
const st = { valg: '', tekst: '' };
function valg(etasje) {
  const rom = Object.entries(S.rom).filter(([, r]) => r.etasje === etasje && harPlan(r)), ut = [], om = ((S.meta.bygg || {}).omriss || {})[etasje];
  const l = Array.isArray(om) && om.length > 2 ? om : rom.flatMap(([, r]) => hjorner(r.plan));
  if (l.length && !rom.some(([, r]) => r.plan.malt)) for (const [i, n] of [[0, 'Hele etasjen, fra venstre til høyre'], [1, 'Hele etasjen, fra baksiden til forsiden']]) { const v = l.map((p) => p[i]); ut.push(['hele' + i, n, Math.max(...v) - Math.min(...v)]); }
  for (const [id, r] of rom.sort((a, b) => SV.navnSort(a[1], b[1]))) if (!r.plan.malt) vegger(r.plan).forEach((v, i) => { if (v.l >= 0.3) ut.push([id + '#' + i, `${r.navn}: ${sideNavn(v)}`, v.l]); });
  return ut;
}
SV.malestokk = (etasje, lukk) => {
  const alle = valg(etasje), boks = h('div', { class: 'ms-ut', 'aria-live': 'polite' });
  if (!alle.some((x) => x[0] === st.valg)) st.valg = alle.length ? alle[0][0] : '';
  const regn = () => {
    const v = alle.find((x) => x[0] === st.valg), n = Number(st.tekst.trim().replace(',', '.'));
    if (!v || !st.tekst.trim()) return { tekst: 'Skriv lengden, så ser du hva som endres før noe lagres.' };
    if (!(n > 0)) return { tekst: 'Skriv et tall, for eksempel 4,25.', feil: true };
    const f = n / v[2];
    if (f < 0.5 || f > 2) return { tekst: `Det er langt unna ${nb2(cm(v[2]))} m på tegningen. Sjekk at du har målt riktig vegg.`, feil: true };
    if (Math.abs(n - v[2]) < 0.005) return { tekst: 'Tegningen stemmer allerede med dette målet.' };
    return { f, ...juster(S, f) };
  };
  const vis = () => {
    const r = regn(); if (!r.f) { boks.replaceChildren(h('p', { class: r.feil ? 'flag warn' : 'small dim', text: r.tekst })); return; }
    const p = (r.f - 1) * 100, maal = (q) => `${nb2(q.b)} × ${nb2(q.d)}`;
    boks.replaceChildren(
      h('p', null, h('b', { text: `Alt blir ${nb(Math.abs(p))} % ${p > 0 ? 'større' : 'mindre'}.` }), ' Høydene endres ikke.'),
      ...r.advarsler.length ? [h('div', { class: 'flag warn' }, h('p', { text: 'Rom som er målt, beholder målene sine. Da passer ikke alt sammen:' }), h('ul', null, r.advarsler.slice(0, 8).map((a) => h('li', { text: `${a.type === 'hull' ? 'Hull' : 'Overlapp'} på ${nb2(a.m)} m mellom ${a.a} og ${a.b}` })), r.advarsler.length > 8 ? h('li', { text: `og ${r.advarsler.length - 8} til` }) : null), h('p', { text: 'Dra rommene på plass etterpå.' }))] : r.rom.some((x) => x.beholdt) ? [h('p', { class: 'small', text: 'Rom som er målt, beholder målene sine. Det gir verken hull eller overlapp.' })] : [],
      h('div', { class: 'ms-tab', role: 'table', 'aria-label': 'Gamle og nye mål' }, h('div', { role: 'row' }, ['Rom', 'Nå (m)', 'Nytt (m)'].map((x) => h('b', { role: 'columnheader', text: x }))),
        r.rom.map((x) => h('div', { role: 'row' }, h('span', { role: 'cell', text: x.navn }), h('span', { role: 'cell', text: maal(x.for) }), h('span', { role: 'cell', text: x.beholdt ? 'beholdes' : maal(x.etter) })))),
      h('div', { class: 'acts' }, btn('Lagre nye mål', () => {
        const n = regn(); if (!n.f) { vis(); return; }
        let g; for (const [c, id, d] of n.endringer) g = write(c, id, d);
        st.tekst = ''; lukk(); toast('Målestokken er justert.', g);
      }, 'primary')));
  };
  vis();
  return h('div', { class: 'sheet blk forst ms' }, h('h2', { text: 'Juster målestokken' }),
    alle.length ? [h('p', { class: 'small', text: 'Mål én lengde så nøyaktig du kan, helst den lengste. Så rettes hele tegningen i alle etasjene etter den.' }),
      h('label', { class: 'vfelt' }, h('span', { class: 'vlab', text: 'Hva har du målt?' }), h('select', { id: 'ms_valg', value: st.valg, onchange: (e) => { st.valg = e.target.value; vis(); } }, alle.map(([v, n, l]) => h('option', { value: v }, `${n} (${nb2(cm(l))} m)`)))),
      h('label', { class: 'vfelt' }, h('span', { class: 'vlab', text: 'Målt lengde (m)' }), h('input', { id: 'ms_mal', type: 'text', inputmode: 'decimal', autocomplete: 'off', value: st.tekst, oninput: (e) => { st.tekst = e.target.value; vis(); } })), boks]
      : h('p', { class: 'small', text: 'Alle rommene i denne etasjen er merket målt, eller mangler mål. Velg en annen etasje.' }),
    h('div', { class: 'acts' }, btn('Lukk', () => { st.tekst = ''; lukk(); })));
};
