// En kopi av radene i huset på denne enheten, så appen kan åpnes uten nett. Bare radene, aldri bilder og filer.
// Én per bruker. Slettes ved utlogging, når en annen logger inn, og når tilgangen er borte.
const DB = 'hus-kopi', UTGAVE = 1;

function lager(modus, fn) {
  return new Promise((ok, feil) => {
    const a = indexedDB.open(DB, 1);
    a.onupgradeneeded = () => a.result.createObjectStore('kopi');
    a.onerror = () => feil(a.error);
    a.onsuccess = () => { const tr = a.result.transaction('kopi', modus), s = fn(tr.objectStore('kopi')); tr.oncomplete = () => { a.result.close(); ok(s && s.result); }; tr.onabort = tr.onerror = () => { a.result.close(); feil(tr.error); }; };
  });
}
/** { utgave, rolle, tid, siste, rader }, eller null */
export async function lesKopi(bruker) {
  const k = await lager('readonly', (s) => s.get(bruker)).catch(() => null);
  return k && k.utgave === UTGAVE && Array.isArray(k.rader) ? k : null;
}
export const skrivKopi = (bruker, k) => lager('readwrite', (s) => s.put({ utgave: UTGAVE, ...k }, bruker)).catch(() => { /* full eller sperret: appen virker, men kan ikke åpnes uten nett */ });
/** Sletter alle kopier, bortsett fra den til brukeren som er inne */
export async function slettKopier(unntatt = '') {
  for (const k of await lager('readonly', (s) => s.getAllKeys()).catch(() => [])) if (k !== unntatt) await lager('readwrite', (s) => s.delete(k)).catch(() => {});
}
