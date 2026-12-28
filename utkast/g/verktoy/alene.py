"""Samler hele siden i én fil, alene.html, som kan åpnes direkte. Kjør på nytt når noe er endret: python3 alene.py"""
import base64, re
from pathlib import Path

g = Path(__file__).resolve().parent.parent
les = lambda n: (g / n).read_text(encoding='utf-8')
skrift = base64.b64encode((g / 'skrift/google-sans-flex.woff2').read_bytes()).decode()
stil = les('stil.css').replace('skrift/google-sans-flex.woff2', 'data:font/woff2;base64,' + skrift)
side = re.sub(r'\s*<(?:link rel="(?:preload|icon|apple-touch-icon)"|meta property="og:)[^>]*>', '', les('index.html'))
side = side.replace('<link rel="stylesheet" href="stil.css">', f'<style>\n{stil}</style>')
side = re.sub(r'<script src="([^"]+)"></script>', lambda m: f'<script>\n{les(m[1])}</script>', side)
side = re.sub(r'''(["'])/((?:slektstre/|hus/|arkiv/|contact\.html)?)\1''', r'\1https://tobiasjondahl.no/\2\1', side)  # filen ligger ikke på nettstedet, så lenkene må være hele
(g / 'alene.html').write_text(side, encoding='utf-8')
print(len(side) // 1024, 'kB')
