// Skjemaet: skriver e-posten ferdig og åpner den i e-postprogrammet. Ingenting lagres og ingenting sendes herfra.
const Skjema = (() => {
    const id = x => document.getElementById(x), navn = id('navn'), melding = id('melding'), beskjed = id('beskjed'), kopierMelding = id('kopiermelding');
    const ADRESSE = id('adresse').textContent;
    const lytt = {}; // side.js kan legge inn sendes(), som gir tilbake hvor lenge den vil vente

    const hvem = () => navn.value.trim().replace(/\s+/g, ' ');
    const tekst = () => [melding.value.trim(), hvem()].filter(Boolean).join('\n\n');
    const kod = t => encodeURIComponent(t.replace(/\p{Surrogate}/gu, '').replace(/\r?\n/g, '\r\n'));
    const lenke = () => {
        const deler = ['subject=' + kod(hvem() ? 'Hei fra ' + hvem() : 'Hei')];
        if (melding.value.trim()) deler.push('body=' + kod(tekst()));
        return `mailto:${ADRESSE}?${deler.join('&')}`;
    };

    const kopier = async t => {
        try { await navigator.clipboard.writeText(t); return true; } catch { /* eldre nettlesere, eller ikke lov */ }
        const felt = document.createElement('textarea'), foer = document.activeElement;
        felt.value = t; felt.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px'; felt.readOnly = true;
        document.body.append(felt); felt.select();
        let gikk = false;
        try { gikk = document.execCommand('copy'); } catch { /* da må det gjøres for hånd */ }
        felt.remove(); foer?.focus({ preventScroll: true });
        return gikk;
    };
    const si = t => { beskjed.textContent = t; beskjed.scrollIntoView({ block: 'nearest' }); };
    const knapp = (k, hva, ferdig, ikke) => {
        const vanlig = k.textContent; let ur;
        k.addEventListener('click', async () => {
            const gikk = await kopier(hva());
            clearTimeout(ur); k.textContent = gikk ? 'Kopiert' : vanlig; si(gikk ? ferdig : ikke);
            ur = setTimeout(() => { k.textContent = vanlig; }, 2400);
        });
    };
    knapp(id('kopier'), () => ADRESSE, 'E-postadressen er kopiert.', 'Fikk ikke kopiert. Adressen er ' + ADRESSE + '.');
    knapp(kopierMelding, tekst, `Meldingen er kopiert. Lim den inn i en e-post til ${ADRESSE}.`, 'Fikk ikke kopiert. Merk teksten og kopier den selv.');
    id('kopier').hidden = false;

    const oppdater = () => { kopierMelding.hidden = !melding.value.trim(); };
    melding.addEventListener('input', oppdater); oppdater();
    // Enter i navnet går videre til meldingen
    navn.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); melding.focus(); } });

    id('skjema').addEventListener('submit', e => {
        e.preventDefault();
        const til = lenke();
        si(til.length > 1900
            ? 'Åpner e-posten din. Meldingen er lang, så se at alt kom med. Hvis ikke: kopier den og lim den inn.'
            : 'Åpner e-posten din. Der trykker du send.' + (melding.value.trim() ? ' Skjer det ingenting? Kopier meldingen.' : ` Skjer det ingenting? Skriv til ${ADRESSE}.`));
        // Under ett sekund, ellers regner ikke Safari det som et svar på trykket
        const vent = lytt.sendes ? lytt.sendes() : 0;
        const gaa = () => { location.href = til; };
        if (vent) setTimeout(gaa, vent); else gaa();
    });
    return { navn, melding, hvem, lytt };
})();
