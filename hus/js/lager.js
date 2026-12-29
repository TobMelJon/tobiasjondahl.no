// Laget mellom appen og datakilden (demo eller Supabase).
//
// Holder det som er lagret, og en kø med det som ikke er sendt ennå. Endringer vises med en gang og sendes
// i rekkefølge. Alt som gjøres i ett trykk, blir én gruppe som lagres samlet og kan angres samlet.
// Uten nett blir køen liggende i nettleseren til det går igjen.
//
// Har noen andre endret samme rad i mellomtiden, flettes endringene felt for felt. Har begge endret samme felt,
// blir du spurt. Ingenting overskrives stille.
import { flett, like } from './flett.js';

/** Gir feilen «nett» når svaret lar vente på seg */
export const frist = (p, ms) => new Promise((ok, feil) => { const t = setTimeout(() => feil(Object.assign(new Error('Får ikke kontakt med serveren.'), { kode: 'nett' })), ms); p.then(ok, feil).finally(() => clearTimeout(t)); });

const FRIST = 8000, KOPI_ETTER = 800, KOPI_HVERT = 60000;
const VENT = [2000, 5000, 15000, 30000];
const nokkel = (samling, id) => samling + '/' + id;
const kopi = (o) => JSON.parse(JSON.stringify(o));

export class Lager {
  /**
   * api: { hent, skriv }. vedRad(samling, id, data | null) når en rad skal vises annerledes.
   * vedStatus(status). sporOm({ type, samling, id, min, deres, felt, av }) → 'min' eller 'deres'.
   * vedFeil(feil) når noe ikke kan lagres. ko: { les, skriv } for å huske køen.
   * kopi: { fra, skriv } der fra er kopien av huset fra sist, som brukes når nettet er borte.
   */
  constructor({ api, vedRad, vedStatus = () => {}, sporOm, vedFeil = () => {}, vedFlett = () => {}, vedKontakt = () => {}, ko = null, kopi = null }) {
    Object.assign(this, { api, vedRad, vedStatus, sporOm, vedFeil, vedFlett, vedKontakt, lagretKo: ko, kopi });
    this.sistHentet = 0;       // når dataene sist kom fra databasen
    this.lagret = new Map();   // sti → { data | null, versjon, av }
    this.vist = new Map();
    this.siste = 0;
    this.ko = [];              // [{ gruppe, ops: [{ samling, id, grunn, data }] }]
    this.apen = null;
    this.sender = null;
    this.forsok = 0;
    this.stoppet = false;
  }

  status() {
    if (this.apen || this.sender || this.ko.length) return this.forsok ? 'venter' : 'lagrer';
    return this.uteAvKontakt ? 'frakoblet' : 'lagret';
  }

  /** Henter alt, og legger på det som lå usendt fra sist */
  async start() {
    const k = this.kopi && this.kopi.fra;
    try { this.taImot(await (k ? frist(this.api.hent(0), k.utenNett ? 0 : FRIST) : this.api.hent(0))); this.hentet(); }
    catch (e) {
      if (e.kode !== 'nett' || !k) throw e;
      this.taImot({ rader: k.rader, slettet: [], siste: k.siste }); this.sistHentet = k.tid; this.uteAvKontakt = true;
    }
    const gammel = this.lagretKo ? await this.lagretKo.les() : [];
    if (gammel.length) { this.ko.push(...gammel); for (const g of gammel) for (const o of g.ops) this.tegn(o.samling, o.id); this.send(); }
  }

  /** Tar vare på en kopi litt etter at noe kom fra databasen, eller ble lagret der */
  hentet() {
    this.sistHentet = Date.now();
    if (!this.kopi || this.stoppet || this.kopiKlokke || (!this.kopiGammel && Date.now() - (this.kopiTid || 0) < KOPI_HVERT)) return;
    this.kopiKlokke = setTimeout(() => {
      this.kopiKlokke = 0; if (this.stoppet) return;
      this.kopiGammel = false; this.kopiTid = Date.now();
      this.kopi.skriv({ tid: this.sistHentet, siste: this.siste, rader: [...this.lagret].map(([k, r]) => { const i = k.indexOf('/'); return { samling: k.slice(0, i), id: k.slice(i + 1), ...r }; }) });
    }, KOPI_ETTER);
  }

  taImot(svar) {
    for (const r of svar.rader) this.settLagret(r);
    for (const r of svar.slettet) this.settLagret({ ...r, data: null });
    this.siste = Math.max(this.siste, svar.siste);
  }

