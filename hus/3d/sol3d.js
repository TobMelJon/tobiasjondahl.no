/* Hvor sola står. Kopi av regnestykket i hus/js/sol.js (NOAA), uten noe av visningen. */
const RAD = Math.PI / 180;
const HIMMELNAVN = ['nord', 'nordøst', 'øst', 'sørøst', 'sør', 'sørvest', 'vest', 'nordvest'];
export const norm = v => ((v % 360) + 360) % 360;
export const himmelnavn = az => HIMMELNAVN[Math.round(norm(az) / 45) % 8];
const tall = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

export function innst(m) {
  m = m && typeof m === 'object' ? m : {};
  const f = tall(m.forside, null), h = Array.isArray(m.hinder) ? m.hinder : [];
  return { lat: tall(m.lat, 60.4), lon: tall(m.lon, 5.3), forside: f == null ? null : norm(f), hinder: HIMMELNAVN.map((_, i) => tall(h[i], 0)) };
}
function bane(ms) {
  const T = (ms / 86400000 + 2440587.5 - 2451545) / 36525;
  const L0 = norm(280.46646 + T * (36000.76983 + 0.0003032 * T));
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(M * RAD) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * M * RAD) * (0.019993 - 0.000101 * T) + Math.sin(3 * M * RAD) * 0.000289;
  const om = 125.04 - 1934.136 * T;
  const lam = L0 + C - 0.00569 - 0.00478 * Math.sin(om * RAD);
  const eps = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(om * RAD);
  const dek = Math.asin(Math.sin(eps * RAD) * Math.sin(lam * RAD)) / RAD;
  const y = Math.pow(Math.tan(eps / 2 * RAD), 2);
  const tj = 4 / RAD * (y * Math.sin(2 * L0 * RAD) - 2 * e * Math.sin(M * RAD) + 4 * e * y * Math.sin(M * RAD) * Math.cos(2 * L0 * RAD)
    - 0.5 * y * y * Math.sin(4 * L0 * RAD) - 1.25 * e * e * Math.sin(2 * M * RAD));
  return { dek, tj };
}
/* Retning (0 = nord, 90 = øst) og høyde over horisonten, i grader. */
export function solPos(ms, lat, lon) {
  const { dek, tj } = bane(ms), min = (ms / 60000) % 1440;
  const ha = (norm((min + tj + 4 * lon) / 4) - 180) * RAD, f = lat * RAD, d = dek * RAD;
  const alt = Math.asin(Math.sin(f) * Math.sin(d) + Math.cos(f) * Math.cos(d) * Math.cos(ha)) / RAD;
  return { az: norm(Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(f) - Math.tan(d) * Math.cos(f)) / RAD + 180), alt };
}
const hinderVed = (az, h) => { const i = norm(az) / 45, a = Math.floor(i) % 8, t = i - Math.floor(i); return h[a] * (1 - t) + h[(a + 1) % 8] * t; };
export const synlig = (p, inn) => p.alt > Math.max(-0.5, hinderVed(p.az, inn.hinder));
const klokke = new Intl.DateTimeFormat('nb-NO', { timeZone: 'Europe/Oslo', hourCycle: 'h23', hour: '2-digit', minute: '2-digit' });
export const kl = ms => klokke.format(ms).replace('.', ':');
/* Dagens bane i norsk tid: ett punkt hvert tiende minutt fra midnatt til midnatt. */
export function dagsbane(ms, lat, lon) {
  const [t, m] = kl(ms).split(':').map(Number), start = ms - (t * 60 + m) * 60000, ut = [];
  for (let i = 0; i <= 144; i++) { const q = start + i * 600000; ut.push({ ms: q, hel: i % 18 === 0 && i > 0 && i < 144, ...solPos(q, lat, lon) }); }
  return ut;
}
/* Neste gang sola kommer over horisonten, eller null når den ikke gjør det på et døgn. */
export function nesteOpp(ms, lat, lon) { for (let i = 1; i <= 288; i++) if (solPos(ms + i * 300000, lat, lon).alt > -0.833) return ms + i * 300000; return null; }
