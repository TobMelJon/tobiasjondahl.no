// Alt som kan velges, i rekkefølgen det vises. Nytt forslag: legg til en linje her og et bilde på 960×600 i bilder/.
// flere: true betyr at man kan velge mer enn ett. hint er en linje under overskriften. Det som gjelder nå, heter «I dag» eller har «(i dag)» i navnet.
const F = '/forside/forslag/bilder/', B = 'bilder/';
export const VALG = [
  { id: 'forside', del: 'Forsiden', navn: 'Hele forsiden', valg: [
    ['dognet', 'Døgnet (i dag)', 'Du ruller, og trådene blir til ett prosjekt om gangen. Lyst om dagen, mørkt og med lys i vinduene om natten.', '/', F + 'dognet.webp'],
    ['forrige', 'Alltid lyst', 'Det samme, men lyst hele døgnet.', '/forside/forslag/forrige/', F + 'naa.webp'],
    ['trekkspill', 'Trekkspill', 'Ordet du peker på, vokser, og trådene blir til det.', '/forside/forslag/trekkspill/', F + 'trekkspill.webp'],
    ['trekkspill-natt', 'Trekkspill med natt', 'Som Trekkspill, men mørk om kvelden og med lys i vinduene.', '/forside/forslag/trekkspill/?dogn=1&kl=19', F + 'trekkspill-dognet.webp'],
    ['en-skjerm', 'På én skjerm', 'Tre store ord. Det du peker på, blir tungt.', '/forside/forslag/en-skjerm/', F + 'en-skjerm.webp'],
    ['side-om-side', 'Side om side', 'Treet og huset på samme strek.', '/forside/forslag/side-om-side/', F + 'side-om-side.webp'],
    ['bak-navnet', 'Bak navnet', 'Navnet fyller skjermen. Velger du et ord, vokser treet eller huset fram gjennom bokstavene.', '/forside/forslag/bak-navnet/', F + 'bak-navnet.webp'],
    ['merkelapper', 'Merkelapper', 'Lyst, med lapper som går rett inn i husappen.', '/forside/forslag/merkelapper/', F + 'merkelapper.webp'],
    ['kart', 'Kart', 'En kyst av tråder, der menyen er stedene.', '/forside/forslag/kart/', F + 'kart.webp']] },
  { id: 'klang', del: 'Forsiden', navn: 'Farge på trådene', valg: [
    ['perlemor', 'Perlemor (i dag)', 'Rosa, blått og gull, som perlemor.', '/', F + 'naa.webp'],
    ['nordlys', 'Nordlys', 'Grønt, blått og lilla på kjølig papir.', '/forside/forslag/klanger/?klang=nordlys', F + 'nordlys.webp'],
    ['glod', 'Glød', 'Rødt, oransje og gult.', '/forside/forslag/klanger/?klang=glod', F + 'glod.webp'],
    ['natt', 'Natt', 'Lysende tråder på nesten svart.', '/forside/forslag/klanger/?klang=natt', F + 'natt.webp']] },
  { id: 'om', del: 'Forsiden', navn: 'En del om deg', valg: [
    ['avtrykk', 'Fingeravtrykk (i dag)', 'Trådene tegner et fingeravtrykk.', '/#om', F + 'om-avtrykk.webp'],
    ['navn', 'Navnet', 'Trådene skriver «Tobias» for hånd.', '/?om=2#om', F + 'om-navn.webp'],
    ['knop', 'Knopen', 'To tau av tråder møtes i en knop.', '/?om=3#om', F + 'om-knop.webp']] },
  { id: 'topp', del: 'Forsiden', navn: 'Toppen på alle sidene', valg: [
    ['egen', 'I dag', 'Hver del har sin egen topp.', '/slektstre/', B + 'topp-idag.webp'],
    ['felles', 'Samme topp overalt', 'Navnet ditt øverst på alle sidene, og ett trykk til de andre delene.', '/slektstre/?topp=felles', F + 'felles-topp.webp'],
    ['ny', 'Linjen fra forsiden', 'Navnet til venstre og alle tre delene til høyre, med verktøyene under.', '/slektstre/?topp=ny', F + 'ny-topp.webp']] },
  { id: 'slutt', del: 'Forsiden', navn: 'Slutten av forsiden', valg: [
    ['kontakt', 'Kontakt (i dag)', 'Trådene skriver «kontakt», og ordet er lenken.', '/#kontakt', F + 'slutt-kontakt.webp'],
    ['strek', 'Strek', 'Trådene blir til en strek under et svart «Kontakt». Rull helt ned for å se det.', '/forside/forslag/forrige/', B + 'slutt-naa.webp'],
    ['hei', 'Hei', 'Trådene skriver «hei» over Kontakt. Rull helt ned for å se det.', '/forside/forslag/forrige/?slutt=hei', F + 'hei.webp']] },
  { id: 'slektstil', del: 'Slektstre', navn: 'Utseendet i Slektstre', valg: [
    ['naa', 'I dag', 'Runde bilder og hvite kort.', '/slektstre/', B + 'slekt-naa.webp'],
    ['ny', 'Som forsiden', 'Store bokstaver og tynne tråder.', '/slektstre/?stil=ny', F + 'slektstre.webp'],
    ['bok', 'Slektsbok', 'Bokskrift, stor første bokstav, bilder i margen.', '/slektstre/?stil=bok', F + 'slektstre-bok.webp'],
    ['arkiv', 'Arkiv', 'Som et museum på nett: store bilder, mye luft og lite farge.', '/slektstre/?stil=arkiv', F + 'slektstre-arkiv.webp']] },
  { id: 'historier', del: 'Slektstre', navn: 'Siden med historiene', valg: [
    ['naa', 'I dag', 'En liste du kan søke i.', '/slektstre/#/historier', B + 'historier-naa.webp'],
    ['magasin', 'Magasin', 'Dagens historie stort, så resten.', '/slektstre/?historier=magasin#/historier', F + 'slektstre-magasin.webp']] },
  { id: 'sider', del: 'Slektstre', navn: 'Nye sider i Slektstre', flere: true, hint: 'Alle tre er på, og ligger i menyen. Kryss av det du vil beholde.', valg: [
    ['steder', 'Steder', 'Hvor slekten bodde, og når.', '/slektstre/#/steder', F + 'slektstre-steder.webp'],
    ['tidslinje', 'Tidslinje', 'Slekten tiår for tiår.', '/slektstre/#/tidslinje', F + 'slektstre-tidslinje.webp'],
    ['fortellinger', 'Fortellinger', 'Lengre historier på tvers av familiene. 47 kapitler.', '/slektstre/#/fortellinger', B + 'fortellinger.webp']] },
  { id: 'husapp', del: 'Huset', navn: 'Hele husappen', hint: 'Forslagene viser et oppdiktet hus. «I dag» og resten under Huset åpner ditt eget, så logg inn der først. Kart og farger du åpner, blir stående på enheten til du bytter under Mer → Innstillinger.', valg: [
    ['naa', 'I dag', 'Rolig og ryddig, med alt i menyen. Varmekartet du likte, ligger på Plan.', '/hus/?varme=strom#plan', B + 'app-naa.webp'],
    ['1', 'Trådene', 'Kursene som tråder ut i rommene.', '/hus/forslag/1/', B + 'app-1.webp'],
    ['2', 'Arkitektens ark', 'Hele huset på ett tegneark.', '/hus/forslag/2/', B + 'app-2.webp'],
    ['3', 'Rom for rom', 'Huset i kveldslys. Trykk på en etasje.', '/hus/forslag/3/', B + 'app-3.webp'],
    ['4', 'Instrumentet', 'Mørkt og tett, med strømmen som varme.', '/hus/forslag/4/', B + 'app-4.webp']] },
  { id: 'kart', del: 'Huset', navn: 'Etasjekartet', valg: [
    ['arkitekt', 'Arkitekt (i dag)', 'Mørke vegger og rolige gulv.', '/hus/?kart=arkitekt#plan', B + 'kart-arkitekt.webp'],
    ['illustrert', 'Illustrert', 'Tregulv, fliser og skygge.', '/hus/?kart=illustrert#plan', B + 'kart-illustrert.webp'],
    ['flat', 'Fargekart', 'Fargen viser hva rommet brukes til.', '/hus/?kart=flat#plan', B + 'kart-flat.webp'],
    ['blaakopi', 'Blåkopi', 'Hvite streker på blått.', '/hus/?kart=blaakopi#plan', B + 'kart-blaakopi.webp'],
    ['akvarell', 'Akvarell', 'Malte rom med ujevne kanter.', '/hus/?kart=akvarell#plan', B + 'kart-akvarell.webp'],
    ['natt', 'Natt', 'Rom med lys på gløder. Trenger Homey, uten er det bare mørkt.', '/hus/?kart=natt#plan', B + 'kart-natt.webp']] },
  { id: 'punkt', del: 'Huset', navn: 'Slik legger du inn stikkontakter og lys', valg: [
    ['kart', 'Rett i kartet (i dag)', 'Trykk på et rom og «Sett ut punkter». Så trykker du der tingen er, med hele etasjen synlig.', '/hus/?punkt=kart#plan', B + 'punkt-kart.webp'],
    ['rom', 'Rommet stort', 'Samme måte, men rommet fyller skjermen.', '/hus/?punkt=rom#plan', B + 'punkt-rom.webp'],
    ['liste', 'Som en liste', 'Tell opp hva som finnes, og sett det på plass senere.', '/hus/?punkt=liste#plan', B + 'punkt-liste.webp']] },
  { id: 'mobler', del: 'Huset', navn: 'Møbler på kartet', valg: [
    ['med', 'Med møbler (i dag)', 'Eksempler, lagt der det er plass.', '/hus/?mobler=1#plan', B + 'kart-mobler.webp'],
    ['uten', 'Uten møbler', 'Lettest å lese punktene. Trykk på «Eksempelmøbler» over kartet, så er de borte.', '/hus/#plan', B + 'kart-arkitekt.webp']] },
  { id: 'farge', del: 'Huset', navn: 'Farger i husappen', valg: [
    ['leire', 'Leire (i dag)', 'Varm bunn og teglrødt.', '/hus/?farge=leire', B + 'farge-leire.webp'],
    ['blaa', 'Blå', 'Kjølig grå og blå.', '/hus/?farge=blaa', B + 'farge-blaa.webp'],
    ['skog', 'Skog', 'Grønn og dempet.', '/hus/?farge=skog', B + 'farge-skog.webp']] },
  { id: 'utseende', del: 'Huset', navn: 'Huset i 3D', valg: [
    ['naturtro', 'Naturtro (i dag)', 'Fargene på huset, i dagslys.', '/hus/?utseende=naturtro#3d', B + 'tred-naturtro.webp'],
    ['kveld', 'Kveld', 'Det lyser i vinduene.', '/hus/?utseende=kveld#3d', B + 'tred-kveld.webp'],
    ['papp', 'Modell', 'Hvit arkitektmodell.', '/hus/?utseende=papp#3d', B + 'tred-papp.webp'],
    ['strek', 'Strek', 'Svarte streker på papir.', '/hus/?utseende=strek#3d', B + 'tred-strek.webp'],
    ['blakopi', 'Blåkopi', 'Lyse streker på blått.', '/hus/?utseende=blakopi#3d', B + 'tred-blakopi.webp']] },
  { id: 'ferd', del: 'Huset', navn: 'Slik starter 3D', valg: [
    ['snu', 'Utenfra (i dag)', 'Dra for å snu huset.', '/hus/?ferd=snu#3d', B + 'ferd-snu.webp'],
    ['kart', 'Ovenfra', 'Flatt, én etasje om gangen.', '/hus/?ferd=kart#3d', B + 'ferd-kart.webp'],
    ['gaa', 'Inne', 'Gå rundt i øyehøyde.', '/hus/?ferd=gaa#3d', B + 'ferd-gaa.webp'],
    ['snitt', 'Snitt', 'Huset kuttet opp, med begge etasjene synlige.', '/hus/?ferd=snitt&mobler=1#3d', B + 'ferd-snitt.webp']] },
  { id: 'nytt', del: 'Huset', navn: 'Nytt i husappen: hva vil du beholde?', flere: true, hint: 'De fire første er på. Resten er skjult, men ingenting er slettet. Kryss av alt du vil ha i appen.', valg: [
    ['aarshjul', 'Årshjul', 'Året rundt med alt vedlikeholdet på plass.', '/hus/#vedlikehold', B + 'nytt-aarshjul.webp'],
    ['runde', 'Sikringsrunden', 'Slå av én sikring om gangen, og trykk på det som døde.', '/hus/#kurser/runde', B + 'nytt-runde.webp'],
    ['solkart', 'Solkart', 'Hvor mange timer sol hver del av tomta får.', '/hus/?solkart=juni#3d', B + 'nytt-solkart.webp'],
    ['kurs3d', 'Kursen i 3D', 'Følg en sikring gjennom huset, fra skapet til stikkontakten.', '/hus/?kurs=7#3d', B + 'nytt-kurs3d.webp'],
    ['prosjekt', 'Prosjekter', 'Bilder av åpne vegger med mål, og huskelister til håndverkerne.', '/hus/?vis=alt#prosjekt', B + 'nytt-prosjekt.webp'],
    ['godnatt', 'God natt', 'Kveldssjekken i 3D: hva som er åpent og på, og én knapp som slukker lysene.', '/hus/?vis=alt&smart=natt#3d', B + 'nytt-godnatt.webp'],
    ['hvor', 'Hvor er det?', 'Søk etter støvsugeren, og kartet viser hvor den står.', '/hus/?vis=alt#plan', B + 'nytt-hvor.webp'],
    ['kveld', 'Kveld', 'Den samme sjekken som en liste.', '/hus/?vis=alt#smart/kveld', B + 'nytt-kveld.webp'],
    ['husboka', 'Husboka', 'Hele huset samlet i ett hefte du kan skrive ut.', '/hus/?vis=alt#husboka', B + 'nytt-husboka.webp'],
    ['lapper', 'QR-lapper', 'Lapper du henger opp i rommene. Mobilen leser lappen og åpner riktig side.', '/hus/?vis=alt#lapper', B + 'nytt-lapper.webp'],
    ['kursfortegnelse', 'Kursfortegnelse', 'Arket som henger inni sikringsskapet, med en merkelapp til hver sikring.', '/hus/?vis=alt#lapper/skap', B + 'nytt-kursfortegnelse.webp'],
    ['dogn', 'Et døgn i 3D', 'Dra i tiden, og se sola gå og lysene komme på.', '/hus/?vis=alt&smart=dogn#3d', B + 'nytt-dogn.webp'],
    ['utskrift', 'Skriv ut plan', 'Ryddig tegning på A4 eller A3, med mål.', '/hus/?vis=alt#utskrift', B + 'nytt-utskrift.webp']] },
];
