# Huset i 3D

Modellen bygger seg selv av det som er lagt inn i husappen. Rom uten mål vises aldri inne i huset, de står i lista nede til venstre. Mangler en høyde eller takvinkel, brukes en nøytral standard, og modellen sier at det er anslått.

`prov.html` viser et oppdiktet eksempelhus med knapper for alt. Den må åpnes gjennom en nettadresse, ikke som fil.

## Hva bør måles hjemme

Ta med målebånd eller laser, telefon og plantegningen hvis du har den. Mål **innvendig, fra vegg til vegg**, i meter med to desimaler. Tegningen har forsiden av huset nederst.

**1. Rommene. Dette trengs for å se noe.**
- Bredde (langs forsiden) og dybde (innover) på hvert rom.
- Hvilke rom som ligger vegg i vegg. La gjerne det være luft mellom rommene på tegningen der veggen står. Er avstanden under 40 cm, blir det én felles vegg.
- Rom med nisje eller L-form: mål hver vegg etter tur rundt rommet, så kan hjørnene legges inn.
- Rom i ulike etasjer må ha samme nullpunkt. Trappa eller en yttervegg som går gjennom begge etasjer, er fin å måle fra.

**2. Høydene. Gir riktig hus utenfra.**
- Takhøyde i hver etasje, og i rom som skiller seg ut.
- Høyden fra gulv til gulv mellom etasjene. Mål den i trappa: antall trinn ganger høyden på ett trinn.

**3. Veggene.**
- Tykkelsen på en yttervegg og en innervegg. Mål i en døråpning eller et vindu.

**4. Dører og vinduer. Gir mest liv, og lyset inn.**
- Avstand fra nærmeste hjørne til åpningen, og bredden.
- For vinduer: høyden fra gulvet til underkanten og til overkanten. For dører holder det med høyden.

**5. Taket.**
- Form: saltak, valmtak, pulttak eller flatt. Går mønet langs forsiden eller på tvers?
- Vinkel: legg telefonen med vater-app mot vindskia på gavlen. Omtrent er godt nok.
- Hvor langt taket stikker ut fra veggen.

**6. Utsiden.**
- Lengden på hver yttervegg rundt huset, med innhuk. Da blir huset riktig utenfra før alle rommene er målt.
- Kledning og farge per etasje, og hvor pipa står. Et bilde av hver side er nok.
- Terrasser: lengden på hver kant, høyden over bakken, og hvor det er stolper, rekkverk og levegg.
- Hvor høyt bakken står på veggen i hvert av husets fire hjørner.

**7. Retningen. Gir riktig sol.**
- Stå med ryggen mot forsiden, hold telefonen flatt og les av kompasset. 180 er rett sør. Gå noen meter fra huset og bilen, for stål forstyrrer.

**8. Stikkontakter og annet.**
- Plasser punktet i rommet på plantegningen. Høyden trengs bare når den er uvanlig, for eksempel over kjøkkenbenken.
- Punktene har form etter type og farge etter kurs. `kursfarge(id)` gir fargen til en kurs, så appen kan vise den samme. Punkter som ikke er elektriske, er hvite med farget kant.
- Punkter som ligger oppå hverandre på skjermen, samles i en klynge med antallet i. Trykk på den går nærmere, eller legger dem i ring hvis de står på samme sted. En klynge er ikke et valg og gir ikke `onVelg`.
- `settKant({ topp, bunn, kort })` sier hvor mange skjermpunkter appen dekker med knapper oppå lerretet. Huset rammes inn i det som er ledig, og knappene i modulen flytter seg.
- Dobbelttrykk går nærmere stedet man traff. Knip og hjul zoomer mot fingrene eller pekeren.
- Trykk på et punkt eller rom, og `velg()`, flytter kameraet dit. Ute vises punkter bak en vegg svakt. En valgt kurs lyser gjennom vegger og tak.
- Stikk og brytere som er satt innenfor 30 cm fra en vegg, tegnes på veggen.
- Punkter uten plassering samles i ett merke med antallet i når du ser ned i etasjen. De vises ikke på huset utenfra. Er kursen ukjent, får de et gult spørsmålstegn.

Har du liten tid: ta punkt 1 for én etasje, én takhøyde og retningen. Da har du allerede et hus å snu på.

