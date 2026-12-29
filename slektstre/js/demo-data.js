// Startdata for demo-modus. Når siden er koblet til Supabase, brukes ikke denne filen.
// Demoen viser også vanlige «feller»: barn med flere partnere, adopsjon, to mødre,
// en ukjent forfar, en usikker kobling og datoer som bare er omtrentlige.
const p = (id, fornavn, kjonn, ekstra = {}) => ({
  id, fornavn, mellomnavn: null, etternavn: null, fodenavn: null, andreNavn: null, kjonn,
  fodt: null, dod: null, erDod: false, fodested: null, dodssted: null, bosted: null, yrke: null,
  hobbyer: null, historie: null, kilder: null, bildeSti: null, brukerId: null, opprettetAv: 'demo-admin',
  slettet: null, slettetAv: null, ...ekstra
});

const kobling = (type, fra, til, ekstra = {}) => ({
  id: `${fra}${type === 'forelder' ? '>' : '+'}${til}`, type, fra, til,
  variant: type === 'forelder' ? 'biologisk' : 'gift', sikkerhet: 'sikker',
  start: null, slutt: null, avsluttet: null, kilde: null, merknad: null, opprettetAv: 'demo-admin', ...ekstra
});

/** Barnet `b` med foreldrene `f` og `m` (begge kan mangle) */
const barn = (b, f, m, ekstra = {}) => [f, m].filter(Boolean).map((x) => kobling('forelder', x, b, ekstra));
const par = (a, b, ekstra = {}) => kobling('partner', a, b, ekstra);

export const DEMO_PERSONER = [
  p('tobias', 'Tobias', 'm', {
    mellomnavn: 'Mellum',
    etternavn: 'Jondahl',
    brukerId: 'demo-admin',
    bosted: 'Bergen',
    fodested: 'Arna',
    yrke: 'Student i informasjonsvitenskap (UiB)',
    hobbyer: 'Koding, fotografering, turer i Bergen',
    bildeSti: '../arkiv/images/Tobias%20front%20profile.jpg',
    historie: 'Det er meg! Oppvokst i Arna, like utenfor Bergen.\n\nDette er demo-utgaven av slektstreet. Alt du endrer her lagres bare i din egen nettleser.'
  }),
  p('soster', 'Søster', 'k', { historie: 'Plassholder. Inviter søsteren din, så kan hun fylle ut sin egen karakter.' }),
  p('bror', 'Bror', 'm', { historie: 'Plassholder. Inviter broren din, så kan han fylle ut sin egen karakter.' }),
  p('halvsoster', 'Halvsøster', 'k', { fodt: '1985', historie: 'Far fikk en datter med en tidligere samboer før han møtte mor.' }),
  p('farseks', 'Fars eks', 'k', { fodt: '1964~' }),
  p('far', 'Far', 'm'),
  p('mor', 'Mor', 'k'),
  p('farbror', 'Farbror', 'm'),
  p('tante', 'Tante', 'k'),
  p('fetter', 'Fetter', 'm'),
  p('kusine', 'Kusine', 'k'),
  p('faster', 'Faster', 'k'),
  p('fasterskone', 'Fasters kone', 'k'),
  p('adoptertkusine', 'Adoptert kusine', 'k', { fodt: '2014', fodested: 'Bogotá, Colombia', historie: 'Adoptert av faster og kona hennes som baby.' }),
  p('morbror', 'Morbror', 'm'),
  p('farfar', 'Farfar', 'm', {
    fodt: '1938',
    dod: '2015-11-03',
    fodested: 'Voss',
    historie: 'Vokste opp på en liten gård på Voss.\n\n## Bussen til Bergen\n\nHver mandag i elleve år kjørte han melkebussen over fjellet til Bergen. Vinteren 1966 sto bussen fast i to døgn, og passasjerene spiste opp hele lasten med brunost.\n\n## Snekkerboden\n\nSom pensjonist bygde han fuglekasser i kjelleren. Det henger fortsatt 40 av dem rundt i nabolaget.'
  }),
  p('farmor', 'Farmor', 'k', { fodt: '1941-05-02' }),
  p('morfar', 'Morfar', 'm', { fodt: '194X', erDod: true }),
  p('mormor', 'Mormor', 'k', { fodt: '1945~' }),
  p('farfarsfar', 'Farfars far', 'm', { fodt: '1905..1910', dod: '1975~' }),
  p('farfarsmor', 'Farfars mor', 'k', { fodt: '1908?', erDod: true }),
  p('farmorsfar', 'Farmors far', 'm', { fodt: '190X', dod: '<1960' }),
  p('farmorsmor', 'Farmors mor', 'k', { fodt: '1912~', dod: '1990' }),
  p('morfarsfar', 'Morfars far', 'm', { fodt: '<1920', erDod: true }),
  p('morfarsmor', 'Morfars mor', 'k', { fodt: '1915..1920', erDod: true }),
  p('mormorsfar', 'Mormors far', 'm', { fodt: '1915', dod: '1980~' }),
  p('mormorsmor', 'Mormors mor', 'k', {
    fodt: '1918~',
    dod: '2001',
    historie: 'Hun drev landhandelen i bygda i over tretti år. Butikken hadde alt fra parafin til hatter, og en telefon som hele grenda brukte. Ringte noen fra Amerika, sendte hun et av barna av gårde på sykkel for å hente den det gjaldt.\n\nI krigsårene førte hun regnskapet i to bøker: én til kontrollen og én som stemte. Den andre boka lå i melbingen til 1945. Da butikken stengte i 1974, ga hun de siste drops-glassene til skolen, og disken står i dag på bygdemuseet.'
  }),
  p('mormorssoster', 'Mormors søster', 'k', { fodt: '1948~', dod: '2010' }),
  // Foreldrene til farfars far er ukjente, men vi vet at han hadde en bror
  p('ukjentforelder', null, null, { erDod: true, historie: 'Vi vet ikke hvem dette er, men farfars far og broren hans hadde samme foreldre.' }),
  p('oldefarsbror', 'Oldefars bror', 'm', { fodt: '1903?', erDod: true, kilder: 'Folketellingen 1910 (Digitalarkivet)' })
];

