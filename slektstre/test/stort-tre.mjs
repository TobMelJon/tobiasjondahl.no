// Et stort, oppdiktet slektstre til tester og fartsmålinger. Alle navn, steder og tekster er funnet på.
// Samme `fro` gir alltid samme tre. Formatet er det samme som demoen lagrer i nettleseren.

const GUTT = 'Arne Bjarte Dagfinn Eilert Frode Gaute Halvor Ivar Jostein Kåre Lars Magne Njål Oddvar Peder Roar Sivert Trygve Vegard Åsmund'.split(' ');
const JENTE = 'Astrid Berit Dagny Eldbjørg Frøydis Gudrun Hjørdis Ingeborg Jorunn Kari Liv Magnhild Nelly Oline Ragna Signe Torbjørg Unni Vigdis Åse'.split(' ');
const ETTERNAVN = 'Bakkeli Dalbotn Eikemyr Fjellhaug Granlien Hestvang Kvernmoen Lyngbakk Myrland Nordtveiten Rognlien Steinvoll Tømmerlid Ulvenes'.split(' ');
const STED = 'Storvika Lillebygd Eksempelnes Granfjord Myrdalen Tuftebø'.split(' ');
const SETNING = [
  'Gården lå høyt i lia, og om vinteren gikk de på ski til skolen.',
  'De hadde to kyr, noen sauer og et lite naust ved vannet.',
  'Om sommeren var barna med på setra, og om kvelden ble det sunget.',
  'Etter noen år fikk familien egen båt og begynte å selge fisk i byen.',
  'Naboene husket en rolig mann som alltid hadde tid til en prat.',
  'Et brev fra den tiden forteller om lange kvelder og kort sommer.',
  'Skolen hadde ett rom, én ovn og en lærer som kom gående over fjellet.'
];

