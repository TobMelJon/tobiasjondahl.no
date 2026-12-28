// Gamle ord i historiene. Første gang et av dem står på en side, får det en prikket strek under seg,
// og et trykk viser hva det betyr.
//
// Hver linje er [alle måtene ordet skrives på, forklaringen]. Små bokstaver. Et uttrykk på flere ord
// («på kår») brukes når ordet alene også betyr noe annet.
import { h } from './hjelp.js';

export const ORDLISTE = [
  ['allmuen', 'Vanlige folk i bygda, i motsetning til embetsmennene.'],
  ['amtmann, amtmannen', 'Kongens øverste embetsmann i et amt, det som senere ble kalt fylke.'],
  ['barselseng', 'Å dø i barselseng var å dø under en fødsel eller i tiden like etter.'],
  ['bisatt, bisettelsen', 'Tatt farvel med i en seremoni uten at kisten senkes i graven, ofte før kremasjon.'],
  ['blandkorn', 'Bygg og havre som ble sådd og høstet sammen.'],
  ['blikkenslager, blikkenslagerne, blikkenslagersvenn, blikkenslagersvend', 'Håndverker som lager ting av tynne metallplater, for eksempel takrenner. En svenn var utlært og arbeidet hos en mester.'],
  ['bruksnummer', 'Nummeret på et bestemt bruk innenfor en gård.'],
  ['budeie, budeier, budeia', 'Kvinne som stelte og melket kyrne, ofte på seter om sommeren.'],
  ['buekorps, buekorpset, buekorpssesongen', 'Korps i Bergen der barn og unge marsjerer til trommer.'],
  ['bygselmann, bygselmannen, bygselmannsenke', 'En bonde som leide gården sin, ofte for livstid.'],
  ['bygslet, bygslete', 'Å bygsle var å leie en gård eller jord, ofte for livstid.'],
  ['bødker, bødkeren, bødkerarbeider, bødkerdreng', 'Håndverker som laget tønner og kar av tre. En bødkerdreng var hjelpegutt hos ham.'],
  ['båtsmann, båtsmannen', 'Sjømann. I marinen på 1700-tallet var det en vanlig matros, senere en som ledet arbeidet på dekk.'],
  ['dagarbeider, dagleier, daglønner', 'En som ble leid inn og betalt for én dag om gangen.'],
  ['fire daler', 'En daler var en gammel mynt, enten riksdaler (til 1816) eller spesidaler (etter 1816).'],
  ['donkeymann', 'Maskinmann på dampskip.'],
  ['dreng, drengen, gårdsdreng, tjenestedreng, tjenestedrenger', 'Gutt eller mann som arbeidet som tjener, ofte på en gård.'],
  ['ektefødt', 'Født av foreldre som var gift.'],
  ['eldhus, eldhuset', 'Eget lite hus med ildsted, brukt til blant annet baking og koking.'],
  ['emigrantprotokollen', 'Politiets liste over folk som reiste ut fra en norsk havn.'],
  ['fadder, faddere, fadderne, fadderen, fadderlisten, fadderbarnet', 'En som var vitne til en dåp. Fadderne var ofte slektninger eller naboer.'],
  ['fattiglem, almisselem', 'En som levde av hjelp fra fattigvesenet.'],
  ['fattigvesenet, fattigvesenets, fattighjelp, fattigkassen, understøttelse', 'Kommunens hjelp til dem som ikke kunne forsørge seg selv, før sosialkontorenes tid.'],
  ['firmenninger', 'Barn av tremenninger. De har samme tippoldeforeldre.'],
  ['forlover, forlovere, forloverne, forloveren', 'En som gikk god for brudeparet og var vitne til vielsen. Det var som regel to.'],
  ['forordning, forordningen', 'En lov eller ordre fra kongen.'],
  ['forpakter, forpagter', 'En som leide og drev en gård i et avtalt antall år.'],
  ['forsorgsstyret', 'Den kommunale nemnda som hadde ansvar for hjelp til fattige, før sosialkontorenes tid.'],
  ['framhaldsskolen', 'Skole på ett eller to år etter folkeskolen, før ungdomsskolen kom.'],
  ['futen, futens', 'Kongens embetsmann på landet. Han krevde inn skatter og passet på at loven ble fulgt.'],
  ['fyrbøter', 'En som passet fyren under dampkjelen, for eksempel på et skip.'],
  ['færingen, færinger', 'Liten robåt med to par årer.'],
  ['føderåd, føderådskone, føderådsenke, føderådsmannen', 'Avtale om at de gamle fikk hus, mat og stell på gården etter at de hadde gitt den fra seg. Kalles også kår.'],
  ['føringsbåt, føringsbåten', 'Båt som henter fisk hos fiskerne og frakter den til land.'],
  ['garversvenn, garversvennen', 'En garver lager lær av huder. En svenn var utlært og arbeidet hos en mester.'],
  ['gavebrev', 'Dokument som viser at noe er gitt bort som gave.'],
  ['gevorbne, gevorben', 'Vervet, altså soldat som tok tjeneste mot betaling.'],
  ['gjestgiver, gjestgiverne, gjestgiverparet', 'En som ga reisende mat og husrom mot betaling.'],
  ['gjestgiveri, gjestgiveriet', 'Sted der reisende fikk mat og husrom mot betaling.'],
  ['hjemmedøpt, hjemmedøpte, hjemmedåp', 'Døpt hjemme like etter fødselen, ofte fordi barnet var svakt. Dåpen skulle stadfestes i kirken etterpå.'],
  ['holdt skifte, holdes skifte, skiftet etter, skiftebrevet', 'Oppgjør over det en død person etterlot seg, og deling mellom arvingene.'],
  ['en hoppe', 'En hoppe er en hunnhest.'],
  ['husfar', 'Den som sto som overhode for husstanden i folketellingen.'],
  ['husjomfru', 'Kvinne som styrte husholdningen for andre.'],
  ['husmann, husmannen, husmannsfolk, husmannsplass, husmannsplassen, husmannskone, husmannssønn, husmannsdatter', 'En som bodde på en liten plass under en gård uten å eie jorda. Leien ble ofte betalt med arbeid på gården.'],
  ['høker', 'Småhandler som solgte matvarer.'],
  ['ilbud', 'Et bud som ble sendt i all hast.'],
  ['inderst, inderster', 'En som leide seg inn hos andre og ikke hadde egen gård. Mange levde av å arbeide for bøndene.'],
  ['innrullert', 'Ført opp i listen over menn som kunne kalles ut til flåten.'],
  ['introdusert', 'En kvinne ble ledet inn i kirken av presten første gang hun kom dit etter en fødsel.'],
  ['jakta', 'En jakt var et mindre seilskip med én mast, brukt til frakt.'],
  ['jaktskipper', 'Føreren av en jakt, et mindre seilskip med én mast.'],
  ['jekteskipper', 'Føreren av en jekt, et bredt lasteskip med seil som gikk langs kysten.'],
  ['jordfestet, jordfestelse, jordfestelsen', 'Presten kastet jord på kisten. Det kunne skje lenge etter at den døde ble lagt i graven.'],
  ['jordpart', 'En del av en gård.'],
  ['keip, keipen', 'Festet på båtkanten som åren ligger an mot når en ror.'],
  ['kirkeverge', 'En som hadde ansvar for kirkebygget og pengene til kirken.'],
  ['klokkerboka', 'Den utgaven av kirkeboka som klokkeren førte.'],
  ['klokkeren, klokkerens', 'Prestens hjelper i kirken. Han ledet sangen og kunne føre sin egen utgave av kirkeboka.'],
  ['kobberslagersvenn, kobberslageren', 'Håndverker som lager kjeler og andre ting av kobber. En svenn var utlært og arbeidet hos en mester.'],
  ['kongebrev', 'Tillatelse fra kongen, for eksempel til å bli viet hjemme.'],
  ['kongeskjøte, kongeskjøtet', 'Skjøte fra kongen på jord som han hadde solgt.'],
  ['krins', 'Krets, for eksempel det området som hører til en skole.'],
  ['kvernhus', 'Lite hus ved en bekk eller elv, der vannet drev kverna som malte korn.'],
  ['kvige', 'Ung ku som ikke har fått kalv.'],
  ['lagrettemann', 'En av bøndene som var med og dømte på bygdetinget.'],
  ['laksenot, nøtene', 'Et stort garn som fisken stenges inne i.'],
  ['landskyld', 'Leien en bonde betalte hvert år til den som eide jorda.'],
  ['legdsmann, soldatlegda', 'Noen gårder som i fellesskap måtte stille med én soldat.'],
  ['leiermål', 'Kirkebokas ord for at to hadde fått barn uten å være gift med hverandre.'],
  ['leilending, leilendinger', 'En bonde som leide gården han drev, og betalte årlig leie til eieren.'],
  ['lensmann, lensmannen', 'Øvrighetens mann i bygda, senere politiets.'],
  ['lettmatros', 'Sjømann som hadde kortere fartstid enn en matros.'],
  ['likprekenen', 'Prestens tale over den døde.'],
  ['lodd sølv', 'Gammel vekt, omkring 15 gram.'],
  ['losen', 'Kjentmann som viser skip trygg vei langs kysten.'],
  ['losjerende, losjerte, losjert', 'Å losjere var å leie rom hos en annen husstand.'],
  ['lysing, lysingen, lysningen, ekteskapslysing, ekteskapslysingen, ekteskapslysinger, lyst til ekteskap', 'Kunngjøring om at et par skulle gifte seg. Det ble lest opp i kirken, som regel tre søndager på rad.'],
  ['løsarbeider', 'En som tok strøjobber og ikke hadde fast arbeid.'],
  ['løsøret', 'Eiendeler som kan flyttes, for eksempel møbler, redskap og dyr.'],
  ['madam', 'Tiltale for en gift kvinne, ofte kona til en håndverker eller skipper.'],
  ['fire mark, to mark', 'En mark var en gammel myntenhet. Seks mark var én riksdaler.'],
  ['matrikkelen', 'Offentlig register over gårder og eiendommer.'],
  ['mestersnekker, snekkermesteren, skomakermester, blikkenslagermester, bakermester', 'En mester hadde rett til å drive eget verksted og ha svenner og læregutter.'],
  ['middelskoleeksamen', 'Middelskolen lå mellom folkeskolen og gymnaset.'],
  ['modist, modedame', 'En som lager og pynter hatter.'],
  ['mot kopper, hatt kopper, etter kopper', 'Smittsom og farlig sykdom som ga arr i huden.'],
  ['mulkt', 'Bot, en straff som ble betalt i penger.'],
  ['musketer', 'Vanlig fotsoldat. Navnet kommer av geværet, som het muskett.'],
  ['naust, naustet, åttringsnaust', 'Hus for båter ved sjøen.'],
  ['nonstid', 'Midt på ettermiddagen.'],
  ['notbas', 'Lederen for et notlag, fiskere som fisket sammen med en not.'],
  ['notbruk', 'En not med båtene og utstyret som hørte til.'],
  ['notlag, notlaget', 'Fiskere som fisket sammen med en not, et stort garn.'],
  ['nåtlerske, nåtlersker, nåtlerskene', 'Kvinne som sydde sammen overlæret på sko.'],
  ['odelsbonde, odelsbonden, odelsbondens', 'En bonde som eide gården sin og hadde odel til den.'],
  ['odelsretten, odelsjord', 'Slektens rett til å overta en gård foran andre.'],
  ['ort', 'Gammel mynt. Fram til 1816 gikk det fire ort på en riksdaler.'],
  ['oselvaren', 'Lett trebåt av en type som er bygd i Os sør for Bergen.'],
  ['pantsatt', 'Gitt som sikkerhet for et lån.'],
  ['plassbruker', 'En som drev en plass, et lite bruk som var skilt ut fra en større gård.'],
  ['plassmann', 'Et annet ord for husmann.'],
  ['poståpner', 'En som drev et lite postkontor på landet.'],
  ['prestegjeld', 'Området som hørte til én prest. Det kunne ha flere kirker.'],
  ['på kår, hadde kår, ha kår, tok kår, fikk kår, kårmann, kårkone, kårfolk, kårmannskone, kårenke, kårhuset', 'Avtale om at de gamle fikk hus, mat og stell på gården etter at de hadde gitt den fra seg. Kalles også føderåd.'],
  ['på tinget, for tinget', 'Rettsmøtet i bygda. Der ble det dømt i saker, og skjøter ble lest opp.'],
  ['repslager', 'Håndverker som lager tau.'],
  ['riksdaler', 'Gammel mynt, brukt til 1816. Én riksdaler var 96 skilling.'],
  ['rode, roden, roder', 'En av de nummererte delene Bergen var delt inn i.'],
  ['rodemester, rodemesteren', 'Mann som hadde tilsyn med en rode, en av de delene Bergen var delt inn i.'],
  ['røykstue', 'Stue med åpent ildsted og uten pipe. Røyken gikk ut gjennom et hull i taket.'],
  ['sekondløytnant', 'Den laveste graden en offiser kunne ha.'],
  ['seksæring', 'Robåt med tre par årer.'],
  ['selveier, selveiere, sjølveier, sjølveiere', 'En bonde som eide gården sin selv.'],
  ['sjauer', 'Arbeider som losset og lastet skip.'],
  ['sjøfartsrullen', 'Offentlig register over sjøfolk.'],
  ['skaffer, skafferen', 'En mann i bygda som ordnet skyss for folk som reiste for myndighetene, og sa fra når folk skulle møte.'],
  ['skarpskytter', 'Soldat som var særlig øvd i å skyte og tjente i egne avdelinger.'],
  ['skilling', 'Småmynt før kronen kom i 1875. Det gikk 96 skilling på én riksdaler og 120 på én spesidaler.'],
  ['skipreide', 'Gammelt distrikt på kysten med eget ting og egen lensmann. Opprinnelig skulle hvert distrikt stille med et krigsskip.'],
  ['skjøte, skjøter, skjøtet', 'Dokument som viser at en eiendom har fått ny eier. Å skjøte er å overføre eiendommen.'],
  ['skoleholder, skoleholderen', 'Lærer på landet i gamle dager. Mange gikk fra gård til gård og holdt skole.'],
  ['skriftemål', 'Å bekjenne syndene sine. Et åpent skriftemål skjedde foran hele menigheten.'],
  ['skyldsettingen', 'Verdsetting av en gård eller et bruk som grunnlag for skatt.'],
  ['skyss, skyssen, skysset, skysse, skyssbåt, skyssbåten', 'Å skysse er å kjøre eller frakte noen.'],
  ['skysstasjon', 'Sted der reisende fikk hest og kusk til neste del av veien.'],
  ['småfe', 'Mindre husdyr, mest sauer og geiter.'],
  ['snurpenotlag, snurperen, ringnotbåten', 'Snurpenot og ringnot er et stort garn som settes i ring rundt fisken og snøres sammen i bunnen.'],
  ['sokn', 'Området som hører til en kirke.'],
  ['soknepresten', 'Den øverste presten i prestegjeldet.'],
  ['sorenskriveren', 'Dommeren på landet. Han hadde også ansvar for skifter og tinglysing.'],
  ['sott, sotta', 'Smittsom sykdom som mange fikk på samme tid.'],
  ['spedalskhet', 'Lepra, en langvarig sykdom i hud og nerver. Den var vanlig på Vestlandet på 1800-tallet.'],
  ['spesidaler', 'Norsk mynt fra 1816 til kronen kom i 1875. Én spesidaler var 120 skilling og ble til fire kroner.'],
  ['stadfestet, stadfestes', 'Når et barn var døpt hjemme, ble dåpen bekreftet i kirken etterpå.'],
  ['stevnet for, stevnet ham, stevnet han, stevnet fordi, ble stevnet', 'Å stevne er å kalle noen inn til tinget eller retten for å få avgjort en sak.'],
  ['storfe', 'Kyr, okser og kalver.'],
  ['strandsitter, strandsitteren', 'En som bodde ved sjøen på leid grunn uten å ha egen gård.'],
  ['stukkatør', 'Håndverker som lager pynt av gips til tak og vegger.'],
  ['svenn, snekkersvenn, snekkersvenner, snekkersvennen, malersvenn, skomakersvenn, skreddersvenn, møllersvenn, seilmakersvenn, gipsmakersvenn, bakersvenn', 'Utlært håndverker som arbeidet hos en mester.'],
  ['tapetserersvenn, tapetserersvennen', 'En tapetserer setter opp tapet og trekker møbler. En svenn var utlært og arbeidet hos en mester.'],
  ['tienden', 'En tidel av det gården ga, betalt som avgift til blant annet kirken og presten.'],
  ['tinglyst', 'Ført inn i et offentlig register, så alle kunne se hvem som eide eiendommen.'],
  ['tremenning, tremenninger, tremenningen', 'Barn av søskenbarn. De har samme oldeforeldre.'],
  ['trolovet', 'Forlovet på en høytidelig og bindende måte.'],
  ['tukthus, tukthuset', 'Fengsel der fangene ble satt til arbeid.'],
  ['tønner havre, tønne havre, tønner poteter, tønne poteter', 'Gammelt mål for korn og poteter, omkring 139 liter.'],
  ['underoffiser, underoffisersskolen', 'Befal med lavere grad enn offiserene, for eksempel sersjant.'],
  ['ungnaut, ungnautene', 'Ungt storfe.'],
  ['utsæd', 'Korn og poteter som blir satt av til såing.'],
  ['vaksinert, vaksinerte', 'På 1800-tallet gjaldt det kopper. Fra 1810 måtte de som skulle gifte seg, vise at de var vaksinert eller hadde hatt sykdommen.'],
  ['vatersot', 'Gammelt ord for at det samler seg væske i kroppen, ofte på grunn av hjertesykdom.'],
  ['vergerådet', 'Kommunal nemnd som hadde ansvar for barn som trengte vern. Senere kom barnevernsnemndene.'],
  ['vilkårsmann, vilkårsenke, vilkårskone', 'En som hadde gitt fra seg gården og fikk det han trengte til livets opphold av den. Det samme som kårmann.'],
  ['åttring, åttringsbåt', 'Stor, åpen robåt med seil.']
];

