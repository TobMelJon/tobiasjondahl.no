// Startdata for demo-modus. Når siden er koblet til Supabase, brukes ikke denne filen.
const p = (id, navn, kjonn, far = null, mor = null, ekstra = {}) => ({
  id, navn, kjonn, far, mor, partner: null,
  fodt: null, dod: null, fodested: null, bosted: null, yrke: null, hobbyer: null,
  historie: null, bildeSti: null, brukerId: null, opprettetAv: 'demo-admin', ...ekstra
});

export const DEMO_PERSONER = [
  p('tobias', 'Tobias Mellum Jondahl', 'm', 'far', 'mor', {
    brukerId: 'demo-admin',
    bosted: 'Bergen',
    fodested: 'Arna',
    yrke: 'Student i informasjonsvitenskap (UiB)',
    hobbyer: 'Koding, fotografering, turer i Bergen',
    bildeSti: '../images/Tobias%20front%20profile.jpg',
    historie: 'Det er meg! Oppvokst i Arna, like utenfor Bergen.\n\nDette er demo-utgaven av slektstreet. Alt du endrer her lagres bare i din egen nettleser.'
  }),
  p('soster', 'Søster', 'k', 'far', 'mor', { historie: 'Plassholder. Inviter søsteren din, så kan hun fylle ut sin egen karakter.' }),
  p('bror', 'Bror', 'm', 'far', 'mor', { historie: 'Plassholder. Inviter broren din, så kan han fylle ut sin egen karakter.' }),
  p('farbror', 'Farbror', 'm', 'farfar', 'farmor', { partner: 'tante' }),
  p('far', 'Far', 'm', 'farfar', 'farmor', { partner: 'mor' }),
  p('faster', 'Faster', 'k', 'farfar', 'farmor'),
  p('tante', 'Tante', 'k'),
  p('fetter', 'Fetter', 'm', 'farbror', 'tante'),
  p('kusine', 'Kusine', 'k', 'farbror', 'tante'),
  p('mor', 'Mor', 'k', 'morfar', 'mormor'),
  p('morbror', 'Morbror', 'm', 'morfar', 'mormor'),
  p('farfar', 'Farfar', 'm', 'farfarsfar', 'farfarsmor', { partner: 'farmor' }),
  p('farmor', 'Farmor', 'k', 'farmorsfar', 'farmorsmor'),
  p('morfar', 'Morfar', 'm', 'morfarsfar', 'morfarsmor', { partner: 'mormor' }),
  p('mormor', 'Mormor', 'k', 'mormorsfar', 'mormorsmor'),
  p('farfarsfar', 'Farfars far', 'm'),
  p('farfarsmor', 'Farfars mor', 'k'),
  p('farmorsfar', 'Farmors far', 'm'),
  p('farmorsmor', 'Farmors mor', 'k'),
  p('morfarsfar', 'Morfars far', 'm'),
  p('morfarsmor', 'Morfars mor', 'k'),
  p('mormorsfar', 'Mormors far', 'm'),
  p('mormorsmor', 'Mormors mor', 'k'),
  p('mormorssoster', 'Mormors søster', 'k', 'mormorsfar', 'mormorsmor')
];
