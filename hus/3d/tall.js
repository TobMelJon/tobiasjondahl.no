/* Tall på lerret. Vanlig tekst får like brede sifre av stilarket, men et lerret kan ikke be skriften om det.
   Her får derfor hvert siffer samme plass: så mye som det bredeste sifferet i skriften som er valgt på lerretet. */
const SIFRE = [...'0123456789'], siffer = (t) => t.length === 1 && t >= '0' && t <= '9';
const biter = (c, tekst) => {
  const deler = String(tekst).match(/\d|\D+/g) || [], rute = deler.some(siffer) ? Math.max(...SIFRE.map((s) => c.measureText(s).width)) : 0;
  return deler.map((t) => ({ t, b: siffer(t) ? rute : c.measureText(t).width }));
};
/** Bredden teksten får når sifrene står i like brede ruter */
export const tallBredde = (c, tekst) => biter(c, tekst).reduce((s, d) => s + d.b, 0);
/** Som fillText, men med like brede sifre. strek: tegn omrisset først. maks: klem teksten sammen når den er bredere enn dette. */
export function tallTekst(c, tekst, x, y, { strek = false, maks = Infinity } = {}) {
  const d = biter(c, tekst), hele = d.reduce((s, e) => s + e.b, 0), just = c.textAlign;
  const start = just === 'center' ? -hele / 2 : just === 'right' || just === 'end' ? -hele : 0;
  c.save(); c.translate(x, y); if (hele > maks) c.scale(maks / hele, 1); c.textAlign = 'center';
  for (const slag of strek ? ['strokeText', 'fillText'] : ['fillText']) { let p = start; for (const e of d) { c[slag](e.t, p + e.b / 2, 0); p += e.b; } }
  c.restore();
  return hele;
}
