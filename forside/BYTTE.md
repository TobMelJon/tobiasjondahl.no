# Når Trekkspill skal bli forsiden

Gjøres først når Tobias har valgt. Alle filene siden bruker, ligger i `/forside/trekkspill/`, så selve byttet er én fil.

| Valg | Kopier | Til |
|---|---|---|
| Trekkspill | `forside/forslag/trekkspill-rot/index.html` | `index.html` |
| Trekkspill med natt | `forside/forslag/trekkspill-rot/natt/index.html` | `index.html` |

1. Ta vare på dagens forside, med stier som virker derfra og uten å komme i søk:

   ```
   mkdir -p forside/forslag/forrige
   sed -e 's#="forside/#="/forside/#g' -e 's#</title>#</title>\n    <meta name="robots" content="noindex">#' index.html > forside/forslag/forrige/index.html
   ```

2. Kopier filen i tabellen.
3. I `velg/valg.js` og `forside/forslag/index.html` peker «I dag» til `/`. La den peke til `/forside/forslag/forrige/`.

Ingenting annet trenger å endres:

- `sitemap.xml` og `robots.txt` er like, og uten natt også `404.html` og `/kontakt/`. Adressene er de samme.
- Tittel, beskrivelse og adressen som deles, er med. Delingsbildet er `forside/trekkspill/deling.jpg`. Noen apper husker det gamle bildet en stund.
- Uten skript vises navnet og de tre stedene som vanlig tekst med lenker. Med redusert bevegelse står trådene stille.
- Lenken til den gamle nettsiden er med. Knappene for forslagene er borte.

## Med natt

Da følger forsiden klokka på enheten. Kontakt og 404 kan gjøre det samme. Se på dem først med `/kontakt/?dogn=1` og `/404.html?dogn=1`.
Legg til `&kl=22` for å se dem om kvelden, eller `&kl=12` midt på dagen. Uten `?dogn=1` er begge som før.

4. Slå på natt for alle på de to sidene. Ingen filer kopieres; kommandoen bytter ut forslagslinjene i `kontakt/index.html` og `404.html` med vanlige lenker til filene:

   ```
   for f in kontakt/index.html 404.html; do
     sed -i -e '/<!-- Forslag: natt/d' \
       -e '/forside\/tegner\.js"/d' \
       -e "s#^<script>if (new URLSearchParams(location.search).get('dogn').*#<script src=\"/forside/trekkspill/dogn.js\"></script>\n<script src=\"/forside/trekkspill/tegner-dogn.js\"></script>#" \
       -e 's#^</head>#    <link rel="stylesheet" href="/forside/trekkspill/dogn.css">\n</head>#' $f
   done
   ```

   `git diff` skal da vise tre nye linjer og tre fjernede i hver fil.

Slektstre og Huset er lyse hele døgnet.

Sidene i `trekkspill-rot/` har ikke `noindex`, for da ville rota fått det med i kopien. De har `canonical` til forsiden i stedet.

Angre: `git revert` på commiten med byttet.
