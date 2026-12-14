// Felter som kan lagres (appens navn → databasekolonne)
export const PERSONFELT = {
  fornavn: 'fornavn', mellomnavn: 'mellomnavn', etternavn: 'etternavn', fodenavn: 'fodenavn',
  andreNavn: 'andre_navn', kjonn: 'kjonn', fodt: 'fodt', dod: 'dod', erDod: 'er_dod',
  fodested: 'fodested', dodssted: 'dodssted', bosted: 'bosted', yrke: 'yrke', hobbyer: 'hobbyer',
  historie: 'historie', kilder: 'kilder', bildeSti: 'bilde_sti'
};

export const RELASJONSFELT = {
  type: 'type', fra: 'fra_id', til: 'til_id', variant: 'variant', sikkerhet: 'sikkerhet',
  start: 'start_dato', slutt: 'slutt_dato', avsluttet: 'avsluttet', kilde: 'kilde', merknad: 'merknad'
};

/** Felter på en kobling som kan endres etterpå (hvem som er koblet, kan ikke endres) */
export const ENDRBARE_RELASJONSFELT = ['variant', 'sikkerhet', 'start', 'slutt', 'avsluttet', 'kilde', 'merknad'];