export function stortTre({ antall = 2000, vedlegg = 1200, fro = 7 } = {}) {
  let s = fro;
  const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const heltall = (a, b) => a + Math.floor(r() * (b - a + 1));
  const velg = (liste) => liste[Math.floor(r() * liste.length)];
  const personer = [];
  const relasjoner = [];

  const person = (kjonn, aar, etternavn) => {
    const id = `p${personer.length}`;
    const dod = aar < 1945 ? aar + heltall(30, 92) : null;
    personer.push({
      id, fornavn: velg(kjonn === 'm' ? GUTT : JENTE), mellomnavn: r() < 0.3 ? velg(ETTERNAVN) : null, etternavn,
      fodenavn: kjonn === 'k' && r() < 0.4 ? velg(ETTERNAVN) : null, andreNavn: null, kjonn,
      fodt: r() < 0.6 ? `${aar}-${String(heltall(1, 12)).padStart(2, '0')}-${String(heltall(1, 28)).padStart(2, '0')}` : r() < 0.7 ? String(aar) : `${aar}~`,
      dod: dod && dod < 2025 ? String(dod) : null, erDod: !!dod && dod < 2025, fodested: r() < 0.7 ? velg(STED) : null, dodssted: null,
      bosted: r() < 0.3 ? velg(STED) : null, yrke: null, hobbyer: null, historie: null, kilder: null, bildeSti: null,
      brukerId: null, opprettetAv: 'demo-admin', slettet: null, slettetAv: null, aar
    });
    return id;
  };
  const kobling = (type, fra, til, ekstra = {}) => relasjoner.push({
    id: `k${relasjoner.length}`, type, fra, til, variant: type === 'forelder' ? 'biologisk' : 'gift', sikkerhet: r() < 0.04 ? 'usikker' : 'sikker',
    start: null, slutt: null, avsluttet: null, kilde: null, merknad: null, opprettetAv: 'demo-admin', ...ekstra
  });
  const av = (id) => personer[Number(id.slice(1))];
  const full = () => personer.length >= antall;

  // Etterkommerne til et søsken: partner og barn, noen ledd ned
  const gren = (id, ledd) => {
    if (full() || r() < 0.25) return;
    const p = av(id);
    const q = person(p.kjonn === 'm' ? 'k' : 'm', p.aar + heltall(-4, 4), velg(ETTERNAVN));
    kobling('partner', id, q, { start: String(p.aar + 25) });
    if (p.aar > 1995) return;
    for (let i = heltall(1, 4); i > 0 && !full(); i--) {
      const b = person(r() < 0.5 ? 'm' : 'k', p.aar + heltall(22, 38), p.kjonn === 'm' ? p.etternavn : av(q).etternavn);
      kobling('forelder', id, b);
      kobling('forelder', q, b);
      if (ledd > 1) gren(b, ledd - 1);
    }
  };

  // Fra meg og oppover: foreldre, søsknene deres og grenene til dem
  const meg = person('m', 1990, ETTERNAVN[0]);
  av(meg).brukerId = 'demo-admin';
  for (let i = 0, ko = [meg]; i < ko.length && !full(); i++) {
    const p = av(ko[i]);
    if (i > 14 && r() < 0.2) continue;
    const far = person('m', p.aar - heltall(24, 40), p.etternavn);
    const mor = person('k', p.aar - heltall(21, 36), velg(ETTERNAVN));
    kobling('partner', far, mor, { start: String(p.aar - 1) });
    kobling('forelder', far, p.id);
    kobling('forelder', mor, p.id);
    ko.push(far, mor);
    for (let n = heltall(1, 5); n > 0 && !full(); n--) {
      const b = person(r() < 0.5 ? 'm' : 'k', p.aar + heltall(-9, 9), p.etternavn);
      kobling('forelder', far, b);
      kobling('forelder', mor, b);
      gren(b, 3);
    }
  }

  // Vedlegg: åtte på den lange siden, resten spredt
  const lang = 'p1';
  const farge = ['#7b9eb0', '#b98a5e', '#8aa07b', '#a58aa8'];
  const tegning = (i) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="${i % 2 ? 2200 : 1100}"><rect width="100%" height="100%" fill="${farge[i % 4]}"/><text x="60" y="140" font-size="40">Oppdiktet avisutklipp nr. ${i}</text></svg>`)}`;
  const bilder = Array.from({ length: vedlegg }, (_, i) => ({
    id: `v${i}`, personId: i < 8 ? lang : velg(personer).id, sti: tegning(i), type: i % 3 ? 'bilde' : 'avis', tekst: `Bilde ${i} fra ${velg(STED)}`,
    dato: String(heltall(1880, 1990)), kilde: 'Eksempelavisen', lenke: null, ogsa: [], opprettet: '2026-01-01T00:00:00Z', privat: false
  }));

  // Historier hos omtrent hver femte, og én lang side med 30 noter og 8 bilder
  const avsnitt = (n) => Array.from({ length: n }, () => velg(SETNING)).join(' ');
  for (const p of personer) if (p.id !== lang && r() < 0.2) {
    p.historie = [avsnitt(heltall(2, 6)), ...Array.from({ length: heltall(1, 6) }, (_, i) => `## ${velg(STED)} ${1850 + i * 9}\n\n${avsnitt(heltall(3, 10))}^[Eksempelboka, side ${i + 1}]`)].join('\n\n');
  }
  let note = 0;
  av(lang).historie = [avsnitt(4), ...Array.from({ length: 10 }, (_, i) => [`## Kapittel ${i + 1}: ${velg(STED)}`,
    i < 8 ? `{{bilde: v${i} | ${i % 3 ? '' : 'bred | '}Utklipp ${i + 1}}}` : '',
    ...Array.from({ length: 3 }, () => `${avsnitt(5)}^[Eksempelboka, bind ${++note}, side ${note * 3}. [Se kilden](https://example.com/${note})] ${avsnitt(3)}`)
  ].filter(Boolean).join('\n\n'))].join('\n\n');
  av(lang).kilder = '- Eksempelboka\n- Eksempelavisen';

  for (const p of personer) delete p.aar;
  return { personer, relasjoner, bilder, meg, lang };
}
