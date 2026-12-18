"""Build both copies from src/: dist-artifact.html (Claude artifact, test copy) and index.html (PWA, phone copy).
Run: python3 src/build.py   — then bump VERSION in sw.js before pushing a release."""
from pathlib import Path
root = Path(__file__).resolve().parent.parent
page = (root / 'src/page.html').read_text()
calc = (root / 'src/calc.js').read_text()
html = page.replace('/*CALC*/', calc)
(root / 'dist-artifact.html').write_text(html)
head = ('<link rel="manifest" href="manifest.json">\n<link rel="apple-touch-icon" href="icon-180.png">\n'
        '<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-title" content="Hæmodynamik">\n'
        '<meta name="theme-color" content="#ffffff">\n')
pwa = html.replace('<link rel="preconnect"', head + '<link rel="preconnect"', 1)
pwa = pwa.replace('</body>', '<script>if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{})</script>\n</body>', 1)
(root / 'index.html').write_text(pwa)
print('built index.html and dist-artifact.html')
