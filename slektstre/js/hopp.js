// Hopp til et sted på en lang side. Bildene på veien får ofte høyden sin først når de kommer nær skjermen, så et
// enkelt hopp havner feil. Derfor rettes det opp til leseren selv gjør noe, eller det har gått noen sekunder.
const HOLD = 6000;
const BRUKER = ['pointerdown', 'touchstart', 'wheel', 'keydown'];
let slipp = () => {};
let holdes = false;

/** Sant mens siden bare flytter seg fordi stedet holdes, og ikke fordi leseren ruller (brukt i toppfelt.js) */
export const stedetHoldes = () => holdes;

/** `rett` ruller siden til rett sted. Den kalles nå, og hver gang noe på siden får ny høyde. */
export function holdStedet(side, rett) {
  slipp();
  const innhold = side.firstElementChild;
  // Første kall kommer etter at selve hoppet er meldt som rulling. Alt etter det er oppretting.
  const rettOpp = () => {
    if (!innhold.isConnected) return slipp();
    holdes = true;
    rett();
  };
  const vakt = new ResizeObserver(rettOpp);
  const tid = setTimeout(() => slipp(), HOLD);
  slipp = () => {
    holdes = false;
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