  settLagret(r) {
    const k = nokkel(r.samling, r.id), f = this.lagret.get(k);
    if (f && f.versjon >= r.versjon) return;
    this.lagret.set(k, { data: r.data || null, versjon: r.versjon, av: r.av || null }); this.kopiGammel = true;
    this.tegn(r.samling, r.id);
  }

  /** Henter det andre har endret siden sist */
  async oppdater() {
    if (this.henter || this.stoppet) return;
    this.henter = true;
    try {
      const svar = await this.api.hent(this.siste);
      // Uten tilgang svarer databasen som om huset var tomt
      if (svar.siste < this.siste) throw Object.assign(new Error('Du har ikke lenger tilgang til huset.'), { kode: 'utestengt' });
      this.taImot(svar);
      this.hentet();
      if (this.uteAvKontakt) { this.uteAvKontakt = false; this.vedStatus(); this.vedKontakt(); }
      if (this.ko.length && this.forsok) this.prov();
    } catch (e) {
      if (e.kode === 'nett') { this.uteAvKontakt = true; this.vedStatus(); } else this.vedFeil(e);
    } finally { this.henter = false; }
  }

  /** Slik raden skal se ut nå: det lagrede, med mine usendte endringer lagt oppå */
  utregn(samling, id) {
    const l = this.lagret.get(nokkel(samling, id));
    let naa = l ? l.data : null;
    for (const g of this.ko) for (const o of g.ops) {
      if (o.samling !== samling || o.id !== id) continue;
      if (!o.data || !naa || !o.grunn) naa = o.data; else naa = like(naa, o.grunn) ? o.data : flett(o.grunn, o.data, naa).data;
    }
    return naa;
  }
  tegn(samling, id) {
    const k = nokkel(samling, id), ny = this.utregn(samling, id), f = this.vist.get(k) || null;
    if (like(f, ny)) return;
    if (ny) this.vist.set(k, ny); else this.vist.delete(k);
    this.vedRad(samling, id, ny && kopi(ny));
  }

  /** data = null sletter. grunn er raden slik du så den da du begynte å endre. Gir gruppen endringen havnet i. */
  skriv(samling, id, data, grunn) {
    if (!this.apen) {
      this.apen = { gruppe: crypto.randomUUID(), ops: [] };
      this.ko.push(this.apen);
      queueMicrotask(() => { this.apen = null; this.husk(); this.send(); });
    }
    const g = this.apen, f = g.ops.find((o) => o.samling === samling && o.id === id);
    if (f) f.data = data && kopi(data);
    else g.ops.push({ samling, id, grunn: grunn ? kopi(grunn) : null, data: data && kopi(data) });
    this.tegn(samling, id);
    this.vedStatus();
    return g.gruppe;
  }

  husk() { if (this.lagretKo) this.lagretKo.skriv(this.ko); }

  /** Venter til alt er sendt. Gir false hvis det ikke går nå (ingen nett). */
  async ferdig() {
    await null;
    while (this.sender) await this.sender;
    return !this.ko.length;
  }

  prov() { clearTimeout(this.klokke); this.send(); }
  send() {
    if (this.sender || this.stoppet) return;
    this.sender = this.tomKo().finally(() => { this.sender = null; this.husk(); this.vedStatus(); if (this.ko.length && !this.forsok && !this.stoppet) this.send(); });
    this.vedStatus();
  }
  async tomKo() {
    while (this.ko.length && this.ko[0] !== this.apen && !this.stoppet) {
      const g = this.ko[0];
      try {
        const ops = await this.klargjor(g);
        if (ops.length) {
          const svar = await this.api.skriv(ops.map(({ samling, id, data, versjon }) => ({ samling, id, data, versjon })), g.gruppe);
          this.forsok = 0; this.uteAvKontakt = false;
          if (!svar.ok) { for (const k of svar.konflikter) this.settLagret(k); continue; }
          this.ko.shift();
          const ny = new Map(svar.rader.map((r) => [nokkel(r.samling, r.id), r.versjon]));
          for (const o of ops) this.settLagret({ samling: o.samling, id: o.id, data: o.data, versjon: ny.get(nokkel(o.samling, o.id)) });
          this.hentet();
        } else this.ko.shift();
        for (const o of g.ops) this.tegn(o.samling, o.id);
        this.husk();
      } catch (e) {
        if (e.kode === 'nett') {
          this.uteAvKontakt = true; this.svarte = !!e.svarte;
          this.klokke = setTimeout(() => this.send(), VENT[Math.min(this.forsok, VENT.length - 1)]);
          this.forsok++;
          return;
        }
        if (e.kode === 'innlogging') { this.stoppet = true; this.vedFeil(e); return; }
        // Dette går aldri igjennom (for eksempel ingen skrivetilgang): vis det som faktisk er lagret
        this.ko.shift();
        for (const o of g.ops) this.tegn(o.samling, o.id);
        this.husk();
        this.vedFeil(e);
      }
    }
  }

