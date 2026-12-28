// Bildet øverst på Hjem, tatt av 3D-modellen av huset slik det er lagt inn. Tas i det stille når Hjem har stått litt,
// og ligger bare på denne enheten. Det er gjennomsiktig rundt huset, så himmelen bak alltid er den som er nå.
// Mangler modellen, eller er for lite tegnet, brukes tegningen i hjem.js som før.
const SV = window.SV;
const { S, ui, liste } = SV;
const NAVN = 'hus-bilde', B = 1080, H = 460;
let lagret = null, gang = 0, feilet = '';
try { lagret = JSON.parse(localStorage.getItem(NAVN)) || null; } catch { lagret = null; }
const nokkel = () => { const t = JSON.stringify([liste('rom').map((r) => [r.id, r.etasje, r.plan]), (S.meta || {}).bygg, S.apninger, S.uteplasser]); let n = 5381; for (let i = 0; i < t.length; i++) n = (n * 33 ^ t.charCodeAt(i)) >>> 0; return ui.mode + ':' + n.toString(36); };
const nok = () => { const l = liste('rom').filter((r) => SV.geo.harPlan(r) && !['Ute', 'Ikke plassert'].includes(r.etasje)), o = ((S.meta || {}).bygg || {}).omriss; return l.length >= 3 || !!(o && Object.keys(o).length); };
/** Bildet som passer nå, eller null. Er huset endret siden sist, vises det gamle til det nye er klart. */
SV.husbilde = (kveld) => {
  if (!nok()) return null; const n = nokkel(), v = kveld ? 'kveld' : 'dag', d = lagret && lagret.modus === ui.mode ? lagret : null;
  if (!(d && d.nokkel === n && d[v]) && feilet !== n + v) { clearTimeout(gang); gang = setTimeout(() => ta(n, v), 2500); }
  return d ? d[v] || d.dag || d.kveld || null : null;
};
SV.glemHusbilde = () => { lagret = null; clearTimeout(gang); try { localStorage.removeItem(NAVN); } catch { /* privat vindu */ } };
const rute = () => new Promise((ok) => requestAnimationFrame(ok));
async function ta(n, v) {
  if (ui.view !== 'oversikt' || document.hidden || !SV.klar() || (navigator.connection || {}).saveData) return;
  const boks = document.createElement('div'); boks.setAttribute('aria-hidden', 'true'); boks.inert = true; boks.style.cssText = `position:fixed;left:-3000px;top:0;width:${B / 2}px;height:${H / 2}px;pointer-events:none;overflow:hidden`; let hus = null;
  try {
    const m = await import('../3d/hus3d.js'); if (ui.view !== 'oversikt') return;
    document.body.append(boks); hus = m.lagHus3d(boks, { data: { meta: S.meta, rom: S.rom, apninger: S.apninger, uteplasser: S.uteplasser, punkter: {}, kurser: {}, nett: {}, nettmal: {}, saker: {} }, utseende: v === 'kveld' ? 'kveld' : 'naturtro' });
    const flate = boks.querySelector('canvas'); if (!flate) throw new Error('ingen flate');
    for (let i = 0; i < 40; i++) await rute();
    /* be om et nytt bilde, og les det i samme rute som det tegnes, før nettleseren tømmer flaten */
    hus.settLag({ tak: true }); await rute();
    const c = document.createElement('canvas'); c.width = B; c.height = H; const g = c.getContext('2d'); g.drawImage(flate, 0, 0, B, H);
    const p = g.getImageData(0, 0, B, H).data; let fylt = 0; for (let i = 3; i < p.length; i += 4 * 97) if (p[i] > 40) fylt++; if (fylt < p.length / (4 * 97) * 0.04) throw new Error('tomt bilde');
    const url = c.toDataURL('image/webp', 0.86), d = lagret && lagret.nokkel === n && lagret.modus === ui.mode ? lagret : { modus: ui.mode, nokkel: n };
    lagret = { ...d, [v]: url }; try { localStorage.setItem(NAVN, JSON.stringify(lagret)); } catch { /* fullt lager: bildet gjelder til appen lukkes */ }
    SV.scheduleRender();
  } catch { feilet = n + v; } finally { if (hus) hus.stopp(); boks.remove(); }
}
