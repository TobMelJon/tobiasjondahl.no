// Lenkene nederst på forsiden: klikk med ekte mus skal føre til riktig adresse. Kjøres med: node --test forside/test/lenker.test.mjs
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { start } from './nettleser.mjs';

let N; before(async () => { N = await start(); }); after(() => N.slutt());
const VINDUER = [[1600, 860], [1280, 720], [820, 1180], [390, 844]];
const MAATER = {
    rullet: async s => { await s.goto(N.rot + '/'); await s.waitForSelector('.levende'); await s.evaluate(() => scrollTo(0, 1e6)); },
    'åpnet rett ned': async s => { await s.goto(N.rot + '/#kontakt'); },
    'nytt vindu': async (s, W, H) => { await s.setViewportSize({ width: W + 210, height: H - 90 }); await s.goto(N.rot + '/#kontakt'); await s.waitForSelector('.levende'); await s.waitForTimeout(400);
        await s.evaluate(() => { window.endret = new Promise(r => addEventListener('resize', () => requestAnimationFrame(() => requestAnimationFrame(r)))); }); // målene tas først når siden har flyttet på alt
        await s.setViewportSize({ width: W, height: H }); await s.evaluate(() => window.endret); await s.evaluate(() => scrollTo(0, 1e6)); },
};
// [navn, hva som klikkes, adressen]
const LENKER = [['ordet', s => s.locator('.prosjekt:last-child .tittel'), '/kontakt/', [.3, .4]], ['Skriv til meg', s => s.getByText('Skriv til meg'), '/kontakt/'], ['Den gamle nettsiden', s => s.getByText('Den gamle nettsiden'), '/arkiv/'],
    ['Slektstre i menyen', s => s.locator('#meny nav a').nth(0), '/slektstre/'], ['Huset i menyen', s => s.locator('#meny nav a').nth(1), '/hus/'], ['Kontakt i menyen', s => s.locator('#meny nav a').nth(2), '/kontakt/']];

for (const [W, H] of VINDUER) for (const [maate, aapne] of Object.entries(MAATER)) test(`${W} x ${H}, ${maate}`, async () => {
    for (const [navn, finn, adresse, sted = [.5, .5]] of LENKER) {
        const s = await N.nettleser.newPage({ viewport: { width: W, height: H } });
        await s.route('**/{arkiv,slektstre,hus,kontakt}/', r => r.fulfill({ contentType: 'text/html', body: 'framme' })); // bare adressen teller
        await aapne(s, W, H);
        await s.waitForFunction(() => +document.querySelector('.prosjekt:last-child .tekst')?.style.getPropertyValue('--vis') > .99);
        const b = await finn(s).boundingBox();
        await s.mouse.move(b.x + b.width * sted[0] - 30, b.y - 20); await s.mouse.move(b.x + b.width * sted[0], b.y + b.height * sted[1], { steps: 4 });
        await s.waitForTimeout(150); await s.mouse.down(); await s.mouse.up();
        await s.waitForURL(u => u.pathname === adresse, { timeout: 4000 }).catch(() => {});
        assert.equal(new URL(s.url()).pathname, adresse, navn);
        await s.close();
    }
});
