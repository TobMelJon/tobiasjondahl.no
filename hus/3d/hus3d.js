/* 3D-visningen av huset. Avtalen står i hus/DATAMODELL.md. Modulen leser data og tegner, og endrer aldri noe selv.
   modell.js regner ut geometrien, bygg.js lager flatene, merker.js tegner punktene, styring.js flytter kameraet. */
import { BufferGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, Float32BufferAttribute, Group, HemisphereLight, InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, Quaternion, Raycaster, Scene, ShapeUtils, SphereGeometry, Vector2, Vector3, WebGLRenderer } from './vendor/three.js';
import { inni, lesHus, liste, naermest, plasser, takHoyde, tall, UTE, uteSomRom, utvid } from './modell.js';
import { byggHus, byggTomt } from './bygg.js';
import { KURSFARGER, Merker } from './merker.js';
import { lagStyring, POL } from './styring.js';
import { spillRundtur } from './rundtur.js';
import { lagSolkart, solbryter, soldag, tid as soltid } from './solkart.js';
import { settSammen } from './bildefil.js';
import { kursvei, streker } from './ledning.js';
import { lagStikk } from './stikk.js';
import { bakVeggene } from './bakvegg.js';
import { gavlakse, klipp, nyttPlan, snittbryter, stykke, utenforVegg } from './snitt.js';
import { dagsplan, spillDogn } from './dogn.js';
import { lagVarmegulv } from './varmegulv.js';
import { bakFjell, dagsbane, himmelnavn, innst, kl, nesteOpp, solPos, synlig } from './sol3d.js';
import { STIL } from './stil.js';
import { moblerEtasje } from './mobler.js';
import { lagGange, OYE } from './gange.js';
import { kanter, kle, UTSEENDER, AARSTIDER, aarstidNaa } from './utseende.js';

export { UTSEENDER };

const LYST = {
  ytter: '#f7f5f0', indre: '#fbfaf6', snitt: '#4b525c', ramme: '#ffffff', dor: '#b98f63', ytterdor: '#f3f1ec', glass: '#9cc3d6', plate: '#d9d3c7', dekke: '#e9e6de',
  gulv: '#dcc7a6', gulvUtleie: '#cbcbb4', flis: '#d8dcdb', lyst: '#e4d6bf', skifer: '#aeb1b3', betong: '#c9c7c2', flisUtleie: '#cdd6cf', tak: '#7f7a76', takkant: '#f4f1ea', ute: '#c0a680', uteKant: '#b39873',
  tomtBilde: '#c9d1bf', rute: 'rgba(255,255,255,.4)', skrift: 'rgba(52,62,48,.62)', tomtKant: '#cdb48d', stikke: '#c79a63', snor: '#c8503c', bordskygge: 0.4, merkeTom: '#ffffff',
  tre: '#a98a66', betong: '#c9c8c4', pipetopp: '#5b6068', himmel: 2.15, sol: 1.75, valgt: '#1d4f91', valgtGulv: '#9dbbe2', kurs: '#f2b134', lys: { ok: '#7fc79d', warn: '#ecc56c', crit: '#e58a7f' }, sak: '#e58a7f'
};
const MORKT = {
  ...LYST, mork: true, snitt: '#262b33', glass: '#7fa9bd', tomtBilde: '#5d6a5a', rute: 'rgba(255,255,255,.13)', skrift: 'rgba(235,240,230,.62)', tomtKant: '#7d6748',
  bordskygge: 0.75, merkeTom: '#f4f1ea', himmel: 1.75, sol: 1.5, valgt: '#4f8fe0'
};
const EL = { Vann: 0, Avløp: 0, Ventilasjon: 0, Smarthus: 0, Annet: 0 };
const erEl = t => EL[t] !== 0;
const ALVOR = ['kritisk', 'høy', 'middels', 'lav'];
const snittAv = l => (Math.min(...l) + Math.max(...l)) / 2;
const nb = v => String(Math.round(v * 10) / 10).replace('.', ',');
const RAD = Math.PI / 180, FOV = 24;
const mjuk = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const signal = dbm => (!tall(dbm) ? null : dbm >= -60 ? 'ok' : dbm >= -70 ? 'warn' : 'crit');
const lagEl = (tag, klasse, tekst) => { const e = document.createElement(tag); if (klasse) e.className = klasse; if (tekst != null) e.textContent = tekst; return e; };
const antall = (n, en, flere) => `${n} ${n === 1 ? en : flere}`;

/* Himmelen etter hvor høyt sola står: øverst, midt på og ved horisonten. */
const HIMMEL = [[-14, '#0a1220', '#101c30', '#1a2a44'], [-6, '#1c2b4a', '#3b4c74', '#8a6f7c'], [-1, '#43618f', '#8f9fbc', '#eeb58a'], [5, '#769dcb', '#b4cbe2', '#f6d9b4'], [16, '#83aedb', '#bcd6ec', '#ecf1f2'], [90, '#7aabdf', '#b5d3ee', '#e9f1f7']];
function himmelfarge(alt, mork) {
  const i = Math.max(1, HIMMEL.findIndex(q => q[0] >= alt)), a = HIMMEL[i - 1], b = HIMMEL[i], t = Math.max(0, Math.min(1, (alt - a[0]) / (b[0] - a[0]))), f = k => { const c = new Color(a[k]).lerp(new Color(b[k]), t); return '#' + (mork ? c.lerp(new Color('#12161c'), 0.45) : c).getHexString(); };
  return `linear-gradient(${f(1)} 0,${f(2)} 26%,${f(3)} 55%)`;
}

