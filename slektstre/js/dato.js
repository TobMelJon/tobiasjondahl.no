// Datoer som kan være mer eller mindre kjent: 14. mars 1987, mars 1987, 1987, ca. 1850,
// 1880-årene, 1800-tallet, før 1900, etter 1850, mellom 1850 og 1860.
//
// Lagres som en kort kode (inspirert av standarden EDTF):
//   1987-03-14   1987-03   1987   188X (tiår)   18XX (århundre)
//   1850~ (ca.)  1850? (usikkert)  <1900 (før)  >1850 (etter)  1850..1860 (mellom)

const DEL = '(?:\\d{4}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\\d|3[01]))?)?|\\d{3}X|\\d{2}XX)';
/** Samme mønster brukes som sjekk i databasen (supabase/oppsett.sql) */
export const DATOKODE = `^(?:[<>]${DEL}|${DEL}\\.\\.${DEL}|${DEL}[~?]?)$`;
const KODE_RE = new RegExp(DATOKODE);

export const MANEDER = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
const SLINGRING = 5; // år på hver side for «ca.» og «usikkert»

export const erDatokode = (k) => typeof k === 'string' && KODE_RE.test(k);

const dagerI = (aar, mnd) => new Date(Date.UTC(aar, mnd, 0)).getUTCDate();
const iAar = () => new Date().getFullYear();

/** Leser én del av en kode: { min, max, presisjon, aar, mnd, dag } (min/max i år med desimaler) */
function lesDel(s) {
  let m = s.match(/^(\d{2})XX$/);
  if (m) return { presisjon: 'aarhundre', aar: Number(m[1]) * 100, min: Number(m[1]) * 100, max: Number(m[1]) * 100 + 99.999 };
  m = s.match(/^(\d{3})X$/);
  if (m) return { presisjon: 'tiaar', aar: Number(m[1]) * 10, min: Number(m[1]) * 10, max: Number(m[1]) * 10 + 9.999 };
  m = s.match(/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/);
  if (!m) return null;
  const aar = Number(m[1]);
  if (!m[2]) return { presisjon: 'aar', aar, min: aar, max: aar + 0.999 };
  const mnd = Number(m[2]);
  if (!m[3]) return { presisjon: 'mnd', aar, mnd, min: aar + (mnd - 1) / 12, max: aar + mnd / 12 - 0.001 };
  const dag = Number(m[3]);
  const t = aar + (mnd - 1) / 12 + (dag - 1) / 372;
  return { presisjon: 'dag', aar, mnd, dag, min: t, max: t };
}

/** Bryter en kode ned: { type: 'en'|'for'|'etter'|'mellom', a, b, ca, usikker } */
export function lesKode(kode) {
  if (!erDatokode(kode)) return null;
  if (kode[0] === '<') return { type: 'for', a: lesDel(kode.slice(1)) };
  if (kode[0] === '>') return { type: 'etter', a: lesDel(kode.slice(1)) };
  if (kode.includes('..')) {
    const [a, b] = kode.split('..');
    return { type: 'mellom', a: lesDel(a), b: lesDel(b) };
  }
  const slutt = kode[kode.length - 1];
  const ca = slutt === '~';
  const usikker = slutt === '?';
  return { type: 'en', a: lesDel(ca || usikker ? kode.slice(0, -1) : kode), ca, usikker };
}

/** Tidligste og seneste mulige tidspunkt, i år med desimaler. Åpne ender er ±Infinity. */
export function spenn(kode) {
  const d = lesKode(kode);
  if (!d) return null;
  if (d.type === 'for') return { min: -Infinity, max: d.a.max };
  if (d.type === 'etter') return { min: d.a.min, max: Infinity };
  if (d.type === 'mellom') return { min: d.a.min, max: d.b.max };
  const slingr = d.ca || d.usikker ? SLINGRING : 0;
  return { min: d.a.min - slingr, max: d.a.max + slingr };
}

/** Et tall å sortere etter (eldst først). Ukjent gir null. */
export function sorteringsverdi(kode) {
  const d = lesKode(kode);
  if (!d) return null;
  if (d.type === 'for') return d.a.min - 1;
  if (d.type === 'etter') return d.a.max + 1;
  if (d.type === 'mellom') return (d.a.min + d.b.max) / 2;
  return d.a.presisjon === 'tiaar' || d.a.presisjon === 'aarhundre' ? (d.a.min + d.a.max) / 2 : d.a.min;
}

/** Omtrentlig årstall, for sortering og enkle regnestykker */
export function omtrentligAar(kode) {
  const v = sorteringsverdi(kode);
  return v === null ? null : Math.floor(v);
}

/** Er datoen kjent helt ned til dagen? */
export const erEksakt = (kode) => {
  const d = lesKode(kode);
  return !!d && d.type === 'en' && !d.ca && !d.usikker && d.a.presisjon === 'dag';
};

