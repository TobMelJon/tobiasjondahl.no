/* «Et døgn»: en tidslinje gjennom en vanlig hverdag. Sola følger dagens dato og stedet, og lysene følger en oppdiktet plan.
   Planen er et eksempel på hva et smarthus kan gjøre. Den bruker bare rom som finnes, og styrer aldri ekte lys. */
const el = (navn, klasse, tekst) => { const e = document.createElement(navn); if (klasse) e.className = klasse; if (tekst) e.textContent = tekst; return e; };
export const klokkeslett = t => `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

/* rom: [{ id, navn }], opp og ned: minutter etter midnatt da sola står opp og går ned (null når den ikke gjør det).
   Svaret er [{ t, tittel, lys: { romId: 0–1 } }] etter tid. Lysene gjelder til de settes på nytt. */
export function dagsplan(rom, opp, ned, oppe = false) {
  const finn = m => rom.filter(r => m.test(r.navn || '')).map(r => r.id), bad = finn(/^bad/i).slice(0, 1), sov = finn(/soverom/i), stue = finn(/^stue|opphold|allrom/i).slice(0, 1), kjokken = finn(/kjøkken/i).slice(0, 1), gang = finn(/^(gang|entr|trapp)/i), kontor = finn(/kontor/i).slice(0, 1);
  const lyst = t => (opp == null || ned == null ? oppe : t > opp + 20 && t < ned - 20), ut = [], alt = n => Object.fromEntries(rom.map(r => [r.id, n]));
  /* krever: rommene hendelsen handler om. Finnes ingen av dem, er hendelsen ikke med. */
  const hend = (t, tittel, lys, krever = [1]) => { if (krever.length) ut.push({ t, tittel, lys: Object.assign({}, ...lys.map(([l, n]) => (Array.isArray(l) ? Object.fromEntries(l.map(id => [id, n])) : l))) }); };
  hend(0, 'Alle sover. Alt lys er av.', [[alt(0)]]);
  hend(180, 'Noen går på badet. Gangen og badet lyser svakt.', [[gang, 0.18], [bad, 0.22]], bad);
  hend(190, 'Lyset slukker av seg selv.', [[gang, 0], [bad, 0]], bad);
  hend(390, 'Vekking. Lyset på soverommet stiger sakte.', [[sov.slice(0, 1), 0.3]], sov);
  hend(405, 'Varmen er slått på før dere står opp.', [[sov.slice(0, 1), 0.6], [bad, 0.8], [gang, 0.5]]);
  hend(420, lyst(420) ? 'Frokost. Dagslyset holder.' : 'Frokost. Kjøkkenet er tent.', [[kjokken, lyst(420) ? 0 : 1], [sov, 0]], kjokken);
  hend(470, 'Alle går. Alt lys slås av, og varmen senkes.', [[alt(0)]]);
  if (opp != null && opp > 60 && ned != null) hend(opp, 'Sola står opp.', []);
  hend(720, 'Ingen hjemme. Åpnes en dør, får dere beskjed.', []);
  hend(945, lyst(945) ? 'Første hjem. Dagslyset holder.' : 'Første hjem. Lyset i gangen tennes.', [[gang, lyst(945) ? 0 : 0.8], [kjokken, lyst(945) ? 0 : 0.7]]);
  if (ned != null && ned >= 1300) hend(ned, 'Sola går ned.', []); else if (ned != null) hend(Math.max(ned, 950), ned >= 950 ? 'Sola går ned. Stua tennes.' : 'Det er mørkt ute. Stua tennes.', [[stue, 0.8], [gang, 0.5]], stue);
  if (!lyst(1020)) hend(1020, 'Middag. Fullt lys på kjøkkenet.', [[kjokken, 1], [gang, 0.5]], kjokken);
  if (!lyst(1080)) hend(1090, 'Lekser. Kontoret er tent.', [[kontor, 0.9], [kjokken, 0.5]], kontor);
  if (!lyst(1260)) hend(1260, 'Kveldslys. Lyset dempes og blir varmere.', [[stue, 0.4], [kjokken, 0.2], [kontor, 0], [gang, 0.25], [sov.slice(0, 2), 0.3]], stue);
  hend(1365, 'Snart natt. Bare soverommet lyser.', [[alt(0)], [sov.slice(0, 1), 0.35]], sov);
  hend(1400, 'God natt. Alt slås av, og ytterdøra sjekkes.', [[alt(0)]]);
  return ut.sort((a, b) => a.t - b.t);
}
/* Hvordan det er på et tidspunkt: lysene og det siste som skjedde */
export function vedTid(plan, t) { const lys = {}; let sist = plan[0]; for (const p of plan) if (p.t <= t) { Object.assign(lys, p.lys); sist = p; } return { lys, sist }; }

/* Linjen med avspilling og tid. vis(t, { lys, sist }) kalles hver gang tiden endrer seg. */
export function spillDogn(rot, plan, { rolig, vis, start = 360 }) {
  const av = new AbortController(), boks = el('div', 'h3d-dogn'), knapp = el('button', 'h3d-dogn-spill'), ord = el('div', 'h3d-dogn-ord'), kl = el('b'), merke = el('i', '', 'Eksempel'), tekst = el('span'), skala = el('div', 'h3d-dogn-skala'), glider = el('input'), NESTE = 24 * 60 - 1;
  let t = start, gaar = false, raf = 0, sist = 0, vist = 0, hold = 0;
  boks.setAttribute('role', 'group'); boks.setAttribute('aria-label', 'Et døgn i huset'); knapp.type = 'button'; tekst.setAttribute('role', 'status');
  Object.assign(glider, { type: 'range', min: 0, max: NESTE, step: 5 }); glider.setAttribute('aria-label', 'Tid på døgnet');
  for (const p of plan) if (p.t) { const m = el('i'); m.style.left = p.t / NESTE * 100 + '%'; skala.append(m); }
  skala.append(glider); ord.append(kl, merke, tekst); boks.append(knapp, ord, skala); rot.append(boks); rot.dataset.dogn = '1';
  function sett(ny, tegn = true) {
    const for_ = t; t = Math.max(0, Math.min(NESTE, ny)); const naa = vedTid(plan, t); kl.textContent = klokkeslett(t); if (tekst.textContent !== naa.sist.tittel) tekst.textContent = naa.sist.tittel;
    if (gaar && naa.sist !== vedTid(plan, for_).sist) hold = 1500; /* tid til å lese */
    glider.value = t; glider.setAttribute('aria-valuetext', `${klokkeslett(t)}. ${naa.sist.tittel}`); if (tegn) vis(t, naa);
  }
  function merk() { knapp.textContent = gaar ? '❚❚' : '▶'; knapp.setAttribute('aria-label', gaar ? 'Pause' : 'Spill av døgnet'); }
  function gang(naa) {
    raf = 0; if (!gaar) return; const dt = Math.min(100, naa - (sist || naa)); sist = naa; hold -= dt;
    /* 25 minutter i sekundet, og saktere rett etter at noe har skjedd. Tegnes høyst 14 ganger i sekundet. */
    ny += dt * (hold > 0 ? 0.004 : 0.03); if (naa - vist > 70) { vist = naa; sett(ny); }
    if (ny >= NESTE) { sett(NESTE); spill(false); return; } raf = requestAnimationFrame(gang);
  }
  let ny = start;
  function spill(paa) { if (paa === gaar) return; gaar = paa; if (paa) { if (t >= NESTE) t = 0; ny = t; sist = 0; hold = 0; raf = requestAnimationFrame(gang); } else cancelAnimationFrame(raf); merk(); }
  knapp.addEventListener('click', () => spill(!gaar)); glider.addEventListener('input', () => { spill(false); sett(+glider.value); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) spill(false); }, { signal: av.signal });
  merk(); sett(start); if (!rolig()) spill(true);
  return { stopp() { gaar = false; cancelAnimationFrame(raf); av.abort(); boks.remove(); delete rot.dataset.dogn; }, tegn: () => sett(t) };
}
