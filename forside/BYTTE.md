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

- `404.html`, `sitemap.xml`, `robots.txt` og `/kontakt/` er like. Adressene er de samme.
- Tittel, beskrivelse og adressen som deles, er med. Delingsbildet er `forside/trekkspill/deling.jpg`. Noen apper husker det gamle bildet en stund.
- Uten skript vises navnet og de tre stedene som vanlig tekst med lenker. Med redusert bevegelse står trådene stille.
- Lenken til den gamle nettsiden er med. Knappene for forslagene er borte.

Med natt følger siden klokka på enheten. Kontakt og 404 er fortsatt lyse hele døgnet.

Sidene i `trekkspill-rot/` har ikke `noindex`, for da ville rota fått det med i kopien. De har `canonical` til forsiden i stedet.

Angre: `git revert` på commiten med byttet.