function visDel(del, kort) {
  switch (del.presisjon) {
    case 'aarhundre': return `${del.aar}-tallet`;
    case 'tiaar': return `${del.aar}-årene`;
    case 'aar': return String(del.aar);
    case 'mnd': return kort ? String(del.aar) : `${MANEDER[del.mnd - 1]} ${del.aar}`;
    default: return kort ? String(del.aar) : `${del.dag}. ${MANEDER[del.mnd - 1]} ${del.aar}`;
  }
}

/**
 * Datoen som tekst. Lang: «14. mars 1987», «ca. 1850», «mellom 1850 og 1860».
 * Kort (på kortene i treet): «1987», «ca. 1850», «1850–1860».
 */
export function visDato(kode, { kort = false } = {}) {
  const d = lesKode(kode);
  if (!d) return kode ? String(kode) : '';
  if (d.type === 'for') return `før ${visDel(d.a, kort)}`;
  if (d.type === 'etter') return `etter ${visDel(d.a, kort)}`;
  if (d.type === 'mellom') return kort ? `${visDel(d.a, true)}–${visDel(d.b, true)}` : `mellom ${visDel(d.a, false)} og ${visDel(d.b, false)}`;
  const tekst = visDel(d.a, kort);
  if (d.ca) return `ca. ${tekst}`;
  if (d.usikker) return kort ? `${tekst}?` : `${tekst} (usikkert)`;
  return tekst;
}

// ---------------- Tolking av det brukeren skriver ----------------

const EKSEMPLER = 'Skriv for eksempel 1950, 14.03.1950, mars 1950, ca. 1850, 1880-årene, før 1900 eller mellom 1850 og 1860.';

function manedNr(ord) {
  const o = ord.replace(/\.$/, '');
  if (o.length < 3) return null;
  const i = MANEDER.findIndex((m) => m.startsWith(o.slice(0, 3)) && m.startsWith(o));
  return i >= 0 ? i + 1 : null;
}

const to = (n) => String(n).padStart(2, '0');

function lagDag(aar, mnd, dag) {
  if (mnd < 1 || mnd > 12) return { feil: `Måned ${mnd} finnes ikke.` };
  if (dag < 1 || dag > dagerI(aar, mnd)) return { feil: `${MANEDER[mnd - 1][0].toUpperCase() + MANEDER[mnd - 1].slice(1)} ${aar} har ikke ${dag} dager.` };
  return { kode: `${aar}-${to(mnd)}-${to(dag)}` };
}

/** Én dato uten ca./før/etter: gir { kode } eller { feil } eller null hvis teksten ikke ligner en dato */
function tolkDel(s) {
  let m;
  if ((m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/))) return lagDag(+m[3], +m[2], +m[1]);
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) return lagDag(+m[1], +m[2], +m[3]);
  if ((m = s.match(/^(\d{1,2})\.?\s*([a-zæøå]+\.?)\s*(\d{4})$/))) {
    const mnd = manedNr(m[2]);
    return mnd ? lagDag(+m[3], mnd, +m[1]) : null;
  }
  if ((m = s.match(/^([a-zæøå]+\.?)\s*(\d{4})$/))) {
    const mnd = manedNr(m[1]);
    return mnd ? { kode: `${m[2]}-${to(mnd)}` } : null;
  }
  if ((m = s.match(/^(\d{1,2})[./](\d{4})$/))) {
    const mnd = +m[1];
    return mnd >= 1 && mnd <= 12 ? { kode: `${m[2]}-${to(mnd)}` } : { feil: `Måned ${mnd} finnes ikke.` };
  }
  if ((m = s.match(/^(\d{2})00\s*-?\s*tallet$/))) return { kode: `${m[1]}XX` };
  if ((m = s.match(/^(\d{3})0\s*-?\s*(?:årene|åra|tallet|årane)$/))) return { kode: `${m[1]}X` };
  if ((m = s.match(/^(\d{3})x$/))) return { kode: `${m[1]}X` };
  if ((m = s.match(/^(\d{2})xx$/))) return { kode: `${m[1]}XX` };
  if ((m = s.match(/^(\d{4})$/))) return { kode: m[1] };
  return null;
}

/**
 * Tolker det brukeren har skrevet. Gir { kode: null } for tomt/ukjent, { kode } når det
 * gikk bra, og { feil } med en forklaring ellers.
 */
