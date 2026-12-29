// Henter alle radene i et oppslag. Databasen gir høyst 1000 om gangen.
const SIDE = 1000;
const SAMTIDIG = 4;

/**
 * `lag(valg)` lager oppslaget på nytt hver gang, med `valg` til select(). Det må være sortert så rekkefølgen
 * er stabil (id til slutt, siden mange rader kan ha samme `opprettet`). Gir { data, error } som et vanlig svar.
 *
 * Den første siden sier hvor mange rader det er. Da kan resten hentes samtidig, noen om gangen. En av de
 * sidene som feiler, prøves én gang til. Mangler tallet, eller blir en side kortere enn ventet, hentes
 * resten én side om gangen fra der det stoppet.
 */
export async function hentAlle(lag) {
  const forste = await lag({ count: 'exact' }).range(0, SIDE - 1);
  if (forste.error) return forste;
  const alle = [...forste.data];
  const totalt = forste.count ?? null;
  const ferdig = (sist) => !sist.length || (totalt !== null ? alle.length >= totalt : sist.length < SIDE);
  if (ferdig(forste.data)) return { data: alle, error: null };

  if (totalt !== null && alle.length === SIDE) {
    const starter = [];
    for (let fra = SIDE; fra < totalt; fra += SIDE) starter.push(fra);
    const sider = [];
    let neste = 0;
    let feil = null;
    const hent = (fra) => lag().range(fra, fra + SIDE - 1);
    await Promise.all(Array.from({ length: Math.min(SAMTIDIG, starter.length) }, async () => {
      while (neste < starter.length && !feil) {
        const i = neste++;
        let svar = await hent(starter[i]);
        if (svar.error) svar = await hent(starter[i]);
        if (svar.error) feil = feil || svar;
        else sider[i] = svar.data;
      }
    }));
    if (feil) return feil;
    for (const [i, side] of sider.entries()) {
      for (const rad of side) alle.push(rad);
      if (side.length < Math.min(SIDE, totalt - starter[i])) break;
    }
    if (alle.length >= totalt) return { data: alle, error: null };
  }

  for (;;) {
    const svar = await lag().range(alle.length, alle.length + SIDE - 1);
    if (svar.error) return svar;
    for (const rad of svar.data) alle.push(rad);
    if (ferdig(svar.data)) return { data: alle, error: null };
  }
}
