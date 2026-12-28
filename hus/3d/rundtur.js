/* Rundturen «Vis meg huset»: spiller scener etter hverandre, med navn nederst. Hver scene setter hele tilstanden selv, så man
   kan bla fram og tilbake. Med redusert bevegelse går den ikke av seg selv: da blir det stillbilder man blar i. */
const el = (navn, klasse, tekst) => { const e = document.createElement(navn); if (klasse) e.className = klasse; if (tekst) e.textContent = tekst; return e; };
const knapp = (tekst, navn, gjor, klasse) => { const b = el('button', klasse, tekst); b.type = 'button'; if (navn) b.setAttribute('aria-label', navn); b.addEventListener('click', gjor); return b; };

/* scener: [{ tittel, tekst, tid (ms), slor, gjor() }]. ferdig(helt) kalles én gang, med helt = true når alt er vist. */
export function spillRundtur(rot, scener, { rolig, ferdig }) {
  const av = new AbortController(), linje = el('div', 'h3d-tur'), tittel = el('b'), tekst = el('span'), ord = el('div', 'h3d-tur-ord'), prikker = el('i', 'h3d-tur-strek'), fyll = el('i'), slor = el('div', 'h3d-slor');
  let nr = -1, tid = 0, bytte = 0, slutt = false;
  ord.setAttribute('role', 'status'); ord.append(tittel, tekst); prikker.append(fyll); prikker.setAttribute('aria-hidden', 'true'); linje.setAttribute('role', 'group'); linje.setAttribute('aria-label', 'Rundtur i huset');
  const forrige = knapp('\u2039', 'Forrige', () => vis(nr - 1)), neste = knapp('\u203a', 'Neste', () => vis(nr + 1)), stoppknapp = knapp('Stopp', 'Stopp rundturen', () => stopp(false), 'h3d-tur-stopp');
  linje.append(prikker, ord, forrige, neste, stoppknapp); rot.append(slor, linje); rot.dataset.tur = '1';
  function vis(i) {
    if (slutt || i < 0) return; if (i >= scener.length) { stopp(true); return; }
    const s = scener[i], stille = rolig(), fram = i === nr + 1; clearTimeout(tid); clearTimeout(bytte); nr = i; forrige.disabled = i === 0;
    const start = () => { if (slutt) return; slor.classList.remove('paa'); tittel.textContent = s.tittel; tekst.textContent = s.tekst || ''; s.gjor(fram && !stille); fyll.style.transitionDuration = stille ? '0s' : s.tid + 'ms'; fyll.style.transform = `scaleX(${(i + 1) / scener.length})`; if (!stille) tid = setTimeout(() => vis(i + 1), s.tid); };
    /* fra ute til inne bygges rommene om. Et kort slør skjuler byttet. */
    if (nr > 0 && !stille && (s.slor || !fram)) { slor.classList.add('paa'); bytte = setTimeout(start, 300); } else start();
  }
  function stopp(helt) {
    if (slutt) return; slutt = true; clearTimeout(tid); clearTimeout(bytte); av.abort(); linje.remove(); delete rot.dataset.tur;
    if (helt && !rolig()) { slor.classList.add('paa'); setTimeout(() => { ferdig(true); slor.classList.remove('paa'); setTimeout(() => slor.remove(), 400); }, 300); } else { slor.remove(); ferdig(helt); }
  }
  /* Tar man i huset, er turen over, og man fortsetter derfra. */
  const utenfor = e => { if (!linje.contains(e.target)) stopp(false); };
  rot.addEventListener('pointerdown', utenfor, { capture: true, signal: av.signal }); rot.addEventListener('wheel', utenfor, { capture: true, passive: true, signal: av.signal });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); stopp(false); } else if (e.key === 'ArrowRight') { e.preventDefault(); vis(nr + 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); vis(nr - 1); } }, { capture: true, signal: av.signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopp(false); }, { signal: av.signal });
  vis(0); stoppknapp.focus({ preventScroll: true });
  return { stopp: () => stopp(false), avbryt() { slutt = true; clearTimeout(tid); clearTimeout(bytte); av.abort(); } };
}
