"""Samler hele siden i én fil, alene.html, som kan åpnes direkte. Kjør på nytt når noe er endret: python3 alene.py"""
import base64, re
from pathlib import Path

g = Path(__file__).resolve().parent.parent
les = lambda n: (g / n).read_text(encoding='utf-8')
stil = re.sub(r'url\("(skrift/[^"]+)"\)', lambda m: 'url("data:font/woff2;base64,' + base64.b64encode((g / m[1]).read_bytes()).decode() + '")', les('stil.css'))
side = re.sub(r'\s*<(?:link rel="(?:preload|icon|apple-touch-icon)"|meta property="og:)[^>]*>', '', les('index.html'))
side = side.replace('<link rel="stylesheet" href="stil.css">', f'<style>\n{stil}</style>')
# Her må alle tre skriftene være med, siden filen står alene
valg = "(() => { const v = new URLSearchParams(location.search).get('skrift');\n" + ''.join(
    f"if ({vilkaar}) {{ {les(f'bokstaver-{n}.js').replace('var BOKSTAVER', 'window.BOKSTAVER')} }}\n" for n, vilkaar in
    (('science-gothic', "v === '2'"), ('roboto-serif', "v === '3'"), ('anybody', "!window.BOKSTAVER"))) + '})();\n'
side = re.sub(r'<script src="([^"]+)"></script>', lambda m: f'<script>\n{valg if m[1] == "valg.js" else les(m[1])}</script>', side)
side = re.sub(r'''(["'])/((?:slektstre/|hus/|arkiv/|contact\.html)?)\1''', r'\1https://tobiasjondahl.no/\2\1', side)  # filen ligger ikke på nettstedet, så lenkene må være hele
(g / 'alene.html').write_text(side, encoding='utf-8')
print(len(side) // 1024, 'kB')
