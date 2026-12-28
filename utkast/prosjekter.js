// Alle prosjektene på forsiden. Nytt prosjekt: kopier en blokk, lim den inn nederst og fyll ut.
//
//   navn    det prosjektet heter
//   om      én setning
//   ar      året det ble startet (nyeste vises først)
//   status  'i bruk', 'under arbeid' eller 'ferdig'
//   privat  true hvis man må logge inn
//   lenke   hvor det ligger
//   bilde   valgfritt, f.eks. 'bilder/navn.webp'
const PROSJEKTER = [
    {
        navn: 'Slektstre',
        om: 'Slekta samlet på ett sted, i et tre du kan klikke deg rundt i.',
        ar: 2026,
        status: 'i bruk',
        privat: true,
        lenke: '../../slektstre/',
    },
    {
        navn: 'Huset',
        om: 'Alt om huset på ett sted, fra tegninger til vedlikehold.',
        ar: 2026,
        status: 'under arbeid',
        privat: true,
        lenke: '../../hus/',
    },
];
