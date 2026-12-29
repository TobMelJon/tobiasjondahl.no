// Bilder og dokumenter. Filene ligger privat; adressene er midlertidige og hentes samlet når de trengs.
const SV = window.SV;
const MAKS = 32 * 1024 * 1024, GJELDER = 50 * 60 * 1000;
const DB = 'hus-filko';
let api = null, bruker = '', sender = null, venter = new Set(), planlagt = false;
const adresser = new Map();   // id → { url | null, til }

export function brukFiler(a, brukerId = '') {
  api = a; bruker = brukerId; if (a) sendFiler(); venter = new Set();
  for (const x of adresser.values()) if (x.url && x.url.startsWith('blob:')) URL.revokeObjectURL(x.url);
  adresser.clear(); ikkeSendt.clear(); lovet = 0; if (a) lesKo();
}

/** Adressen til en fil. undefined mens den hentes, null når filen ikke finnes her. */
SV.filUrl = (id) => {
  if (!id) return '';
  const a = adresser.get(id);
  if (a && a.til > Date.now()) return a.url;
  venter.add(id);
  if (!planlagt) { planlagt = true; setTimeout(hent, 0); }
  return a ? a.url : undefined;
};
async function hent() {
  planlagt = false;
  const a = api, ider = [];
  /* det som ikke er sendt ennå, vises fra telefonen */
  for (const id of venter) { const f = a && await lager('readonly', (s) => s.get(noklet(id))).catch(() => null); if (f) adresser.set(id, { url: URL.createObjectURL(f.blob), til: Date.now() + GJELDER }); else ider.push(id); }
  venter = new Set();
  if (!a || !ider.length) { SV.scheduleRender(); return; }
  try {
    const u = await a.filUrler(ider);
    if (a !== api) return;
    for (const id of ider) adresser.set(id, { url: u[id] || null, til: Date.now() + (u[id] ? GJELDER : 60000) });
  } catch { for (const id of ider) adresser.set(id, { url: undefined, til: Date.now() + 15000 }); }
  SV.scheduleRender();
}

/** Bilder fra telefonen er store. De gjøres mindre, og da forsvinner også stedet bildet er tatt. */
async function klargjor(fil, type) {
  if (!/^image\/(jpeg|png|webp)$/.test(type)) return { blob: fil, type };
  try {
    const bilde = await createImageBitmap(fil, { imageOrientation: 'from-image' }), k = Math.min(1, 2600 / Math.max(bilde.width, bilde.height));
    if (type !== 'image/jpeg' && k === 1 && fil.size < 1500000) return { blob: fil, type };
    const c = document.createElement('canvas'); c.width = Math.round(bilde.width * k); c.height = Math.round(bilde.height * k);
    const x = c.getContext('2d'), ut = type === 'image/png' ? 'image/png' : 'image/jpeg';
    x.drawImage(bilde, 0, 0, c.width, c.height); bilde.close();
    const blob = await new Promise((ok) => c.toBlob(ok, ut, 0.86));
    return blob ? { blob, type: ut } : { blob: fil, type };
  } catch { return { blob: fil, type }; }
}