export const DEMO_RELASJONER = [
  ...barn('tobias', 'far', 'mor'),
  ...barn('soster', 'far', 'mor'),
  ...barn('bror', 'far', 'mor'),
  ...barn('halvsoster', 'far', 'farseks'),
  par('far', 'farseks', { variant: 'samboer', start: '1983', slutt: '1987', avsluttet: 'brudd' }),
  par('far', 'mor', { start: '1992' }),
  ...barn('far', 'farfar', 'farmor'),
  ...barn('farbror', 'farfar', 'farmor'),
  ...barn('faster', 'farfar', 'farmor'),
  par('farbror', 'tante'),
  ...barn('fetter', 'farbror', 'tante'),
  ...barn('kusine', 'farbror', 'tante'),
  par('faster', 'fasterskone', { start: '2012' }),
  ...barn('adoptertkusine', 'faster', 'fasterskone', { variant: 'adoptiv' }),
  ...barn('mor', 'morfar', 'mormor'),
  ...barn('morbror', 'morfar', 'mormor'),
  par('farfar', 'farmor', { start: '1962' }),
  par('morfar', 'mormor'),
  ...barn('farfar', 'farfarsfar', 'farfarsmor'),
  ...barn('farmor', 'farmorsfar', 'farmorsmor'),
  ...barn('morfar', 'morfarsfar', null, { sikkerhet: 'usikker', kilde: 'Muntlig fra mormor' }),
  ...barn('morfar', null, 'morfarsmor'),
  ...barn('mormor', 'mormorsfar', 'mormorsmor'),
  ...barn('mormorssoster', 'mormorsfar', 'mormorsmor'),
  ...barn('farfarsfar', 'ukjentforelder'),
  ...barn('oldefarsbror', 'ukjentforelder')
];

// Tegninger i ../demo/, brukt i fortellingene i demo-fortellinger.js
const tegning = (id, personId, ogsa, tekst) => ({
  id, personId, ogsa, tekst, type: 'bilde', sti: `demo/${id}.svg`, dato: null, kilde: 'Tegning til eksempelet', lenke: null, privat: false, opprettet: '2026-12-29T00:00:00.000Z'
});

export const DEMO_TEGNINGER = [
  tegning('bussen', 'farfar', ['farmor'], 'Melkebussen på fjellet'),
  tegning('disken', 'mormorsmor', ['mormor', 'mormorssoster'], 'Disken i landhandelen'),
  tegning('baaten', 'oldefarsbror', ['farfarsfar'], 'Båten til Amerika'),
  tegning('fela', 'mormorsfar', ['morfar', 'mormor'], 'Fela på loftet'),
  { ...tegning('klipp', 'farfar', [], 'Kasse nummer førti er ledig'), type: 'avis', dato: '2004-05-03', kilde: 'Eksempelavisen, side 6' }
];
