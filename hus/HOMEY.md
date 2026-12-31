# Homey Pro

Koblingen er skrevet etter beskrivelsen av API-et i npm-pakken `homey-api` 3.21.3. **Den er ikke prøvd mot en ekte Homey.** Til den kobles til, viser siden et oppdiktet eksempel.

## Veier fra en statisk nettside

| Vei | Hjemme | Borte | Status |
|---|---|---|---|
| Lokal adresse med API-nøkkel | ja | nei | bygget, ikke prøvd |
| Innlogging gjennom skyen til Homey | ja | ja | ikke bygget. Krever en registrert app hos Athom, og må undersøkes |

Den lokale adressen er `https://192-168-1-20.homey.homeylocal.com`, altså IP-adressen med bindestrek. Vanlig `http://` stoppes av nettleseren.

## Dette må Tobias gjøre selv

Stegene står også i appen, under Innstillinger, «Homey Pro».

1. Åpne my.homey.app, «Settings», «General», «System Information», og finn IP-adressen. Gi den gjerne fast adresse i ruteren.
2. Gå til «Settings», «API Keys», «New API Key». Nøkkelen vises bare én gang.
3. Velg bare disse rettighetene. De tre på første linje brukes i dag. Resten er til strøm og flyter senere.
   - `homey.device.readonly`, `homey.device.control`, `homey.zone.readonly`
   - `homey.energy.readonly`, `homey.flow.readonly`, `homey.flow.start`
4. Logg inn i huset, og lim inn adresse og nøkkel i Innstillinger, under «Homey Pro». Trykk «Test forbindelsen». Aldri i chat, epost eller repoet.

## Hvem som kan bruke nøkkelen

- Nøkkelen ligger bare i nettleseren på den enheten, og hører til den som limte den inn.
- Appen bruker den bare mens den personen er logget inn. Ingen andre som logger inn i samme nettleser får bruke den.
- «Logg ut» sletter nøkkelen fra enheten. Da må den limes inn på nytt neste gang.
- Eksempelhuset (`?demo`) har ingen innlogging. Der brukes nøkkelen aldri, og den kan ikke limes inn der. Det samme gjelder forslagssidene når ingen er logget inn.
- En som bare kan lese i huset, kan se enhetene med sin egen nøkkel, men ikke styre dem herfra.
- Nøkkelen står i klartekst i nettleserens lager. Den som kan låse opp enheten mens du er logget inn, kan bruke den. Mistes telefonen, slettes nøkkelen i Homey («Settings», «API Keys»). Å ta bort en person i appen sletter ikke en nøkkel i nettleseren deres: den må også slettes i Homey.

## Slik virker det

- Nøkkelen sendes bare til en adresse på hjemmenettet (10.x, 172.16–31.x, 192.168.x) under `homey.homeylocal.com`.
- Verdiene hentes hvert femte sekund mens siden er synlig og noen bruker dem.
- Uten kontakt vises sist kjente stand.
- En enhet havner i rommet med samme navn som sonen i Homey. Et valgfritt felt `homey: '<enhets-id>'` på et punkt eller rom går foran.

## Strømmen i dag

Siden «Smart» viser forbruket time for time i eksempelet. Med Homey vises bare de som bruker mest nå, fordi enhetene bare gir verdien i øyeblikket. Timene krever historikken i Homey (Insights). Det er ikke bygget, og må prøves mot en ekte Homey.

## Ikke prøvd

- Om Homey lar en side på tobiasjondahl.no lese svarene (CORS). Gjør den ikke det, virker ikke den lokale veien fra nettleseren.
- Om nettleseren spør om lov til å nå enheter på hjemmenettet, og hva som skjer i Safari.
- Om oversettelsen fra Homeys klasser til typene våre passer for enhetene til Tobias.