const OPPSLAG = new Map(ORDLISTE.flatMap(([former, forklaring]) => former.split(', ').map((f) => [f, forklaring])));
// Lengste først, så «husmannsplass» ikke stopper på «husmann»
const FORMER = [...OPPSLAG.keys()].sort((a, b) => b.length - a.length);
const MONSTER = new RegExp(`(?<![\\p{L}-])(?:${FORMER.join('|')})(?![\\p{L}-])`, 'giu');
// Står det alt forklart i teksten, trengs det ikke en gang til
const ER_FORKLART = /^[»”"]?\s*(\(|, (altså|det vil si|en som|ei som|en mann som|en kvinne som|et ord for)(?!\p{L}))/iu;
const SETNINGSSTART = /(^|[.!?:»«„“"\n])\s*$/;

let apen = null; // bare én forklaring er åpen om gangen
const lukk = () => apen && apen();
document.addEventListener('click', (e) => !e.target.closest('.ord, .note-tall, .ord-forklaring') && lukk());
document.addEventListener('keydown', (e) => e.key === 'Escape' && lukk());

/** En knapp i teksten og boksen den åpner. Avsnittet rundt må ha klassen har-ord. */
export function ordMedForklaring(ord, forklaring, klasse = 'ord', attrs = {}) {
  const boks = h('span', { class: 'ord-forklaring', role: 'note', hidden: true }, forklaring);
  const knapp = h('button', { type: 'button', class: klasse, 'aria-expanded': 'false', ...attrs, onclick: () => {
    const varApen = !boks.hidden;
    lukk();
    if (varApen) return;
    boks.hidden = false;
    // Rett under ordet, men aldri utenfor avsnittet
    const [her, rundt] = [knapp.getBoundingClientRect(), boks.offsetParent.getBoundingClientRect()];
    boks.style.top = `${her.bottom - rundt.top + 4}px`;
    boks.style.left = `${Math.max(0, Math.min(her.left - rundt.left, rundt.width - boks.offsetWidth))}px`;
    knapp.setAttribute('aria-expanded', 'true');
    apen = () => {
      boks.hidden = true;
      knapp.setAttribute('aria-expanded', 'false');
      apen = null;
    };
  } }, ord);
  return [knapp, boks];
}

/** Merker gamle ord i avsnittene. Overskrifter og lenker får stå i fred. */
export function merkOrd(noder) {
  const brukt = new Set();
  for (const rot of noder) {
    const tekster = [];
    const gang = document.createTreeWalker(rot, NodeFilter.SHOW_TEXT);
    while (gang.nextNode()) if (!gang.currentNode.parentElement.closest('a, button, h2, h3, sup, figure')) tekster.push(gang.currentNode);
    for (const node of tekster) {
      const t = node.data;
      const ut = [];
      let fra = 0;
      for (const m of t.matchAll(MONSTER)) {
        const forklaring = OPPSLAG.get(m[0].toLowerCase());
        // Stor bokstav midt i en setning er trolig et navn
        const navn = m[0][0] !== m[0][0].toLowerCase() && !SETNINGSSTART.test(t.slice(0, m.index));
        if (navn || brukt.has(forklaring)) continue;
        brukt.add(forklaring);
        const slutt = m.index + m[0].length;
        if (ER_FORKLART.test(t.slice(slutt))) continue;
        ut.push(t.slice(fra, m.index), ...ordMedForklaring(m[0], forklaring));
        fra = slutt;
      }
      if (!ut.length) continue;
      node.parentElement.closest('p, li').classList.add('har-ord');
      node.replaceWith(...ut, t.slice(fra));
    }
  }
}
