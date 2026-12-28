// Demomodus: et oppdiktet hus som bare lagres i denne nettleseren. Samme grensesnitt som SupabaseApi,
// og samme regler: versjon på hver rad, og en endringslogg som kan angres. To faner er to «personer».
import { demoData } from './demo-data.js';
import { like } from './flett.js';

const NOKKEL = 'hus-demo-v1', MAKS_LOGG = 300;
const kopi = (o) => JSON.parse(JSON.stringify(o));
const jaEllerNull = (o) => (o == null ? null : kopi(o));

export class DemoApi {
  constructor() {
    this.erDemo = true;
    if (!this.les()) this.nullstill();
  }
  les() { try { return JSON.parse(localStorage.getItem(NOKKEL)); } catch { return null; } }
  lagre(t) {
    if (t.logg.length > MAKS_LOGG) t.logg = t.logg.slice(-MAKS_LOGG);
    try { localStorage.setItem(NOKKEL, JSON.stringify(t)); this.minne = null; }
    catch { throw Object.assign(new Error('Nettleseren har ikke plass til mer.'), { kode: 'ugyldig' }); }
  }
  nullstill() {
    const t = { nr: 1, rader: {}, logg: [] };
    for (const [samling, rader] of Object.entries(demoData())) for (const [id, data] of Object.entries(rader)) t.rader[samling + '/' + id] = { samling, id, data, versjon: 1, av: 'demo' };
    this.lagre(t);
  }

  async hentBruker() { return { id: 'demo', epost: 'demo@eksempel.no' }; }
  paaInnloggingEndret() {}
  async loggUt() {}
  async start() { return { rolle: 'eier' }; }

  async hent(siden) {
    const t = this.les() || (this.nullstill(), this.les());
    return {
      siste: t.nr,
      rader: Object.values(t.rader).filter((r) => r.versjon > siden),
      slettet: siden ? t.logg.filter((x) => x.nr > siden && x.handling === 'slettet' && !t.rader[x.samling + '/' + x.id]).map((x) => ({ samling: x.samling, id: x.id, versjon: x.nr })) : []
    };
  }

  /** Kaller cb når en annen fane har lagret noe */
  lytt(cb) { addEventListener('storage', (e) => { if (e.key === NOKKEL) cb(); }); }

  endre(t, samling, id, data, gruppe, angrer = null) {
    const k = samling + '/' + id, f = t.rader[k], nr = ++t.nr;
    t.logg.push({ nr, tid: new Date().toISOString(), gruppe, angrer, samling, id, handling: !data ? 'slettet' : f ? 'endret' : 'ny', gammel: jaEllerNull(f && f.data), ny: jaEllerNull(data) });
    if (data) t.rader[k] = { samling, id, data: kopi(data), versjon: nr, av: 'demo' }; else delete t.rader[k];
    return nr;
  }
  async skriv(ops, gruppe) {
    const t = this.les(), konflikter = [];
    for (const o of ops) {
      const r = t.rader[o.samling + '/' + o.id];
      if ((r ? r.versjon : 0) !== o.versjon) konflikter.push({ samling: o.samling, id: o.id, data: r ? r.data : null, versjon: r ? r.versjon : t.nr, av: 'demo' });
    }
    if (konflikter.length) return { ok: false, konflikter };
    const rader = ops.map((o) => {
      const r = t.rader[o.samling + '/' + o.id];
      return { samling: o.samling, id: o.id, versjon: r && like(r.data, o.data) ? r.versjon : this.endre(t, o.samling, o.id, o.data, gruppe) };
    });
    this.lagre(t);
    return { ok: true, rader };
  }

  async hentLogg(antall = 30, eldreEnn = null) {
    const t = this.les(), g = new Map();
    for (const x of t.logg) {
      const e = g.get(x.gruppe) || { gruppe: x.gruppe, bruker: 'demo', angrer: x.angrer, antall: 0, rader: [] };
      e.nr = x.nr; e.tid = x.tid; e.antall++;
      if (e.rader.length < 12) e.rader.push(x);
      g.set(x.gruppe, e);
    }
    return [...g.values()].filter((e) => !eldreEnn || e.nr < eldreEnn).sort((a, b) => b.nr - a.nr).slice(0, antall)
      .map((e) => ({ ...e, angret: t.logg.some((x) => x.angrer === e.gruppe) }));
  }
  async angre(gruppe) {
    const t = this.les(), forste = new Map(), siste = new Map();
    for (const x of t.logg) if (x.gruppe === gruppe) { const k = x.samling + '/' + x.id; if (!forste.has(k)) forste.set(k, x); siste.set(k, x); }
    if (!forste.size) throw Object.assign(new Error('Fant ikke endringen.'), { kode: 'ugyldig' });
    const stoppet = [...siste].filter(([k, x]) => t.logg.some((y) => y.samling + '/' + y.id === k && y.nr > x.nr)).map(([, x]) => ({ samling: x.samling, id: x.id, data: x.ny || x.gammel }));
    if (stoppet.length) return { ok: false, stoppet };
    const ny = crypto.randomUUID();
    for (const x of forste.values()) this.endre(t, x.samling, x.id, x.gammel, ny, gruppe);
    this.lagre(t);
    return { ok: true, gruppe: ny };
  }

  async hentTilgang() { return { medlemmer: [{ brukerId: 'demo', epost: 'demo@eksempel.no', rolle: 'eier' }], venter: [] }; }
  async settTilgang() { throw Object.assign(new Error('Tilgang kan ikke styres i eksempelet.'), { kode: 'ugyldig' }); }
  async fjernTilgang() { return this.settTilgang(); }

  // ---------- Filer (IndexedDB) ----------
  filer(modus, fn) {
    return new Promise((ok, feil) => {
      const a = indexedDB.open('hus-demo-filer', 1);
      a.onupgradeneeded = () => a.result.createObjectStore('filer');
      a.onerror = () => feil(Object.assign(new Error('Nettleseren lar ikke eksempelet lagre filer.'), { kode: 'ugyldig' }));
      a.onsuccess = () => {
        const tr = a.result.transaction('filer', modus), s = fn(tr.objectStore('filer'));
        tr.oncomplete = () => { a.result.close(); ok(s.result); };
        tr.onerror = () => { a.result.close(); feil(tr.error); };
      };
    });
  }
  async lastOpp(id, blob) { await this.filer('readwrite', (s) => s.put(blob, id)); }
  async filUrler(ider) {
    const ut = {};
    for (const id of ider) { const b = await this.filer('readonly', (s) => s.get(id)); if (b) ut[id] = URL.createObjectURL(b); }
    return ut;
  }
  async listFiler() { return this.filer('readonly', (s) => s.getAllKeys()); }
  async slettFiler(ider) { await this.filer('readwrite', (s) => { let r; for (const id of ider) r = s.delete(id); return r; }); }
}