  /** Bygger det som skal sendes på det som ligger lagret nå. Spør når begge har endret det samme. */
  async klargjor(g) {
    for (let o; (o = g.ops.find((x) => !this.byggerPaaNyeste(x)));) {
      const naa = this.lagret.get(nokkel(o.samling, o.id)), deres = naa ? naa.data : null;
      let valg = 'min', felt = [], data = o.data;
      if (like(deres, o.data)) valg = 'min';
      else if (!deres) valg = await this.sporOm({ type: 'slettet', samling: o.samling, id: o.id, min: o.data, deres, grunn: o.grunn, felt, av: naa.av });
      else if (!o.data) valg = await this.sporOm({ type: 'sletter', samling: o.samling, id: o.id, min: null, deres, grunn: o.grunn, felt, av: naa.av });
      else {
        const f = flett(o.grunn || {}, o.data, deres);
        data = f.data; felt = f.konflikter;
        if (felt.length) {
          valg = await this.sporOm({ type: 'felt', samling: o.samling, id: o.id, min: o.data, deres, grunn: o.grunn, felt, av: naa.av });
          if (valg === 'deres') { data = kopi(f.data); for (const k of felt) if (deres[k] === undefined) delete data[k]; else data[k] = deres[k]; valg = 'min'; }
        } else this.vedFlett({ samling: o.samling, id: o.id, av: naa.av });
      }
      o.grunn = deres && kopi(deres);
      o.data = valg === 'deres' ? o.grunn && kopi(o.grunn) : data;
      this.tegn(o.samling, o.id);
      this.husk();
    }
    const ops = [];
    for (const o of g.ops) {
      const naa = this.lagret.get(nokkel(o.samling, o.id));
      if (like(naa ? naa.data : null, o.data)) continue;
      ops.push({ ...o, versjon: naa && naa.data ? naa.versjon : 0 });
    }
    return ops;
  }
  byggerPaaNyeste(o) { const n = this.lagret.get(nokkel(o.samling, o.id)); return like(n ? n.data : null, o.grunn); }

  stopp() { this.stoppet = true; clearTimeout(this.klokke); clearTimeout(this.kopiKlokke); }
}

/**
 * Husker køen i nettleseren, én per bruker og fane. Når en fane åpnes, tar den over køen etter faner som er lukket.
 * Låsen (Web Locks) viser hvilke faner som lever.
 */
export function koLager(bruker, lagring = localStorage) {
  const forstavelse = `hus-ko/${bruker}/`, min = forstavelse + crypto.randomUUID();
  const laas = globalThis.navigator && navigator.locks;
  if (laas) laas.request(min, () => new Promise(() => {}));
  return {
    async les() {
      const ut = [];
      for (const k of Object.keys(lagring).filter((x) => x.startsWith(forstavelse) && x !== min)) {
        const ledig = laas ? await laas.request(k, { ifAvailable: true }, (l) => !!l) : true;
        if (!ledig) continue;
        try { ut.push(...JSON.parse(lagring.getItem(k))); } catch { /* ødelagt kø */ }
        lagring.removeItem(k);
      }
      if (ut.length) this.skriv(ut);
      return ut;
    },
    skriv(ko) {
      try { if (ko.length) lagring.setItem(min, JSON.stringify(ko)); else lagring.removeItem(min); } catch { /* full eller sperret: køen lever så lenge siden er åpen */ }
    },
    tom() { for (const k of Object.keys(lagring).filter((x) => x.startsWith(forstavelse))) lagring.removeItem(k); }
  };
}

/** Hvor mange endringer som ligger usendt på denne enheten */
export function iKoTotalt(lagring = localStorage) {
  let n = 0;
  for (const k of Object.keys(lagring)) if (k.startsWith('hus-ko/')) try { n += JSON.parse(lagring.getItem(k)).length; } catch { /* ødelagt kø */ }
  return n;
}
