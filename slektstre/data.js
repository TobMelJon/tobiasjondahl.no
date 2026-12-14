/*
 * Slektsdata for slektstreet.
 *
 * Hver person er et objekt i listen under. Feltene:
 *   id       – unik kort nøkkel (små bokstaver, ingen mellomrom), brukes til å koble folk sammen
 *   navn     – fullt navn
 *   kjonn    – "m" eller "k" (brukes til bror/søster, sønn/datter)
 *   fodt     – fødselsår eller dato, f.eks. "1952" eller "14.03.1952"
 *   dod      – dødsår eller dato (la stå tom hvis personen lever)
 *   sted     – hvor personen kommer fra / bodde
 *   far, mor – id-en til far og mor (la stå tom hvis ukjent)
 *   bilde    – sti til bilde, f.eks. "../images/farfar.jpg" (valgfritt)
 *   historie – litt tekst om personen. Tom linje gir nytt avsnitt.
 *
 * Søsken av "rot" vises ved siden av, og barn av "rot" vises under bakken.
 * Alle med plassholdertekst under kan du bytte ut med ekte navn og historier.
 */
window.SLEKT = {
  rot: "tobias",
  personer: [
    {
      id: "tobias",
      navn: "Tobias Mellum Jondahl",
      kjonn: "m",
      fodt: "",
      sted: "Arna, Bergen",
      far: "far",
      mor: "mor",
      bilde: "../images/Tobias front profile.jpg",
      historie:
        "Det er meg! Oppvokst i Arna, like utenfor Bergen, og student i informasjonsvitenskap ved Universitetet i Bergen.\n\nDette slektstreet er det første prosjektet på nettsiden min."
    },

    // --- Foreldre ---
    { id: "far", navn: "Far", kjonn: "m", far: "farfar", mor: "farmor",
      historie: "Plassholder: bytt ut med ekte navn, årstall og en liten historie i data.js." },
    { id: "mor", navn: "Mor", kjonn: "k", far: "morfar", mor: "mormor",
      historie: "Plassholder: bytt ut med ekte navn, årstall og en liten historie i data.js." },

    // --- Besteforeldre ---
    { id: "farfar", navn: "Farfar", kjonn: "m", far: "farfarsfar", mor: "farfarsmor",
      historie: "Plassholder: hvor kom han fra, og hva drev han med?" },
    { id: "farmor", navn: "Farmor", kjonn: "k", far: "farmorsfar", mor: "farmorsmor",
      historie: "Plassholder: hvor kom hun fra, og hva drev hun med?" },
    { id: "morfar", navn: "Morfar", kjonn: "m", far: "morfarsfar", mor: "morfarsmor",
      historie: "Plassholder: hvor kom han fra, og hva drev han med?" },
    { id: "mormor", navn: "Mormor", kjonn: "k", far: "mormorsfar", mor: "mormorsmor",
      historie: "Plassholder: hvor kom hun fra, og hva drev hun med?" },

    // --- Oldeforeldre ---
    { id: "farfarsfar", navn: "Farfars far", kjonn: "m", historie: "Plassholder." },
    { id: "farfarsmor", navn: "Farfars mor", kjonn: "k", historie: "Plassholder." },
    { id: "farmorsfar", navn: "Farmors far", kjonn: "m", historie: "Plassholder." },
    { id: "farmorsmor", navn: "Farmors mor", kjonn: "k", historie: "Plassholder." },
    { id: "morfarsfar", navn: "Morfars far", kjonn: "m", historie: "Plassholder." },
    { id: "morfarsmor", navn: "Morfars mor", kjonn: "k", historie: "Plassholder." },
    { id: "mormorsfar", navn: "Mormors far", kjonn: "m", historie: "Plassholder." },
    { id: "mormorsmor", navn: "Mormors mor", kjonn: "k", historie: "Plassholder." }
  ]
};