## For den som kobler modulen til appen

Avtalen står i `../DATAMODELL.md`. Dette kommer i tillegg:

- `naa`: valgfri funksjon i `lagHus3d(element, { data, onVelg, naa })` som gir tiden i millisekunder. Den styrer laget `sol`. Uten den brukes klokka på enheten, og sola flytter seg hvert minutt.
- `velg({ type, id })` bytter til etasjen det valgte står i, hvis den ikke vises. Den kaller ikke `onVelg`. `velg(null)` fjerner valget.
- `onVelg` kalles når noen trykker i modellen. Trykk på det samme en gang til, eller Esc, gir `null`. Et trykk på en åpen sak, eller på merket for flere punkter uten plass, velger rommet.
- Rom uten mål kan velges fra lista nede til venstre. Uteplasser kan ikke velges.
- Taket går rett over innhuk i fasaden som er grunnere enn 1,5 meter. Er innhuket større, følger taket fasaden. Et smalt utbygg får eget lokk.
- En trapp med `rom` lager hull i dekket over når øverste høyde passer med gulvet i en etasje.
- Laget `spreng` (av fra start) løfter etasjene fra hverandre når hele huset vises, så man ser hva som ligger over hva. På smal skjerm vises romnavnene i én etasje om gangen. Trykk på navnet til en etasje for å bytte. Terrassene tones bort så lenge.
- Gulvet følger navnet på rommet: fliser i våtrom, mørke heller i inngang og vindfang, betong i bod, garasje og teknisk rom, lyse bord i soverom og vanlige bord ellers. Det viser romtypen, ikke hva som faktisk ligger der.
- Skråtak får takrenne langs vannrette kanter, nedløp ved et ledig hjørne, og vindski der kanten følger fallet. Kledde vegger får hjørnebord i samme farge. Målene er vanlige mål, ikke fra dataene.
- Med laget `sol` følger himmelen høyden på sola.
- Kameraet holdes utenfor veggene når huset ses utenfra, og over dem når en etasje er åpen.
- `onTapt()` kalles hvis enheten har tatt fra oss skjermkortet i over 2,5 sekunder mens siden er synlig. Kall `stopp()` og lag modellen på nytt. Kommer skjermkortet tilbake før det, fortsetter modellen av seg selv.
- `utseende` i valgene til `lagHus3d`, eller `settUtseende(navn)`, velger mellom `naturtro`, `papp`, `strek`, `blakopi` og `kveld`. De ligger i `utseende.js` og er beskrevet i `VALG.md`.
- `ferd` i valgene, eller `settFerd(navn)`, velger mellom `snu`, `kart` og `gaa`. Den svarer med det som faktisk ble valgt: uten en etasje med rom blir det `snu`. Rutenettet man går i, ligger i `gange.js`. `onEtasje(navn)` kalles når man har gått i en trapp til en annen etasje.
- Startbildet er sett fra bakken i øyehøyde. `lagHus3d(el, { vinkel: 'oppe' })` gir den gamle vinkelen ovenfra. Nær bakken fortsetter tomta til horisonten, ovenfra er den en plate.
- `rundtur.js` spiller rundturen. Scenene står i `turScener()` i `hus3d.js`. `hus.rundtur(({ helt, etasje, ferd }) => {})` starter, `hus.stoppRundtur()` stopper.
- `SV.visI3D(romId)` i `hus/js/tre-d.js` går til samme rom i 3D.
- `husbilde.js` lager et stillbilde av huset med gjennomsiktig himmel, for andre sider enn 3D. Bruken står øverst i filen.
- `settMaal(true)` slår på målebåndet. To trykk gir avstanden, langs gulvet ovenfra og i alle retninger inne. `onMaalt()` kalles når brukeren trykker «Ferdig».
- `settLag({ mobler: true })` viser eksempelmøbler, og `settAarstid('vinter')` skifter årstid på tomta.
- Når man går inne, åpnes og lukkes en dør med et trykk på dørbladet. En lukket innedør åpner seg når man går mot den.
- `settLys({ romId: 0–1 })` tenner, demper og slår av rom om kvelden. `settVarme({ romId: grader })` farger rommene etter temperatur. Et trykk på et lyspunkt om kvelden kaller `onLys({ rom, punkt, paa })`. Svarer `onLys` true, gjør appen resten. Ellers endrer modellen bare bildet. `settStrom({ romId: watt })` farger etter forbruk, `settTilstand({ romId: { tekst, niva } })` viser for eksempel et åpent vindu, og `settLamper([{ id, rom, punkt, navn, paa }])` legger en bryter på hver lampe.
- Fargene i dataene er slik flata ser ut i sol. I skyggen blir den mørkere.
- Bildene i `bilder/` er eksempelhuset i kveldssol, lyst og mørkt, til forsiden.
- `uteplassId` på et punkt eller nettutstyr går foran `romId`. Finnes ikke uteplassen, gjelder rommet. En trapp kan ikke ha punkter.
- Når det finnes `uteplasser`, regnes ikke rom i etasjen Ute som rom uten mål.
- `settVarmekart({ etasjer, farge, rom })` legger cellene fra `js/varmekart.js` på gulvene (`varmegulv.js`). Hver etasje får ett bilde, og gulvene bytter materiale, så det blir ingen nye tegnekall. `null` gir gulvene tilbake.
- `settDogn(true/false)` viser «Et døgn»: egen klokke, sola etter dagens dato og lys etter planen i `dogn.js`. Krever at laget `sol` er på.
- Bevegelsen `snitt` ligger i `snitt.js`. Skjermkortet klipper huset, og baksiden av vegger og dekker males i snittfargen. Flater som ikke er lukkede former, merkes med `userData.tynn`.
- Fra andre sider: `SV.kanKursI3D(id)` sier om en kurs har punkter med plass i modellen, og `SV.visKursI3D(id)` åpner 3D med kursen tent.
- Legges et rom inn i «Hvor står skapet?», brukes det som skapets plass. `skap.romId` går foran når det finnes.
- `data.bak` er bilder fra før veggen ble lukket: `[{ id, romId, flate }]`. De blir et kamera på flaten når etasjen er åpen eller man står i rommet. Trykket kommer i `onBilder(ider, flate, romId)`. Se `bakvegg.js`.
- `hus.settUt(ids)` spør etter stedet til punktene ett og ett. Trykket kommer i `onPlass(id, { x, y })`, og siden lagrer det i `pos` som kartet gjør. Står man inne, følger `z` med for det som henger på veggen. `z: null` betyr vanlig høyde, og da fjernes feltet.

