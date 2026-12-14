# Slekta vår – interaktivt slektstre

Et privat slektstre der hver person er en karakter med egen profilside. Familiemedlemmer
får en invitasjonslenke, logger inn med e-posten sin og tar over sin egen karakter.

- **Treet:** karakterkort koblet med linjer. Treet viser nærmeste familie rundt personen i midten:
  foreldre og besteforeldre over, søsken og partner ved siden av, og barn under.
  - Trykk på en person for å sette dem i midten. Trykker du på far, ser du for eksempel tantene og
    onklene dine ved siden av ham. Nettleserens tilbake-knapp går til forrige midtpunkt.
  - **«+» over et kort** henter inn foreldrene til den personen, for eksempel mormors mor og far.
    **«+» under** et par henter inn resten av barna deres, for eksempel mormors søsken.
    *Vis bare nærmeste* (øverst) fjerner det du har hentet inn.
  - **Nålen** i verktøylinja fester midtpunktet. Da åpner et trykk på en person et lite infokort
    med lenke til hele profilen, og midtpunktet blir stående.
  - Trykk på personen i midten (*Les mer*) for å åpne profilen. Hold musen over et kort for å se
    veien mellom dere. Dra for å flytte, scroll eller knip for å zoome.
- **Profilside:** bilde, fakta (født, bosted, yrke, hobbyer), historie, bildegalleri og familie.
- **Slektskap regnes ut automatisk** sett fra den som er logget inn: søsteren din ser deg som «Bror»,
  barnet ditt ser deg som «Far», og så videre (farfar, oldemor, farbror, kusine, svigerinne …).
- **Tilgang:** bare innloggede medlemmer ser treet. Hver person kan redigere sin egen karakter og
  legge til egne barn og partner. Admin (deg) kan endre alt og sende invitasjoner.

## Prøv det uten oppsett (demo-modus)

Så lenge `config.js` er tom, kjører siden i demo-modus. Alt lagres bare i din egen nettleser.

```bash
python3 -m http.server 8000
```

Kjør kommandoen fra rotmappen til repoet, og åpne <http://localhost:8000/slektstre/>.
Skriv hvilken som helst e-post og hvilke som helst seks siffer som kode.

Siden bruker JavaScript-moduler, så den må åpnes via en server (som over, eller IntelliJ sin
innebygde server). Den virker ikke ved å dobbeltklikke på `index.html`.

## Koble til Supabase (ekte innlogging og database)

[Supabase](https://supabase.com) er gratis for så lite bruk, og gir innlogging, database og
bildelagring. Du trenger ingen egen server.

1. **Lag et prosjekt** på supabase.com. Velg en region i Europa, for eksempel Stockholm.
2. **Lag databasen:** åpne *SQL Editor*, lim inn hele `supabase/oppsett.sql` og trykk *Run*.
3. **E-postinnlogging:** under *Authentication → Sign In / Providers* skal *Email* være på, og
   *Allow new users to sign up* må være på. Nye brukere ser ingenting før de har brukt en invitasjon.
4. **E-postmaler:** under *Authentication → Emails → Templates*, legg inn koden i både
   *Magic Link* og *Confirm signup*, slik at folk kan skrive inn koden i stedet for å trykke på lenken
   (lurt på mobil):

   ```html
   <h2>Logg inn i Slekta vår</h2>
   <p>Koden din er: <strong>{{ .Token }}</strong></p>
   <p>Eller trykk her: <a href="{{ .ConfirmationURL }}">Logg inn</a></p>
   ```

5. **Adresser:** under *Authentication → URL Configuration*, sett *Site URL* til
   `https://tobiasjondahl.no/slektstre/`. Legg til `http://localhost:8000/slektstre/` under
   *Redirect URLs* hvis du vil teste lokalt.
6. **Lag brukeren din:** under *Authentication → Users → Add user → Create new user*, skriv
   e-posten din og huk av for *Auto Confirm User*.
7. **Gjør deg selv til admin:** kjør koden nederst i `supabase/oppsett.sql` i SQL Editor. Fjern
   `-- ` foran linjene og bytt ut e-posten med din egen.
8. **Koble siden til:** åpne *Project Settings → API* og kopier *Project URL* og *anon public key*
   inn i `config.js`. Anon-nøkkelen er laget for å ligge åpent. Det er tilgangsreglene i
   databasen som beskytter dataene.
9. **Bygg treet:** logg inn, åpne din egen profil og bruk *Legg til i familien* for å legge inn
   foreldre, søsken og så videre.
10. **Inviter familien:** åpne menyen (bildet ditt øverst til høyre), velg *Admin og invitasjoner*,
    trykk *Lag lenke* ved for eksempel søsteren din, og send lenken til henne på SMS eller e-post.

### Greit å vite

- Supabase sin innebygde e-posttjeneste sender bare noen få e-poster i timen. Det holder for en
  familie, men kobler du til en egen e-posttjeneste (SMTP) under *Authentication → Emails*, forsvinner
  grensen.
- Gratisprosjekter i Supabase settes på pause etter en uke uten bruk. Da må du logge inn på
  supabase.com og trykke *Restore*.
- Bildene lagres privat og vises bare for innloggede medlemmer. De gjøres mindre før opplasting.

## Filer

| Fil | Hva den gjør |
| --- | --- |
| `index.html`, `style.css` | Siden og utseendet |
| `config.js` | Supabase-nøkler (tom = demo-modus) |
| `js/app.js` | Oppstart, innlogging og navigering mellom sidene |
| `js/tre.js` | Plassering og tegning av treet, flytt og zoom |
| `js/relasjoner.js` | Slektskap og norske navn på det (farmor, svoger, kusine …) |
| `js/profil.js`, `js/rediger.js`, `js/admin.js`, `js/innlogging.js` | De ulike sidene |
| `js/api-supabase.js`, `js/api-demo.js` | Lagring i Supabase eller i nettleseren |
| `supabase/oppsett.sql` | Tabeller og tilgangsregler i databasen |
| `vendor/supabase.js` | Supabase sitt JavaScript-bibliotek (versjon 2.120.0) |