export function lagHus3d(element, { data, onVelg, onMaalt, onEtasje, onLys, onSkap, onPlasser, onPlass, onBilder, rein, vinkel = 'bakke', onTapt, naa, utseende, ferd: ferd0 } = {}) {
  let dogn = null, dognTid = 0, solvalg = '', solkart = null;
  const ekteKlokke = typeof naa === 'function' ? naa : () => Date.now(), klokke = () => (dogn ? dognTid : solvalg ? soldag(solvalg, ekteKlokke()) : ekteKlokke());
  const rot = lagEl('div', 'h3d'), stil = lagEl('style'); stil.textContent = STIL;
  const flate = lagEl('canvas', 'h3d-flate'); flate.tabIndex = 0; flate.setAttribute('role', 'application');
  flate.setAttribute('aria-label', '3D-modell av huset. Piltaster snur, pluss og minus zoomer, 0 nullstiller. Tabulator går gjennom rommene.');
  const navnelag = lagEl('div', 'h3d-navn'), melding = lagEl('p', 'h3d-melding'); melding.setAttribute('role', 'status'); melding.hidden = true;
  const om = lagEl('details', 'h3d-om'), tilbake = lagEl('button', 'h3d-tilbake', 'Nullstill visning'); tilbake.type = 'button'; tilbake.hidden = true; om.hidden = true;
  const tomt = lagEl('div', 'h3d-tomt'); tomt.hidden = true;
  const solvelger = solbryter(v => settSolkart(v));
  const snittet = snittbryter(ny => { flyttSnitt(); if (ny) { rort = false; tilbake.hidden = true; gaTil(utsyn(), true); } }), snittplan = nyttPlan();
  const vippefelt = lagEl('label', 'h3d-vipp', ''), vippe = lagEl('input'); Object.assign(vippe, { type: 'range', min: '0', max: '1', step: '0.01', value: '0' }); vippe.setAttribute('aria-label', 'Vipp kartet til 3D'); vippefelt.append(lagEl('span', '', 'Kart'), vippe, lagEl('span', '', '3D')); vippefelt.hidden = true;
  /* gå inne: rommet man står i, og de andre i etasjen */
  const hvor = lagEl('div', 'h3d-hvor'), hvorNavn = lagEl('label'), hvorValg = lagEl('select'), hvorLys = lagEl('button', 'h3d-lysknapp', 'Lys'); hvorLys.type = 'button'; hvorNavn.append(lagEl('span', '', 'Du står i'), hvorValg); hvor.append(hvorNavn, hvorLys); hvor.hidden = true;
  rot.append(stil, flate, navnelag, vippefelt, snittet.felt, solvelger.felt, hvor, melding, tomt, om, tilbake); element.append(rot);

  let R;
  try { R = new WebGLRenderer({ canvas: flate, antialias: true, alpha: true, powerPreference: 'default' }); }
  catch {
    flate.remove(); navnelag.remove(); om.remove(); tilbake.remove(); melding.remove(); tomt.hidden = false;
    tomt.append(lagEl('h2', '', 'Kan ikke vise huset i 3D her'), lagEl('p', '', 'Nettleseren har ikke støtte for 3D-grafikk (WebGL), eller den er slått av. Prøv en annen nettleser eller enhet. Resten av husappen virker som før.'));
    const ingen = () => {}; return { oppdater: ingen, settEtasje: ingen, settLag: ingen, settKurs: ingen, velg: ingen, stopp() { rot.remove(); } };
  }

  /* ---------- tilstand ---------- */
  const mobil = matchMedia('(pointer:coarse)').matches || Math.min(screen.width, screen.height) < 600;
  const roligMq = matchMedia('(prefers-reduced-motion: reduce)'), morkMq = matchMedia('(prefers-color-scheme: dark)');
  const rolig = () => roligMq.matches;
  const erMork = () => { const t = document.documentElement.dataset.theme; return t === 'dark' || (t !== 'light' && morkMq.matches); };
  const lag = { el: false, nett: false, saker: false, tak: true, sol: false, spreng: false, mobler: false };
  /* skjermpunkter øverst og nederst som er dekket av knappene til appen */
  const kant = { topp: 0, bunn: 0, kort: 0 };
  const kam = { az: 0.55, pol: 1.12, dist: 30, x: 0, y: 1, z: 0, fov: FOV };
  /* Hvordan man beveger seg: 'snu' rundt huset, 'kart' rett ned, eller 'gaa' inne i øyehøyde. */
  let ferd = ['kart', 'gaa', 'snitt'].includes(ferd0) ? ferd0 : 'snu', gaar = null, vipp = 0;
  let U = UTSEENDER[utseende] || UTSEENDER.naturtro;
  let aarstid = '';
  const farger = () => ({ ...(erMork() && !U.flate ? MORKT : LYST), ...U.F, ...(!U.flate && AARSTIDER[aarstid]) });
  let D = {}, H = null, F = farger(), B = null, T = null, geoNokkel = '', etasje = null, kursId = null, valgt = null, stoppet = false, tapt = false;
  /* Den som har gått her før, trenger ikke forklaringen */
  let gaatt = false; try { gaatt = localStorage.getItem('hus.3d.gaatt') === '1'; } catch { /* privat vindu */ }
  let baand = null; const maalnavn = lagEl('span', 'h3d-maal'); maalnavn.hidden = true;
  let storrelse = 20, liten = false, bredde = 0, hoyde = 0, raf = 0, bev = null, rort = false, merkeliste = [], etiketter = new Map(), punktInfo = new Map(), solInfo = null, solTid = 0, tregt = 0, grovt = 0, vant = 0, raske = 0, finTid = 0, forrigeTid = 0, sfaere = 10;

  R.shadowMap.enabled = true; R.shadowMap.autoUpdate = false;
  const scene = new Scene(), kamera = new PerspectiveCamera(FOV, 1, 0.5, 200), himmel = new HemisphereLight('#ffffff', '#cfcbc4', 1.7), sol = new DirectionalLight('#fff4e4', 2);
  sol.castShadow = true; sol.shadow.mapSize.set(mobil ? 1536 : 2048, mobil ? 1536 : 2048); sol.shadow.bias = -0.0006; sol.shadow.normalBias = 0.04; sol.shadow.radius = 5;
  scene.add(himmel, sol, sol.target);
  const husrot = new Group(), pynt = new Group(), solrot = new Group(); scene.add(husrot, pynt, solrot);
  const merker = new Merker(husrot, F), stråle = new Raycaster(), v3 = new Vector3();
  const pyntRydd = [], solRydd = [];
  const tomListe = l => { for (const x of l) x.dispose(); l.length = 0; };

  /* ---------- tegning, bare når noe er endret ---------- */
  const be = () => { if (!raf && !stoppet && !tapt) raf = requestAnimationFrame(tegn); };
  function tegn(t) {
    raf = 0; if (stoppet || !bredde || !hoyde) return;
    if (bev) steg(t); if (gaar) gaaSteg(t); if (svinger.size) svingSteg(t);
    const dt = t - forrigeTid; forrigeTid = t;
    /* Henger enheten etter mens noe beveger seg, tegnes det grovere, og skarpt igjen når det står stille. */
    /* To trinn. Trinnet huskes, så neste bevegelse begynner der den forrige endte, og ikke med å hakke. */
    if (dt < 400) {
      tregt = dt > 34 ? tregt + 1 : Math.max(0, tregt - 1); raske = grovt && dt < 20 ? raske + 1 : 0; if (!grovt && vant && dt < 60 + vant * 60) { grovt = vant; opplosning(); }
      if (tregt > 4 && grovt < 2) { grovt++; vant = grovt; tregt = 0; opplosning(); } else if (raske > 90) { vant = grovt - 1; raske = 0; }
    }
    if (grovt) { clearTimeout(finTid); finTid = setTimeout(() => { grovt = 0; tregt = 0; opplosning(); be(); }, 220); }
    holdUte(); overBakken(); settKamera(); visVidde(); const px = piksler(); liten = px < 38; navnelag.classList.toggle('liten', liten);
    for (const m of merker.liste) { m.loft = loft(m.rom); const q = sideAv(m.rom); m.lx = q.x || 0; m.lz = q.z || 0; }
    for (const m of merker.liste) if (m.dyk) m.dy = m.dyk * Math.min(m.rom.plan.d * px * 0.36, Math.max(25, Math.min(45, px * (liten ? 0.95 : 1.1))));
    tykk.value = 4.2 * Math.tan(kamera.fov * RAD / 2) / hoyde; storrelse = Math.max(kursId ? 26 : 20, Math.min(34, px * 0.46)); const kl = merker.klynger = klynger(); plasserNavn(px); plasserMaal(); merker.oppdater(bredde, hoyde, storrelse, kl);
    R.render(scene, kamera); if (avfall) { avfall.forEach(x => x.dispose()); avfall = null; } if (bev || svinger.size || (gaar && gaar.igang)) be();
  }
  function opplosning() { /* snittflata har ingen kantutjevning, så der tegnes det finere */ const k = Math.min(Math.max(devicePixelRatio || 1, ferd === 'snitt' ? 1.75 : 1), 2), n = Math.max(bredde * hoyde, 1), maks = [3.2e6, Math.min(0.9e6, n * 1.7), Math.min(0.6e6, n)][grovt]; R.setPixelRatio(Math.min(k, Math.max(0.75, Math.sqrt(maks / n)))); R.setSize(bredde, hoyde, false); }
  function settKamera() {
    if (gaar) {
      const p = husrot.position, c = Math.cos(gaar.se), y = gaar.y + p.y; kamera.position.set(gaar.x + p.x, y, gaar.z + p.z); kamera.up.set(0, 1, 0); kamera.lookAt(gaar.x + p.x - Math.sin(gaar.az) * c, y + Math.sin(gaar.se), gaar.z + p.z - Math.cos(gaar.az) * c);
      kamera.fov = synsvinkel(bredde, hoyde); kamera.near = 0.06; kamera.far = sfaere * 6; kamera.aspect = bredde / hoyde; kamera.updateProjectionMatrix(); kamera.updateMatrixWorld(); return;
    }
    /* Smalere synsfelt på lengre avstand gir samme størrelse og flatere bilde. kam.dist regnes som ved vanlig synsfelt. */
    const s = Math.sin(kam.pol), av = kam.dist * Math.tan(FOV * RAD / 2) / Math.tan(kam.fov * RAD / 2); kamera.fov = kam.fov; kamera.position.set(kam.x + Math.sin(kam.az) * s * av, kam.y + Math.cos(kam.pol) * av, kam.z + Math.cos(kam.az) * s * av);
    kamera.up.set(0, 1, 0); kamera.lookAt(kam.x, kam.y, kam.z); kamera.near = Math.max(0.3, av - sfaere * 2.5); kamera.far = av + sfaere * 4; kamera.aspect = bredde / hoyde; kamera.updateProjectionMatrix(); kamera.updateMatrixWorld();
  }
  /* Kameraet skal heller ikke under bakken */
  function overBakken() { if (gaar || !T || kam.pol < 1.35) return; const p = husrot.position, s = Math.sin(kam.pol), min = T.mark(kam.x + Math.sin(kam.az) * s * kam.dist - p.x, kam.z + Math.cos(kam.az) * s * kam.dist - p.z) + p.y + 1.2; if (kam.y + Math.cos(kam.pol) * kam.dist < min) kam.pol = Math.acos(Math.max(-1, Math.min(1, (min - kam.y) / kam.dist))); }
  /* Sett ovenfra er tomta en plate. Nede ved bakken fortsetter den til horisonten. */
  function visVidde() { if (!T || !T.vidde) return; const t = gaar ? 1 : sprengt() || aktiv() >= 0 || !H.ramme ? 0 : Math.max(0, Math.min(1, (kam.pol - 1.3) / 0.14)), m = T.vidde.material; T.vidde.visible = t > 0; T.side.visible = t < 1; m.opacity = t * t * (3 - 2 * t); if (T.skyer) { const k = lag.sol && solInfo ? Math.max(0, Math.min(1, (solInfo.p.alt + 4) / 12)) : U.natt ? 0.4 : F.mork ? 0.16 : 1; T.skyer.visible = t > 0 && k > 0 && !U.flate; T.skyer.material.opacity = t * k * 0.9; } const tett = t >= 1; if (m.transparent === tett) { m.transparent = !tett; m.needsUpdate = true; } if (t > 0) { kamera.near = gaar ? 0.06 : Math.min(kamera.near, 1.5); kamera.far = 700 + kam.dist * 1.2; kamera.updateProjectionMatrix(); } }
  /* Kameraet skal ikke inn i huset: utenfra holdes det utenfor vegger og tak, og sett ovenfra over veggene. */
  function holdUte() {
    if (gaar || !H.husramme || (bev && bev.til) || sprengt() || kam.fov < 20) return; const r = H.husramme, p = husrot.position, a = aapenEtasje(), s = Math.sin(kam.pol), d = [Math.sin(kam.az) * s, Math.cos(kam.pol), Math.cos(kam.az) * s];
    const luft = 1.1, y1 = (a ? a.gulv + a.H : H.tak ? H.tak.topp + H.tak.tykk : 3) + p.y + luft * 0.6, b = [[r.x0 + p.x - luft, r.x1 + p.x + luft], [-1e3, y1], [r.y0 + p.z - luft, r.y1 + p.z + luft]], m = [kam.x, kam.y, kam.z];
    if (m.some((v, i) => v < b[i][0] || v > b[i][1])) { const k = m.map((v, i) => v + d[i] * kam.dist); if (k.some((v, i) => v < b[i][0] || v > b[i][1])) return; }
    let ut = Infinity; for (let i = 0; i < 3; i++) if (Math.abs(d[i]) > 1e-4) ut = Math.min(ut, ((d[i] > 0 ? b[i][1] : b[i][0]) - m[i]) / d[i]); if (ut > 0 && kam.dist < ut) kam.dist = ut;
  }
  /* Inne: vid nok i bredden på høykant, men ikke så vid at rommet strekkes */
  const synsvinkel = (w, h) => (w > h ? 58 : 84), senk = () => (bredde > hoyde ? -0.06 : -0.2);
  const piksler = () => gaar ? 62 : hoyde / (2 * Math.tan(FOV * RAD / 2) * kam.dist);

  /* ---------- bygging ---------- */
  /* Hvor mye det lyser i et rom, fra 0 til 1. Er lyset kjent, brukes det. Ellers lyser alle rom: fullt der det er lyspunkt, og litt svakere og ulikt i resten.
     Dataene mangler ofte lyspunkter, og da skal ikke huset stå mørkt. */
  const lysStyrt = new Map(); let medLampe = new Set(), tent = false;
  const erTent = id => tent && lysniva(id) > 0;
  const lysniva = id => { if (lysStyrt.has(id)) return lysStyrt.get(id); if (medLampe.has(id)) return 1; let n = 7; for (const c of String(id)) n = (n * 31 + c.charCodeAt(0)) % 9973; return 0.5 + 0.38 * (n % 97) / 96; };
  /* Lyset er endret: bare farger og lysflekker lages på nytt. */
  function nyttLys() { tennLamper(); lyssett(); fargelegg(); }
  /* onLys svarer true når den tar seg av bryteren. Ellers slår modellen lyset av og på hos seg selv. */
  function bryter(romId, punktId, paa = !lysniva(romId), id = null) { if (onLys && onLys({ rom: romId, punkt: punktId || null, id, paa })) return; lysStyrt.set(romId, paa ? 1 : 0); nyttLys(); }
  hvorLys.addEventListener('click', () => { if (gaar) bryter(gaar.rom.id); });
  /* Tall per rom, for eksempel varme eller strøm: farge på gulvet og tekst under navnet. */
  let romtall = null, brytere = null; const VARMEFARGER = [[15, '#3f6fd1'], [18, '#4aa3d8'], [21, '#58b368'], [23, '#e6b13c'], [26, '#d9502f']];
  function varmefarge(g) { const i = VARMEFARGER.findIndex(q => q[0] >= g), a = VARMEFARGER[i < 0 ? 4 : Math.max(0, i - 1)], b = VARMEFARGER[i < 0 ? 4 : i]; return new Color(a[1]).lerp(new Color(b[1]), a === b ? 0 : (g - a[0]) / (b[0] - a[0])); }
  const watt = w => (w >= 1000 ? `${nb(w / 1000)} kW` : `${Math.round(w)} W`);
  /* Et døgn: egen klokke, sola etter dagens dato og lys etter en oppdiktet plan (dogn.js) */
  function settDogn(paa) {
    if (!paa === !dogn) return; if (!paa) { dogn.stopp(); dogn = null; lysStyrt.clear(); nyttLys(); visMelding(); if (!rort) gaTil(utsyn(), false); return; }
    const inn = innst((D.meta || {}).sol), d = new Date(ekteKlokke()); d.setHours(0, 0, 0, 0); const null0 = d.getTime(), alt = m => solPos(null0 + m * 60000, inn.lat, inn.lon).alt; let opp = null, ned = null;
    for (let m = 5; m < 1440; m += 5) { const a = alt(m - 5) > -0.833, c = alt(m) > -0.833; if (!a && c) opp = m; if (a && !c) ned = m; }
    dogn = { stopp() {} }; let sistLys = ''; dognTid = null0 + 360 * 60000;
    if (solTid) { clearInterval(solTid); solTid = 0; }
    dogn = spillDogn(rot, dagsplan(H.rom.filter(r => r.etasje !== UTE), opp, ned, alt(720) > 0), { rolig, vis(m, { lys }) {
      dognTid = null0 + m * 60000; const n = JSON.stringify(lys); if (n !== sistLys) { sistLys = n; lysStyrt.clear(); for (const k in lys) lysStyrt.set(k, lys[k]); if (U.lamper) tennLamper(); } lyssett(); fargelegg(); be();
    } }); if (!rort) gaTil(utsyn(), false);
  }
  /* Solkartet. Det regnes når det vises første gang, og på nytt når huset eller dagen er en annen. */
  const solklar = () => lag.sol && !dogn && ferd === 'snu' && etasje == null && !sprengt() && !!H.ramme && !!(solInfo && solInfo.kjent);
  function settSolkart(v) { if (solvalg === v) return; solvalg = v; lyssett(); if (!rort) gaTil(utsyn(), true); fargelegg(); }
  function visSolkart() {
    const paa = solklar(); solvelger.felt.hidden = !paa; rot.dataset.solkart = paa ? '1' : ''; const n = paa && solvalg ? [solvalg, solvalg === 'dag' ? new Date(klokke()).toDateString() : '', geoNokkel, lag.tak].join('|') : '';
    if (n !== (solkart ? solkart.n : '')) { if (solkart) { solkart.gruppe.removeFromParent(); solkart.rydd.forEach(x => x.dispose()); solkart = null; } if (n) { const i = innst((D.meta || {}).sol); solkart = { ...lagSolkart(H, T, B.terreng, klokke(), i), n }; } }
    if (solkart && solkart.gruppe.parent !== T.gruppe) T.gruppe.add(solkart.gruppe); solvelger.vis(solvalg, solkart && solkart.maks);
  }
  /* Snittet: aksen i planen, hvor det står nå, og om noe er bak det (altså synlig) */
  let snittC = 0, snittRaf = 0; const snitter = () => ferd === 'snitt' && !!H.ramme && !!H.husramme, snittakse = () => { const g = gavlakse(H); return snittet.tilstand.fra === 'gavl' ? g : g === 'x' ? 'y' : 'x'; };
  const bakSnitt = (x, z) => !snitter() || (snittakse() === 'x' ? x : z) < snittC - 0.02, treffBak = q => { const p = husrot.position; return bakSnitt(q.point.x - p.x, q.point.z - p.z); };
  function stillSnitt() {
    if (!snitter()) return; const a = snittakse(), r = H.husramme, [fra, til] = a === 'x' ? [r.x1, r.x0] : [r.y1, r.y0], p = husrot.position; snittC = utenforVegg(H.etasjer, a, fra - 0.05 + (til - fra) * snittet.tilstand.del);
    snittplan.normal.set(a === 'x' ? -1 : 0, 0, a === 'x' ? 0 : -1); snittplan.constant = snittplan.u.snittK.value = snittC + (a === 'x' ? p.x : p.z); const u = 1.2; snittplan.u.snittR.value = [r.x0 + p.x - u, r.x1 + p.x + u, r.y0 + p.z - u, r.y1 + p.z + u]; if (T.grop) T.grop.visible = true; R.localClippingEnabled = true; klipp(B.rot, snittplan, U.snitt || F.snitt); for (const e of B.etasjer) for (const m of [e.lysMat, e.glassMat]) if (m) { m.clippingPlanes = [snittplan]; m.needsUpdate = true; }
  }
  function flyttSnitt() { stillSnitt(); R.shadowMap.needsUpdate = true; be(); if (!snittRaf) snittRaf = requestAnimationFrame(() => { snittRaf = 0; if (!stoppet && snitter()) fargelegg(); }); }
  let romStille = false;
  /* Varmekartet: gulvene bytter til bildet med cellene, og får sine egne tilbake etterpå */
  let varmeinn = null, varmegulv = null;
  function gulvene(paa) {
    if (varmegulv && (!varmeinn || varmegulv.B !== B || varmegulv.inn !== varmeinn)) { if (varmegulv.B === B) for (const q of B.romflater.values()) if (q.egen) q.mesh.material = q.egen; varmegulv.rydd.forEach(x => x.dispose()); varmegulv = null; }
    if (varmeinn && !varmegulv) varmegulv = { ...lagVarmegulv(B, varmeinn, mobil), B, inn: varmeinn };
    for (const q of B.romflater.values()) { if (!q.mesh || !q.rom) continue; const m = paa && varmegulv && varmegulv.mat(q.rom.etasje); q.egen ||= q.mesh.material; if (q.mesh.material !== (m || q.egen)) q.mesh.material = m || q.egen; if (m && !!m.clippingPlanes !== snitter()) { m.clippingPlanes = snitter() ? [snittplan] : null; m.needsUpdate = true; } }
  }
  function settTall(l, f, gyldig = tall, stille = false) { const n = Object.entries(l || {}).filter(([, v]) => gyldig(v)); romtall = n.length ? new Map(n.map(([k, v]) => [k, f(v)])) : null; romStille = !!romtall && (stille || [...romtall.values()].some(q => q.stille)); tennHuset(); fargelegg(); }
  /* Tenn vinduer, gulv og lamper etter lysnivået. Bygger ingenting på nytt. */
  function tennHuset() {
    const inne = !!aapenEtasje(), f = new Color(), mork = new Color('#1b2740'), varm = new Color('#ffb452'), lys = new Color('#ffd58c'), ute = new Color('#4d6390');
    for (const e of B.etasjer) if (e.glassLys) {
      e.glassLys.material = tent ? e.lysMat : e.glassMat; if (!tent) continue; e.lysMat.userData.op = inne ? 0.5 : 0.88; if (!(e.t > 0.01)) e.lysMat.opacity = e.lysMat.userData.op;
      const g = e.glassLys.geometry, y = g.getAttribute('position'), c = new Float32Array(y.count * 3);
      for (const v of e.vinduer) { let a = Infinity, b = -Infinity; for (let i = v.fra; i < v.til; i++) { a = Math.min(a, y.getY(i)); b = Math.max(b, y.getY(i)); } const n = lysniva(v.rom); for (let i = v.fra; i < v.til; i++) { if (inne) f.copy(ute); else f.copy(mork).lerp(new Color().copy(varm).lerp(lys, (y.getY(i) - a) / (b - a || 1)), n ? 0.28 + 0.72 * n : 0); f.toArray(c, i * 3); } }
      g.setAttribute('color', new Float32BufferAttribute(c, 3));
    }
    if (!U.flate) for (const q of B.romflater.values()) { const n = tent && !q.bareMerket && q.rom.etasje !== UTE ? lysniva(q.rom.id) : 0; q.glod = n ? new Color('#ffb262').multiply(q.farge).multiplyScalar(0.3 * n) : null; }
    for (const x of lamper) x.mesh.visible = tent && !romtall;
  }
  /* Lampene om kvelden: en liten kule der lyspunktet er, og lyset det kaster på gulvet i rommet. De uten plassering lyser midt i rommet. */
  let lamper = [];
  function tennLamper() {
    medLampe = new Set(liste(D.punkter).filter(p => p.type === 'Lys' && p.romId && !p.uteplassId).map(p => p.romId));
    for (const x of lamper) { x.mesh.parent && x.mesh.parent.remove(x.mesh); x.rydd.forEach(r => r.dispose()); } lamper = []; if (!U.lamper) return;
    const per = new Map(); for (const m of merkeliste) if (m.slag === 'punkt' && m.type === 'Lys' && etasjeTil(m.rom) >= 0) { const i = m.rom.uteplass && m.rom.fast ? -1 : etasjeTil(m.rom); if (!per.has(i)) per.set(i, []); per.get(i).push(m); }
    /* rom uten lyspunkt i dataene lyser fra midten, uten at det tegnes en lampe */
    for (const r of H.rom) { const i = etasjeTil(r); if (i < 0 || r.uteplass || medLampe.has(r.id) || !r.form) continue; if (!per.has(i)) per.set(i, []); per.get(i).push({ rom: r, x: r.midt.x, z: r.midt.y, uplassert: true, usynlig: !(lag.mobler && r.areal > 5) }); }
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), l = g.createRadialGradient(64, 64, 0, 64, 64, 64); l.addColorStop(0, 'rgba(255,176,88,.85)'); l.addColorStop(0.35, 'rgba(255,148,62,.36)'); l.addColorStop(1, 'rgba(255,130,50,0)'); g.fillStyle = l; g.fillRect(0, 0, 128, 128);
    for (const [i, liste] of per) {
      const p = [], uv = [], ix = [], farger = [], kuler = [];
      for (const m of liste) { const y = navnGulv(m.rom) + 0.022, ute = m.rom.etasje === UTE, f = ute ? Array.from({ length: 24 }, (_, k) => [m.x + Math.cos(k * 0.2618) * 1.7, m.z + Math.sin(k * 0.2618) * 1.7]) : m.rom.form, o = p.length / 3, R0 = ute ? 1.7 : Math.max(2, Math.min(3.8, Math.sqrt(m.rom.areal || 12) * 0.72)), styrke = ute ? 1 : lysniva(m.rom.id); if (!styrke) continue; for (const q of f) { p.push(q[0], y, q[1]); farger.push(styrke, styrke, styrke); uv.push((q[0] - m.x) / R0 / 2 + 0.5, (q[1] - m.z) / R0 / 2 + 0.5); } for (const t of ShapeUtils.triangulateShape(f.map(q => new Vector2(q[0], q[1])), [])) ix.push(...t.map(k => k + o)); if (!m.usynlig) kuler.push([m.x, m.uplassert ? navnGulv(m.rom) + m.rom.h - 0.15 : m.y, m.z]); }
      const geo = new BufferGeometry(); geo.setAttribute('position', new Float32BufferAttribute(p, 3)); geo.setAttribute('uv', new Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new Float32BufferAttribute(farger, 3)); geo.setIndex(ix); if (!ix.length) { geo.dispose(); continue; }
      const kart = new CanvasTexture(c), mat = new MeshBasicMaterial({ map: kart, vertexColors: true, transparent: true, blending: 2, depthWrite: false, side: 2, opacity: 0.5 }), mesh = new Mesh(geo, mat); mesh.raycast = () => {}; mesh.renderOrder = 2;
      const kg = new SphereGeometry(0.075, 12, 8), km = new MeshBasicMaterial({ color: '#ffdf9e' }), k = new InstancedMesh(kg, km, Math.max(1, kuler.length)), M = new Matrix4(); kuler.forEach((q, j) => k.setMatrixAt(j, M.makeTranslation(...q))); k.count = kuler.length; k.visible = !!kuler.length; k.frustumCulled = false; k.raycast = () => {}; const G = new Group(); G.add(mesh, k);
      (i < 0 ? B.ute : B.etasjer[i].gruppe).add(G); G.userData.lampe = true; if (romtall) G.visible = false; lamper.push({ mesh: G, rydd: [geo, kart, mat, kg, km, k] });
    }
  }
  /* Det gamle kastes etter at det nye er tegnet første gang. Da slipper skjermkortet å lage de samme programmene på nytt. */
  let avfall = null;
  function bygg() {
    if (B) { husrot.remove(B.rot); husrot.remove(T.gruppe); (avfall ||= []).push(...B.rydd, ...T.rydd, ...lamper.flatMap(x => x.rydd)); }
    H.aapneDorer = ferd === 'gaa'; for (const e of H.etasjer) e.mobler = lag.mobler ? moblerEtasje(H, e) : null;
    H.hjorneskygge = !U.strek; H.lysvinduer = !U.flate; B = byggHus(H, F, mobil); lamper = [];
    const inn = innst((D.meta || {}).sol);
    T = byggTomt(H, B.bakke, B.terreng, F, { forside: !rein, nord: rein || inn.forside == null ? null : 180 - inn.forside, mobil, natt: !!U.natt });
    stillDorer(); kle(U, B, T, H.aapneDorer); husrot.add(T.gruppe, B.rot);
    const r = T.ramme; husrot.position.set(-(r.x0 + r.x1) / 2, -B.bakke, -(r.y0 + r.y1) / 2); /* navnene spør om huset står i veien før det er tegnet */ husrot.updateMatrixWorld(true);
    sfaere = Math.hypot(r.x1 - r.x0, r.y1 - r.y0) / 2 + 1; skyggerom();
    for (const e of B.etasjer) Object.assign(e, { t: 0, y: 0, x: 0, z: 0 }); if (B.tak) Object.assign(B.tak, { t: 0, y: 0 });
  }
  const aktiv = () => { const i = etasje == null || etasje === UTE ? -1 : H.etasjer.findIndex(e => e.navn === etasje); return i; };
  /* Sprengt visning: alle etasjene samtidig, løftet fra hverandre, så man ser hva som ligger over hva. */
  const sprengt = () => lag.spreng && ferd === 'snu' && aktiv() < 0 && !!H.ramme && H.etasjer.length > 0;
  /* Den øverste synlige etasjen når rommene i den er åpne ovenfra. I sprengt visning er alle åpne. */
  const aapenEtasje = () => { const i = aktiv(); if (i >= 0) return H.etasjer[i]; return sprengt() || (!lag.tak && H.tak) ? (H.tak ? H.tak.over : null) : null; };
  const etasjeTil = r => H.etasjer.findIndex(e => e.navn === (r.paa || r.etasje));
  const erAapen = r => { if (sprengt()) return etasjeTil(r) >= 0 && r.etasje !== UTE; const a = aapenEtasje(); return !!a && (r.etasje === a.navn || r.paa === a.navn); };
  /* Hvor mye etasjen til et rom er løftet akkurat nå. */
  const loft = r => { const i = etasjeTil(r); return i >= 0 && !(r.uteplass && r.fast) ? B.etasjer[i].y : 0; };
  const sprengvinkel = () => 0.74 + 0.2 * Math.min(1, Math.max(0, bredde / Math.max(hoyde, 1) - 0.6));
  function sprengAvstand() { const r = H.husramme; if (!r) return 0; const d = (r.y1 - r.y0) * Math.cos(0.5) + (r.x1 - r.x0) * Math.sin(0.5) * 0.45; return Math.min(7.5, Math.max(1.8, d / Math.tan(sprengvinkel()) - 1.6)); }

  /* Delt opp står etasjene over hverandre, eller på rad når det gir større rom. På rad er de like høyt, og tomta er borte. */
  let rad = false; const RAD_AZ = 0.2, RAD_POL = 0.66;
  function radSteg() { const r = H.husramme; return r ? (r.x1 - r.x0) * Math.cos(RAD_AZ) + (r.y1 - r.y0) * Math.sin(RAD_AZ) * 0.55 + 1.3 : 0; }
  /* forskyvningen til etasje j: { x, y, z } */
  function delt(j) {
    const l = H.etasjer.filter(e => e.omriss.length), n = Math.max(0, H.etasjer.slice(0, j + 1).filter(e => e.omriss.length).length - 1); if (!rad) return { x: 0, y: n * sprengAvstand(), z: 0 };
    const d = (n - (l.length - 1) / 2) * radSteg(); return { x: d * Math.cos(RAD_AZ), y: l.length ? l[0].gulv - l[n].gulv : 0, z: -d * Math.sin(RAD_AZ) };
  }
  function velgOppstilling(smal) {
    rad = false; const over = innramming(smal ? 0.5 : 0.42, sprengvinkel()); if (smal || !H.husramme || H.etasjer.filter(e => e.omriss.length).length < 2) return over;
    rad = true; const paaRad = innramming(RAD_AZ, RAD_POL); if (paaRad.dist < over.dist * 0.92) return paaRad; rad = false; return over;
  }
  /* Skyggene regnes ut for det som vises, så på rad må de dekke alle etasjene. */
  function skyggerom() {
    const bred = B && sprengt() && rad ? (H.etasjer.filter(e => e.omriss.length).length - 1) / 2 * radSteg() : 0, k = sol.shadow.camera, s = sfaere + 0.5 + bred; if (k.right === s) return;
    k.left = k.bottom = -s; k.right = k.top = s; k.near = 1 - bred; k.far = (sfaere + 0.5) * 5 + bred; k.updateProjectionMatrix(); R.shadowMap.needsUpdate = true;
  }
  /* hvor langt til siden etasjen til et rom står nå */
  const NULL = { x: 0, z: 0 }, sideAv = r => { const i = etasjeTil(r); return i >= 0 && !(r.uteplass && r.fast) ? B.etasjer[i] : NULL; };
  /* Hvor hver etasje skal: til er 1 når den skal bort, y er løftet. Det øverste går først opp og kommer sist ned. */
  function maal(i) {
    if (sprengt()) { const l = B.etasjer.map((e, j) => ({ o: e, til: 0, ...delt(j), ute: 1 })); if (B.tak) l.push({ o: B.tak, til: 1, y: Math.max(0, ...l.map(q => q.y)) + 3 }); return l; }
    if (gaar) return [...B.etasjer, B.tak].filter(Boolean).map(o => ({ o, til: 0, y: 0 }));
    const l = B.etasjer.map((e, j) => ({ o: e, til: i < 0 || j <= i ? 0 : 1, y: i < 0 || j <= i ? 0 : 2.6 + 1.1 * (j - i) }));
    if (B.tak) { const bort = !(i < 0 && lag.tak); l.push({ o: B.tak, til: bort ? 1 : 0, y: bort ? 2.8 + 1.1 * (i < 0 ? 0 : B.etasjer.length - i) : 0 }); }
    return l;
  }
  /* ute: hvor mye av terrassen er tonet bort. I sprengt visning ville den ligget foran etasjen under. */
  /* Når en kurs følges i hele huset, trer huset tilbake: vegger og tak blir svake flater med streker, og bare rommene med punkter beholder gulvet. */
  let autoEtasje = false;
  const kurspunkter = () => merkeliste.filter(m => m.slag === 'punkt' && m.kursId === kursId), rontgen = () => !!kursId && etasje == null && ferd === 'snu' && !sprengt() && !!H.ramme && !gaar && kurspunkter().length > 0;
  function settRontgen() {
    const paa = rontgen(), rom = new Set(kurspunkter().map(m => m.rom.id)), gulv = new Set([...B.romflater].filter(([id]) => rom.has(id)).map(([, q]) => q.mesh.material));
    for (const o of [...B.etasjer, B.tak]) if (o) for (const m of o.mats) { const x = !paa || m === o.lysMat ? 1 : gulv.has(m) ? 0.8 : m.userData.slag === 'gulv' ? 0.1 : 0.09; if ((m.userData.x ?? 1) !== x) { m.userData.x = x; if (m.userData.dybde == null) m.userData.dybde = m.depthWrite; m.depthWrite = x < 1 ? false : m.userData.dybde; o.nyX = true; } }
    for (const o of [...B.etasjer, B.tak]) if (o && o.nyX) { o.nyX = false; settGruppe(o, o.t || 0, o.y || 0, o.ute || 0, o.x || 0, o.z || 0); }
    if (paa && !B.linjer) { const ut = []; for (const o of [...B.etasjer, B.tak]) if (o) for (const x of o.gruppe.children) if (x.isMesh && ['vegg', 'tak'].includes(x.userData.navn)) kanter(x.geometry.getAttribute('position').array, ut); const g = new BufferGeometry(), m = new LineBasicMaterial({ transparent: true, opacity: 0.34, depthWrite: false }); g.setAttribute('position', new Float32BufferAttribute(ut, 3)); B.linjer = new LineSegments(g, m); B.linjer.raycast = () => {}; B.linjer.renderOrder = 3; B.rydd.push(g, m); B.rot.add(B.linjer); }
    if (B.linjer) { B.linjer.visible = paa; B.linjer.material.color.set(F.mork || U.natt ? '#c9d6ea' : '#33404f'); }
  }
  function settGruppe(o, t, y, ute = 0, x = 0, z = 0) {
    o.ute = ute; o.x = x; o.z = z; o.gruppe.position.x = x; o.gruppe.position.z = z;
    o.t = t; o.y = y; o.gruppe.visible = t < 0.995; o.gruppe.position.y = y; const kaster = t < 0.5;
    for (const m of o.gruppe.children) { if (m.isGroup) { m.visible = t < 0.4 && !(m.userData.lampe && (romtall || !tent)); continue; } if (m.userData.skygge == null) m.userData.skygge = m.castShadow; m.castShadow = m.userData.skygge && kaster; }
    for (const m of o.mats) {
      if (m.userData.op == null) { m.userData.op = m.opacity; m.userData.tr = m.transparent; }
      const tr = m.userData.tr || t > 0.001 || (m.userData.x ?? 1) < 1; if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; } m.opacity = m.userData.op * (1 - t) * (m.userData.x ?? 1);
    }
    if (o.mats2) for (const m of o.mats2) { const bort = Math.max(t, ute); m.visible = bort < 0.995; m.transparent = bort > 0.001; m.opacity = 1 - bort; }
    if (o.uteMesh) for (const m of o.uteMesh) m.castShadow = kaster && ute < 0.5;
  }
  function boks() {
    const i = aktiv(), e = i >= 0 && H.etasjer[i].omriss.length ? H.etasjer[i] : null, p = husrot.position;
    if (!H.ramme) { const r = T.ramme; return { x0: r.x0 + p.x, x1: r.x1 + p.x, z0: r.y0 + p.z, z1: r.y1 + p.z, y0: -0.3, y1: 0.8 }; }
    const pkt = e ? e.omriss.flatMap(o => o.ytre) : null, r = pkt ? { x0: Math.min(...pkt.map(q => q[0])), x1: Math.max(...pkt.map(q => q[0])), y0: Math.min(...pkt.map(q => q[1])), y1: Math.max(...pkt.map(q => q[1])) } : H.ramme;
    const u = e ? 0 : 0.7; return { x0: r.x0 - u + p.x, x1: r.x1 + u + p.x, z0: r.y0 - u + p.z, z1: r.y1 + u + p.z, y0: (e ? e.gulv : B.bakke) + p.y, y1: (e ? e.gulv + e.H : aktiv() < 0 && lag.tak ? H.topp : H.tak ? H.tak.raft : 1) + p.y };
  }
  /* Punktene som skal være med i bildet. Hele huset: taket, pipa og det som står rundt, men ikke hjørnene av tomta. */
  function utstrekning(b) {
    const p = husrot.position, l = [], pt = (x, y, z) => l.push([x + p.x, y + p.y, z + p.z]);
    /* På høye, smale skjermer er det selve huset som skal fylle bredden. Terrasser og plattinger får gå litt ut av bildet. */
    const smal = !helt && bredde / Math.max(hoyde, 1) < 0.85, R = H.husramme, inn = smal && R ? (v, a, e) => { const k = Math.max(a, Math.min(e, v)); return k + (v - k) * uteDel; } : v => v, utePt = (x, y, z) => pt(R ? inn(x, R.x0, R.x1) : x, y, R ? inn(z, R.y0, R.y1) : z);
    if (sprengt()) {
      H.etasjer.forEach((e, j) => { if (!e.omriss.length) return; const d = delt(j); for (const o of e.omriss) for (const q of o.ytre) { pt(q[0] + d.x, e.gulv + d.y, q[1] + d.z); pt(q[0] + d.x, e.gulv + e.H + d.y, q[1] + d.z); } if (rad) pt(e.omriss[0].ytre[0][0] + d.x, e.gulv + d.y, Math.max(...e.omriss.flatMap(o => o.ytre.map(q => q[1]))) + 1.6 + d.z); });
      return l;
    }
    if (H.husramme && aktiv() < 0) {
      const T0 = H.tak, r = H.husramme, y1 = T0 ? T0.raft : 2;
      for (const x of [r.x0, r.x1]) for (const z of [r.y0, r.y1]) { pt(x, B.terreng(x, z), z); pt(x, y1, z); }
      if (T0 && lag.tak) { for (const o of T0.skall) { const u = utvid(o, T0.utstikk); u.forEach((a, i) => { const c = u[(i + 1) % u.length], m = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]; for (const q of [a, m]) pt(q[0], takHoyde(T0, ...q) + T0.tykk, q[1]); }); } if (H.pipe) pt(H.pipe.x + H.pipe.b / 2, H.pipe.topp, H.pipe.y + H.pipe.d / 2); }
      if (snitter()) return l; if (solkart) for (const x of [T.ramme.x0, T.ramme.x1]) for (const z of [T.ramme.y0, T.ramme.y1]) pt(x, B.terreng(x, z), z);
      for (const u of H.uteplasser) if (!u.inne) { if (u.form) { const topp = u.type === 'carport' ? 0 : Math.max(0, ...u.rekkverk.map(q => q.hoyde)); for (const q of u.form) { utePt(q[0], u.hoyde + topp, q[1]); utePt(q[0], B.terreng(...q), q[1]); } } else for (const q of [u.fra, u.til]) utePt(q[0], q[2] + 0.5, q[1]); }
      for (const q of H.ute) for (const a of q.form) utePt(a[0], B.terreng(...a), a[1]);
      return l;
    }
    for (const x of [b.x0, b.x1]) for (const y of [b.y0, b.y1]) for (const z of [b.z0, b.z1]) l.push([x, y, z]);
    return l;
  }
  /* Avstanden og midtpunktet som gjør at alt sammen får plass med luft rundt, sett fra den gitte vinkelen. Nederst er det satt av plass til knappene. */
  let helt = false, uteDel = 0.45, nederst = false, prov = null; /* prov: punktene huskes mens mange vinkler prøves */
  /* Huset sett av en som står på bakken: øyehøyde, litt på skrå og med alt innenfor bildet. */
  function fraBakken(az) {
    helt = !(bredde / Math.max(hoyde, 1) < 0.85); const p = husrot.position, hoy = bredde < hoyde; let pol = 1.55, u = null; nederst = hoy && !dogn;
    for (let i = 0; i < 5; i++) { u = innramming(az, pol); const s = Math.sin(pol), oye = T.mark(u.x + Math.sin(az) * s * u.dist - p.x, u.z + Math.cos(az) * s * u.dist - p.z) + p.y + 1.7; const f = pol; pol = Math.acos(Math.max(-0.2, Math.min(0.2, (oye - u.y) / u.dist))); if (Math.abs(f - pol) < 5e-4) break; }
    helt = nederst = false; u.pol = pol; return u;
  }
  /* På en telefon som ligger, står glideren ved siden av etasjevalget, så kartet får høyden. */
  const lavt = () => hoyde < 420 && bredde >= 640;
  function innramming(az, pol) {
    const b = boks(), M = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2], w = Math.max(bredde, 1), h = Math.max(hoyde, 1), s = Math.sin(pol), c = Math.cos(pol), sa = Math.sin(az), ca = Math.cos(az);
    const H0 = [ca, 0, -sa], O = [-sa * c, s, -ca * c], K = [sa * s, c, ca * s], prikk = (a, q) => a[0] * q[0] + a[1] * q[1] + a[2] * q[2], th = Math.tan(FOV * RAD / 2), tw = th * w / h;
    const luft = lavt() ? 6 : w / h < 0.85 ? 10 : Math.max(16, Math.min(w, h) * (aktiv() < 0 ? 0.075 : 0.05)), side = tw * (1 - 2 * luft / w), opp = th * (1 - 2 * Math.min(luft + kant.topp + ((ferd === 'kart' || (ferd === 'snitt' && bredde < 1000)) && !lavt() ? 54 : 0) + (dogn && w / h < 0.85 ? 92 : solkart && bredde < 1000 && !lavt() ? 104 : 0) + ((kursId || utsett) && !gaar && !melding.hidden && !lavt() && bredde < 1000 ? melding.offsetHeight + 10 : 0), h * (kursId ? 0.46 : 0.36)) / h), ned = th * (1 - 2 * Math.min(luft + (lavt() ? 0 : 40) + kant.bunn + (!dogn || w / h < 0.85 ? 0 : lavt() ? 58 : 60), h * (dogn ? 0.42 : 0.34)) / h), q = [];
    for (const e of prov ? prov.get(uteDel) || prov.set(uteDel, utstrekning(b)).get(uteDel) : utstrekning(b)) { const v = e.map((t, i) => t - M[i]); q.push([prikk(H0, v), prikk(O, v), prikk(K, v)]); }
    const storst = f => Math.max(...q.map(f)), d = Math.max(4, (storst(v => v[0] + side * v[2]) + storst(v => -v[0] + side * v[2])) / (2 * side), (storst(v => v[1] + opp * v[2]) + storst(v => -v[1] + ned * v[2])) / (opp + ned));
    const flytt = (i, a, e) => (storst(v => v[i] - a * (d - v[2])) - storst(v => -v[i] - e * (d - v[2]))) / 2, fx = flytt(0, side, side), fy = flytt(1, opp, ned) * (nederst ? 0.65 : 1) - (nederst ? 0.35 * storst(v => -v[1] - ned * (d - v[2])) : 0);
    return { az, pol, dist: d, x: M[0] + H0[0] * fx + O[0] * fy, y: M[1] + O[1] * fy, z: M[2] + H0[2] * fx + O[2] * fy };
  }
  /* Kartet vendes på høykant når det gir tydelig større rom, som for et bredt hus på en telefon. */
  function kartvinkel() { return innramming(Math.PI / 2, 0.002).dist < innramming(0, 0.002).dist * 0.88 ? Math.PI / 2 : 0; }
  /* På en telefon på høykant: fra den siden der huset fyller mest, og med terrassen og carporten hele. Bare når de er svært store, får de gå ut av bildet. */
  function fraTelefon() {
    const pris = a => (a < 0 ? 1.06 : 1) + Math.abs(Math.abs(a) - 0.56) * 0.6; /* litt på skrå er finere enn rett forfra */
    const best = k => { uteDel = k; const u = [0.2, 0.32, 0.44, 0.56, 0.68, 0.8, -0.2, -0.32, -0.44, -0.56, -0.68, -0.8].map(a => ({ ...fraBakken(a), a })).sort((a, b) => a.dist * pris(a.a) - b.dist * pris(b.a))[0]; uteDel = 0.45; return u; }; prov = new Map(); const hel = best(1), tett = best(0.45); prov = null;
    return hel.dist < tett.dist * (dogn ? 1.2 : 1.8) ? hel : tett;
  }
  function utsyn() {
    const inne = H.ramme && aktiv() >= 0, smal = bredde / Math.max(hoyde, 1) < 0.85;
    if (ferd === 'kart') return { ...innramming(kartvinkel(), 0.002 + vipp * 1.05), fov: 6 + 18 * Math.min(1, vipp * 2) };
    if (sprengt()) return velgOppstilling(smal);
    if (solkart) { helt = true; const u = (smal ? [0.3, 0.5, 0.72, 0.9] : [0.5]).map(a => innramming(a, 0.72)).sort((a, b) => a.dist - b.dist)[0]; helt = false; return { fov: FOV, ...u, dist: u.dist * 1.03 }; }
    if (rontgen()) {
      uteDel = 1; const u = innramming(smal ? 0.62 : 0.5, 1.16); uteDel = 0.45; return { fov: FOV, ...u };
    }
    if (snitter()) { const l = snittakse() === 'x' ? [1.3, 1.15, 1] : [0.18, 0.3, 0.42]; return { fov: FOV, ...l.map(a => innramming(a, 1.4)).sort((a, b) => a.dist - b.dist)[0] }; }
    if (!inne && H.ramme && vinkel === 'bakke' && (lag.tak || !H.tak)) return { fov: FOV, ...(smal ? fraTelefon() : fraBakken(0.5)) };
    /* med navn og prikker på: litt luft rundt */
    if (inne && kursId && smal) { const u = innramming(0, 0.42); return { ...u, dist: u.dist * 1.1, fov: FOV }; }
    return inne ? { ...innramming(0, 0.42), fov: FOV } : { fov: FOV, ...(smal && H.ramme ? [0.66, 0.78, 0.88] : [smal ? 0.72 : 0.55]).map(a => innramming(a, H.ramme ? (lag.tak || !H.tak ? (smal ? 1.12 : 1.17) : 0.62) : 0.98)).sort((a, b) => a.dist - b.dist)[0] };
  }
  /* Går mykt til riktig etasje og utsnitt. Med redusert bevegelse skjer det med en gang. */
  function gaTil(ny, animer) {
    const mal = maal(aktiv()), fra = { ...kam }, u = ny || null;
    if (u) { u.az = fra.az + Math.atan2(Math.sin(u.az - fra.az), Math.cos(u.az - fra.az)); }
    const n = mal.length, grupper = mal.map((m, i) => ({ ...m, fra: m.o.t, fraUte: m.o.ute || 0, ute: m.ute || 0, x: m.x || 0, z: m.z || 0, fraX: m.o.x || 0, fraZ: m.o.z || 0, fraY: m.o.t > 0.99 && !m.til ? m.o.y || m.y + 3 : m.o.y, vent: 0 }));
    /* Det øverste løftes først. På vei ned lander det nederste først. */
    const flyttes = grupper.filter(g => g.fra !== g.til || g.fraY !== g.y || g.fraUte !== g.ute || g.fraX !== g.x), opp = flyttes.some(g => g.y > g.fraY);
    flyttes.forEach((g, i) => { g.vent = (opp ? flyttes.length - 1 - i : i) * Math.min(0.16, 0.4 / Math.max(1, flyttes.length)); });
    T.gruppe.visible = !(sprengt() && rad); { const e = new Set([...B.etasjer, B.tak].filter(Boolean).map(o => o.gruppe)); for (const c of B.rot.children) if (!e.has(c)) c.visible = T.gruppe.visible && (c !== B.linjer || rontgen()); } skyggerom(); if (sprengt() && bredde >= 640) rot.dataset.delt = '1'; else delete rot.dataset.delt;
    if (!animer || rolig() || !bredde) { grupper.forEach(g => settGruppe(g.o, g.til, g.y, g.ute, g.x, g.z)); if (u) Object.assign(kam, u); bev = null; R.shadowMap.needsUpdate = true; if (B) strekene(); }
    else { bev = { t0: 0, tid: flyttes.length ? 1050 : 620, grupper, flyttes, fra, til: u }; if (flyttes.length) pynt.visible = false; }
    be();
  }
  /* Kameraet går til det som er valgt. Retningen beholdes, men dreies så vidt hvis veggen punktet sitter på, vender bort. */
  function flyTil(v) {
    const m = v.type === 'rom' ? null : punktInfo.get(v.type + ':' + v.id), r = m ? m.rom : H.rom.find(q => q.id === v.id); if (!r || !bredde || !etasjeVises(r)) return;
    if (gaar) { const y = m ? m.y : r.flate != null ? r.flate : navnGulv(r) + 1.3; if (r.etasje === UTE) return; if (m && !m.uplassert) { const n = m.vegg || [0, 0], l = Math.hypot(...n) ? 1.7 : 0; gaaTilRom(r, [m.x + n[0] * l, m.z + n[1] * l], [m.x, m.z, y]); } else gaaTilRom(r); return; }
    const p = husrot.position, inne = !!aapenEtasje(), si = etasjeTil(r), sd = sprengt() && si >= 0 ? delt(si) : NULL, til = { ...kam }, y0 = navnGulv(r) + maalLoft(r), th = Math.tan(FOV * RAD / 2), tw = th * bredde / hoyde;
    if (m && !m.uplassert) {
      Object.assign(til, { x: m.x + sd.x + p.x, y: m.y + maalLoft(r) + p.y, z: m.z + sd.z + p.z, dist: Math.max(inne ? 9 : 14, 2.1 / Math.min(tw, th)) });
      if (m.vegg && inne) { const a = Math.atan2(m.vegg[0], m.vegg[1]), d = Math.atan2(Math.sin(kam.az - a), Math.cos(kam.az - a)), g = 1.15; if (Math.abs(d) > g) til.az = kam.az - d + Math.sign(d) * g; }
    } else {
      const c = Math.abs(Math.cos(kam.az)), s = Math.abs(Math.sin(kam.az)), { b, d } = r.plan, B0 = b * c + d * s, D0 = (d * c + b * s) * Math.max(Math.cos(kam.pol), 0.35) + r.h * Math.sin(kam.pol);
      Object.assign(til, { x: r.midt.x + sd.x + p.x, y: y0 + p.y + (inne ? 0.5 : r.h / 2), z: r.midt.y + sd.z + p.z, dist: Math.max(inne ? 9 : 16, B0 / tw * 0.72, D0 / th * 0.72) });
    }
    til.dist = Math.min(til.dist, Math.max(kam.dist, utsyn().dist));
    /* midt i det som er ledig mellom knappene, ikke midt i lerretet */
    const f = (kant.bunn + (kant.bunn ? Math.max(kant.kort, 100) : kant.kort) - kant.topp - (ferd === 'kart' && !lavt() ? 54 : 0)) / 2 * 2 * th * til.dist / hoyde, c0 = Math.cos(til.pol); til.x += Math.sin(til.az) * c0 * f; til.z += Math.cos(til.az) * c0 * f; til.y -= Math.sin(til.pol) * f;
 styring.stans(); rort = true; tilbake.hidden = false; gaTil(til, true);
  }
  const navnGulv = r => (r.uteplass ? r.flate : B.romflater.get(r.id).y);
  /* Løftet etasjen får når den er på plass, også om den er på vei. */
  const maalLoft = r => { const i = etasjeTil(r); return i >= 0 && !(r.uteplass && r.fast) ? maal(aktiv())[i].y : 0; };
  /* ---------- dører ---------- */
  /* 1 er åpen og 0 er lukket. Innedørene står åpne til noen lukker dem, og ytterdørene er lukket. */
  const dortilstand = new Map(), svinger = new Set();
  const dorer = () => (B ? B.etasjer.flatMap(e => e.blad || []) : []);
  function stillDorer() { svinger.clear(); for (const d of dorer()) { d.til = d.na = dortilstand.has(d.id) ? dortilstand.get(d.id) : d.ute ? 0 : 1; d.gruppe.rotation.y = -Math.PI / 2 * d.na; } }
  function sving(d, til) { if (d.til === til) return; d.til = til; dortilstand.set(d.id, til); if (rolig()) { d.na = til; d.gruppe.rotation.y = -Math.PI / 2 * til; R.shadowMap.needsUpdate = true; } else { svinger.add(d); d.t = 0; } be(); }
  function svingSteg(t) { for (const d of svinger) { const dt = d.t ? Math.min(0.05, (t - d.t) / 1000) : 0.016; d.t = t; const v = d.til - d.na; d.na = Math.abs(v) < 0.01 ? d.til : d.na + v * Math.min(1, dt * 7); d.gruppe.rotation.y = -Math.PI / 2 * d.na; if (d.na === d.til) { svinger.delete(d); R.shadowMap.needsUpdate = true; } } }
  /* døra under et punkt på skjermen, om den er nærmere enn det som ellers ligger der */
  function dorUnder(x, y, dist) { stråle.setFromCamera(new Vector2(x / bredde * 2 - 1, 1 - y / hoyde * 2), kamera); const l = dorer(), q = stråle.intersectObjects(l.map(d => d.gruppe), true).filter(q => q.object.isMesh)[0]; return q && q.distance < Math.min(7, (dist ?? 99) + 0.05) ? l.find(d => d.gruppe === q.object.parent) : null; }
  /* ---------- gå inne ---------- */
  function blikkInn(g, r, x, z, fra) {
    const dorer = g.ut(r); let az = 0, best = -1;
    for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12, dx = -Math.sin(a), dz = -Math.cos(a); const sikt = fri => { let n = 0; while (n < 60 && fri(x + dx * n * 0.15, z + dz * n * 0.15)) n++; return n; }, n = Math.max(sikt(g.ledig), sikt((a, b) => inni(r.form, a, b))); const d = dorer.filter(q => { const l = Math.hypot(q.x - x, q.y - z) || 1; return ((q.x - x) * dx + (q.y - z) * dz) / l > 0.93; }).length, v = n * 0.15 + Math.min(d, 2) * 2.5 + (fra == null ? 0 : 2 * Math.cos(a - fra)); if (v > best) { best = v; az = a; } }
    return az;
  }
  /* Hvor man stiller seg i et rom, og hvor man ser: på skrå gjennom rommet */
  function utsnitt(g, r) {
    /* før flaten er målt, brukes størrelsen på vinduet */ const w = bredde > 1 ? bredde : innerWidth, h = hoyde > 1 ? hoyde : innerHeight, vid = 2 * Math.atan(Math.tan(synsvinkel(w, h) * RAD / 2) * w / h), l = g.syn ||= new Map(), n = r.id + '|' + Math.round(vid * 10); if (!l.has(n)) { const u = g.skraatt(r, vid); l.set(n, u ? { ...u, mot: [u.sted[0] - Math.sin(u.az), u.sted[1] - Math.cos(u.az)] } : g.utsikt(r, bredde < hoyde) || g.oversikt(r)); }
    return l.get(n);
  }
  function startGange() {
    const e = aapenEtasje() || [...H.etasjer].reverse().find(q => q.rom.length), g = e && lagGange(H, e); if (!g) return false;
    const r = (valgt && valgt.type === 'rom' && e.rom.find(q => q.id === valgt.id)) || e.rom.find(q => /^stue\b/i.test(q.navn)) || [...e.rom].filter(q => /stue|opphold|allrom/i.test(q.navn)).sort((a, b) => b.areal - a.areal)[0] || [...e.rom].sort((a, b) => b.areal - a.areal)[0], syn = gaar ? null : utsnitt(g, r), f = gaar && (gaar.trappet || gaar.g.ledig(gaar.x, gaar.z)) ? [gaar.x, gaar.z] : null, s = f && g.ledig(...f) ? f : (gaar && gaar.trappet && g.naer(...f)) || (syn && syn.sted) || g.start(r); if (!s) return false;
    /* start med blikket dit det er langt å se, og helst mot en dør */
    const ny = !gaar || gaar.g.gulv !== g.gulv, az = syn ? Math.atan2(s[0] - syn.mot[0], s[1] - syn.mot[1]) : blikkInn(g, g.rom(...s), ...s, gaar && !gaar.trappet ? gaar.az : null);
    gaar = { g, x: s[0], z: s[1], y: e.gulv + OYE, az: ny ? az : gaar.az, se: ny ? senk() : gaar.se, vei: [], taster: new Set(), igang: false, t: 0, rom: g.rom(...s), mot: null, blikk: null }; return true;
  }
  function gaaTilSted(x, z, blikk) { if (!gaar || (gaar.trapp && gaar.y !== gaar.g.gulv + OYE)) return; gaar.trapp = null; gaar.fri = false; styring.stans(); gaar.vei = gaar.g.vei([gaar.x, gaar.z], [x, z]); gaar.blikk = blikk || null; gaar.slutt = null; gaar.t = 0; if (rolig()) { const s = gaar.vei.at(-1), f = gaar.vei.at(-2) || [gaar.x, gaar.z]; if (s) { gaar.x = s[0]; gaar.z = s[1]; if (!blikk && Math.hypot(s[0] - f[0], s[1] - f[1]) > 0.2) gaar.az = Math.atan2(f[0] - s[0], f[1] - s[1]); } gaar.vei = []; } gaar.igang = true; be(); }
  /* Til et rom: gå hvis dørene i dataene gir en vei dit, ellers flytt rett inn i rommet. */
  function gaaTilRom(r, sted, blikk) {
    if (!gaar || !r || (gaar.trapp && gaar.y !== gaar.g.gulv + OYE)) return; const syn = !sted && !blikk && gaar.rom !== r && utsnitt(gaar.g, r), s = sted || (syn && syn.sted) || gaar.g.start(r) || [r.midt.x, r.midt.y], v = gaar.g.vei([gaar.x, gaar.z], s), e = v.at(-1) || [gaar.x, gaar.z];
    if (gaar.g.rom(...e) !== r) { const n = (syn && syn.sted) || gaar.g.start(r); if (!n) { gaar.x = r.midt.x; gaar.z = r.midt.y; } else { gaar.x = n[0]; gaar.z = n[1]; } gaar.az = blikkInn(gaar.g, r, gaar.x, gaar.z); gaar.vei = []; }
    gaaTilSted(...s, blikk); if (syn) { const a = Math.atan2(s[0] - syn.mot[0], s[1] - syn.mot[1]); if (gaar.vei.length) gaar.slutt = a; else gaar.az = a; return; }
    if (!blikk) { const m = gaar.vei.at(-1), f = gaar.vei.at(-2) || [gaar.x, gaar.z]; if (m) gaar.slutt = blikkInn(gaar.g, r, ...m, Math.atan2(f[0] - m[0], f[1] - m[1])); else gaar.az = blikkInn(gaar.g, r, gaar.x, gaar.z, gaar.az); }
  }
  /* Gå til trappa, opp eller ned den, og videre i den andre etasjen. */
  function gaaTrapp(t) {
    const over = gaar && lagGange(H, t.til), ut = over && over.naer(t.b[0], t.b[1]); if (!ut) return; const s = gaar.g.naer(...t.fra), v = gaar.g.vei([gaar.x, gaar.z], t.fra), e = v.at(-1) || [gaar.x, gaar.z]; if (!s) return;
    if (Math.hypot(e[0] - s[0], e[1] - s[1]) > 0.5) [gaar.x, gaar.z] = s;
    gaaTilSted(...t.fra); t = { ...t, ut }; gaar.trapp = { t, l: [[t.a[0], t.a[1], t.a[2]], [t.b[0], t.b[1], t.b[2]], [t.ut[0], t.ut[1], t.b[2]]] }; if (rolig()) trappFerdig(t);
  }
  function trappFerdig(t) {
    const az = Math.atan2(t.a[0] - t.b[0], t.a[1] - t.b[1]); gaar.trapp = null; gaar.vei = []; gaar.x = t.ut[0]; gaar.z = t.ut[1]; gaar.az = az; gaar.trappet = true; etasje = t.til.navn;
    if (!startGange()) { settFerd('snu'); return; } lyssett(); gaTil(null, false); fargelegg(); if (onEtasje) onEtasje(etasje);
  }
  function gaaSteg(t) {
    const G = gaar, dt = G.t ? Math.min(0.05, (t - G.t) / 1000) : 0.016; G.t = t; let igang = false; const vri = (til, fart) => { const d = Math.atan2(Math.sin(til - G.az), Math.cos(til - G.az)); G.az += Math.abs(d) < 0.004 ? d : d * Math.min(1, dt * fart); return Math.abs(d) > 0.004; };
    const k = n => G.taster.has(n), frem = (k('ArrowUp') || k('w') ? 1 : 0) - (k('ArrowDown') || k('s') ? 1 : 0), side = (k('d') ? 1 : 0) - (k('a') ? 1 : 0), dreie = (k('ArrowLeft') || k('q') ? 1 : 0) - (k('ArrowRight') || k('e') ? 1 : 0);
    if (dreie) { G.az += dreie * dt * 1.9; igang = true; }
    if (frem || side) {
      if (G.trapp && G.y !== G.g.gulv + OYE) { /* midt i trappa: fullfør */ G.taster.clear(); G.igang = true; return; } G.trapp = null; G.vei = []; G.blikk = G.slutt = null; const v = 2.3 * dt / Math.hypot(frem, side), s = Math.sin(G.az), c = Math.cos(G.az), dx = (-s * frem + c * side) * v, dz = (-c * frem - s * side) * v;
      /* gli langs veggen når det ikke er plass rett fram */
      if (G.g.ledig(G.x + dx, G.z + dz)) { G.x += dx; G.z += dz; } else if (G.g.ledig(G.x + dx, G.z)) G.x += dx; else if (G.g.ledig(G.x, G.z + dz)) G.z += dz; igang = true;
    } else if (G.vei.length) {
      let igjen = (G.fart || 2.7) * dt; while (igjen > 0 && G.vei.length) { const [x, z] = G.vei[0], d = Math.hypot(x - G.x, z - G.z); if (d <= igjen) { G.x = x; G.z = z; G.vei.shift(); igjen -= d; } else { G.x += (x - G.x) / d * igjen; G.z += (z - G.z) / d * igjen; igjen = 0; } }
      const m = G.vei[0]; if (m && !G.fri && Math.hypot(m[0] - G.x, m[1] - G.z) > 0.25) vri(Math.atan2(G.x - m[0], G.z - m[1]), 5); igang = true;
    } else if (G.trapp) {
      const { l } = G.trapp; let igjen = 1.9 * dt; const O = G.y - OYE;
      let y = O; while (igjen > 0 && l.length) { const [x, z, h] = l[0], d = Math.hypot(x - G.x, z - G.z, h - y); if (d <= igjen) { G.x = x; G.z = z; y = h; l.shift(); igjen -= d; } else { const k = igjen / d; G.x += (x - G.x) * k; G.z += (z - G.z) * k; y += (h - y) * k; igjen = 0; } } G.y = y + OYE;
      if (l[0]) { if (!G.fri) vri(Math.atan2(G.x - l.at(-1)[0], G.z - l.at(-1)[1]), 5); G.se += (-0.06 - G.se) * Math.min(1, dt * 4); igang = true; } else { trappFerdig(G.trapp.t); return; }
    } else if (G.pan && G.slutt == null) { /* rundturen: sakte framover mens blikket glir */ G.az += G.pan * dt; const f = 0.13 * dt, x = G.x - Math.sin(G.az) * f, z = G.z - Math.cos(G.az) * f; if (G.g.ledig(x, z)) { G.x = x; G.z = z; } igang = true;
    } else if (G.slutt != null) { igang = vri(G.slutt, 5); if (!igang) G.slutt = null;
    } else if (G.blikk) { const b = G.blikk, a = vri(Math.atan2(G.x - b[0], G.z - b[1]), 7), se = Math.max(-0.7, Math.min(0.7, Math.atan2(b[2] - G.y, Math.hypot(b[0] - G.x, b[1] - G.z)))), d = se - G.se; G.se += rolig() ? d : d * Math.min(1, dt * 7); if (rolig()) G.az = Math.atan2(G.x - b[0], G.z - b[1]); if (!a && Math.abs(d) < 0.004) G.blikk = null; igang = !!G.blikk && !rolig(); }
    /* en lukket dør mellom rom åpner seg når man går mot den */
    if (igang) for (const d of dorer()) if (!d.ute && !d.til && Math.hypot(d.midt[0] - G.x, d.midt[2] - G.z) < 1.3 && Math.abs(d.gruppe.position.y - G.g.gulv) < 0.5 && (G.vei.length || G.taster.size)) sving(d, 1);
    G.igang = igang; if (!igang) G.t = 0;
    const r = G.g.rom(G.x, G.z); if (r !== G.rom) { G.rom = r; if (tent) lyssett(); fargelegg(); }
  }
  const gangstyring = {
    snu(dx, dy, h) { const f = kamera.fov * RAD / Math.max(h, 1); gaar.blikk = gaar.slutt = null; gaar.fri = true; gaar.az += dx / 0.0065 * f; gaar.se = Math.max(-1.2, Math.min(1.2, gaar.se + dy / 0.0055 * f)); },
    zoom: () => false, flytt: () => {},
    tast(n, ned) { if (n == null) { gaar.taster.clear(); return false; } const l = n.length === 1 ? n.toLowerCase() : n; if (!/^(Arrow(Up|Down|Left|Right)|[wasdqe])$/.test(l)) return false; if (ned) gaar.taster.add(l); else gaar.taster.delete(l); gaar.igang = true; be(); return true; }
  };
  const kartstyring = { dra: 'flytt' };
  function settFerd(n) { sluttUtsett(false);
    n = ['kart', 'gaa'].includes(n) || (n === 'snitt' && H.ramme && H.husramme) ? n : 'snu'; const var_ = ferd; ferd = n; vipp = 0; vippe.value = '0'; const byggNy = (var_ === 'gaa') !== (n === 'gaa') || (var_ === 'snitt') !== (n === 'snitt');  if (bredde && hoyde && byggNy) opplosning();
    if (n === 'snitt') { etasje = null; lag.spreng = false; lag.tak = true; }
    if (n !== 'snu' && n !== 'snitt' && aktiv() < 0) { const e = [...H.etasjer].reverse().find(q => q.rom.length); if (e) etasje = e.navn; else ferd = 'snu'; }
    if (ferd === 'gaa') { if (!startGange()) ferd = 'snu'; } else gaar = null;
    vippefelt.hidden = ferd !== 'kart'; snittet.felt.hidden = ferd !== 'snitt'; rot.dataset.ferd = ferd; rort = false; tilbake.hidden = true;
    if (byggNy) { geoNokkel = ''; oppdater(D); if (ferd === 'gaa' && !startGange()) { settFerd('snu'); return; } lyssett(); gaTil(ferd === 'gaa' ? null : utsyn(), false); fargelegg(); } else { lyssett(); gaTil(utsyn(), true); fargelegg(); }
  }
  function steg(t) {
    if (!bev.t0) bev.t0 = t; const k = Math.min(1, (t - bev.t0) / bev.tid), e = mjuk(k), maks = Math.max(0, ...bev.flyttes.map(g => g.vent));
    for (const g of bev.flyttes) {
      const p = k === 1 ? 1 : Math.min(1, Math.max(0, (k - g.vent) / (1 - maks))), bort = g.til > g.fra, f = g.til === g.fra ? 0 : mjuk(Math.min(1, Math.max(0, bort ? (p - 0.3) / 0.7 : p / 0.6)));
      settGruppe(g.o, g.fra + (g.til - g.fra) * f, g.fraY + (g.y - g.fraY) * mjuk(p), g.fraUte + (g.ute - g.fraUte) * p, g.fraX + (g.x - g.fraX) * mjuk(p), g.fraZ + (g.z - g.fraZ) * mjuk(p));
    }
    /* skyggene er halve arbeidet. På en treg enhet tegnes de sjeldnere mens noe flytter seg. */
    if (bev.flyttes.length && (!grovt || k === 1 || (bev.n = (bev.n || 0) + 1) % 4 === 0)) R.shadowMap.needsUpdate = true;
    if (bev.sti) Object.assign(kam, bev.sti(e)); else if (bev.til) for (const n in bev.til) kam[n] = bev.fra[n] + (bev.til[n] - bev.fra[n]) * e;
    if (k === 1) { const f = bev.flyttes.length; bev = null; if (f) strekene(); }
  }

  /* ---------- rundtur ---------- */
  let tur = null, tomKant = null, egetUtseende = null;
  function turUtseende(u) { if (u === U) return; U = u; F = farger(); merkUt(); rort = false; oppdater(D); }
  function turScener() {
    const ut = [], etg = [...H.etasjer].reverse().filter(e => e.rom.length), navn = l => l.map(r => r.navn).filter(Boolean).join(', '), m2 = r => (r.areal ? `${r.plan && r.plan.malt ? '' : 'ca. '}${nb(Math.round(r.areal * 10) / 10)} m²` : ''), antall = etg.reduce((a, e) => a + e.rom.length, 0), az0 = utsyn().az;
    const ute = u => { valgt = null; turUtseende(u || egetUtseende); if (ferd !== 'snu') settFerd('snu'); if (etasje != null) { etasje = null; lyssett(); } rort = false; };
    const sted = (H.uteplasser || []).filter(u => !u.inne && u.type !== 'trapp' && u.navn).map(u => u.navn);
    ut.push({ tittel: ((D.meta || {}).hus || {}).navn || 'Huset', tekst: `${etg.length} ${etg.length === 1 ? 'etasje' : 'etasjer'} og ${antall} rom`, tid: 2300, gjor() { ute(); const u = utsyn(), s = { ...u, dist: u.dist * 1.12 }; gaTil(u, false); fargelegg(); if (!rolig()) { Object.assign(kam, s); bev = { t0: 0, tid: 2300, flyttes: [], sti: k => ({ dist: s.dist + (u.dist - s.dist) * k }) }; be(); } } });
    ut.push({ tittel: 'Rundt hjørnet', tekst: [...new Set(sted)].slice(0, 4).join(', '), tid: 4900, gjor() {
      ute(); const n = 14, til = az0 - 1.35, l = Array.from({ length: n + 1 }, (_, i) => fraBakken(az0 + (til - az0) * i / n)); gaTil(l[n], false); fargelegg(); if (rolig()) return;
      Object.assign(kam, l[0]); bev = { t0: 0, tid: 4700, flyttes: [], sti: k => { const p = k * n, i = Math.min(n - 1, Math.floor(p)), a = l[i], b = l[i + 1], q = {}; for (const x of ['az', 'pol', 'dist', 'x', 'y', 'z']) q[x] = a[x] + (b[x] - a[x]) * (p - i); return q; } }; be(); } });
    etg.forEach((e, i) => ut.push({ tittel: e.navn, tekst: navn(e.rom), tid: i ? 2500 : 3100, gjor() { turUtseende(egetUtseende); valgt = null; if (ferd !== 'snu') settFerd('snu'); etasje = e.navn; rort = false; lyssett(); gaTil(utsyn(), true); if (bev) bev.tid = i ? 1300 : 2100; fargelegg(); } }));
    /* inn i to rom på samme plan, helst stua og kjøkkenet */
    const hoved = etg.find(e => e.rom.some(r => /^stue\b/i.test(r.navn))) || etg.find(e => e.navn === '1. etasje') || etg[0], stor = [...hoved.rom].sort((a, b) => b.areal - a.areal), forst = stor.find(r => /^stue\b/i.test(r.navn)) || stor[0], nest = stor.find(r => r !== forst && /kjøkken/i.test(r.navn)) || stor.find(r => r !== forst && !/gang|bod|bad|wc|teknisk/i.test(r.navn)) || stor.find(r => r !== forst);
    const inn = r => { turUtseende(egetUtseende); etasje = hoved.navn; valgt = { type: 'rom', id: r.id }; if (ferd !== 'gaa') settFerd('gaa'); else { gaar = null; startGange(); } valgt = null; if (!gaar) return; const u = utsnitt(gaar.g, r); if (u) { [gaar.x, gaar.z] = u.sted; gaar.az = Math.atan2(u.sted[0] - u.mot[0], u.sted[1] - u.mot[1]); gaar.rom = r; } gaar.pan = 0.05; if (!rolig()) gaar.az -= 0.12; if (tent) lyssett(); fargelegg(); be(); };
    if (lagGange(H, hoved)) {
      ut.push({ tittel: forst.navn, tekst: m2(forst), tid: 4400, slor: true, gjor() { inn(forst); } });
      if (nest) ut.push({ tittel: nest.navn, tekst: m2(nest), tid: 6000, gjor(fram) { if (!fram || !gaar) { inn(nest); return; } gaar.pan = 0; gaar.fart = 1.7; gaaTilRom(nest); gaar.pan = 0.05; be(); } });
    }
    /* siste stopp: huset i kveldslys */
    ut.push({ tittel: 'God kveld', tekst: ((D.meta || {}).hus || {}).navn || '', tid: 3800, slor: true, gjor() { ute(UTSEENDER.kveld); const u = utsyn(), s = u.dist * 0.93; gaTil(u, false); fargelegg(); if (!rolig()) { kam.dist = s; bev = { t0: 0, tid: 3800, flyttes: [], sti: k => ({ dist: s + (u.dist - s) * k }) }; be(); } } });
    return ut;
  }
  function startTur(naar) {
    if (tur || !H.ramme) return false; styring.stans(); bev = null; egetUtseende = U; const for_ = { lag: { ...lag }, valgt }; tomKant = { ...kant }; Object.assign(kant, { topp: 12, bunn: 86, kort: 0 }); rot.style.setProperty('--bunn', '86px'); for (const k of ['el', 'nett', 'saker', 'spreng']) lag[k] = false; lag.tak = true; valgt = null;
    if (ferd !== 'snu') settFerd('snu'); etasje = null; rort = false; lyssett(); gaTil(utsyn(), false);
    tur = spillRundtur(rot, turScener(), { rolig, ferdig(helt) {
      tur = null; Object.assign(kant, tomKant); rot.style.setProperty('--bunn', kant.bunn + kant.kort + 'px'); Object.assign(lag, for_.lag); bev = null; if (gaar) { gaar.pan = 0; gaar.fart = 0; } turUtseende(egetUtseende);
      if (helt) { if (ferd !== 'snu') settFerd('snu'); etasje = null; rort = false; lyssett(); gaTil(utsyn(), false); } else { if (etasje != null) lag.spreng = false; rort = ferd === 'snu'; tilbake.hidden = !rort; maal(aktiv()).forEach(m => settGruppe(m.o, m.til, m.y, m.ute || 0, m.x || 0, m.z || 0)); strekene(); lyssett(); }
      fargelegg(); be(); if (naar) naar({ helt, etasje, ferd }); flate.focus({ preventScroll: true });
    } }); return true;
  }

  /* ---------- lys ---------- */
  function lyssett() {
    const inn = innst((D.meta || {}).sol); solInfo = null; tomListe(solRydd); solrot.clear();
    const inne = !!aapenEtasje(); let ret = inne && !gaar ? new Vector3(-0.4, 1.5, 0.45) : new Vector3(-0.42, 0.62, 0.95), L = U.lys || { sol: F.sol, himmel: F.himmel, farge: '#fff3e2', hFarge: '#ffffff' }, styrke = L.sol, farge = L.farge, h = L.himmel * (gaar ? 1.18 : inne && U.lamper ? 1.5 : 1), hFarge = L.hFarge, lokk = false;
    if (lag.sol) {
      const ms = klokke(), p = solPos(ms, inn.lat, inn.lon), oppe = synlig(p, inn), kjent = inn.forside != null; solInfo = { p, oppe, kjent, ms, inn };
      const v = (az, alt) => { const a = (az - (kjent ? inn.forside : 180)) * RAD, c = Math.cos(alt * RAD); return new Vector3(-Math.sin(a) * c, Math.sin(alt * RAD), Math.cos(a) * c); };
      if (p.alt < -0.833) { const natt = Math.min(1, -p.alt / 9); /* måneskinn, så formen på huset synes */ styrke = 0.8 + 0.5 * natt; farge = '#b4c6ee'; h = F.himmel * (0.8 - 0.1 * natt); hFarge = '#a9bde6'; }
      else if (!oppe) { styrke = 0; h = F.himmel * 0.8; hFarge = '#dde6f2'; }
      else if (kjent || dogn) { ret = v(p.az, Math.max(p.alt, 1.5)); const lav = Math.min(1, Math.max(0, p.alt) / 28); styrke = inne ? 2.1 + 1.3 * lav : 2.2 + 0.7 * lav; farge = new Color('#ffb066').lerp(new Color('#fff3df'), Math.sqrt(lav)); h = F.himmel * (inne ? 0.86 : 0.78); hFarge = inne ? '#f3f3f2' : '#dfe9f7'; lokk = true; }
      if (kjent && !dogn) solbane(dagsbane(ms, inn.lat, inn.lon), v, p);
      if (!solTid && !dogn) solTid = setInterval(() => { if (!document.hidden) { lyssett(); visMelding(); be(); } }, 60000);
    } else if (solTid) { clearInterval(solTid); solTid = 0; }
    rot.style.background = lag.sol && !U.flate ? himmelfarge(solInfo.p.alt, F.mork) : U.bakgrunn || (gaar || F.aar || (H.ramme && aktiv() < 0 && !sprengt()) ? himmelfarge(30, F.mork) : '');
    sol.position.copy(ret.normalize().multiplyScalar(sfaere * 2.4)); const demp = kursId ? (inne ? 0.86 : 0.62) : 1; sol.intensity = styrke * demp; sol.color.set(farge); himmel.intensity = h * demp; himmel.color.set(hFarge);
    /* Inne heller himmellyset litt, så to vegger som møtes får hver sin tone. Om kvelden er det varmt i rom med lampe og blått i de andre. */
    if (gaar) himmel.position.set(0.5, 1, 0.28); else himmel.position.set(0, 1, 0); himmel.groundColor.set('#cfcbc4'); if (gaar && !U.flate && !lag.sol && !U.lamper) { /* varmt gjenskinn fra gulv og vegger */ himmel.color.set('#fff4e4'); himmel.groundColor.set('#efe7da'); } if (gaar && U.flate && !U.strek) { himmel.intensity = h * 1.2 * demp; himmel.color.set('#fbf7f0'); }
    tent = !U.flate && (lag.sol ? solInfo.p.alt < 0 : !!U.lamper); if (tent && ferd === 'snitt') { /* så rommene synes også når lyset er av */ himmel.intensity *= 1.6; himmel.color.lerp(new Color('#dfe6f6'), 0.5); }
    rot.dataset.natt = U.natt || (lag.sol && tent && !gaar) ? '1' : ''; /* lyse navn også når sola er nede */
    if (gaar && tent) { const n = lysniva(gaar.rom.id); himmel.intensity = (0.8 + 1.05 * n) * demp; himmel.color.set('#93a6d6').lerp(new Color('#ffe3bd'), n); himmel.groundColor.set('#5b6484').lerp(new Color('#dcb48c'), n); }
    /* Når vi ser ned i en etasje, skal sola likevel bare slippe inn gjennom vinduene. Et usynlig lokk kaster skyggen. */
    const aapen = aapenEtasje(); for (const e of B.etasjer) if (e.lokk) e.lokk.visible = lokk && (e.data === aapen || sprengt());
    visSolkart();
    /* inne kaster bare dørene i samme etasje skygge */
    for (const e of B.etasjer) for (const d of e.blad || []) for (const x of d.gruppe.children) x.castShadow = !gaar || e.data === aapen;
    /* bakken og åsene mørkner med himmelen */
    { const k = lag.sol && !F.mork && !U.flate ? 1 - 0.55 * Math.max(0, Math.min(1, -solInfo.p.alt / 8)) : 1; T.gruppe.traverse(x => { const c = x.material && x.material.color; if (!c) return; if (!x.userData.grunn) x.userData.grunn = c.clone(); c.copy(x.userData.grunn).multiplyScalar(k); }); }
    tennHuset(); stillSnitt();
    R.shadowMap.needsUpdate = true;
  }
  function solbane(bane, v, p) {
    const r = sfaere * 0.98, opp = bane.filter(q => q.alt > -0.5); if (opp.length > 1) {
      const pkt = []; for (let i = 1; i < bane.length; i++) if (bane[i].alt > -0.5 && bane[i - 1].alt > -0.5) { const a = v(bane[i - 1].az, bane[i - 1].alt), b = v(bane[i].az, bane[i].alt); pkt.push(a.x * r, a.y * r, a.z * r, b.x * r, b.y * r, b.z * r); }
      const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pkt, 3)); const m = new LineBasicMaterial({ color: '#e0a030', transparent: true, opacity: 0.75 }); solRydd.push(g, m); solrot.add(new LineSegments(g, m));
    }
    const kule = new SphereGeometry(1, 24, 16), m1 = new MeshBasicMaterial({ color: '#ffc34a' }), m2 = new MeshBasicMaterial({ color: '#e0a030' }); solRydd.push(kule, m1, m2);
    for (const q of bane) if (q.hel && q.alt > 0) { const x = new Mesh(kule, m2); x.scale.setScalar(sfaere * 0.009); x.position.copy(v(q.az, q.alt)).multiplyScalar(r); solrot.add(x); }
    if (p.alt > -0.833) { const x = new Mesh(kule, m1); x.scale.setScalar(sfaere * 0.042); x.position.copy(v(p.az, Math.max(0, p.alt))).multiplyScalar(r); solrot.add(x); }
  }

  /* ---------- innhold: punkter, nett og saker ---------- */
  const navnY = r => r.uteplass ? r.flate + 0.02 : B.romflater.get(r.id).y + (r.etasje === UTE ? 0.02 : r.h * 0.4);
  function innhold() {
    const kurser = D.kurser || {}, rom = new Map(H.rom.map(r => [r.id, r])), gulvY = r => (r.uteplass ? r.flate : B.romflater.get(r.id).y), ut = [], ute = new Map();
    /* uteplassId går foran romId. Finnes ikke uteplassen, gjelder rommet. */
    const sted = p => { if (p.uteplassId) { if (!ute.has(p.uteplassId)) ute.set(p.uteplassId, uteSomRom(H, p.uteplassId)); if (ute.get(p.uteplassId)) return ute.get(p.uteplassId); } return rom.get(p.romId); };
    punktInfo = new Map(); vifte = null; settKursfarger();
    const alle = [...liste(D.punkter).map(p => ({ slag: 'punkt', p })), ...liste(D.nett).map(p => ({ slag: 'nett', p }))].filter(q => sted(q.p));
    for (const q of alle) {
      const r = sted(q.p), s = plasser(r, q.p), kurs = q.slag === 'punkt' ? kurser[q.p.kursId] || null : null;
      const m = { slag: q.slag, id: q.p.id, type: q.p.type || 'Annet', navn: q.p.navn || q.p.type || 'Uten navn', rom: r, kurs, kursId: q.p.kursId || null, romId: q.p.romId || null, el: q.slag === 'punkt' && erEl(q.p.type), uplassert: !s };
      m.ukjent = m.el && !kurs; m.farge = m.el && kurs ? kursfarger.get(m.kursId) : null;
      if (s) Object.assign(m, { x: s.x, y: gulvY(r) + s.z, z: s.y, over: s.z, vegg: s.vegg, maaltZ: tall((q.p.pos || {}).z) }); else Object.assign(m, { x: r.midt.x, z: r.midt.y, y: gulvY(r) + ANTATT, over: 0 });
      ut.push(m); punktInfo.set(q.slag + ':' + m.id, m);
    }
    const saker = new Map(); for (const s of liste(D.saker)) if (s.status !== 'løst' && rom.has(s.romId)) { if (!saker.has(s.romId)) saker.set(s.romId, []); saker.get(s.romId).push(s); }
    for (const [id, l] of saker) { const r = rom.get(id), a = ALVOR.find(x => l.some(s => s.alvor === x)) || 'lav'; ut.push({ slag: 'sak', id, type: 'sak', alvor: a, antall: l.length, rom: r, x: r.midt.x, z: r.midt.y, y: navnY(r), dyk: -0.9, over: 0 }); }
    merkeliste = ut; settSteder(); tennLamper();
  }
  /* Vi vet rommet, ikke stedet: de hule prikkene spres rundt midten av rommet, så hver får plass til navnet sitt. */
  const ANTATT = 0.9;
  function settSteder() {
    const per = new Map(); for (const m of merkeliste) if (m.uplassert && (!kursId || m.kursId === kursId)) { if (!per.has(m.rom)) per.set(m.rom, []); per.get(m.rom).push(m); }
    for (const [r, l] of per) {
      const { b, d } = r.plan, n = l.length, f0 = b >= d ? 0 : Math.PI / 2, vid = 1.2 + n * 0.14, rx = Math.min(b * 0.34, vid), rz = Math.min(d * 0.34, vid);
      l.forEach((m, i) => { m.x = r.midt.x; m.z = r.midt.y; if (n < 2) return; const a = f0 + i / n * Math.PI * 2; for (let k = 1; k > 0.1; k -= 0.15) { const x = r.midt.x + Math.cos(a) * rx * k, z = r.midt.y + Math.sin(a) * rz * k; if (inni(r.form, x, z) && naermest(r.form, x, z).d > 0.3) { m.x = x; m.z = z; break; } } });
    }
  }
  /* Kursene får hver sin farge etter rekkefølgen i skapet. Etter ti begynner fargene på nytt. */
  let kursfarger = new Map();
  function settKursfarger() {
    const nr = k => { const n = parseFloat(k.nr); return Number.isFinite(n) ? n : 1e6; }, l = liste(D.kurser).sort((a, b) => String(a.skapId || '').localeCompare(String(b.skapId || '')) || nr(a) - nr(b) || String(a.id).localeCompare(String(b.id)));
    kursfarger = new Map(l.map((k, i) => [k.id, KURSFARGER[i % KURSFARGER.length]]));
  }
  /* Merker som ligger oppå hverandre på skjermen, slås sammen til ett med antallet i. De som er tonet ned, holdes utenfor.
     Er ett av dem valgt, legges de få på samme sted i ring, så det valgte ikke dekker ovnen under eller stikket bak. */
  let vifte = null; const RING = 6, klyngeradius = () => storrelse * (aapenEtasje() ? 1.02 : 1.7);
  /* l: [{ m, x, y }] på skjermen. Ringen står rundt midten av dem, også når de henger i ulik høyde. */
  const iRing = l => { const n = l.length, cx = l.reduce((a, q) => a + q.x, 0) / n, cy = l.reduce((a, q) => a + q.y, 0) / n, r = Math.max(0.85, 0.62 / Math.sin(Math.PI / Math.max(n, 3))) * Math.max(1, ...l.map(q => q.m.skala || 1)); l.forEach(({ m, x, y }, i) => { const a = i / n * Math.PI * 2 - Math.PI / 2; m.rad = Math.cos(a) * r + (cx - x) / storrelse; m.dy = Math.sin(a) * r * storrelse + cy - y; m.foran = true; }); };
  function klynger() {
    const p = husrot.position, inne = !!aapenEtasje(), r = klyngeradius(), vid = Math.max(r, storrelse * 2.2), l = [], ut = []; let alle = [];
    if (vifte && Math.abs(Math.log(kam.dist / vifte.dist)) > 0.25 && !bev) vifte = null;
    for (const m of merker.liste) {
      m.iKlynge = null; if (m.slag === 'sak') continue; m.rad = 0; m.dy = 0; m.foran = false; if (!m.treff && !(vifte && vifte.l.has(m))) continue;
      v3.set(m.x + m.lx + p.x, m.y + m.loft + p.y, m.z + m.lz + p.z).project(kamera); if (v3.z > 1) continue;
      alle.push({ m, x: (v3.x + 1) / 2 * bredde, y: (1 - v3.y) / 2 * hoyde, hvor: inne ? m.rom : m.rom.paa || m.rom.etasje });
    }
    const naer = (a, q, d) => a.hvor === q.hvor && Math.hypot(a.x - q.x, a.y - q.y) < d;
    /* den som henger rett ved, må med, ellers havner ringen oppå den */
    const voks = (g, maks) => { for (let i = 0; i < g.length; i++) for (const q of alle) if (g.length < maks && !g.includes(q) && naer(g[i], q, vid)) g.push(q); };
    if (vifte) { const v = alle.filter(q => vifte.l.has(q.m)).sort((a, b) => vifte.l.get(a.m) - vifte.l.get(b.m)); voks(v, 12); if (v.length) { iRing(v); alle = alle.filter(q => !v.includes(q)); } }
    const valgte = alle.find(q => erValgt(q.m.slag, q.m.id)); let bi = 0;
    if (valgte) { const g = [valgte]; voks(g, RING + 1); if (g.length > 1 && g.length <= RING) { iRing(g); alle = alle.filter(q => !g.includes(q)); } else { bi = 1.4; alle = alle.filter(q => q !== valgte); } }
    for (const q of alle) { const k = l.find(g => naer(g[0], q, r)); if (k) k.push(q); else l.push([q]); }
    for (const g of l) if (g.length > 1) {
      const q = g.map(a => a.m), n = q.length, snitt = f => q.reduce((a, m) => a + f(m), 0) / n, farge = q.every(m => m.farge === q[0].farge) ? q[0].farge : null;
      const k = { slag: 'klynge', type: '', antall: n, farge, uplassert: q.every(m => m.uplassert), medlemmer: q, rom: q[0].rom, x: snitt(m => m.x + m.lx), y: snitt(m => m.y + m.loft), z: snitt(m => m.z + m.lz), alfa: 1, skala: 1.2, treff: true, glod: q.some(m => m.glod), rad: bi && naer(valgte, g[0], r) ? bi : 0 };
      for (const m of q) m.iKlynge = k; ut.push(k);
    }
    return ut;
  }
  const etasjeVises = r => { if (sprengt() && (r.etasje === UTE || r.uteplass)) return false; const i = aktiv(); return i < 0 ? true : r.etasje === H.etasjer[i].navn || r.paa === H.etasjer[i].navn; };
  const erValgt = (t, id) => !!valgt && valgt.type === t && valgt.id === id;

  /* Setter farger, merker, streker og tekster ut fra lag, kurs og valg. */
  function fargelegg() {
    if (baand) { const n = ferd + '|' + etasje; if (baand.n !== n) { baand.n = n; baand.p = []; } }
    const aapen = aapenEtasje(), kurs = kursId != null && kursId !== '' ? kursId : null, siste = {};
    for (const m of liste(D.nettmal)) if (m.romId && tall(m.dbm) && (!siste[m.romId] || `${m.dato || ''} ${m.tid || ''}` > `${siste[m.romId].dato || ''} ${siste[m.romId].tid || ''}`)) siste[m.romId] = m;
    gulvene(false); /* fargene settes på gulvenes egne materialer */ settRontgen(); const xr = rontgen(), uM = utsettNaa();
    const alle = merkeliste.filter(m => (!uM || (m.slag === 'punkt' && !m.uplassert && m.rom === uM.rom)) && !(kurs && m.uplassert && m.kursId !== kurs && !erValgt(m.slag, m.id)) && !(xr && m.kursId !== kursId && m.slag !== 'sak' && !erValgt(m.slag, m.id)) && !(solkart && !kursId && m.slag !== 'sak' && !erValgt(m.slag, m.id)) && etasjeVises(m.rom) && (kursId || bakSnitt(m.x, m.z))).filter(m => {
      if (uM) return true; if (m.slag === 'sak') return lag.saker && !kurs;
      if (erValgt(m.slag, m.id)) return true;
      if (brytere && m.slag === 'punkt' && brytere.some(q => q.punkt === m.id)) return false;
      if (m.slag === 'nett') return lag.nett;
      if (kurs) return m.kursId === kurs || (lag.el && m.el);
      return m.el ? lag.el : erValgt('rom', m.rom.id) || erValgt('rom', m.romId);
    });
    for (const m of alle) { const paa = uM ? m === uM : kurs && m.slag === 'punkt' && m.kursId === kurs; m.alfa = !uM && kurs && !paa && !erValgt(m.slag, m.id) ? 0.16 : 1; m.glod = !!paa; m.skala = (paa ? 1.25 : kurs ? 0.8 : 1) * (erValgt(m.slag, m.id) ? 1.3 : 1) * (m.slag === 'sak' ? 1.15 : 1); m.treff = m.alfa > 0.5; }
    /* inne vises stikk, brytere og taklys som de er, med navnet ved. Merket trengs bare der stedet mangler */
    if (stikk) stikk.rydd.forEach(x => x.dispose()); stikk = gaar ? lagStikk(merkeliste.filter(m => m.slag === 'punkt' && !m.uplassert && !m.rom.uteplass && etasjeTil(m.rom) === aktiv()).map(m => ({ id: m.id, type: m.type, x: m.x, y: m.y, z: m.z, over: m.over, vegg: m.vegg, rom: m.rom, tent: erTent(m.rom.id) }))) : null;
    if (stikk) for (const m of alle) if (m.slag === 'punkt' && stikk.tegnet.has(m.id) && !m.glod) { m.alfa = 0; m.treff = false; }
    if (gaar && !kurs) for (const m of alle) if (m.slag === 'punkt' && m.uplassert && !erValgt('punkt', m.id)) { m.alfa = 0; m.treff = false; }
    const vis = alle, tent = new Set(merkeliste.filter(m => kurs && m.kursId === kurs).map(m => m.rom.id)), medSak = new Map(merkeliste.filter(m => m.slag === 'sak').map(m => [m.rom.id, m.alvor]));
    merker.svak.value = gaar ? (kurs ? 0.35 : 0) : kurs ? 0.9 : aapen ? 0.42 : 0.3; rot.dataset.kurs = kurs ? '1' : ''; merker.sett(vis, F);
    for (const [id, q] of B.romflater) {
      const c = q.mesh.material.color.copy(q.farge); if (q.glod) q.mesh.material.emissive.copy(q.glod); else q.mesh.material.emissive.set(0);
      if (romtall && !kurs && romtall.has(id)) { c.lerp(romtall.get(id).farge, 0.72); q.mesh.material.emissive.multiplyScalar(0.25); }
      if (lag.nett && !kurs) { const s = siste[id] && signal(siste[id].dbm); if (s) c.lerp(new Color(F.lys[s]), 0.7); }
      if (lag.saker && !kurs && medSak.has(id)) c.lerp(new Color(F.sak), 0.5);
      if (kurs) { if (tent.has(id)) { c.lerp(new Color(F.kurs), 0.5); q.mesh.material.emissive.set(F.kurs).multiplyScalar(0.05); } else c.multiplyScalar(0.55); }
      if (erValgt('rom', id) && !gaar) { c.lerp(new Color(F.valgtGulv), 0.72); } /* inne ser man hvor man er */
      /* et rom på en terrasse synes bare når det er merket, ellers er terrassen gulvet */
      if (q.bareMerket) q.mesh.visible = !c.equals(q.farge);
    }
    const varmt = !!varmeinn && !kurs && !utsett; if (varmt) gulvene(true); rot.dataset.varmegulv = varmt && !snitter() ? '1' : ''; /* lyse navn på mørke gulv */
    sistVis = [vis, kurs]; strekene(); etikettene(aapen, siste, tent, kurs, alle); omModellen(); visMelding(); be();
  }
  let sistVis = null, stikk = null;
  const strekene = () => { if (!sistVis) return; if (bev && bev.flyttes.length) { pynt.visible = false; return; } pynt.visible = true; strek(...sistVis); };
  function strek(vis, kurs) {
    tomListe(pyntRydd); pynt.clear(); pynt.position.copy(husrot.position);
    /* loddstrek ned til gulvet, så man ser hvor det som henger høyt, faktisk står */
    const p = []; for (const m of vis) if (m.over > 0.5 && m.alfa > 0.5) { const l = loft(m.rom), q = sideAv(m.rom), x = m.x + (q.x || 0), z = m.z + (q.z || 0); p.push(x, m.y + l, z, x, m.y + l - m.over + 0.02, z); }
    if (p.length && ferd !== 'gaa') { const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(p, 3)); const m = new LineBasicMaterial({ color: '#59636f', transparent: true, opacity: 0.55 }); pyntRydd.push(g, m); const l = new LineSegments(g, m); l.renderOrder = 10; pynt.add(l); }
    if (baand) { const l = baand.p.map(q => [q.x, q.y + 0.04, q.z]); for (const q of l) stenger([[q, [q[0], q[1] + 0.02, q[2]]]], 1, F.valgt, 1, false, 2.6); if (l.length > 1) { stenger([l], 1, '#ffffff', 0.95, false, 1.9); stenger([l], 1, F.valgt, 1, false, 1); } }
    /* ramme rundt valgt rom */
    const q = valgt && valgt.type === 'rom' && !gaar ? B.romflater.get(valgt.id) : null;
    if (q && etasjeVises(q.rom)) { const z = q.y + 0.03 + loft(q.rom), v = sideAv(q.rom); stenger(q.rom.form.map(a => [a[0] + (v.x || 0), a[1] + (v.z || 0)]).map((a, i, l) => [[a[0], z, a[1]], [l[(i + 1) % l.length][0], z, l[(i + 1) % l.length][1]]]), 0.035, F.valgt, 1, !!aapenEtasje()); }
    if (gaar && stikk) pynt.add(stikk.mesh);
    if (sprengt() && !rad) hjelpelinjer();
    if (kurs || utsett) { if (!utsett) ledningen(kurs); return; }
    if (!lag.nett) return;
    const st = new Map(vis.filter(m => m.slag === 'nett').map(m => [m.id, m])), kabel = [], fiber = [], luft = [];
    for (const n of liste(D.nett)) { const a = st.get(n.id), b = st.get(n.forelderId); if (!a || !b) continue; const va = sideAv(a.rom), vb = sideAv(b.rom), s = [[a.x + (va.x || 0), a.y + loft(a.rom), a.z + (va.z || 0)], [b.x + (vb.x || 0), b.y + loft(b.rom), b.z + (vb.z || 0)]];
      if (n.kobling === 'kabel') kabel.push(s); else if (n.kobling === 'fiber') fiber.push(s);
      else { const L = Math.hypot(s[0][0] - s[1][0], s[0][1] - s[1][1], s[0][2] - s[1][2]), k = Math.max(2, Math.round(L / 0.36)), pk = t => s[0].map((v, i) => v + (s[1][i] - v) * t); for (let i = 0; i < k; i++) luft.push([pk((i + 0.22) / k), pk((i + 0.78) / k)]); } }
    stenger(kabel, 0.024, '#0f8478', 0.95); stenger(fiber, 0.03, '#c2622c', 0.95); stenger(luft, 0.022, '#0f8478', 0.85);
  }
  /* Sikringsskapet: i rommet det er sagt at det står i, inntil nærmeste vegg når stedet ikke er målt */
  function skapsted(kurs) {
    const s = ((D.kurser || {})[kurs] || {}).skap, r = s && H.rom.find(q => q.id === s.romId && q.form); if (!r || etasjeTil(r) < 0) return null; const i = etasjeTil(r), y = H.etasjer[i].gulv + 1.5;
    const m = [r.midt.x, r.midt.y]; let best = null; if (s.pos && tall(s.pos.x) && tall(s.pos.y)) return { x: r.plan.x + s.pos.x, z: r.plan.y + s.pos.y, y, i, navn: s.navn, rom: r };
    r.form.forEach((a, j) => { const c = r.form[(j + 1) % r.form.length], dx = c[0] - a[0], dy = c[1] - a[1], L = Math.hypot(dx, dy); if (L < 0.8) return; const t = Math.max(0.2, Math.min(0.8, ((m[0] - a[0]) * dx + (m[1] - a[1]) * dy) / L / L)), q = [a[0] + dx * t, a[1] + dy * t], d = Math.hypot(q[0] - m[0], q[1] - m[1]); if (!best || d < best.d) best = { d, q }; });
    const q = best ? best.q : m, d = best ? best.d || 1 : 1; return { x: q[0] + (m[0] - q[0]) / d * 0.08, z: q[1] + (m[1] - q[1]) / d * 0.08, y, i, navn: s.navn, rom: r };
  }
  let ledStart = 0, ledRaf = 0, ledKurs = null;
  /* Tråden går mellom rom. Ligger hele kursen i ett rom, trengs den ikke, med mindre skapet står et annet sted. */
  const harTraad = kurs => { const rom = new Set(merkeliste.filter(m => m.slag === 'punkt' && m.kursId === kurs).map(m => m.rom.id)), s = skapsted(kurs); if (s) rom.add(s.rom.id); return rom.size > 1; };
  function ledningen(kurs) {
    if (!harTraad(kurs)) return; const iE = m => { const i = etasjeTil(m.rom); if (i >= 0) return i; let n = 0; H.etasjer.forEach((e, k) => { if (e.omriss.length && e.gulv <= m.y + 0.3) n = k; }); return n; };
    const p = merkeliste.filter(m => m.slag === 'punkt' && m.kursId === kurs).map(m => ({ x: m.x, z: m.z, y: m.y, i: iE(m), hul: m.uplassert })), skap = skapsted(kurs); if (!p.length) return;
    /* vet vi bare rommene, går tråden rett mellom prikkene. Ellers går den oppe ved taket og ned til punktet */
    const tak = H.etasjer.map((e, i) => (!e.omriss.length ? null : p.some(q => q.i === i) && p.every(q => q.i !== i || q.hul) ? e.gulv + ANTATT : e.gulv + e.H - 0.08)), i0 = aktiv();
    const m0 = piksler(), lengst = Math.max(0.2, Math.min(0.5, 10 / m0)); let l = streker(kursvei(skap, p, tak), lengst, lengst * 0.55).filter(q => i0 < 0 || q.i === i0).map(q => { const e = B.etasjer[q.i], f = v => [v[0] + (e.x || 0), v[1] + (e.y || 0), v[2] + (e.z || 0)]; return [f(q.a), f(q.b)]; });
    if (!l.length) return; const f = kursfarger.get(kurs) || F.kurs, for_ = pynt.children.length; stenger(l, 1, '#ffffff', 0.92, false, 1.95); stenger(l, 1, f, 1, false, 1); const m = pynt.children.slice(for_);
    /* tråden vokser ut fra skapet når en kurs velges */
    if (ledKurs !== kurs) { ledKurs = kurs; ledStart = rolig() ? -1e9 : performance.now(); }
    const voks = () => { ledRaf = 0; if (stoppet || !m[0].parent) return; const k = Math.min(1, (performance.now() - ledStart) / 1300); for (const x of m) x.count = Math.ceil(l.length * k); be(); if (k < 1) ledRaf = requestAnimationFrame(voks); }; cancelAnimationFrame(ledRaf); voks();
  }
  /* Stiplede lodd fra hjørnene i en etasje til den over, så man ser hvordan de står på hverandre. */
  function hjelpelinjer() {
    const p = [], l = H.etasjer.map((e, i) => ({ e, y: B.etasjer[i].y })).filter(q => q.e.omriss.length);
    for (let i = 1; i < l.length; i++) { const u = l[i - 1], o = l[i], y0 = u.e.gulv + u.e.H + u.y, y1 = o.e.gulv - 0.3 + o.y; for (const q of o.e.omriss) for (const h of q.ytre) if (u.e.omriss.some(w => inni(w.ytre, ...h) || naermest(w.ytre, ...h).d < 0.3)) for (let z = y0; z < y1; z += 0.34) p.push(h[0], z, h[1], h[0], Math.min(z + 0.18, y1), h[1]); }
    if (!p.length) return; const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(p, 3)); const m = new LineBasicMaterial({ color: F.mork ? '#aeb8c4' : '#59636f', transparent: true, opacity: 0.6 }); pyntRydd.push(g, m); pynt.add(new LineSegments(g, m));
  }
  /* piks: tykkelsen er da i punkter på skjermen, uansett avstand */
  const tykk = { value: 0.002 };
  function stenger(l, r, farge, op, dybde = false, piks = 0) {
    if (!l.length) return; const g = new CylinderGeometry(1, 1, 1, 8), m = new MeshBasicMaterial({ color: farge, transparent: true, opacity: op, depthTest: dybde }), x = new InstancedMesh(g, m, l.length), M = new Matrix4(), q = new Quaternion(), opp = new Vector3(0, 1, 0);
    l.forEach(([a, b], i) => { const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length() || 1e-3; q.setFromUnitVectors(opp, d.divideScalar(L)); M.compose(new Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, new Vector3(r, L, r)); x.setMatrixAt(i, M); });
    if (piks) { m.onBeforeCompile = s => { s.uniforms.tykk = tykk; s.vertexShader = 'uniform float tykk;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nfloat tt = max(.004, tykk * max(.3, -(modelViewMatrix * instanceMatrix * vec4(0., transformed.y, 0., 1.)).z)); transformed.xz *= tt * ${piks.toFixed(2)}; transformed.y *= 1. + tt * ${(2 * (piks - 1)).toFixed(2)};`); }; m.customProgramCacheKey = () => 'tykk' + piks; }
    x.frustumCulled = false; x.renderOrder = piks > 1 ? 11 : 12; pyntRydd.push(g, m, x); pynt.add(x);
  }

  /* ---------- tekst oppå modellen ---------- */
  const loft0 = r => { const i = etasjeTil(r); return i >= 0 && H.etasjer[i] ? H.etasjer[i].gulv : B.romflater.get(r.id)?.y || 0; };
  function etikettene(aapen, siste, tent, kurs, vis) {
    const fokus = document.activeElement && navnelag.contains(document.activeElement) ? document.activeElement.dataset.rom : null, nye = new Map();
    if (gaar) for (const [i, d] of gaar.g.trapp.entries()) { const r = H.etasjer[aktiv()].rom, her = gaar.g.rom(...d.fra) === gaar.rom || r.length < 2; if (!her) continue; const e = lagEl('button', 'h3d-rom h3d-etasje h3d-dor'); e.type = 'button'; e.append(lagEl('b', '', `${d.opp ? 'Opp' : 'Ned'} til ${d.til.navn.replace(/^Kjeller.*/, 'kjelleren').replace(/^Loft/, 'loftet')}`)); e.addEventListener('click', () => gaaTrapp(d)); nye.set('trapp' + i, { e, x: d.a[0], y: gaar.g.gulv + 1.15, z: d.a[1], plass: 6 }); }
    if (gaar) for (const [i, d] of gaar.g.ut(gaar.rom).entries()) { const e = lagEl('button', 'h3d-rom h3d-etasje h3d-dor'); e.type = 'button'; e.append(lagEl('b', '', d.til.navn)); e.addEventListener('click', () => gaaTilRom(d.til)); nye.set('dor' + i, { e, x: d.x, y: gaar.g.gulv + d.h * 0.72, z: d.y, plass: 5 }); }
    const synlige = gaar ? [] : snitter() ? H.rom.filter(r => r.etasje !== UTE && !r.uteplass && r.form && stykke(r.form, snittakse(), snittC)) : H.rom.filter(r => erAapen(r) || (r.etasje === UTE && aktiv() < 0 && !sprengt() && !rontgen()) || (!aapen && erValgt('rom', r.id)));
    /* uteplasser under tak får ingen timer, og navnet ville havnet oppå taket */
    const uteH = r => r.flate ?? B.romflater.get(r.id).y;
    for (const r of synlige) {
      /* på smal skjerm får bare rommene det er noe med, navn. Fargen på gulvet sier resten */
      if (bredde < 640 && sprengt() && romStille && (!romtall.has(r.id) || romtall.get(r.id).stille) && !erValgt('rom', r.id)) continue;
      if (solkart && r.etasje === UTE && (!r.form || solkart.timerFor(r.form, uteH(r)) == null)) continue;
      const e = lagEl('button', 'h3d-rom'); e.type = 'button'; e.dataset.rom = r.id; if (r.areal >= 4) e.classList.add('stor'); e.append(lagEl('b', '', r.navn)); if (romtall && !gaar) { e.classList.add(romtall.has(r.id) ? 'maalt' : 'umaalt'); if (romtall.has(r.id)) { e.setAttribute('aria-label', `${r.navn} ${romtall.get(r.id).lang || romtall.get(r.id).tekst}`); e.title = r.navn; } }
      const m = lag.nett && siste[r.id] && tall(siste[r.id].dbm) ? `${String(siste[r.id].dbm).replace('-', '−')} dBm` : romtall && romtall.has(r.id) ? romtall.get(r.id).tekst : solkart && r.etasje === UTE && solkart.timerFor(r.form, uteH(r)) != null ? soltid(solkart.timerFor(r.form, uteH(r))) + ' sol' : null; e.append(lagEl('span', romtall && romtall.has(r.id) ? romtall.get(r.id).klasse || 'grader' : '', m || `${r.malt ? '' : 'ca. '}${nb(r.areal)} m²`));
      e.setAttribute('aria-pressed', String(erValgt('rom', r.id)));
      if (kurs && !tent.has(r.id)) e.classList.add('dempet'); e.addEventListener('click', () => brukervalg({ type: 'rom', id: r.id }));
      nye.set(r.id, { e, r, x: r.midt.x, y: navnY(r), z: r.midt.y, ned: vis.some(m => m.rom === r && m.slag !== 'sak' && Math.hypot(m.x - r.midt.x, m.z - r.midt.y) < 0.8), plass: r.midt.d ? r.midt.d * 2 : 2 });
      if (snitter()) { const s = stykke(r.form, snittakse(), snittC), m = (s[0] + s[1]) / 2; Object.assign(nye.get(r.id), snittakse() === 'x' ? { x: snittC, z: m } : { x: m, z: snittC }, { y: loft0(r) + (r.h || 2.4) - 0.55, ned: false, plass: 5 + s[1] - s[0], snitt: s[1] - s[0] }); }
    }
    /* terrasser og carport som bare er tegnet som uteplass, får timene sine de også */
    if (solkart && !gaar) for (const u of H.uteplasser) { if (u.inne || !u.form || !tall(u.hoyde) || synlige.some(r => r.etasje === UTE && r.midt && Math.abs(uteH(r) - u.hoyde) < 0.6 && inni(u.form, r.midt.x, r.midt.y))) continue; const t = solkart.timerFor(u.form, u.hoyde); if (t == null) continue; const r = uteSomRom(H, u.id), e = lagEl('span', 'h3d-rom stor h3d-solnavn'); e.append(lagEl('b', '', u.navn || 'Uteplass'), lagEl('span', '', soltid(t) + ' sol')); nye.set('sol:' + u.id, { e, x: r.midt.x, y: u.hoyde + 0.05, z: r.midt.y, plass: 4 }); }
    if (brytere && !sprengt()) for (const l of brytere) {
      const r = H.rom.find(q => q.id === l.rom); if (!r || !(gaar ? r === gaar.rom : synlige.includes(r))) continue; const m = l.punkt && merkeliste.find(q => q.slag === 'punkt' && q.id === l.punkt && !q.uplassert);
      const e = lagEl('button', 'h3d-lampe'); e.type = 'button'; e.dataset.rom = 'lampe' + l.id; e.setAttribute('aria-pressed', String(!!l.paa)); e.setAttribute('aria-label', `${l.navn || 'Lys'} i ${r.navn}`); e.title = l.navn || 'Lys'; e.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6M10 21.5h4M12 2.5a6.5 6.5 0 0 0-4 11.6c.7.6 1 1.3 1 2.1h6c0-.8.3-1.5 1-2.1a6.5 6.5 0 0 0-4-11.6z"/></svg>';
      e.addEventListener('click', () => bryter(r.id, l.punkt, !l.paa, l.id)); nye.set('lampe' + l.id, { e, x: m ? m.x : r.midt.x, y: m ? m.y : loft0(r) + 2.1, z: m ? m.z : r.midt.y, plass: 8, lampe: r, fast: !m });
    }
    if (sprengt()) H.etasjer.forEach((e, i) => { if (!e.omriss.length) return; if (fokusEtasje == null && valgt && valgt.type === 'rom') { const q = H.rom.find(r => r.id === valgt.id); if (q && etasjeTil(q) === i) fokusEtasje = i; } const v = e.omriss[0].ytre.reduce((a, b) => (b[0] * 0.9 - b[1] * 0.4 < a[0] * 0.9 - a[1] * 0.4 ? b : a)), t = lagEl('button', 'h3d-rom h3d-etasje'), foran = Math.max(...e.omriss.flatMap(o => o.ytre.map(q => q[1]))), midt = snittAv(e.omriss[0].ytre.map(q => q[0])); t.type = 'button'; t.append(lagEl('b', '', e.navn)); t.setAttribute('aria-pressed', String(fokusEtasje === i)); t.addEventListener('click', () => { fokusEtasje = fokusEtasje === i ? null : i; fargelegg(); }); nye.set('etasje' + i, { e: t, i, x: rad ? midt : v[0], y: rad ? e.gulv : e.gulv + 0.4, z: rad ? foran + 1.1 : v[1], plass: 99, navn: true, foran: rad }); });
    if (kurs && !gaar && !utsett) { const q = skapsted(kurs), i0 = aktiv(); if (q && (i0 < 0 || i0 === q.i)) { const e = B.etasjer[q.i], t = lagEl('span', 'h3d-rom h3d-etasje h3d-skap'); t.append(lagEl('b', '', q.navn || 'Sikringsskap')); t.style.setProperty('--kurs', kursfarger.get(kurs) || F.kurs); nye.set('skap', { e: t, x: q.x + (e.x || 0), y: q.y + 0.35 + (e.y || 0), z: q.z + (e.z || 0), plass: 20 }); } }
    /* bilder fra før veggen ble lukket: et kamera på flaten de viser, i etasjen som er åpen eller rommet vi står i */
    if (onBilder && D.bak && D.bak.length && (gaar || aapen) && !sprengt() && !kursId && !utsett && !solkart && !romtall && !brytere) for (const m of bakVeggene(D.bak, gaar ? (gaar.rom ? [gaar.rom] : []) : aapen.rom)) {
      const e = lagEl('button', 'h3d-lampe h3d-kamera'), n = m.ider.length; e.type = 'button'; e.title = `Bak veggen${m.flate ? ': ' + m.flate.toLowerCase() : ''}`; e.setAttribute('aria-label', `${n} ${n === 1 ? 'bilde' : 'bilder'} fra før veggen ble lukket. ${m.rom.navn}${m.flate ? ', ' + m.flate.toLowerCase() : ''}`);
      e.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.4"/></svg>'; if (n > 1) e.append(lagEl('i', '', n > 9 ? '9+' : String(n)));
      e.addEventListener('click', () => onBilder([...m.ider], m.flate, m.rom.id)); nye.set(`bak:${m.rom.id}|${m.flate}`, { e, x: m.x, y: navnGulv(m.rom) + m.over, z: m.z, plass: 9, lampe: m.rom });
    }
    if (gaar) for (const m of vis.filter(q => q.slag === 'punkt' && q.rom === gaar.rom && q.navn && (utsett || (kurs ? q.kursId === kurs : !q.uplassert && (q.alfa > 0.5 || !q.treff))) && !erValgt('punkt', q.id)).slice(0, 14)) { const t = lagEl('button', 'h3d-rom h3d-etasje h3d-punktnavn' + (m.uplassert ? ' hul' : '')); t.type = 'button'; t.append(lagEl('b', '', m.navn)); const k = m.kurs && String(m.kurs.nr ?? '').trim(), [sx, sz] = (stikk && stikk.tegnet.get(m.id)) || [m.x, m.z], u = [k && !kurs ? 'Kurs ' + k : '', m.uplassert ? 'sted ikke satt' : m.maaltZ && ['Stikkontakt', 'Bryter', 'Lys'].includes(m.type) ? `${Math.round(m.over * 100)} cm over gulvet` : ''].filter(Boolean).join(' · '); if (u) t.append(lagEl('span', '', u)); t.style.setProperty('--kurs', m.farge || F.kurs); t.addEventListener('click', () => brukervalg({ type: 'punkt', id: m.id })); nye.set('p:' + m.id, { e: t, m, over: true, x: sx, y: m.y, z: sz, plass: 15 }); }
    if ((kurs || utsett) && !gaar && !sprengt()) for (const [m, , l] of vis.filter(q => q.slag === 'punkt' && (utsett || q.kursId === kurs) && q.navn && !erValgt('punkt', q.id)).slice(0, 14).map((m, i, l) => [m, i, l])) { const t = lagEl('button', 'h3d-rom h3d-etasje h3d-punktnavn' + (m.uplassert ? ' hul' : '') + (bredde < 700 && l.length > 7 ? ' liten' : '')); t.type = 'button'; t.append(lagEl('b', '', m.navn)); t.style.setProperty('--kurs', kursfarger.get(m.kursId) || F.kurs); t.addEventListener('click', () => brukervalg({ type: 'punkt', id: m.id })); nye.set('p:' + m.id, { e: t, m, over: true, x: m.x, y: m.y, z: m.z, plass: 15 }); }
    if (aapen && !sprengt() && !gaar) for (const [i, l] of aapen.hull.entries()) { const x0 = Math.min(...l.map(q => q[0])), x1 = Math.max(...l.map(q => q[0])), y0 = Math.min(...l.map(q => q[1])), y1 = Math.max(...l.map(q => q[1])); const e = lagEl('span', 'h3d-rom hull'); e.append(lagEl('span', '', 'ikke målt')); nye.set('hull' + i, { e, x: (x0 + x1) / 2, y: aapen.gulv, z: (y0 + y1) / 2, plass: Math.min(x1 - x0, y1 - y0) }); }
    if (aktiv() < 0 && !sprengt() && H.ramme) H.etasjer.forEach((e, i) => { if (!B.etasjer[i].tom) return; const t = lagEl('span', 'h3d-rom hull'); t.append(lagEl('b', '', e.navn), lagEl('span', '', 'ikke målt')); nye.set('tom' + i, { e: t, x: (H.ramme.x0 + H.ramme.x1) / 2, y: e.gulv + 1, z: H.ramme.y1, plass: 9 }); });
    const v = valgt && valgt.type !== 'rom' ? vis.find(m => m.slag === valgt.type && m.id === valgt.id) : null;
    if (v) {
      const e = lagEl('div', 'h3d-kort'); e.append(lagEl('b', '', v.navn)); const k = v.kurs;
      if (v.slag === 'punkt') { const s = lagEl('span', '', v.type === 'Annet' ? '' : v.type); if (v.el) s.append(v.type ? ' · ' : '', k ? Object.assign(lagEl('i', 'h3d-prikk'), { style: `background:${v.farge}` }) : '', k ? lagEl('em', 'ok', `${k.nr != null && String(k.nr).trim() ? 'Kurs ' + String(k.nr).trim() + ' ' : ''}${k.navn || ''}`.trim() || 'Kurs uten navn') : lagEl('em', 'varsel', 'ukjent kurs')); e.append(s); }
      else e.append(lagEl('span', '', v.type)); if (v.uplassert) e.append(lagEl('span', 'varsel', 'Plassering ikke satt'));
      nye.set('kort', { e, x: v.x, y: v.y, z: v.z, m: v, kort: true });
    }
    if (solInfo && solInfo.kjent && !dogn) for (const q of dagsbane(solInfo.ms, solInfo.inn.lat, solInfo.inn.lon)) if (q.hel && q.alt > 1) { const e = lagEl('span', 'h3d-tid', kl(q.ms).slice(0, 2)), a = (q.az - solInfo.inn.forside) * RAD, c = Math.cos(q.alt * RAD), r = sfaere * 1.03; nye.set('tid' + q.ms, { e, fri: true, x: -Math.sin(a) * c * r, y: Math.sin(q.alt * RAD) * r, z: Math.cos(a) * c * r }); }
    etiketter = nye; navnelag.replaceChildren(...[...nye.values()].map(q => q.e)); if (fokus && nye.has(fokus)) nye.get(fokus).e.focus({ preventScroll: true });
  }
  /* Står huset i veien for et navn ute? */
  function skjult(q, p) {
    const m = new Vector3(q.x + p.x, q.y + p.y + 0.3, q.z + p.z), d = m.clone().sub(kamera.position), L = d.length(); stråle.set(kamera.position, d.divideScalar(L)); stråle.far = L; const l = [];
    for (const g of [...B.etasjer, B.tak]) if (g && g.gruppe.visible) for (const x of g.gruppe.children) if (x.visible && ['vegg', 'tak'].includes(x.userData.navn)) l.push(x);
    const t = stråle.intersectObjects(l, false).length > 0; stråle.far = Infinity; return t;
  }
  /* Bredden og dybden av gulvet slik det ser ut fra kameraet, i meter. Dybden er uten det veggen foran skjuler. */
  const bredden = q => { const c = Math.abs(Math.cos(kam.az)), s = Math.abs(Math.sin(kam.az)), { b, d } = q.r.plan; return Math.min(b / Math.max(c, 0.01), d / Math.max(s, 0.01)); };
  function synligDybde(q) {
    const c = Math.abs(Math.cos(kam.az)), s = Math.abs(Math.sin(kam.az)), { b, d } = q.r.plan, dyp = Math.min(d / Math.max(c, 0.01), b / Math.max(s, 0.01)), p = husrot.position;
    const skraa = Math.min(1.25, Math.atan2(Math.hypot(kamera.position.x - q.x - (sideAv(q.r).x || 0) - p.x, kamera.position.z - q.z - (sideAv(q.r).z || 0) - p.z), kamera.position.y - q.y - loft(q.r) - p.y));
    return (dyp - q.r.h * Math.tan(skraa)) * Math.cos(skraa);
  }
  /* I sprengt visning på smal skjerm er det plass til navnene i én etasje: den som er valgt, ellers den nederste. */
  let fokusEtasje = null;
  const visNavnI = r => { if (!sprengt() || (romStille && bredde < 640)) return true; const i = etasjeTil(r); if (fokusEtasje != null) return i === fokusEtasje; return bredde >= 640 || i === H.etasjer.findIndex(e => e.omriss.length); };
  /* Steder i rommet navnet kan stå, med midten først. Bare de som ligger godt inne i rommet, er med. */
  const navnesteder = q => q.steder ||= [[0, 0], ...[[0, 1], [0, -1], [-1, 0], [1, 0], [-1, 1], [1, 1], [-1, -1], [1, -1]].flatMap(([a, b]) => [0.14, 0.27].map(k => [a * k * q.r.plan.b, b * k * q.r.plan.d]))].filter(([dx, dz], i) => !i || (inni(q.r.form, q.x + dx, q.z + dz) && naermest(q.r.form, q.x + dx, q.z + dz).d > 0.45));
  /* Flytt navnet dit det ikke dekker punktene. Det gamle stedet beholdes til et annet er klart bedre, så navnet ikke hopper mens man snur. */
  function finnSted(q, prikker, b, h, dl, p) {
    let best = q.sted || 0, bv = Infinity, x0 = 0, y0 = 0; const l = navnesteder(q), v = storrelse * 0.5;
    l.forEach(([dx, dz], i) => {
      v3.set(q.x + dx + p.x, q.y + dl + p.y, q.z + dz + p.z).project(kamera); const x = (v3.x + 1) / 2 * bredde, y = (1 - v3.y) / 2 * hoyde; if (!i) { x0 = x; y0 = y; }
      let s = Math.hypot(x - x0, y - y0) * 1.2 - (i === (q.sted || 0) ? 60 : 0); for (const [a, c] of prikker) { const ox = Math.min(x + b, a + v) - Math.max(x - b, a - v), oy = Math.min(y + h, c + v) - Math.max(y - h, c - v); if (ox > 0 && oy > 0) s += 40 + ox * oy; }
      if (s < bv) { bv = s; best = i; }
    });
    q.sted = best; return l[best];
  }
  function plasserNavn(px) {
    const aapen = aapenEtasje(), p = husrot.position, ruter = [], skjul = bev && bev.flyttes.length; navnelag.classList.toggle('borte', !!skjul);
    /* inne ligger linja under romvalget midt i bildet, så navnene må utenom den */
    if (gaar && !melding.hidden) { const m = melding.getBoundingClientRect(), o = rot.getBoundingClientRect(); ruter.push([m.left - o.left - 4, m.top - o.top - 4, m.right - o.left + 4, m.bottom - o.top + 4]); }
    const l = [...etiketter.values()].sort((a, b) => (b.kort ? 1 : 0) - (a.kort ? 1 : 0) || (b.r && erValgt('rom', b.r.id) ? 1 : 0) - (a.r && erValgt('rom', a.r.id) ? 1 : 0) || (b.plass || 0) - (a.plass || 0));
    const prikker = []; if ((aapen || kursId) && !gaar && !sprengt()) for (const m of [...merker.liste, ...merker.klynger]) if (m.treff && !m.iKlynge && m.alfa > 0.3) { v3.set(m.x + p.x, m.y + (m.slag === 'klynge' ? 0 : m.loft || 0) + p.y, m.z + p.z).project(kamera); if (v3.z < 1) prikker.push([(v3.x + 1) / 2 * bredde + (m.rad || 0) * storrelse, (1 - v3.y) / 2 * hoyde + (m.dy || 0)]); }
    if (aapen && !gaar && !sprengt()) for (const q of l) if (q.lampe) { v3.set(q.x + p.x, q.y + p.y, q.z + p.z).project(kamera); if (v3.z < 1) prikker.push([(v3.x + 1) / 2 * bredde, (1 - v3.y) / 2 * hoyde, 1]); }
    const rundt = prikker.map(([a, c]) => [a - storrelse * 0.6, c - storrelse * 0.6, a + storrelse * 0.6, c + storrelse * 0.6]);
    for (const q of l) {
      if (q.snitt) { /* navnet holder seg innenfor rommet, på to linjer om det trengs */ const w = Math.floor(q.snitt * px * 0.86 / 8) * 8, smal = w < 118 ? Math.max(44, w) : 0; if (smal !== q.smal) { q.smal = smal; q.e.classList.toggle('smal', !!smal); q.e.style.maxWidth = smal ? smal + 'px' : ''; q.b = 0; } }
      if (!q.b || q.liten !== liten) { if (q.r) { q.e.classList.add('trang'); q.tb = q.e.offsetWidth; q.th = q.e.offsetHeight; q.e.classList.remove('trang'); } q.b = q.e.offsetWidth; q.h = q.e.offsetHeight; q.liten = liten; q.trang = false; }
      /* Er det synlige gulvet for lite til navn og areal, vises bare navnet, på en lapp over veggene. */
      const synlig0 = q.r ? synligDybde(q) * px : 0, dl = q.r ? loft(q.r) : q.navn ? B.etasjer[q.i].y : q.m ? loft(q.m.rom) : 0, et = q.r ? H.etasjer[etasjeTil(q.r)] : null, trang = !!q.r && q.r.etasje !== UTE && !!aapen && !!et && (q.b > bredden(q) * px * 1.02 || synlig0 < q.h * 1.35); if (q.r && trang !== q.trang) { q.trang = trang; q.e.classList.toggle('trang', trang); }
      const plass = trang && ferd === 'kart' ? Math.max(38, Math.round((bredden(q) * px - 6) / 6) * 6) : 0;
      if (plass !== (q.plass0 || 0)) { q.plass0 = plass; q.e.classList.toggle('brytes', !!plass); q.e.style.maxWidth = plass ? plass + 'px' : ''; q.e.classList.add('trang'); const t = q.e.firstChild; t.style.fontSize = ''; /* et langt ord krympes, det brytes aldri */ if (plass && t.offsetWidth > plass - 4) t.style.fontSize = Math.max(8.5, Math.floor(24 * (plass - 4) / t.offsetWidth) / 2) + 'px'; q.tb = q.e.offsetWidth; q.th = q.e.offsetHeight; q.e.classList.toggle('trang', trang); }
      const qb = trang ? q.tb : q.b, qh = trang ? q.th : q.h;
      const vs = q.r ? sideAv(q.r) : q.navn ? B.etasjer[q.i] : q.m ? sideAv(q.m.rom) : NULL; let sx = vs.x || 0, sz = vs.z || 0; if (prikker.length && q.r && !trang && q.r.etasje !== UTE) [sx, sz] = finnSted(q, prikker, q.b / 2, q.h / 2, dl, p);
      v3.set(q.x + sx + (q.fri ? 0 : p.x), (trang && !plass ? et.gulv + et.H : q.y) + dl + (q.fri ? 0 : p.y), q.z + sz + (q.fri ? 0 : p.z)).project(kamera);
      let x = (v3.x + 1) / 2 * bredde, y = (1 - v3.y) / 2 * hoyde, k = 1;
      if (q.kort) { x += (q.m.rad || 0) * storrelse; y += q.m.dy || 0; x = Math.max(q.b / 2 + 8, Math.min(bredde - q.b / 2 - 8, x)); y -= q.h / 2 + 26; if (y < q.h / 2 + 8) y += q.h + 52; }
      else if (q.over) { y += (q.m.dy || 0) - storrelse * 0.7 - q.h / 2; }
      else if (q.navn && !q.foran) x = Math.max(q.b / 2 + 8, x - q.b / 2 - 8);
      else if (q.r && !trang) k = Math.max(0.74, Math.min(1, q.r.plan.b * px * 1.05 / q.b));
      const ned = q.ned && !trang && (!aapen || q.r.etasje === UTE || synlig0 > q.h + 60) ? Math.min(20, px * 0.3) : 0; y += ned;
      /* tall og tilstand skal kunne leses, så navnet holdes innenfor kanten når rommet er i bildet */
      if (romtall && q.r && !q.snitt && x > 0 && x < bredde) x = Math.max(qb * k / 2 + 6, Math.min(bredde - qb * k / 2 - 6, x));
      const b = (q.lampe ? 32 : qb) * k / 2, h = (q.lampe ? 32 : qh) * k / 2, r = [x - b, y - h, x + b, y + h]; let vis = v3.z < 1 && x > -b && x < bredde + b && y > -h && y < hoyde + h;
      if (q.over && y < kant.topp + (gaar ? 50 : 0)) vis = false; if (vis && q.r && q.r.etasje === UTE && !solkart) vis = !skjult(q, p); if (vis && q.r && !erValgt('rom', q.r.id)) vis = visNavnI(q.r);
      const fritt = (f, g = 0) => !(kursId ? [...ruter, ...rundt] : ruter).some(o => r[0] + g < o[2] - 2 && r[2] + g > o[0] + 2 && r[1] + f < o[3] - 2 && r[3] + f > o[1] + 2);
      /* navnet på et punkt i kursen vises alltid: over, under, til sidene eller litt lenger ut, der det dekker minst */
      if (vis && q.over) {
        const s = storrelse * 1.4 + qh, w = qb / 2 + storrelse * 0.8, midt = storrelse * 0.7 + qh / 2, m = 6, l = [[0, 0], [0, s], [w, midt], [-w, midt], [w * 0.6, 0], [-w * 0.6, 0], [w * 0.6, s], [-w * 0.6, s], [0, -qh], [0, s + qh]].filter(([g, f]) => r[0] + g > m && r[2] + g < bredde - m && r[1] + f > m && r[3] + f < hoyde - m); if (!l.length) l.push([0, 0]);
        const dekker = ([g, f]) => [...ruter, ...prikker.map(([a, c]) => [a - storrelse * 0.5, c - storrelse * 0.5, a + storrelse * 0.5, c + storrelse * 0.5])].reduce((s, o) => s + Math.max(0, Math.min(r[2] + g, o[2]) - Math.max(r[0] + g, o[0])) * Math.max(0, Math.min(r[3] + f, o[3]) - Math.max(r[1] + f, o[1])), 0);
        let best = l[0], bv = Infinity; for (const q of l) { const v = dekker(q); if (v < bv - 1) { bv = v; best = q; } } x += best[0]; y += best[1]; r[0] += best[0]; r[2] += best[0]; r[1] += best[1]; r[3] += best[1];
      }
      if (vis && !q.kort && !q.over) { const f = (trang ? [0, -qh * 0.6, qh * 0.6, -qh, qh, ...(kursId ? [qh * 1.6, -qh * 1.8] : [])] : kursId ? [0, qh * 0.5, -qh * 0.5, qh] : [0]).find(f => fritt(f)); vis = f != null; if (f) { y += f; r[1] += f; r[3] += f; } }
      if (vis) ruter.push(r); q.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) scale(${k.toFixed(3)})`; q.e.classList.toggle('skjult', !vis);
    }
  }
  function visMelding() {
    const l = [], i = aktiv();
    hvor.hidden = !gaar; if (gaar) { const n = gaar.g.gulv + '|' + H.rom.map(r => r.id + r.navn).join(), e = aapenEtasje(); if (hvor.dataset.n !== n) { hvor.dataset.n = n; hvorValg.replaceChildren(...e.rom.map(r => { const o = lagEl('option', '', r.navn); o.value = r.id; return o; })); } hvorValg.value = gaar.rom.id; hvorLys.hidden = !tent; hvorLys.setAttribute('aria-pressed', String(lysniva(gaar.rom.id) > 0)); hvorLys.setAttribute('aria-label', `Lys i ${gaar.rom.navn}`); }
    if (baand && !utsett) { const u = baand.p.length > 1 && baand.p.some(q => q.rom && !q.rom.malt); l.push({ t: !baand.p.length ? 'Målebånd: trykk der du vil begynne.' : baand.p.length < 2 ? 'Trykk der du vil slutte.' : `${maaltekst()}${u ? ', etter omtrentlige rommål' : ''}.`, knapper: [...(baand.p.length ? [['Nytt mål', () => { baand.p = []; fargelegg(); }]] : []), ['Ferdig', () => { api.settMaal(false); if (typeof onMaalt === 'function') onMaalt(); }]] }); }
    if (utsettNaa()) { const m = utsettNaa(), n = utsett.l.length; l.push(utsett.feil ? `${utsett.feil === '-' ? 'Det var utenfor rommet.' : `Det var ${utsett.feil}.`} ${m.navn} hører til ${m.rom.navn}.` : utsett.satt ? `${m.navn} står her. Trykk et annet sted for å flytte.` : `Trykk der ${m.navn} er, i ${m.rom.navn}.`, { t: n > 1 ? `${utsett.i + 1} av ${n}` : '', knapper: [[utsett.satt ? (utsett.i + 1 < n ? 'Neste' : 'Ferdig') : n > 1 ? 'Hopp over' : 'Avbryt', nesteUtsett], ...(n > 1 && !(utsett.satt && utsett.i + 1 === n) ? [['Avslutt', () => sluttUtsett()]] : [])] }); }
    else if (H.ramme && etasje != null && etasje !== UTE && (i < 0 || !H.etasjer[i].rom.length)) l.push(`Ingen rom i ${etasje.toLowerCase()} har mål ennå.`);
    if (kursId && !utsett) {
      const k = (D.kurser || {})[kursId], alle = liste(D.punkter).filter(p => p.kursId === kursId), vist = kurspunkter(), her = vist.filter(m => etasjeVises(m.rom)), ute = vist.filter(m => m.rom.etasje === UTE && !her.includes(m)).length, rom = [...new Set(her.map(m => m.rom.navn))], nr = k && k.nr != null && String(k.nr).trim(), navn = !k ? 'Kursen finnes ikke lenger' : nr ? 'Kurs ' + nr : k.navn || 'Kursen';
      const hvilke = rom.length > 3 ? `${rom.slice(0, 2).join(', ')} og ${rom.length - 2} rom til` : rom.join(', ').replace(/, ([^,]*)$/, ' og $1'), andre = [ute ? `${ute} ute` : '', vist.length > her.length + ute ? `${vist.length - her.length - ute} i andre etasjer` : '', alle.length > vist.length ? `${alle.length - vist.length} i rom uten mål` : ''].filter(Boolean).join(', ');
      l.push(!k ? navn + '.' : !alle.length ? `${navn} har ingen punkter ennå.` : her.length ? `${navn}: ${antall(her.length, 'punkt', 'punkter')} i ${hvilke}${andre ? `, ${andre}` : ''}.` : `${navn}: ${andre}.`); if (vist.length && !gaar && harTraad(kursId)) l.push('Stiplet vei er antatt.');
      if (!gaar) { const hule = her.filter(m => m.uplassert && !m.rom.uteplass); if (hule.length) l.push({ t: hule.length === 1 ? 'Hul prikk: vi vet rommet, ikke stedet.' : 'Hule prikker: vi vet rommet, ikke stedet.', knapper: [onPlass && [hule.length === 1 ? 'Sett den på plass' : 'Sett dem på plass', () => startUtsett(hule.map(m => m.id))], onPlasser && ['Åpne kartet', () => onPlasser(hule[0].rom.id)]].filter(Boolean) }); }
      if (vist.length && !gaar && !skapsted(kursId)) { const s = (k || {}).skap; l.push({ t: !s ? 'Kursen er ikke lagt til et skap.' : s.romNavn ? `${s.navn || 'Skapet'} står i ${s.romNavn}, som ikke har mål.` : `${s.navn || 'Skapet'} mangler rom.`, knapper: onSkap ? [[s && !s.romNavn ? 'Velg rom for skapet' : 'Åpne skapene', () => onSkap(kursId)]] : [] }); }
    }
    if (gaar && !utsett && !baand && !gaatt) l.push('Trykk på gulvet for å gå dit. Dra for å se deg rundt.');
    if (gaar && !utsett && lag.el && onPlass) { const hule = merkeliste.filter(m => m.slag === 'punkt' && m.uplassert && m.rom === gaar.rom && (!kursId || m.kursId === kursId)); if (hule.length) l.push({ t: `${antall(hule.length, 'punkt', 'punkter')} her uten sted.`, knapper: [[hule.length === 1 ? 'Sett det på veggen' : 'Sett dem på veggen', () => startUtsett(hule.map(m => m.id))]] }); }
    if (utsett) { /* bare det som gjelder nå */ } else if (solkart) l.push('Regnet med skyggen fra huset. Trær og naboer er ikke med.');
    else if (lag.sol && solInfo && H.ramme && !dogn) {
      const { p, oppe, kjent, ms, inn } = solInfo;
      if (p.alt < -0.833) { const n = nesteOpp(ms, inn.lat, inn.lon); l.push(`Sola er nede kl. ${kl(ms)}.` + (n ? ` Den står opp ca. ${kl(n)}.` : '')); }
      else l.push(oppe ? `Kl. ${kl(ms)} står sola i ${himmelnavn(p.az)}, ${Math.max(0, Math.round(p.alt))}° opp.` : `Sola er bak ${bakFjell(p, inn) ? 'fjellet' : 'en hindring'} i ${himmelnavn(p.az)}.`);
      if (!kjent) l.push('Retningen på huset mangler, så lyset er ikke riktig.');
    }
    const t = JSON.stringify(l); if (melding.dataset.t !== t) {
      melding.dataset.t = t; const ren = l.filter(q => typeof q === 'string').join(' '); melding.replaceChildren(...(ren ? [lagEl('span', 'linje', ren)] : []), ...l.filter(q => q.knapper).map(q => { const e = lagEl('span', 'linje', q.t + ' '); for (const [n, gjor] of q.knapper) { const kn = lagEl('button', '', n); kn.type = 'button'; kn.addEventListener('click', gjor); e.append(kn); } return e; }));
    } melding.hidden = !l.length;
  }
  function omModellen() {
    const uten = H.uplassert, borte = liste(D.punkter).filter(p => !punktInfo.has('punkt:' + p.id)), utenPos = merkeliste.filter(m => m.slag === 'punkt' && m.uplassert);
    tomt.hidden = !!H.ramme;
    if (!H.ramme) {
      const punkt = [], sol = innst((D.meta || {}).sol); punkt.push(H.antallRom ? 'bredde og dybde på rommene' : 'rom med bredde og dybde'); if (sol.forside == null) punkt.push('hvilken vei huset vender'); if (!((D.meta || {}).bygg || {}).tak) punkt.push('formen på taket');
      tomt.replaceChildren(lagEl('h2', '', 'Tomta er klar'), lagEl('p', '', (H.antallRom ? `${antall(H.antallRom, 'rom er lagt inn, men det', 'rom er lagt inn, men ingen')} har ikke mål ennå.`.replace('ingen har ikke', 'ingen har') : 'Ingen rom er lagt inn ennå.') + ' Huset bygger seg opp her, rom for rom, etter hvert som målene kommer.'), lagEl('p', 'svak', 'Mangler: ' + punkt.join(', ').replace(/, ([^,]*)$/, ' og $1') + '.'));
    }
    const l = []; if (uten.length) l.push(antall(uten.length, 'rom uten mål', 'rom uten mål')); if (H.anslag.length) l.push('noe er anslått'); if (!l.length && (borte.length || utenPos.length || H.utenVegg.length)) l.push('noe mangler plassering');
    om.hidden = !H.ramme || !l.length; if (om.hidden) return;
    const s = lagEl('summary', '', l.join(' · ').replace(/^./, c => c.toUpperCase())), inn = lagEl('div', 'h3d-om-inn');
    if (uten.length) { const u = lagEl('ul'); for (const r of uten) { const li = lagEl('li'), b = lagEl('button', '', r.navn); b.type = 'button'; b.addEventListener('click', () => { if (typeof onVelg === 'function') onVelg({ type: 'rom', id: r.id }); }); li.append(b, r.etasje && r.etasje !== 'Ikke plassert' ? ` ${r.etasje}` : ''); u.append(li); } inn.append(lagEl('h3', '', 'Vises ikke, mangler mål'), u); }
    const m = [...H.anslag]; if (utenPos.length) m.push({ t: `${antall(utenPos.length, 'punkt har', 'punkter har')} hul prikk: vi vet rommet, ikke stedet. `, kn: 'Sett dem på plass', gjor: () => { om.open = false; startUtsett(utenPos.map(m => m.id)); } }); if (borte.length) m.push(`${antall(borte.length, 'punkt', 'punkter')} vises ikke, fordi rommet mangler mål eller ikke er satt.`); if (H.utenVegg.length) m.push(`${antall(H.utenVegg.length, 'dør eller vindu', 'dører eller vinduer')} passer ikke til noen vegg.`);
    if (m.length) { const u = lagEl('ul'); for (const t of m) { const li = lagEl('li', '', t.t || t); if (t.kn && onPlass) { const kn = lagEl('button', '', t.kn); kn.type = 'button'; kn.addEventListener('click', t.gjor); li.append(kn); } u.append(li); } inn.append(lagEl('h3', '', 'Om modellen'), u); } om.replaceChildren(s, inn);
  }

  /* ---------- valg ---------- */
  function brukervalg(v) { const lik = v && valgt && v.type === valgt.type && v.id === valgt.id; valgt = v && !lik ? v : null; if (valgt) flyTil(valgt); fargelegg(); if (typeof onVelg === 'function') onVelg(valgt ? { ...valgt } : null); }
  /* En klynge åpnes ved å gå nærmere. Ligger punktene så tett at det ikke hjelper, legges de i ring. */
  function aapneKlynge(k) {
    const p = husrot.position, l = k.medlemmer, vid = f => Math.max(...l.map(f)) - Math.min(...l.map(f)), v = Math.hypot(vid(m => m.x + m.lx), vid(m => m.y + m.loft), vid(m => m.z + m.lz)), dist = Math.min(kam.dist * 0.62, Math.max(9, v * 3.4 / Math.min(1, bredde / hoyde)));
    /* avstanden på skjermen teller, ikke i rommet: ovenfra ligger mikroen rett oppå ovnen */
    const sk = l.map(m => { v3.set(m.x + m.lx + p.x, m.y + m.loft + p.y, m.z + m.lz + p.z).project(kamera); return [v3.x / 2 * bredde, v3.y / 2 * hoyde]; }), ny = Math.min(kam.dist, Math.max(dist, 9));
    let tett = Infinity; for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) tett = Math.min(tett, Math.hypot(sk[i][0] - sk[j][0], sk[i][1] - sk[j][1]));
    if ((tett * kam.dist / ny < Math.max(26, klyngeradius()) || ny > kam.dist * 0.8) && l.length <= 12) vifte = { l: new Map(l.map((m, i) => [m, i])), dist: ny };
    rort = true; tilbake.hidden = false; gaTil({ ...kam, x: k.x + p.x, y: k.y + p.y, z: k.z + p.z, dist: Math.min(kam.dist, Math.max(dist, 9)) }, true);
  }
  let traff = null;
  /* Stedet i modellen under et punkt på skjermen: flata man ser, ellers bakken. */
  function punktUnder(x, y) {
    stråle.setFromCamera(new Vector2(x / bredde * 2 - 1, 1 - y / hoyde * 2), kamera); const q = stråle.intersectObjects([...B.etasjer, B.tak].filter(e => e && e.gruppe.visible).map(e => e.gruppe), true).find(h => h.object.material.colorWrite !== false && treffBak(h)), o = stråle.ray.origin, d = stråle.ray.direction, t = q ? q.distance : d.y < -0.02 ? -o.y / d.y : 0;
    if (!(t > 0)) return null; const g = T.ramme, p = husrot.position, k = (v, a, b) => Math.max(a, Math.min(b, v)); return { x: k(o.x + d.x * t, g.x0 + p.x, g.x1 + p.x), y: Math.max(0, o.y + d.y * t), z: k(o.z + d.z * t, g.y0 + p.z, g.y1 + p.z), dist: kam.dist };
  }
  /* Andre trykk av to går nærmere stedet det første traff. Valget fra det første trykket står. */
  function dobbel() {
    if (!traff || gaar || utsett || baand) return; styring.stans();
    /* i snittet flyttes snittet til rommet man trykket på */
    if (snitter()) { const a = snittakse(), r = H.husramme, p = husrot.position, [fra, til] = a === 'x' ? [r.x1, r.x0] : [r.y1, r.y0]; snittet.sett(((a === 'x' ? traff.x - p.x : traff.z - p.z) + 0.6 - fra) / (til - fra)); return; }
    rort = true; tilbake.hidden = false; gaTil({ ...kam, ...traff, dist: Math.max(6, Math.min(kam.dist, traff.dist) * 0.55) }, true); }
  /* ---------- sett på plass: trykk i rommet der punktet er ---------- */
  let utsett = null, utsettVent = 0;
  const utsettNaa = () => utsett && punktInfo.get('punkt:' + utsett.l[utsett.i]);
  /* Går man inne, blir man stående der, og punktene i rommet settes på veggen der de er. Ellers åpnes etasjen ovenfra. */
  function startUtsett(ids) {
    const l = ids.map(id => punktInfo.get('punkt:' + id)).filter(m => m && (!gaar || m.rom === gaar.rom) && !m.rom.uteplass && m.rom.form && etasjeTil(m.rom) >= 0).sort((a, b) => etasjeTil(a.rom) - etasjeTil(b.rom) || String(a.rom.id).localeCompare(String(b.rom.id))).map(m => m.id);
    if (!l.length || tur || !onPlass) return; if (ferd !== 'snu' && !gaar) settFerd('snu'); utsett = { l, i: 0, for_: { etasje, autoEtasje } }; rot.dataset.utsett = '1'; if (onVelg) onVelg(null); visUtsett();
  }
  function visUtsett() {
    const m = utsettNaa(); if (!m) { sluttUtsett(); return; } if (gaar) { valgt = null; fargelegg(); return; } const r = m.rom, navn = H.etasjer[etasjeTil(r)].navn;
    valgt = { type: 'rom', id: r.id }; if (etasje !== navn) { etasje = navn; if (onEtasje) onEtasje(navn); lyssett(); }
    fargelegg(); const u = utsyn(), th = Math.tan(FOV * RAD / 2), p = husrot.position; rort = true; tilbake.hidden = true;
    gaTil({ ...u, x: r.midt.x + p.x, z: r.midt.y + p.z, y: navnGulv(r) + p.y + 0.4, dist: Math.min(u.dist, Math.max(8, (r.plan.b + 1.4) / 2 / (th * bredde / hoyde), (r.plan.d + 1.6) / 2 / (th * 0.62))) }, true);
  }
  function sluttUtsett(tegn = true) {
    if (!utsett) return; const f = utsett.for_; clearTimeout(utsettVent); utsett = null; delete rot.dataset.utsett; valgt = null; if (!tegn) return; if (gaar) { fargelegg(); return; }
    if (etasje !== f.etasje) { etasje = f.etasje; if (onEtasje) onEtasje(etasje); lyssett(); } autoEtasje = f.autoEtasje; visMelding(); rort = false; gaTil(utsyn(), true); fargelegg();
  }
  function nesteUtsett() { clearTimeout(utsettVent); if (!utsett) return; utsett.i++; utsett.feil = utsett.satt = false; visUtsett(); }
  function plasserHer(x, y) {
    const m = utsettNaa(); if (!m) return; const r = m.rom, p = husrot.position; stråle.setFromCamera(new Vector2(x / bredde * 2 - 1, 1 - y / hoyde * 2), kamera);
    /* Traff man gulvet, er det stedet. Traff man en vegg, er det stedet på veggen, når veggen er i riktig rom. */
    const t = punktUnder(x, y), d = stråle.ray.direction, h = t ? [t.x - p.x, t.z - p.z] : null, gulv = t && t.y - p.y < navnGulv(r) + 0.2, inn = h && (gulv ? h : [h[0] - d.x * 0.14, h[1] - d.z * 0.14]), her = inn && aapenEtasje().rom.find(q => q.form && inni(q.form, ...inn)); let q = null;
    if (h && (gulv ? her === r : !her || her === r)) { if (inni(r.form, ...h)) q = h; else { const n = naermest(r.form, ...h); if (n.d < 0.4) q = [n.x, n.y]; } }
    if (!q) { utsett.feil = her && her !== r ? her.navn : '-'; utsett.satt = false; clearTimeout(utsettVent); visMelding(); return; }
    const k = v => Math.round(Math.max(0, Math.min(1, v)) * 1000) / 1000; utsett.feil = false; utsett.satt = true; const pos = { x: k((q[0] - r.plan.x) / r.plan.b), y: k((q[1] - r.plan.y) / r.plan.d) };
    /* Inne peker man på høyden også. Er den omtrent som vanlig for typen, trengs den ikke. Apparater og rør står der de står: på gulvet eller ved benken. */
    if (gaar && !gulv && ['Stikkontakt', 'Bryter', 'Lys', 'Varme', 'Ventilasjon', 'Smarthus'].includes(m.type)) { const z = Math.round((t.y - p.y - navnGulv(r)) * 20) / 20, vanlig = m.type === 'Lys' ? r.h : { Stikkontakt: 0.3, Bryter: 1.1 }[m.type] ?? 0.8; pos.z = Math.abs(z - vanlig) > (m.type === 'Lys' ? 0.4 : 0.12) ? Math.max(0.05, z) : null; }
    onPlass(m.id, pos);
    visMelding(); clearTimeout(utsettVent); utsettVent = setTimeout(nesteUtsett, 2600);
  }
  /* ---------- målebånd: to trykk gir avstanden ---------- */
  /* Punktet man traff, i husets mål. Ovenfra måles det langs gulvet, og nær en vegg eller et hjørne festes det der. Inne kan man også måle høyder. */
  function maalsted(x, y) {
    const t = punktUnder(x, y), p = husrot.position; if (!t) return null; const q = { x: t.x - p.x, y: t.y - p.y, z: t.z - p.z }, e = aapenEtasje(); if (!e) return q;
    const paaVegg = q.y > e.gulv + 0.12, gulv = !gaar || !paaVegg, hj = gulv && paaVegg ? 0.6 : 0.28; if (gulv) q.y = e.gulv; let b = null, bd = !gulv ? 0.12 : paaVegg ? 0.5 : 0.32, hd = hj;
    for (const r of e.rom) if (r.form) { const n = naermest(r.form, q.x, q.z), inne = inni(r.form, q.x, q.z), h = gulv ? r.form.find(h => Math.hypot(h[0] - q.x, h[1] - q.z) < hd) : null; if (h) { hd = Math.hypot(h[0] - q.x, h[1] - q.z); b = h; } else if (hd === hj && n.d < (inne && !paaVegg ? Math.min(bd, 0.16) : bd)) { bd = n.d; b = [n.x, n.y]; } }
    if (b) { q.x = b[0]; q.z = b[1]; } q.rom = e.rom.find(r => r.form && (inni(r.form, q.x, q.z) || naermest(r.form, q.x, q.z).d < 0.02)); return q;
  }
  const maalt = () => { const [a, b] = baand.p; return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); }, maaltekst = () => new Intl.NumberFormat('nb-NO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(maalt()) + ' m';
  function maalHer(x, y) { const q = maalsted(x, y); if (!q) return; if (baand.p.length > 1) baand.p = []; baand.p.push(q); fargelegg(); }
  function plasserMaal() {
    maalnavn.hidden = !baand || baand.p.length < 2 || !!bev && bev.flyttes.length > 0; if (maalnavn.hidden) return; const [a, b] = baand.p, p = husrot.position; v3.set((a.x + b.x) / 2 + p.x, (a.y + b.y) / 2 + p.y, (a.z + b.z) / 2 + p.z).project(kamera);
    const t = maaltekst(); if (maalnavn.textContent !== t) maalnavn.textContent = t; maalnavn.hidden = v3.z > 1; maalnavn.style.transform = `translate(${((v3.x + 1) / 2 * bredde).toFixed(1)}px,${((1 - v3.y) / 2 * hoyde).toFixed(1)}px) translate(-50%,-50%)`;
  }
  /* Kortet og merkene som dukker opp etter et trykk, skal ikke ta det andre trykket i et dobbelttrykk */
  let nettoppVent = 0; const nettopp = () => { rot.dataset.nettopp = '1'; clearTimeout(nettoppVent); nettoppVent = setTimeout(() => { delete rot.dataset.nettopp; }, 330); };
  function trykk(x, y, slag) { nettopp();
    traff = null; if (!H.ramme) return; if (utsett) { plasserHer(x, y); return; } if (baand) { maalHer(x, y); return; } const r = slag === 'touch' ? 26 : 18; let best = null, bd = r;
    for (const m of [...merker.liste, ...merker.klynger]) if (m.treff && !m.iKlynge) {
      v3.set(m.x + (m.lx || 0), m.y + (m.loft || 0), m.z + (m.lz || 0)).add(husrot.position).project(kamera); if (v3.z > 1) continue; const d = Math.hypot((v3.x + 1) / 2 * bredde + (m.rad || 0) * storrelse - x, (1 - v3.y) / 2 * hoyde + (m.dy || 0) - y);
      /* det som er tonet ned bak en vegg, må treffes midt på, ellers velges rommet */
      if (d < bd && (d < r * 0.45 || kursId || aapenEtasje() || !skjult({ x: m.x, y: m.y - 0.3 + (m.loft || 0), z: m.z }, husrot.position))) { bd = d; best = m; }
    }
    traff = punktUnder(x, y);
    if (best && best.slag === 'klynge') { aapneKlynge(best); return; }
    if (best) { const m = best; if (tent && m.type === 'Lys' && m.slag === 'punkt') { const id = m.romId || m.rom.id; valgt = { type: 'punkt', id: m.id }; bryter(id, m.id); if (onVelg) onVelg({ ...valgt }); return; } brukervalg(m.slag === 'sak' ? { type: 'rom', id: m.id } : { type: m.slag, id: m.id }); return; }
    if (vifte) { vifte = null; be(); }
    if (gaar) { if (valgt) brukervalg(null); const d = dorUnder(x, y, traff && traff.dist); if (d) { sving(d, d.til ? 0 : 1); return; } if (traff) { if (!gaatt) { gaatt = true; try { localStorage.setItem('hus.3d.gaatt', '1'); } catch { /* privat vindu */ } visMelding(); } const p = husrot.position; gaaTilSted(traff.x - p.x, traff.z - p.z); } return; }
    stråle.setFromCamera(new Vector2(x / bredde * 2 - 1, 1 - y / hoyde * 2), kamera);
    const o = stråle.ray.origin, d = stråle.ray.direction, p = husrot.position, aapen = aapenEtasje(), paaPlan = (rom, h, v = NULL) => { const t = (h + p.y - o.y) / d.y; if (t < 0) return null; const a = o.x + d.x * t - p.x - (v.x || 0), b = o.z + d.z * t - p.z - (v.z || 0); return rom.find(q => inni(q.form, a, b)); };
    let rom = null;
    if (sprengt()) for (let i = H.etasjer.length - 1; i >= 0 && !rom; i--) rom = paaPlan(H.etasjer[i].rom, H.etasjer[i].gulv + B.etasjer[i].y, B.etasjer[i]);
    else rom = aapen && paaPlan(aapen.rom, aapen.gulv);
    if (!rom && !sprengt()) {
      /* utenfra: finn flata som ble truffet, og rommet like innenfor */
      const synl = B.etasjer.filter(e => e.gruppe.visible).map(e => e.gruppe), tr = stråle.intersectObjects([...synl, ...(B.tak && B.tak.gruppe.visible ? [B.tak.gruppe] : [])], true).filter(q => q.object.material.colorWrite !== false && treffBak(q))[0];
      const uteTreff = r0 => { const h = B.romflater.get(r0.id).y; return paaPlan([r0], h) && { r: r0, t: (h + p.y - o.y) / d.y }; }, uteTr = H.ute.filter(etasjeVises).map(uteTreff).filter(Boolean).sort((a, b) => a.t - b.t)[0], uteRom = uteTr && uteTr.r;
      if (tr && !(uteRom && uteTr.t < tr.distance + 0.05)) { const q = tr.point.clone().sub(p); if (tr.object.userData.navn !== 'tak') { const e = [...H.etasjer].reverse().find(q2 => q2.gulv - 0.3 <= q.y && q2.rom.length); if (e) { let n = null, nd = 1.2; for (const q3 of e.rom) { const a = inni(q3.form, q.x, q.z) ? 0 : naermest(q3.form, q.x, q.z).d; if (a < nd) { nd = a; n = q3; } } rom = n; } } }
      else rom = uteRom;
    }
    if (rom) brukervalg({ type: 'rom', id: rom.id }); else if (valgt) brukervalg(null);
  }

  /* Delt opp på PC viser trange rom bare verdien. Navnet kommer når musa er over rommet. */
  let pekt = null;
  function pek(x, y) {
    let r = null; if (x != null && rot.dataset.delt && romtall && B) {
      stråle.setFromCamera(new Vector2(x / bredde * 2 - 1, 1 - y / hoyde * 2), kamera); const o = stråle.ray.origin, d = stråle.ray.direction, p = husrot.position;
      for (let i = H.etasjer.length - 1; i >= 0 && !r; i--) { const e = B.etasjer[i], t = (H.etasjer[i].gulv + e.y + p.y - o.y) / d.y; if (t > 0) r = H.etasjer[i].rom.find(q => inni(q.form, o.x + d.x * t - p.x - (e.x || 0), o.z + d.z * t - p.z - (e.z || 0))); }
    }
    const e = r && etiketter.get(r.id); if (pekt === (e || null)) return; if (pekt) pekt.e.classList.remove('pekt'); pekt = e || null; if (pekt) pekt.e.classList.add('pekt');
  }
  flate.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !e.buttons && rot.dataset.delt) { const q = flate.getBoundingClientRect(); pek(e.clientX - q.left, e.clientY - q.top); } }, { passive: true }); flate.addEventListener('pointerleave', () => pek());

  /* ---------- styring og hendelser ---------- */
  const rorNaa = () => { if (bev && bev.til) bev.til = null; rort = true; tilbake.hidden = false; };
  const nullstill = () => { if (gaar) { gaar.se = senk(); be(); return; } vipp = 0; vippe.value = '0'; rort = false; tilbake.hidden = true; styring.stans(); gaTil(utsyn(), true); };
  const styring = lagStyring(flate, kam, { grense: () => { const r = T.ramme, p = husrot.position; return { min: 3, maks: sfaere * 9, x0: r.x0 + p.x, x1: r.x1 + p.x, z0: r.y0 + p.z, z1: r.y1 + p.z, y0: 0, y1: Math.max(1, H.topp + p.y) }; }, start: () => { if (!gaar) rorNaa(); else { gaar.slutt = null; } }, endret: be, ferd: () => (gaar ? gangstyring : ferd === 'kart' && vipp < 0.12 ? kartstyring : null), trykk, dobbel, punkt: punktUnder, nullstill, avbryt: () => { if (valgt) brukervalg(null); }, rolig });
  const av = new AbortController(), sig = { signal: av.signal };
  tilbake.addEventListener('click', nullstill, sig);
  hvorValg.addEventListener('change', () => { const r = gaar && aapenEtasje().rom.find(q => q.id === hvorValg.value); hvorValg.blur(); gaaTilRom(r); }, sig);
  /* skyveren vipper kartet: bildet går fra flatt til vanlig rom mens kameraet senkes */
  vippe.addEventListener('input', () => { vipp = Number(vippe.value); if (bev) bev.til = null; kam.pol = 0.002 + vipp * 1.05; kam.fov = 6 + 18 * Math.min(1, vipp * 2); if (vipp < 0.12) kam.az = kartvinkel(); rort = true; tilbake.hidden = false; be(); }, sig);
  const merkUt = () => { rot.dataset.tema = erMork() ? 'mork' : 'lys'; rot.dataset.natt = U.natt ? '1' : ''; };
  const nyttTema = () => { const f = rot.dataset.tema; merkUt(); if (f === undefined || f === rot.dataset.tema) return; F = farger(); altNytt(false); };
  morkMq.addEventListener('change', nyttTema, sig);
  const temaVakt = new MutationObserver(nyttTema); temaVakt.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const vakt = new ResizeObserver(() => { const b = rot.clientWidth, h = rot.clientHeight; if (b === bredde && h === hoyde) return; bredde = b; hoyde = h; if (!b || !h) return; rot.classList.toggle('lav', lavt());  rot.classList.toggle('bred', bredde >= 1000); opplosning(); for (const q of etiketter.values()) q.b = 0; const f = rad; if (!rort && !gaar) gaTil(utsyn(), false); if (f !== rad) fargelegg(); be(); }); vakt.observe(rot);
  /* Telefonen kan ta tilbake skjermkortet når appen ligger i bakgrunnen. Vanligvis kommer det igjen av seg selv. Gjør det ikke det, sier vi fra. */
  let taptTid = 0;
  const sjekkTapt = () => { clearTimeout(taptTid); if (tapt && !stoppet && !document.hidden) taptTid = setTimeout(() => { if (tapt && !stoppet && !document.hidden && typeof onTapt === 'function') onTapt(); }, 2500); };
  flate.addEventListener('webglcontextlost', e => { e.preventDefault(); tapt = true; cancelAnimationFrame(raf); raf = 0; navnelag.classList.add('borte'); sjekkTapt(); }, sig);
  flate.addEventListener('webglcontextrestored', () => { tapt = false; clearTimeout(taptTid); forrigeTid = 0; R.shadowMap.needsUpdate = true; opplosning(); be(); }, sig);
  document.addEventListener('visibilitychange', sjekkTapt, sig);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && lag.sol) { lyssett(); visMelding(); } be(); }, sig);

  function altNytt(animer) { bygg(); if (etasje != null && etasje !== UTE && aktiv() < 0 && H.ramme && !H.etasjer.length) etasje = null; innhold(); lyssett(); if (gaar && !startGange()) { gaar = null; ferd = 'snu'; H.aapneDorer = false; } gaTil(rort || gaar ? null : utsyn(), animer); fargelegg(); }
  function oppdater(ny) {
    if (stoppet) return; D = ny && typeof ny === 'object' ? ny : {};
    const m = D.meta || {}, n = JSON.stringify([liste(D.rom).map(r => [r.id, r.navn, r.etasje, r.del, r.plan, r.mobler]), m.bygg, D.apninger, D.uteplasser, m.sol && m.sol.forside, U.navn, U.flate ? 0 : 1, ferd === 'gaa', aarstid]);
    H = n === geoNokkel ? H : lesHus(D);
    if (n !== geoNokkel) { geoNokkel = n; if (valgt && valgt.type === 'rom' && !H.rom.some(r => r.id === valgt.id)) valgt = null; altNytt(false); }
    else { innhold(); lyssett(); fargelegg(); }
  }

  const api = {
    oppdater,
    settEtasje(navn) { if (stoppet) return; const ny = navn || null; if (ny === etasje) return; sluttUtsett(false); autoEtasje = false; const f = aktiv(); etasje = ny; const i = aktiv(); if (ferd === 'snitt') { settFerd('snu'); etasje = ny; } if (ferd !== 'snu') { if (i < 0) { settFerd('snu'); return; } if (gaar) startGange(); } lyssett();
      if (gaar) { gaTil(null, false); fargelegg(); return; }
      if (rort && f >= 0 && i >= 0) { const b = boks(); gaTil({ ...kam, y: (b.y0 + b.y1) / 2 }, true); } else { const u = utsyn(); if (rort) u.az = kam.az; gaTil(u, true); } fargelegg(); },
    settLag(l) { if (stoppet || !l) return; const f = { ...lag }; for (const k in lag) if (typeof l[k] === 'boolean') lag[k] = l[k]; if (f.mobler !== lag.mobler) { altNytt(false); if (f.spreng === lag.spreng && f.tak === lag.tak) return; } lyssett(); if (f.spreng !== lag.spreng) { rort = false; fokusEtasje = null; tilbake.hidden = true; gaTil(utsyn(), true); } else if (f.tak !== lag.tak) gaTil(rort ? null : utsyn(), true); fargelegg(); },
    settKurs(id, paaNytt = false) {
      if (stoppet) return; const ny = id || null; if (ny === kursId && !paaNytt) return; sluttUtsett(false); const f = !!kursId, xr = rontgen(); kursId = ny; if (!kursId || paaNytt) ledKurs = null; settSteder();
      /* ligger kursen i én etasje, åpnes den. Går den over flere, vises hele huset */
      const l = [...new Set(kurspunkter().map(m => { const i = etasjeTil(m.rom); return i >= 0 ? i : H.etasjer.findIndex(e => e.navn === m.rom.paa); }))].filter(i => i >= 0 && H.etasjer[i].omriss.length).sort((a, b) => a - b); let til = etasje;
      if ((ferd === 'snu' && !sprengt()) || ferd === 'kart') { if (kursId && l.length === 1) til = H.etasjer[l[0]].navn; else if (kursId && l.length && ferd === 'kart') { if (!l.includes(aktiv())) til = H.etasjer[l[0]].navn; } else if (kursId ? l.length && (autoEtasje || !l.includes(aktiv())) : autoEtasje && ferd === 'snu') til = null; }
      const skift = til !== etasje; if (skift) { etasje = til; autoEtasje = til != null; rort = false; if (onEtasje) onEtasje(etasje); }
      if (skift || f !== !!kursId) lyssett(); visMelding(); if (skift || rontgen() || (H.ramme && !gaar && !rort) || (xr && !rort)) { rort = false; tilbake.hidden = true; gaTil(utsyn(), true); } fargelegg();
    },
    /* Lys per rom fra 0 til 1, for eksempel { stue: 0.6, bad: 0 }. Rom som ikke er med, regnes som ukjent og lyser svakt om kvelden. null glemmer alt. */
    settDogn(paa) { if (!stoppet && H.ramme) settDogn(paa); },
    /* 'dag', 'mars', 'juni' eller 'des' farger tomta etter hvor mange timer sol den får. '' skrur av. Virker sammen med laget Sol. */
    settSolkart(v) { if (!stoppet) settSolkart(v || ''); },
    settLys(l) { if (stoppet) return; lysStyrt.clear(); for (const [k, v] of Object.entries(l || {})) lysStyrt.set(k, v === true ? 1 : tall(v) ? Math.max(0, Math.min(1, v)) : 0); nyttLys(); },
    /* Grader per rom, for eksempel { stue: 21.4 }. null skrur av laget. */
    settVarme(l) { if (!stoppet) settTall(l, g => ({ farge: varmefarge(g), tekst: nb(g) + '°' })); },
    /* Varmekart på gulvene: { etasjer: { navn: { celler, r, form } }, farge(verdi), rom: Map(id → { tekst, lang }) }, se js/varmekart.js. null skrur av. */
    settVarmekart(v) { if (stoppet) return; varmeinn = v || null; settTall(v ? Object.fromEntries(v.rom) : null, q => ({ farge: new Color('#ffffff'), tekst: q.tekst, lang: q.lang }), q => !!q && typeof q.tekst === 'string', true); },
    /* Watt per rom. Det rommet som bruker mest, er tydeligst. null skrur av laget. */
    settStrom(l) { if (stoppet) return; const mest = Math.max(1, ...Object.values(l || {}).filter(tall)); settTall(l, w => ({ farge: new Color('#e8e4d6').lerp(new Color('#e2641c'), Math.sqrt(Math.max(0, w) / mest)), tekst: watt(w) })); },
    /* Tilstand per rom: { gang: { tekst: 'Dør åpen', niva: 'ok' | 'obs' | 'fare' } }. null skrur av laget. */
    settTilstand(l) { if (!stoppet) settTall(l, v => ({ stille: !!v.stille, farge: new Color({ obs: '#f0b429', fare: '#d6382c' }[v.niva] || '#7fb08a'), tekst: v.tekst, klasse: 'grader tilstand' }), v => !!v && typeof v.tekst === 'string'); },
    /* Lamper med egen bryter: [{ id, rom, punkt, navn, paa }]. null fjerner bryterne. */
    settLamper(l) { if (stoppet) return; brytere = Array.isArray(l) && l.length ? l : null; fargelegg(); },
    /* fargen kursen har på punktene, eller null */
    kursfarge: id => kursfarger.get(id) || null,
    /* 'snu', 'kart' eller 'gaa'. Kart og gange trenger en etasje. Er ingen valgt, brukes den øverste. */
    settFerd(n) { if (!stoppet && H.ramme && n !== ferd) settFerd(n); return ferd; },
    /* et av navnene i UTSEENDER */
    settUtseende(navn) { const u = UTSEENDER[navn] || UTSEENDER.naturtro; if (stoppet || u === U) return; U = u; F = farger(); merkUt(); oppdater(D); },
    /* 'vaar', 'sommer', 'host', 'vinter', 'naa' (følger datoen) eller '' */
    settAarstid(n) { const a = n === 'naa' ? aarstidNaa(new Date()) : AARSTIDER[n] ? n : ''; if (stoppet || a === aarstid) return; aarstid = a; F = farger(); oppdater(D); },
    /* { topp, bunn, kort }: skjermpunkter appen dekker med knapper over modellen, og med et kort nederst når noe er valgt */
    settKant(k) {
      if (stoppet || !k) return; if (tur) { for (const n in tomKant) if (tall(k[n])) tomKant[n] = Math.max(0, k[n]); return; } const f = kant.topp + '|' + kant.bunn; for (const n in kant) if (tall(k[n])) kant[n] = Math.max(0, k[n]); rot.classList.toggle('medkort', kant.kort > 0);
      if (tall(k.fri)) rot.classList.toggle('trangt', k.fri < 275); rot.style.setProperty('--topp', kant.topp + 'px'); rot.style.setProperty('--bunn', kant.bunn + kant.kort + 'px'); if (f !== kant.topp + '|' + kant.bunn && !rort && !bev) gaTil(utsyn(), false);
    },
    /* punktene settes på plass ett og ett. Stedet kommer i onPlass(id, { x, y }) */
    settUt(ids) { if (!stoppet) startUtsett(ids); },
    velg(v) { if (stoppet || (utsett && !v)) return; sluttUtsett(false); valgt = v && v.id && ['rom', 'punkt', 'nett'].includes(v.type) ? { type: v.type, id: v.id } : null;
      const r = valgt && (valgt.type === 'rom' ? H.rom.find(q => q.id === valgt.id) : (punktInfo.get(valgt.type + ':' + valgt.id) || {}).rom);
      if (r && !etasjeVises(r)) api.settEtasje(r.etasje === UTE ? null : r.etasje); else fargelegg(); if (r) flyTil(valgt); },
    /* Rundturen «Vis meg huset». naar({ helt, etasje, ferd }) kalles når den er ferdig eller stoppet. Uten naar kan den fortsatt stoppes med stoppRundtur(). */
    rundtur(naar) { return stoppet ? false : startTur(naar); },
    stoppRundtur() { if (tur) tur.stopp(); },
    /* Bildet slik det står nå, uten navn og punkter og med gjennomsiktig himmel. Gir en Blob. */
    bilde(type = 'image/webp', kvalitet = 0.9) { if (stoppet || !bredde) return Promise.reject(new Error('3D-visningen er ikke klar')); cancelAnimationFrame(raf); raf = 0; tegn(performance.now()); return new Promise((ja, nei) => flate.toBlob(b => (b ? ja(b) : nei(new Error('Fikk ikke laget bildet'))), type, kvalitet)); },
    /* Visningen som PNG i høy oppløsning, med himmel og navn og uten knapper. fot er en linje som skrives nederst i bildet. */
    /* Målebåndet: to trykk viser avstanden. onMaalt() kalles når brukeren trykker Ferdig. */
    settMaal(paa) { if (stoppet || !!baand === !!paa) return; baand = paa ? { p: [], n: '' } : null; if (baand) { sluttUtsett(false); valgt = null; rot.dataset.maal = '1'; navnelag.after(maalnavn); } else { delete rot.dataset.maal; maalnavn.hidden = true; } fargelegg(); },
    /* Er møblene som vises, eksempler? Det som er flyttet, står der noen har satt det. */
    moblertekst() { const i = aktiv(), l = !H || !lag.mobler ? [] : H.etasjer.filter((e, j) => i < 0 || i === j).flatMap(e => e.mobler || []), n = l.filter(q => q.flyttet).length; return !l.length || n === l.length ? '' : n ? 'Møblene som ikke er flyttet, er eksempler.' : 'Møblene er eksempler.'; },
    bildefil(fot = '') {
      if (stoppet || tapt || !bredde || !hoyde) return Promise.reject(new Error('3D-visningen er ikke klar')); cancelAnimationFrame(raf); raf = 0; let l = null;
      try { const maks = mobil ? 6e6 : 13e6; R.setPixelRatio(Math.max(1, Math.min(4096 / Math.max(bredde, hoyde), Math.sqrt(maks / (bredde * hoyde))))); R.setSize(bredde, hoyde, false); tegn(performance.now()); l = settSammen(flate, rot, navnelag, bredde, hoyde, fot); } finally { opplosning(); tegn(performance.now()); be(); }
      return new Promise((ja, nei) => (l ? l.toBlob(b => { l.width = 0; if (b) ja(b); else nei(new Error('Fikk ikke laget bildet')); }, 'image/png') : nei(new Error('Fikk ikke laget bildet'))));
    },
    stopp() {
      if (stoppet) return; stoppet = true; if (tur) tur.avbryt(); cancelAnimationFrame(raf); clearInterval(solTid); clearTimeout(finTid); clearTimeout(taptTid); styring.stopp(); av.abort(); temaVakt.disconnect(); vakt.disconnect();
      if (dogn) dogn.stopp(); if (varmegulv) varmegulv.rydd.forEach(x => x.dispose()); if (avfall) avfall.forEach(x => x.dispose()); B.rydd.forEach(x => x.dispose()); T.rydd.forEach(x => x.dispose()); lamper.forEach(x => x.rydd.forEach(r => r.dispose())); tomListe(pyntRydd); tomListe(solRydd); merker.rydd(); sol.dispose(); himmel.dispose(); scene.clear(); R.dispose(); R.forceContextLoss(); rot.remove(); etiketter.clear(); D = {}; H = B = T = null;
    }
  };
  nyttTema(); { const f = ferd; ferd = 'snu'; oppdater(data); if (f !== 'snu' && H.ramme) settFerd(f); }
  return api;
}
