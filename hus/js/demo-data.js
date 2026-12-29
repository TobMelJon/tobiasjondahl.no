// Eksempelhuset. Alt her er oppdiktet: huset, målene, kursene, navnene og telefonnumrene finnes ikke.
// Fyller alle visningene. Datoene regnes fra i dag, så fristene alltid gir mening.

const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const siden = (dager) => { const d = new Date(); d.setDate(d.getDate() - dager); return iso(d); };

export function demoData() {
  const idag = siden(0), iaar = new Date().getFullYear(), K = 'Kjeller / sokkel', E1 = '1. etasje', E2 = '2. etasje';
  const rom = (navn, etasje, x, y, b, d, mer = {}) => ({ navn, etasje, del: 'Hoveddel', notat: '', plan: { x, y, b, d, malt: true }, ...mer });
  const pkt = (navn, romId, type, kursId, x, y, mer = {}) => ({ navn, romId, type, kursId, bekreftet: !!kursId, watt: null, notat: '', pos: { x, y }, ...mer });
  const apn = (etasje, type, x1, y1, x2, y2, bunn, topp, notat = '') => ({ etasje, type, x1, y1, x2, y2, bunn, topp, notat });
  const kurs = (skapId, nr, navn, ampere, tverrsnitt, status, mer = {}) => ({ skapId, nr, navn, ampere, kar: 'C', tverrsnitt, jord: 'ja', status, notat: '', ...mer });
  const mal = (sted, romId, dbm, node, ping, ned, opp) => ({ dato: siden(12), tid: '18:30', sted, romId, dbm, node, kanal: 44, ping, tap: 0, ned, opp, notat: '' });
  const jobb = (tittel, kategori, antall, enhet, maaned, sist, mer = {}) => ({ tittel, kategori, romId: '', antall, enhet, maaned, notat: '', historikk: sist == null ? [] : [{ id: 'h1', dato: siden(sist), notat: '', kostnad: null }], ...mer });

  return {
    meta: {
      hus: { navn: 'Eksempelhuset', farge: 'Rød', fakta: 'Oppdiktet hus fra 1974, bygd på i 1998.\nTreverk på støpt sokkel. Hybel i sokkelen.\nVarmepumpe i stua og peis i kjellerstua.' },
      nod: {
        hovedkran: 'På vaskeromsveggen, bak varmtvannsberederen. Stenges med klokka.', hovedbryter: 'Sikringsskapet i kjellergangen. Øverste bryter tar hele huset, også hybelen.',
        slukkere: 'Kjøkkenbenken, kjellergangen og hybelen.', nettselskap: 'Eksempelnett, 00 00 00 00', rorlegger: 'Eksempel Rør, 00 00 00 00', elektriker: '', forsikring: 'Eksempelforsikring, avtale 12345'
      },
      sol: { lat: 59.91, lon: 10.75, forside: 200, hinder: [0, 4, 8, 5, 3, 6, 12, 5] },
      bygg: {
        etasjer: [{ navn: K, gulv: 0, hoyde: 2.3 }, { navn: E1, gulv: 2.6, hoyde: 2.4 }, { navn: E2, gulv: 5.3, hoyde: 2.3 }],
        yttervegg: 0.25, innervegg: 0.1, tak: { form: 'sal', mone: 'x', vinkel: 30, utstikk: 0.5 }, malt: false
      },
      'foring-1': { slag: 'kabel', kursId: 'k3', etasje: K, punkter: [[3, 4.7], [4.2, 4.7], [4.2, 3.4]], ligger: 'tak', sikkerhet: 'sett', kilde: 'Sett i himlingen da taket var nede', dato: siden(400), bilder: [], notat: '', slutt: 'opp' },
      'foring-2': { slag: 'kabel', kursId: 'k3', etasje: E1, punkter: [[4.2, 3.4], [4.25, 2.97]], ligger: 'vegg', sikkerhet: 'sett', kilde: 'Bryteren var ute', dato: siden(60), til: 'p15', start: 'ned' },
      'foring-3': { slag: 'kabel', kursId: 'k3', etasje: E1, punkter: [[4.25, 2.97], [4.05, 2.97], [4.05, 5.75], [4, 5.75]], ligger: 'tak', sikkerhet: 'antatt', kilde: 'Korteste vei fra bryteren', fra: 'p15', til: 'p8' },
      'foring-4': { slag: 'kabel', kursId: 'k2', etasje: E1, punkter: [[0.2, 0.25], [2.8, 0.28]], ligger: 'vegg', sikkerhet: 'antatt', kilde: 'Går trolig langs benken', til: 'p3', start: 'ned' },
      'foring-5': { slag: 'kaldt vann', etasje: K, punkter: [[3.2, 1.4], [5.9, 1.4], [5.9, 0.4]], ligger: 'utenpå', sikkerhet: 'sett', kilde: 'Synlig på vaskerommet', dato: siden(60), slutt: 'opp' },
      'foring-6': { slag: 'varmt vann', etasje: K, punkter: [[5.55, 0.68], [5.6, 0.2]], ligger: 'utenpå', sikkerhet: 'sett', kilde: 'Synlig på vaskerommet', dato: siden(60), fra: 'p13', slutt: 'opp' },
      'foring-7': { slag: 'kaldt vann', etasje: E1, punkter: [[5.9, 0.4], [6.8, 0.4], [6.8, 1], [9.4, 1]], ligger: 'under gulvet', sikkerhet: 'antatt', kilde: 'Følger trolig veggen', start: 'ned' },
      'foring-8': { slag: 'varmt vann', etasje: E1, punkter: [[5.6, 0.2], [7.1, 0.2], [7.1, 0.75], [9.4, 0.75]], ligger: 'under gulvet', sikkerhet: 'antatt', kilde: 'Følger trolig veggen', start: 'ned' },
      'foring-9': { slag: 'avløp', etasje: E1, punkter: [[9.2, 4.4], [7, 4.4]], ligger: 'under gulvet', sikkerhet: 'sett', kilde: 'Sett gjennom luka i taket på hybelen', dato: siden(200), slutt: 'ned' }
    },
    skap: {
      hoved: { navn: 'Hovedskap', nett: 'TN 3×400 V', hovedsikring: 50, jfb: '63 A / 30 mA', plassering: 'Kjellergangen', notat: '', sort: 1 },
      hybel: { navn: 'Hybelskap', nett: 'TN 3×400 V', hovedsikring: 25, jfb: '40 A / 30 mA', plassering: 'Hybelen, ved døra', notat: 'Mates fra kurs 9 i hovedskapet.', sort: 2 }
    },
    kurser: {
      k1: kurs('hoved', '1', 'Komfyr', 25, 4, 'bekreftet'), k2: kurs('hoved', '2', 'Kjøkken, stikk', 16, 2.5, 'bekreftet'),
      k3: kurs('hoved', '3', 'Stue, stikk og lys', 13, 1.5, 'bekreftet'), k4: kurs('hoved', '4', 'Vaskerom', 16, 2.5, 'bekreftet'),
      k5: kurs('hoved', '5', 'Bad, gulvvarme og lys', 16, 2.5, 'antatt'), k6: kurs('hoved', '6', 'Soverom', 13, 1.5, 'antatt', { jord: 'nei', notat: 'Gammelt anlegg uten jord i soverommene.' }),
      k7: kurs('hoved', '7', 'Varmtvannsbereder', 16, 2.5, 'bekreftet'), k8: kurs('hoved', '8', 'Kontor og gang oppe', 16, 1.5, 'antatt', { kar: 'B' }),
      k9: kurs('hoved', '9', 'Hybelskap', 25, 6, 'bekreftet'), k10: kurs('hoved', '10', 'Elbillader', 32, 6, 'planlagt'),
      h1: kurs('hybel', '1', 'Hybel, stikk og lys', 16, 2.5, 'antatt'), h2: kurs('hybel', '2', 'Hybel, kokeplate', 20, 4, 'antatt')
    },
    rom: {
      bod: rom('Bod', K, 0, 0, 3, 4.5), vaskerom: rom('Vaskerom', K, 3, 0, 3, 4.5, { notat: 'Sluk midt på gulvet.' }), kjellergang: rom('Kjellergang', K, 0, 4.5, 6, 3.5),
      hybel: rom('Hybel', K, 6, 0, 4, 8, { del: 'Utleiedel' }),
      kjokken: rom('Kjøkken', E1, 0, 0, 4, 3.5), gang: rom('Gang', E1, 4, 0, 2.5, 3.5), bad: rom('Bad', E1, 6.5, 0, 3.5, 5, { plan: { x: 6.5, y: 0, b: 3.5, d: 5, malt: true, hoyde: 2.2 } }),
      stue: rom('Stue', E1, 0, 3.5, 10, 4.5, { plan: { x: 0, y: 3.5, b: 10, d: 4.5, malt: true, hjorner: [[0, 3.5], [6.5, 3.5], [6.5, 5], [10, 5], [10, 8], [0, 8]] } }),
      sov1: rom('Soverom stort', E2, 0, 0, 4, 4), sov2: rom('Soverom lite', E2, 0, 4, 4, 4), gangoppe: rom('Gang oppe', E2, 4, 0, 2.5, 8),
      kontor: rom('Kontor', E2, 6.5, 0, 3.5, 4), gjest: rom('Gjesterom', E2, 6.5, 4, 3.5, 4, { plan: { x: 6.5, y: 4, b: 3.5, d: 4, malt: false } }),
      kaldtloft: { navn: 'Kaldtloft', etasje: 'Loft', del: 'Hoveddel', notat: 'Luke i gangen oppe. Ikke målt.' },
      terrasse: rom('Terrasse', 'Ute', 0, 8, 6, 3)
    },
    punkter: {
      p1: pkt('Komfyr', 'kjokken', 'Apparat', 'k1', 0.12, 0.4, { watt: 5200 }), p2: pkt('Stikk over benken', 'kjokken', 'Stikkontakt', 'k2', 0.4, 0.07, { watt: 1800, pos: { x: 0.4, y: 0.07, z: 1.15 } }),
      p3: pkt('Oppvaskmaskin', 'kjokken', 'Apparat', 'k2', 0.7, 0.08, { watt: 2100, pos: { x: 0.7, y: 0.08, z: 0.4 } }), p4: pkt('Taklys', 'kjokken', 'Lys', 'k3', 0.5, 0.5, { watt: 40 }),
      p5: pkt('Varmepumpe', 'stue', 'Varme', 'k3', 0.06, 0.4, { watt: 1100, pos: { x: 0.06, y: 0.4, z: 2.1 } }), p6: pkt('Stikk ved vinduet', 'stue', 'Stikkontakt', 'k3', 0.35, 0.92),
      p7: pkt('TV-stikk', 'stue', 'Stikkontakt', 'k3', 0.93, 0.7, { watt: 250 }), p8: pkt('Taklys', 'stue', 'Lys', 'k3', 0.4, 0.5, { watt: 60 }),
      p9: pkt('Gulvvarme', 'bad', 'Varme', 'k5', 0.5, 0.5, { watt: 900, bekreftet: false, pos: { x: 0.5, y: 0.5, z: 0 } }), p10: pkt('Speil med lys', 'bad', 'Lys', '', 0.9, 0.3, { pos: { x: 0.9, y: 0.3, z: 1.6 } }),
      p11: pkt('Vaskemaskin', 'vaskerom', 'Apparat', 'k4', 0.15, 0.15, { watt: 2200 }), p12: pkt('Tørketrommel', 'vaskerom', 'Apparat', 'k4', 0.4, 0.15, { watt: 2500 }),
      p13: pkt('Bereder 200 l', 'vaskerom', 'Vann', 'k7', 0.85, 0.15, { watt: 2000 }), p14: pkt('Sluk', 'vaskerom', 'Avløp', '', 0.5, 0.55, { pos: { x: 0.5, y: 0.55, z: 0 } }),
      p15: pkt('Bryter', 'gang', 'Bryter', 'k3', 0.1, 0.85, { styrer: ['p8'] }), p16: pkt('Stikk ved senga', 'sov1', 'Stikkontakt', 'k6', 0.08, 0.6, { bekreftet: false }), p17: pkt('Panelovn', 'sov2', 'Varme', 'k6', 0.5, 0.93, { watt: 800, bekreftet: false }),
      p18: { navn: 'Stikk bak skapet', romId: 'sov2', type: 'Stikkontakt', kursId: '', bekreftet: false, watt: null, notat: 'Kommer ikke til.' },
      t1: pkt('Støvsuger', 'bod', 'Annet', '', 0.2, 0.85, { notat: 'Henger på veggen.' }), t2: { navn: 'Esker på loftet', romId: 'kaldtloft', type: 'Annet', kursId: '', bekreftet: false, watt: null, notat: 'Julepynt, skiutstyr, telt' },
      p19: pkt('PC-plass', 'kontor', 'Stikkontakt', 'k8', 0.8, 0.12, { watt: 450, bekreftet: false }), p20: pkt('Taklys', 'kontor', 'Lys', 'k8', 0.5, 0.5, { bekreftet: false, watt: 30 }),
      p21: pkt('Kokeplate', 'hybel', 'Apparat', 'h2', 0.15, 0.1, { watt: 3000, bekreftet: false }), p22: pkt('Stikk ved senga', 'hybel', 'Stikkontakt', 'h1', 0.9, 0.7, { bekreftet: false }), p23: pkt('Utestikk', 'terrasse', 'Stikkontakt', 'k3', 0.3, 0.07)
    },
    uteplasser: {
      carport: { navn: 'Carport', type: 'carport', hoyde: 0, hjorner: [[10, 1.5], [13, 1.5], [13, 7], [10, 7]], rekkverk: [], stolper: [[12.9, 1.6], [12.9, 6.9]], farge: null, notat: '' }
    },
    apninger: {
      a1: apn(K, 'dør', 2, 8, 3, 8, 0, 2.1, 'Kjellerdør'), a2: apn(K, 'dør', 7, 8, 7.9, 8, 0, 2.1, 'Inngang hybel'), a3: apn(K, 'vindu', 8.4, 8, 9.6, 8, 1, 2), a4: apn(K, 'dør', 1, 4.5, 1.8, 4.5, 0, 2), a5: apn(K, 'dør', 4, 4.5, 4.9, 4.5, 0, 2),
      a6: apn(E1, 'dør', 4.7, 0, 5.7, 0, 0, 2.1, 'Inngangsdør'), a7: apn(E1, 'vindu', 1, 0, 2.6, 0, 1.05, 2.1), a8: apn(E1, 'vindu', 1, 8, 3.4, 8, 0.7, 2.1), a9: apn(E1, 'dør', 4.2, 8, 5.2, 8, 0, 2.1, 'Terrassedør'),
      a10: apn(E1, 'vindu', 7, 8, 9, 8, 0.7, 2.1), a11: apn(E1, 'åpning', 1.5, 3.5, 3, 3.5, 0, 2.2, 'Åpent mellom kjøkken og stue'), a12: apn(E1, 'dør', 4.8, 3.5, 5.7, 3.5, 0, 2.05), a13: apn(E1, 'dør', 6.5, 1.5, 6.5, 2.4, 0, 2.05), a14: apn(E1, 'vindu', 10, 2, 10, 2.8, 1.4, 2),
      a15: apn(E2, 'vindu', 0, 1.2, 0, 2.6, 0.9, 2.1), a16: apn(E2, 'vindu', 1.2, 8, 2.8, 8, 0.9, 2.1), a17: apn(E2, 'dør', 4, 2.5, 4, 3.4, 0, 2.05), a18: apn(E2, 'dør', 4, 4.6, 4, 5.5, 0, 2.05), a19: apn(E2, 'dør', 6.5, 2.5, 6.5, 3.4, 0, 2.05), a20: apn(E2, 'dør', 6.5, 4.6, 6.5, 5.5, 0, 2.05),
      a21: apn(E2, 'vindu', 10, 1, 10, 2.4, 0.9, 2.1), a22: apn(E2, 'vindu', 7.5, 8, 9.1, 8, 0.9, 2.1)
    },
    saker: {
      s1: {
        tittel: 'Sikringen til vaskerommet går av og til', system: 'El', alvor: 'høy', status: 'pågår', romId: 'vaskerom', opprettet: siden(40), oppdatert: siden(6),
        symptom: 'Kurs 4 går når vaskemaskin og tørketrommel er på samtidig.', nesteSteg: 'Kjør maskinene hver for seg en uke og se om det gjentar seg.',
        hypoteser: [{ id: 'x1', tekst: 'For mye last på én kurs', status: 'bekreftet' }, { id: 'x2', tekst: 'Feil i varmeelementet på vaskemaskinen', status: 'åpen' }],
        logg: [{ id: 'l1', dato: siden(40), type: 'Observasjon', tekst: 'Gikk da begge sto på.' }, { id: 'l2', dato: siden(6), type: 'Måling', tekst: 'Leste av 20 A med begge på.' }]
      },
      s2: { tittel: 'Fuktmerke i taket på gjesterommet', system: 'Fukt', alvor: 'middels', status: 'åpen', romId: 'gjest', symptom: 'Gul ring på størrelse med en tallerken.', nesteSteg: 'Se på undertaket fra loftet neste gang det regner.', hypoteser: [{ id: 'x3', tekst: 'Utett rundt lufterøret', status: 'åpen' }], logg: [], opprettet: siden(15), oppdatert: siden(15) },
      s3: { tittel: 'Dryppende kran på badet', system: 'VVS', alvor: 'lav', status: 'løst', romId: 'bad', symptom: 'Drypper hele natta.', nesteSteg: '', hypoteser: [], logg: [{ id: 'l3', dato: siden(80), type: 'Tiltak', tekst: 'Byttet pakning.' }], opprettet: siden(95), oppdatert: siden(80) }
    },
    vedlikehold: {
      v1: jobb('Rense takrennene', 'Tak', 1, 'år', 11, 300), v2: jobb('Bytte filter i varmepumpa', 'Varme og ventilasjon', 3, 'måneder', null, 100, { romId: 'stue' }), v3: jobb('Teste røykvarslerne', 'El og brann', 6, 'måneder', null, 170),
      v4: jobb('Male sørveggen', 'Utvendig', 8, 'år', 6, 1500, { notat: 'Rød, to strøk.' }), v5: jobb('Rense sluk', 'Vann og avløp', 2, 'måneder', null, 20, { romId: 'bad' }), v6: jobb('Kontroll av pipa', 'El og brann', 4, 'år', null, null, { forslag: true }),
      v7: { engang: true, tittel: 'Byttet kjøkkenbatteri', kategori: 'Vann og avløp', romId: 'kjokken', historikk: [{ id: 'h2', dato: siden(210), notat: 'Gjorde det selv.', kostnad: 1890 }] }
    },
    plan: {},
    nett: {
      n1: { navn: 'Fiberboks', type: 'Fiberboks', forelderId: '', kobling: '', romId: 'kjellergang', merke: '', status: 'bekreftet', notat: '', sort: 1, pos: { x: 0.08, y: 0.5, z: 1.5 } },
      n2: { navn: 'Ruter', type: 'Ruter', forelderId: 'n1', kobling: 'kabel', romId: 'kjellergang', merke: '', status: 'bekreftet', notat: '', sort: 1, pos: { x: 0.18, y: 0.5, z: 1.5 } },
      n3: { navn: 'Node i stua', type: 'Wifi-node', forelderId: 'n2', kobling: 'kabel', romId: 'stue', merke: '00:01', status: 'bekreftet', notat: '', sort: 1, pos: { x: 0.9, y: 0.85, z: 0.9 } },
      n4: { navn: 'Node på kontoret', type: 'Wifi-node', forelderId: 'n3', kobling: 'wifi', romId: 'kontor', merke: '00:02', status: 'bekreftet', notat: 'Bør få kabel.', sort: 2, pos: { x: 0.2, y: 0.2, z: 1 } },
      n5: { navn: 'PC på kontoret', type: 'PC', forelderId: 'n4', kobling: 'kabel', romId: 'kontor', merke: '', status: 'bekreftet', notat: '', sort: 3, pos: { x: 0.8, y: 0.2, z: 0.7 } },
      n6: { navn: 'TV i stua', type: 'TV og media', forelderId: 'n3', kobling: 'kabel', romId: 'stue', merke: '', status: 'antatt', notat: '', sort: 4 },
      n7: { navn: 'Node i gangen oppe', type: 'Wifi-node', forelderId: 'n3', kobling: 'wifi', romId: 'gangoppe', merke: '00:03', status: 'antatt', notat: '', sort: 5 },
      n8: { navn: 'Bærbar PC', type: 'PC', forelderId: 'n4', kobling: 'wifi', romId: '', merke: '', status: 'bekreftet', notat: 'Flyttes rundt.', sort: 6 }
    },
    nettmal: {
      m1: mal('Stue', 'stue', -46, '00:01', 2.8, 540, 420), m2: mal('Kontor', 'kontor', -51, '00:02', 17.4, 180, 120), m3: mal('Hybel', 'hybel', -68, '00:01', 9.1, 60, 35), m4: mal('Soverom stort', 'sov1', -67, '00:01', 6.2, 150, 90),
      m5: mal('Bilen i oppkjørselen', '', -81, '00:01', 22, 12, 6)
    },
    dokumenter: {
      d1: { tittel: 'Samsvarserklæring, nytt sikringsskap', kategori: 'Samsvarserklæring', dato: (iaar - 4) + '-05-12', romId: 'kjellergang', sakId: '', lenke: 'https://example.com/samsvar', notat: 'Oppdiktet eksempel.' },
      d2: { tittel: 'Kvittering kjøkkenbatteri', kategori: 'Kvittering', dato: siden(210), romId: 'kjokken', sakId: '', lenke: 'https://example.com/kvittering', notat: '' },
      d3: { tittel: 'Bruksanvisning varmepumpe', kategori: 'Bruksanvisning', dato: idag, romId: 'stue', sakId: '', lenke: 'https://example.com/varmepumpe', notat: '' }
    }
  };
}