/* ---------- bilder tatt uten nett ---------- */
/* De ligger i nettleseren (IndexedDB), per bruker, til de er sendt. */
const noklet = (id) => bruker + '/' + id;
function lager(modus, fn) {
  return new Promise((ok, feil) => {
    const a = indexedDB.open(DB, 1);
    a.onupgradeneeded = () => a.result.createObjectStore('filer');
    a.onerror = () => feil(a.error);
    a.onsuccess = () => { const tr = a.result.transaction('filer', modus), s = fn(tr.objectStore('filer')); tr.oncomplete = () => { a.result.close(); ok(s.result); }; tr.onabort = tr.onerror = () => { a.result.close(); feil(tr.error); }; };
  });
}
const iKo = async (b) => (await lager('readonly', (s) => s.getAllKeys()).catch(() => [])).filter((k) => String(k).startsWith(b + '/'));
export const venterFiler = async () => (await iKo(bruker)).length;
export async function glemFiler(b) { for (const k of await iKo(b)) await lager('readwrite', (s) => s.delete(k)).catch(() => {}); }
/* Hva som ikke er sendt ennå, så bildet kan merkes til det er trygt oppe: id → 'sender' | 'nett' | 'feil' */
const ikkeSendt = new Map(), svarer = new Map(); let lovet = 0;
const sett = (id, s) => { if (s) ikkeSendt.set(id, s); else ikkeSendt.delete(id); if (s !== 'sender' && svarer.has(id)) { svarer.get(id)(); svarer.delete(id); } SV.scheduleRender(); };
SV.usendt = () => [...ikkeSendt.values()];
SV.filMerke = (id) => { const s = ikkeSendt.get(id); return s ? SV.h('span', { class: 'fil-merke' + (s === 'sender' ? '' : ' venter'), text: s === 'sender' ? 'Sender …' : s === 'nett' ? 'Venter på nett' : 'Ikke sendt ennå' }) : null; };
async function lesKo() { const b = bruker, l = await iKo(b); if (b !== bruker) return; for (const k of l) { const id = k.slice(b.length + 1); if (!ikkeSendt.has(id)) ikkeSendt.set(id, 'sender'); } if (l.length) SV.scheduleRender(); }
/* Et forsøk som bare henger, skal ikke stoppe de andre */
const innen = (p, ms) => { let t; return Promise.race([p, new Promise((_, feil) => { t = setTimeout(() => feil(Object.assign(new Error('Det tok for lang tid.'), { kode: 'nett' })), ms); })]).finally(() => clearTimeout(t)); };
/** Sender det som ligger i køen. Prøver igjen av seg selv så lenge noe ligger der. */
export function sendFiler() {
  if (sender || !api) return;
  const a = api, b = bruker, provd = new Set(); let igjen = 0;
  sender = (async () => {
    for (;;) {
      const k = (await iKo(b)).find((x) => !provd.has(x)); if (!k) return; provd.add(k);
      const id = k.slice(b.length + 1), f = await lager('readonly', (s) => s.get(k)); if (a !== api) return; if (!f) continue;
      const for_ = ikkeSendt.get(id); sett(id, 'sender');
      try { await innen(a.lastOpp(id, f.blob, f.type), 120000 + f.blob.size / 20); }
      catch (e) {
        if (a !== api) return;
        if (!/already exists/i.test(e.message)) { /* «does not exist» er en feil, og da må bildet bli liggende */ igjen = igjen || 20000; const nett = e.kode === 'nett'; sett(id, nett ? 'nett' : 'feil'); if (nett) { for (const x of ikkeSendt.keys()) sett(x, 'nett'); return; } if (e.kode === 'innlogging') return; if (for_ !== 'feil') SV.toast('Et bilde er ikke sendt ennå, men ligger trygt på telefonen: ' + e.message); igjen = 60000; continue; }
      }
      await lager('readwrite', (s) => s.delete(k)); if (a !== api) return; sett(id, '');
      if (!ikkeSendt.size && lovet) { SV.toast(lovet === 1 ? 'Bildet er sendt og trygt lagret.' : 'Alle bildene er sendt og trygt lagret.'); lovet = 0; }
    }
  })().catch(() => { igjen = igjen || 20000; }).then(() => { sender = null; if (a !== api) { if (api) sendFiler(); } else if (igjen) setTimeout(sendFiler, igjen); });
}

/** Laster opp én fil. Gir { id, contentType, sizeBytes }, eller null med beskjed til brukeren.
    ko: legg den på telefonen først og send etterpå, så den ikke blir borte om nettet eller appen forsvinner. tatt(svar) kalles med en gang den ligger trygt, så raden kan skrives. */
SV.lastOpp = async (fil, { ko = false, tatt = () => {} } = {}) => {
  const ext = ((/\.([a-z0-9]+)$/i.exec(fil.name || '') || [])[1] || '').toLowerCase();
  if (/heic|heif/i.test(ext + ' ' + fil.type)) { SV.toast('HEIC-bilder går ikke. Ta et skjermbilde av det, eller lagre det som JPEG først.'); return null; }
  const kjent = SV.FILTYPER[ext] || (Object.values(SV.FILTYPER).includes(fil.type) ? fil.type : null);
  if (!kjent) { SV.toast('Filtypen støttes ikke.'); return null; }
  const { blob, type } = await klargjor(fil, kjent);
  if (blob.size > MAKS) { SV.toast('Filen er for stor. Grensen er 32 MB.'); return null; }
  const id = crypto.randomUUID() + '.' + (type === 'image/jpeg' ? 'jpg' : Object.keys(SV.FILTYPER).find((k) => SV.FILTYPER[k] === type));
  const svar = { id, contentType: type, sizeBytes: blob.size };
  if (ko) {
    let lagt = false; try { await lager('readwrite', (s) => s.put({ blob, type }, noklet(id))); lagt = true; } catch { /* nettleseren vil ikke huske det, så da sendes det rett opp */ }
    if (lagt) { sett(id, 'sender'); tatt(svar); const ferdig = new Promise((ok) => { svarer.set(id, ok); setTimeout(ok, 1500); }); sendFiler(); await ferdig; svarer.delete(id); const s = ikkeSendt.get(id); if (s) lovet++; return s ? { ...svar, venter: s } : svar; }
  }
  try { await api.lastOpp(id, blob, type); } catch (e) {
    SV.toast(e.kode === 'nett' ? 'Fikk ikke lastet opp filen. Sjekk nettet og prøv igjen.' : e.message); return null; }
  tatt(svar); return svar;
};
/* Bare for prøvene, i eksempelhuset */
SV.apiProve = () => (SV.ui.demo ? api : null);