## Flyttede møbler: `rom.mobler`

Valgfritt felt på rommet. Mangler det, plasseres eksempelmøblene helt som før.

```js
rom.mobler = [
  { id: 'seng', x: 0.5, y: 0.31, vinkel: 0 },
  { id: 'kommode', borte: true }
]
```

- `id`: møbelet i dette rommet. Det er navnet, og `-2`, `-3` om rommet skulle få flere like. Den er den samme uansett hva som er flyttet eller borte. Bytter rommet navn til en annen slags rom, gjelder ikke de gamle id-ene.
- `x` og `y`: midten av møbelet, 0 til 1 av `plan.b` og `plan.d`, som i `pos`.
- `vinkel`: grader med klokka på kartet. 0 har ryggen mot øvre kant og forsiden ned, 90 har forsiden mot venstre. Mangler den, er den 0.
- `borte: true`: møbelet vises ikke. `x` og `y` trengs ikke da.
- Ukjente id-er, tall utenfor 0 til 1 og annet ugyldig hoppes over. Står en id flere ganger, gjelder den siste.

Slik virker det:

- Resten av møblene blir stående der de ville stått uten feltet. De viker bare når et flyttet møbel står oppå plassen deres. Finnes det ikke ledig plass, vises de ikke.
- Et flyttet møbel holdes inne i rommet, på det nærmeste stedet det får plass. Passer det ikke med den vinkelen, prøves en mindre utgave og så en kvart omdreining. Ingenting skrives tilbake til dataene.
- Dører, vinduer, trapper og andre flyttede møbler stopper det ikke. Der bestemmer den som flytter.

`moblerEtasje(H, e)` gir for hvert møbel `{ id, navn, rom, gulv, flate, sted, deler, x, y, vinkel, flyttet }`. `x`, `y` og `vinkel` er skrevet som i feltet, så de kan lagres rett tilbake. `flate` er de fire hjørnene i meter.

Test: `node hus/3d/mobler.test.mjs`.
