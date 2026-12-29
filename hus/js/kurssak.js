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
/* Ord uten bøyning: «hagelampe», «hagelamper» og «hagelampene» er samme ord */
const stamme = (o) => { let s = o; for (let n; s.length > 5 && (n = s.replace(/(?:ene|ane|er|en|et|a|e|n)$/, '')) !== s && n.length > 3;) s = n; return s.replace(/([^aeiouyæøå])e([lr])$/, '$1$2'); };
const stammer = (t) => (lav(t).match(/[\p{L}\p{N}]+/gu) || []).map(stamme), rekke = (hele, del) => del.length > 0 && hele.some((_, i) => del.every((o, j) => hele[i + j] === o));
const etterKurs = (t) => [...lav(t).matchAll(/(?:kurs|sikring|automat)\p{L}*\s+(?:til|for|på|med|som går til)\s+([^.!?\n]+)/gu)].map((m) => stammer(m[1]));
/* Sier saken at kursen skal stå av? «Går av og til» er noe annet. */
const AV = /(?:stå|står|ligge|være|hold(?:e|es)?|la|bli)\s+(?:\p{L}+\s+){0,2}(?:avslått|avslåtte|avskrudd|utkoblet|frakoblet|av(?!\s+(?:og til|seg|gårde|den|det|de)(?!\p{L}))(?!\p{L}))|(?:ikke|aldri)\s+(?:må\s+|skal\s+|bør\s+)?(?:slå|slås|skru|skrus|sett|settes|koble|kobles)\s+(?:\p{L}+\s+){0,3}(?:på|inn)(?!\p{L})|(?:må|skal|bør)\s+ikke\s+(?:slås|skrus|settes|kobles)\s+(?:på|inn)/u;
export const skalAv = (x) => AV.test(lav(teksten(x)));
export const elsaker = () => liste('saker').filter((x) => x.status !== 'løst' && (x.system === 'El' || S.kurser[x.kursId] || (/kurs|sikring/i.test(teksten(x)) && skalAv(x)))).sort((a, b) => skalAv(b) - skalAv(a) || SV.sakSort(a, b));

/* Nevner saken kursen uttrykkelig, med nummer eller som «kursen til hagelampene»? */
function uttalt(x, k) {
  const t = teksten(x), l = lav(t), nr = String(k.nr == null ? '' : k.nr).trim().toLowerCase(), skap = liste('skap').filter((y) => y.navn && ordet(y.navn).test(l)), etter = etterKurs(t), navngitt = (n) => { const o = stammer(n); return o.join('').length > 2 && etter.some((e) => o.every((y, i) => e[i] === y)); };
  if (nr && (/^\d+$/.test(nr) ? numrene(t).has(Number(nr)) : new RegExp('(?:kurs|sikring)\\p{L}*\\s+(?:nr\\.?\\s*)?' + nr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\p{N}])', 'u').test(l)) && (!skap.length || skap.some((y) => y.id === k.skapId))) return true;
  return navngitt(k.navn) || liste('punkter').some((p) => p.kursId === k.id && navngitt(p.navn));
}
const avvistFor = (x, k) => [].concat(x.ikkeKurs || []).includes(k.id), noenUttalt = (x) => liste('kurser').some((k) => !avvistFor(x, k) && uttalt(x, k));
/* 'sikker', 'mulig' eller ''. Er en annen kurs uttrykkelig nevnt, er et løsere treff bare mulig. */
export function gjelder(x, k) {
  if (S.kurser[x.kursId]) return x.kursId === k.id ? 'sikker' : '';
  if (avvistFor(x, k)) return ''; if (uttalt(x, k)) return 'sikker';
  const t = teksten(x), l = lav(t), ordene = stammer(t), rom = (n) => liste('rom').some((r) => lav(r.navn).trim() === lav(n).trim()), pkt = liste('punkter').filter((p) => p.kursId === k.id), navnet = lav(k.navn).trim(), nevnt = (n) => ordet(n).test(l) || rekke(ordene, stammer(n));
  const sikkert = (navnet.length > 3 && !GENERELT.test(navnet) && !rom(navnet) && nevnt(navnet)) || pkt.some((p) => { const n = lav(p.navn).trim(); return n.length > 3 && !GENERELT.test(n) && !rom(n) && (!S.rom[x.romId] || p.romId === x.romId) && nevnt(n); });
  if (sikkert) return noenUttalt(x) ? 'mulig' : 'sikker';
  return S.rom[x.romId] && (pkt.some((p) => p.romId === x.romId) || SV.hvor.romI(k.navn) === x.romId) || (navnet.length > 3 && nevnt(navnet)) ? 'mulig' : '';
}
/* Sier saken at kursen skal stå av uten å nevne hvilken, regnes også et mulig treff som sikkert. Den som vet bedre, svarer at saken ikke gjelder kursen. */
export function sakene(k) { const ut = { sikre: [], mulige: [], av: false }; for (const x of elsaker()) { const g = gjelder(x, k), av = g && skalAv(x) && (g === 'sikker' || !noenUttalt(x)); if (g) ut[g === 'sikker' || av ? 'sikre' : 'mulige'].push(x); if (av) ut.av = true; } return ut; }
export const sakMerke = (k) => { const s = sakene(k); return s.av ? ['crit', 'Skal stå av'] : s.sikre.length ? ['crit', 'Åpen sak'] : s.mulige.length ? ['warn', 'Mulig sak'] : null; };
export const avvist = (k) => elsaker().filter((x) => !S.kurser[x.kursId] && [].concat(x.ikkeKurs || []).includes(k.id));

/* Kurser der ingenting i rommene dør når de slås av. Har kursen punkter, eller er den tatt med for hånd, telles den som vanlig. */
const UTEN = [[/overspenning|transientvern|\bspd\b/i, 'Dette er overspenningsvernet. Ingenting i rommene dør når det slås av, og huset står uten vern så lenge. La det stå på.'], [/hovedbryter|hovedsikring|jordfeil(bryter|vern)/i, 'Denne tar flere kurser på en gang, så den kan ikke testes rom for rom.'], [/\breserve|\bledig|\bubrukt/i, 'Etter navnet er ingenting koblet til her, så det er ikke noe å lete etter.']];
export const kjenneruten = (k) => (UTEN.find(([re]) => re.test(k.navn || '')) || [])[1] || '';
export const utenLast = (k) => (k.iRunden || liste('punkter').some((p) => p.kursId === k.id) ? '' : kjenneruten(k));
