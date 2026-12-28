// Alt innhold og alle lenker på forsiden står her.
//
// Nytt prosjekt: kopier en blokk og bytt navn, setning og lenke. Det kommer i menyen og nedover siden, i denne rekkefølgen.
// tekst er teksten på lenken og kan utelates. form er navnet på en form i former.js; uten den får prosjektet en standardform.
const PROSJEKTER = [
    {
        navn: 'Slektstre',
        setning: 'Hvem vi er, hvor vi kom fra, og historiene som følger med.',
        lenke: '/slektstre/',
        tekst: 'Åpne slektstreet',
        form: 'tre',
    },
    {
        navn: 'Huset',
        setning: 'Alt om huset, fra sikringene til taket.',
        lenke: '/hus/',
        tekst: 'Åpne huset',
        form: 'hus',
    },
    {
        // Alt i klammer er plassholdere og byttes ut med ekte tekst
        navn: 'Om',
        setning: '[Plassholder: én setning om hvem du er.] [Plassholder: hva du driver med til daglig.] [Plassholder: hva du liker å lage.]',
        lenke: '/kontakt/',
        tekst: 'Skriv til meg',
        form: 'enkel',
    },
];

// Det siste på siden
const SLUTT = {
    navn: 'Kontakt',
    lenke: '/kontakt/',
    tekst: 'Skriv til meg',
    gammel: '/arkiv/',
    form: 'slutt',
};