export function tolkDato(tekst) {
  let t = String(tekst || '').trim().toLowerCase().replace(/[–—]/g, '-').replace(/\s+/g, ' ');
  if (!t || ['ukjent', '?', '-', 'vet ikke'].includes(t)) return { kode: null };
  if (erDatokode(t.toUpperCase())) return sjekkFremtid({ kode: t.toUpperCase() });

  let ca = false;
  let usikker = false;
  let retning = null;
  t = t.replace(/^(ca\.?|cirka|omkring|rundt|~)\s*/, () => { ca = true; return ''; });
  t = t.replace(/^(kanskje|trolig|antatt|antakelig|muligens|sannsynligvis)\s+/, () => { usikker = true; return ''; });
  t = t.replace(/\s*(\?|\(usikkert\)|usikkert)$/, () => { usikker = true; return ''; });
  t = t.replace(/^(før|<|innen)\s*/, () => { retning = '<'; return ''; });
  t = t.replace(/^(etter|>)\s*/, () => { retning = '>'; return ''; });
  t = t.replace(/~$/, () => { ca = true; return ''; }).trim();

  // Mellom to datoer
  const mellom = t.match(/^mellom (.+) og (.+)$/) || t.match(/^(.+?) ?(?:-|til|\.\.) ?(.+)$/);
  if (mellom && !retning && !ca && !usikker) {
    let [, a, b] = mellom;
    if (/^\d{4}$/.test(a) && /^\d{2}$/.test(b)) {
      // 1850-60 er et spenn, men 1987-03 er mars 1987
      if (Number(b) < Number(a.slice(2))) {
        const r = tolkDel(`${a}-${b}`.replace(/^(\d{4})-(\d{2})$/, (_, y, mm) => `${mm}.${y}`));
        return r ? sjekkFremtid(r) : feil(tekst);
      }
      b = a.slice(0, 2) + b;
    }
    const da = tolkDel(a.trim());
    const db = tolkDel(b.trim());
    if (da && db && !da.feil && !db.feil) {
      if (sorteringsverdi(da.kode) > sorteringsverdi(db.kode)) return { feil: 'Den første datoen må komme før den andre.' };
      return sjekkFremtid({ kode: `${da.kode}..${db.kode}` });
    }
    if (da && da.feil) return da;
    if (db && db.feil) return db;
  }

  const del = tolkDel(t);
  if (!del) return feil(tekst);
  if (del.feil) return del;
  let kode = del.kode;
  if (retning) kode = retning + kode;
  else if (ca) kode += '~';
  else if (usikker) kode += '?';
  return sjekkFremtid({ kode });
}

function feil(tekst) {
  return { feil: `Forstår ikke «${String(tekst).trim()}». ${EKSEMPLER}` };
}

function sjekkFremtid(svar) {
  if (!svar.kode || !erDatokode(svar.kode)) return svar.kode ? feil(svar.kode) : svar;
  const s = spenn(svar.kode);
  if (s.min > iAar() + 1 || (s.min === -Infinity && s.max > iAar() + 1)) return { feil: 'Datoen er langt fram i tid.' };
  return svar;
}

/** Datoen med riktig småord foran: «i 1880-årene», «på 1800-tallet», ellers som visDato */
export function visDatoISetning(kode) {
  const d = lesKode(kode);
  if (d && d.type === 'en' && !d.ca && !d.usikker) {
    if (d.a.presisjon === 'tiaar') return `i ${visDato(kode)}`;
    if (d.a.presisjon === 'aarhundre') return `på ${visDato(kode)}`;
  }
  return visDato(kode);
}

// ---------------- Liv og alder ----------------

/** Antar at personer født for mer enn 110 år siden er døde, selv uten dødsdato */
export function antattDod(fodtKode) {
  const s = spenn(fodtKode);
  return !!s && s.max < iAar() - 110;
}

/** Alder som tekst («78 år», «77–78 år», «ca. 80 år»), eller null når det blir for usikkert */
export function alderTekst(fodtKode, dodKode, lever) {
  const f = spenn(fodtKode);
  if (!f || !Number.isFinite(f.min) || !Number.isFinite(f.max)) return null;
  let slutt;
  if (dodKode) slutt = spenn(dodKode);
  else if (lever) {
    const n = new Date();
    const t = n.getFullYear() + n.getMonth() / 12 + (n.getDate() - 1) / 372;
    slutt = { min: t, max: t };
  }
  if (!slutt || !Number.isFinite(slutt.min) || !Number.isFinite(slutt.max)) return null;
  if (erEksakt(fodtKode) && (!dodKode || erEksakt(dodKode))) {
    return `${Math.max(0, Math.floor(slutt.min - f.min + 1e-6))} år`;
  }
  const min = Math.max(0, Math.floor(slutt.min - f.max));
  const maks = Math.max(0, Math.floor(slutt.max - f.min));
  if (maks === min) return `${min} år`;
  if (maks - min === 1) return `${min}–${maks} år`;
  if (maks - min <= 12) return `ca. ${Math.round((min + maks) / 2)} år`;
  return null;
}
