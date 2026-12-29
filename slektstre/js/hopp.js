// Hopp til et sted på en lang side. Bildene på veien får ofte høyden sin først når de kommer nær skjermen, så et
// enkelt hopp havner feil. Derfor rettes det opp til leseren selv gjør noe, eller det har gått noen sekunder.
const HOLD = 6000;
const BRUKER = ['pointerdown', 'touchstart', 'wheel', 'keydown'];
let slipp = () => {};

/** `rett` ruller siden til rett sted. Den kalles nå, og hver gang noe på siden får ny høyde. */
export function holdStedet(side, rett) {
  slipp();
  const innhold = side.firstElementChild;
  const rettOpp = () => (innhold.isConnected ? rett() : slipp());
  const vakt = new ResizeObserver(rettOpp);
  const tid = setTimeout(() => slipp(), HOLD);
  slipp = () => {
    vakt.disconnect();
    clearTimeout(tid);
    for (const t of BRUKER) window.removeEventListener(t, slipp, true);
    slipp = () => {};
  };
  for (const t of BRUKER) window.addEventListener(t, slipp, { capture: true, passive: true });
  rett();
  vakt.observe(innhold);
}

/** Overskriften `el` rett under det som ligger øverst. På vei nedover på telefon går toppen bort (toppfelt.js), og da trengs ikke plassen. */
export function hoppTilDel(side, el) {
  const fra = side.scrollTop;
  const stripe = side.querySelector('.wiki-stripe');
  const topp = stripe ? stripe.offsetHeight + (parseFloat(getComputedStyle(stripe).top) || 0) : 0;
  holdStedet(side, () => {
    const y = side.scrollTop + el.getBoundingClientRect().top - side.getBoundingClientRect().top;
    const gaarBort = document.body.classList.contains('topp-over') && y - 20 - fra > topp;
    const til = Math.max(0, y - (gaarBort ? 20 : topp + 14));
    if (Math.abs(side.scrollTop - til) > 1) side.scrollTo({ top: til, behavior: 'instant' });
  });
  el.tabIndex = -1;
  el.focus({ preventScroll: true });
}
