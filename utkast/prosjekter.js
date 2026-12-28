// Alle prosjektene på forsiden, i den rekkefølgen de skal vises.
// Nytt prosjekt: kopier en blokk og fyll ut. Bare navn, kort, ar, status, privat og lenke må være med.
//
//   navn        det prosjektet heter
//   kort        én setning om hva det er
//   loser       hva det er godt for, et par setninger
//   detaljer    liste med korte punkter
//   teknologi   liste, f.eks. ['Python', 'SQL']
//   ar, status  f.eks. 2026 og 'I bruk', 'Under arbeid' eller 'Ferdig'
//   privat      true hvis man må logge inn
//   lenke       hvor det ligger
//   demo        valgfritt, adressen til en utgave alle kan prøve
//   bilder      valgfritt. fil er navnet i skjermbilder/ uten -800.webp og -1600.webp.
//               mork: true når det også finnes <fil>-mork-800.webp og <fil>-mork-1600.webp.
//               Bytt et bilde ved å legge en ny fil med samme navn. Forholdet er 8:5.
const PROSJEKTER = [
    {
        navn: 'Slektstre',
        kort: 'Et privat slektstre der hver person har sin egen side.',
        loser: 'Navn, bilder, dokumenter og historier ligger på ett sted, og familien fyller ut selv. Slektskapet regnes ut for den som er logget inn, og hver ser bare sin egen slekt.',
        detaljer: [
            'Innlogging med kode på e-post',
            'Tilgangen styres i databasen, ikke bare på siden',
            'Historier med søk, kapitler og merkedager',
            'Import som viser hver endring før den lagres',
        ],
        teknologi: ['JavaScript', 'HTML', 'CSS', 'Supabase', 'PostgreSQL'],
        ar: 2026,
        status: 'I bruk',
        privat: true,
        lenke: '../../slektstre/',
        bilder: [
            { fil: 'slektstre-tre', tekst: 'Treet, sett fra den som er logget inn', alt: 'Slektstre med tre generasjoner, der hver person har et kort koblet til de andre med linjer.' },
            { fil: 'slektstre-person', tekst: 'Personside', alt: 'Personside bygd opp som en artikkel, med innledning, innholdsliste og faktaboks.' },
            { fil: 'slektstre-historier', tekst: 'Historier', alt: 'Oversikt over historier fra slekta, med dagens historie øverst og søk under.' },
        ],
    },
    {
        navn: 'Huset',
        kort: 'En journal for huset: strøm, nett, saker, vedlikehold og tegninger.',
        loser: 'Det skal være lett å finne ut hvilken sikring som tar hva, hva som må gjøres, og hvor ting er. Plantegningen blir til en 3D-modell som kan snus og åpnes etasje for etasje.',
        detaljer: [
            '3D-modell bygget av målene på plantegningen',
            'Kursfortegnelse med beregnet last på hver sikring',
            'Solforhold for valgt dato og klokkeslett',
            'Endringer legges i kø uten nett, og flettes når to redigerer samtidig',
        ],
        teknologi: ['JavaScript', 'HTML', 'CSS', 'Three.js', 'Supabase', 'PostgreSQL'],
        ar: 2026,
        status: 'Under arbeid',
        privat: true,
        lenke: '../../hus/',
        demo: '../../hus/?demo',
        bilder: [
            { fil: 'huset-3d', mork: true, tekst: 'Huset i 3D', alt: 'Tredimensjonal modell av et hus på en tomt, med knapper for å velge etasje.' },
            { fil: 'huset-kurser', mork: true, tekst: 'Sikringsskap og kurser', alt: 'Liste over kurser i sikringsskapet, med forbrukere og last på hver sikring.' },
            { fil: 'huset-plan', mork: true, tekst: 'Plantegning', alt: 'Plantegning av en etasje med fire rom, areal og nummererte strømpunkter.' },
        ],
    },
];
