// Slår sammen to endringer av samme rad. Rene funksjoner uten avhengigheter.

/** Like uansett rekkefølgen på feltene (databasen sorterer dem på sin måte) */
export function like(a, b) {
  if (a === b) return true;
  if (a == null || b == null || typeof a !== 'object' || typeof b !== 'object') return (a ?? null) === (b ?? null);
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => like(x, b[i]));
  const k = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const x of k) if (!like(a[x], b[x])) return false;
  return true;
}

const medId = (l) => Array.isArray(l) && l.every((x) => x && typeof x === 'object' && x.id != null);

/** Lister med id på hvert punkt (logg, hypoteser, historikk): begges tillegg og fjerninger beholdes */
function flettListe(g, m, d) {
  const kart = (l) => new Map(l.map((x) => [x.id, x])), G = kart(g), M = kart(m), D = kart(d), ut = [];
  let konflikt = false;
  for (const x of d) {
    const min = M.get(x.id), for_ = G.get(x.id);
    if (!for_ && !min) ut.push(x);
    else if (!min) { if (!like(x, for_)) konflikt = true; }
    else { const f = flett(for_ || {}, min, x); if (f.konflikter.length) konflikt = true; ut.push(f.data); }
  }
  for (const x of m) {
    if (D.has(x.id)) continue;
    if (!G.has(x.id)) ut.push(x);
    else if (!like(x, G.get(x.id))) { konflikt = true; ut.push(x); }
  }
  return { liste: ut, konflikt };
}

/**
 * grunn: det begge bygde på. min: min utgave. deres: den som ligger lagret nå.
 * Gir { data, konflikter }, der konflikter er feltene begge har endret til noe ulikt. I data vinner min utgave der.
 */
export function flett(grunn, min, deres) {
  const data = {}, konflikter = [];
  for (const k of new Set([...Object.keys(deres), ...Object.keys(min)])) {
    const g = grunn[k], m = min[k], d = deres[k];
    let v;
    if (like(m, d)) v = d;
    else if (like(m, g)) v = d;
    else if (like(d, g)) v = m;
    else if (k === 'oppdatert') v = String(m || '') > String(d || '') ? m : d;
    else if (medId(m) && medId(d) && (g == null || medId(g))) {
      const f = flettListe(g || [], m, d);
      v = f.konflikt ? m : f.liste;
      if (f.konflikt) konflikter.push(k);
    } else { v = m; konflikter.push(k); }
    if (v !== undefined) data[k] = v;
  }
  return { data, konflikter };
}
