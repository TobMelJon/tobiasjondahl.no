// Hvilke åpne el-saker gjelder en kurs? Brukes av sikringsrunden, som aldri skal be noen slå på en kurs det er en åpen sak på.
// Tvil går i den trygge retningen: heller én sak for mye enn én for lite.
const SV = window.SV, { S, liste } = SV;
const lav = (t) => String(t || '').toLowerCase(), ordet = (t) => new RegExp('(^|[^\\p{L}\\p{N}])' + lav(t).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'u');
const GENERELT = /^(stikk(ontakt)?(er)?|taklys|lys|lampe|bryter|varme|ovn|panelovn|apparat|punkt|utelys)( \d+)?$/;

/* Numrene en tekst nevner: «kurs 4», «kursene 4, 5 og 7», «kurs nr. 04», «sikring 3–5». «16 A» er en størrelse og ikke et nummer. */
export function numrene(tekst) {
  const ut = new Set(), t = lav(tekst).replace(/\b\d+(?:[.,]\d+)?\s*(?:a|ma|v|w|kw|mm²?|m|mm2)(?![\p{L}\p{N}])/gu, ' ¤ ');
  for (const m of t.matchAll(/(?:kurs|sikring|automat)\p{L}*[\s:]*(?:nr\.?|nummer|#)?\s*(\d+(?:\s*(?:,\s*og|,|og|eller|&|\/|\+|-|–|til)\s*(?:kurs\s*)?\d+)*)/gu)) {
    for (const d of m[1].split(/,|og|eller|&|\/|\+/)) { const n = (d.match(/\d+/g) || []).map(Number); if (n.length === 2 && n[1] > n[0] && n[1] - n[0] < 40) for (let i = n[0]; i <= n[1]; i++) ut.add(i); else n.forEach((x) => ut.add(x)); }
  }
  return ut;
}
const teksten = (x) => [x.tittel, x.symptom, x.nesteSteg, ...(x.hypoteser || []).map((y) => y.tekst), ...(x.logg || []).map((y) => y.tekst)].filter(Boolean).join('. ');
export const elsaker = () => liste('saker').filter((x) => x.status !== 'løst' && (x.system === 'El' || S.kurser[x.kursId])).sort(SV.sakSort);

/* 'sikker', 'mulig' eller '' */
export function gjelder(x, k) {
  if (S.kurser[x.kursId]) return x.kursId === k.id ? 'sikker' : '';
  const t = teksten(x), l = lav(t), nr = String(k.nr == null ? '' : k.nr).trim().toLowerCase(), skap = liste('skap').filter((y) => y.navn && ordet(y.navn).test(l));
  if (nr && (/^\d+$/.test(nr) ? numrene(t).has(Number(nr)) : new RegExp('(?:kurs|sikring)\\p{L}*\\s+(?:nr\\.?\\s*)?' + nr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\p{N}])', 'u').test(l)) && (!skap.length || skap.some((y) => y.id === k.skapId))) return 'sikker';
  const rom = (n) => liste('rom').some((r) => lav(r.navn).trim() === lav(n).trim()), pkt = liste('punkter').filter((p) => p.kursId === k.id), navnet = lav(k.navn).trim();
  if (navnet.length > 3 && !GENERELT.test(navnet) && !rom(navnet) && ordet(navnet).test(l)) return 'sikker';
  if (pkt.some((p) => { const n = lav(p.navn).trim(); return n.length > 3 && !GENERELT.test(n) && !rom(n) && (!S.rom[x.romId] || p.romId === x.romId) && ordet(n).test(l); })) return 'sikker';
  return S.rom[x.romId] && (pkt.some((p) => p.romId === x.romId) || SV.hvor.romI(k.navn) === x.romId) || (navnet.length > 3 && ordet(navnet).test(l)) ? 'mulig' : '';
}
export function sakene(k) { const ut = { sikre: [], mulige: [] }; for (const x of elsaker()) { const g = gjelder(x, k); if (g) ut[g === 'sikker' ? 'sikre' : 'mulige'].push(x); } return ut; }

/* Kurser der ingenting i rommene dør når de slås av. Har kursen punkter, eller er den tatt med for hånd, telles den som vanlig. */
const UTEN = [[/overspenning|transientvern|\bspd\b/i, 'Dette er overspenningsvernet. Ingenting i rommene dør når det slås av, og huset står uten vern så lenge. La det stå på.'], [/hovedbryter|hovedsikring|jordfeil(bryter|vern)/i, 'Denne tar flere kurser på en gang, så den kan ikke testes rom for rom.'], [/\breserve|\bledig|\bubrukt/i, 'Etter navnet er ingenting koblet til her, så det er ikke noe å lete etter.']];
export const kjenneruten = (k) => (UTEN.find(([re]) => re.test(k.navn || '')) || [])[1] || '';
export const utenLast = (k) => (k.iRunden || liste('punkter').some((p) => p.kursId === k.id) ? '' : kjenneruten(k));
