"""Build every page from src/.
Run: python3 src/build.py   — then bump VERSION in sw.js before pushing a release.

Phone app (GitHub Pages, one home-screen icon):
  index.html          launcher (opens the tool used last; ?menu shows the menu)
  haemo/index.html    Hæmodynamik bedside   (src/haemo/)
  ecg/index.html      PVC localizer + VT vs SVT   (src/ecg/)
Test copies for Claude artifacts (single files, no menu, no offline cache):
  dist-haemo-artifact.html, dist-ecg-artifact.html
"""
import base64, json, re
from pathlib import Path

root = Path(__file__).resolve().parent.parent
src = root / 'src'


def pwa_head(title):
    # Pages live one folder down, so shared files are at ../
    return ('<link rel="manifest" href="../manifest.json">\n<link rel="apple-touch-icon" href="../icon-180.png">\n'
            '<meta name="apple-mobile-web-app-capable" content="yes">\n'
            f'<meta name="apple-mobile-web-app-title" content="{title}">\n')


def pwa_tail(tool=None):
    remember = f'try{{localStorage.setItem("cardio-last","{tool}")}}catch(e){{}}\n' if tool else ''
    return ('<script>' + remember +
            'if("serviceWorker" in navigator)navigator.serviceWorker.register("../sw.js",{scope:"../"}).catch(()=>{})</script>\n</body>')


def once(text, old, new):
    assert text.count(old) >= 1, f'missing anchor: {old[:60]}'
    return text.replace(old, new, 1)


# --- Hæmodynamik ---------------------------------------------------------
page = (src / 'haemo/page.html').read_text()
calc = (src / 'haemo/calc.js').read_text()
haemo = page.replace('/*CALC*/', calc)
(root / 'dist-haemo-artifact.html').write_text(haemo)
h = once(haemo, '<link rel="preconnect"', pwa_head('Kardio') + '<meta name="theme-color" content="#ffffff">\n<link rel="preconnect"')
h = once(h, '<h1>Hæmodynamik</h1>',
         '<a href="../?menu" aria-label="Menu" style="color:inherit;text-decoration:none;font-size:1.3em;margin-right:.5rem">☰</a><h1>Hæmodynamik</h1>')
h = once(h, '</body>', pwa_tail('haemo/'))
(root / 'haemo').mkdir(exist_ok=True)
(root / 'haemo/index.html').write_text(h)

# --- EKG: PVC localizer + VT vs SVT --------------------------------------
# VT modules are embedded as data: URLs in an import map, so one HTML file works anywhere (also file://).
vt = src / 'ecg/vt'
imports = {}
for name in ['engine.js', 'ecgSketches.js', 'algorithm-v1.0.js', 'algorithm-v1.1.js', 'screen.js']:
    code = re.sub(r'from "\./([^"]+)"', lambda m: 'from "vt/' + m.group(1).split('/')[-1] + '"', (vt / name).read_text())
    imports['vt/' + name] = 'data:text/javascript;base64,' + base64.b64encode(code.encode()).decode()
bundle = ('<script type="importmap">' + json.dumps({'imports': imports}, separators=(',', ':')) + '</script>\n'
          '<script type="module">import "vt/screen.js";</script>')
ecg = once((src / 'ecg/page.html').read_text(), '<!--VT-->', bundle)
(root / 'dist-ecg-artifact.html').write_text(ecg.replace('<!--MENU-->', ''))
e = once(ecg, '<!--MENU-->', '<a href="../?menu" aria-label="Menu">☰</a>')
e = once(e, '<title>', pwa_head('Kardio') + '<meta name="theme-color" content="#163738">\n<title>')
e = once(e, '</body>', pwa_tail())  # the page's tab script already stores ecg/#pvc-localizer or ecg/#vt-svt
(root / 'ecg').mkdir(exist_ok=True)
(root / 'ecg/index.html').write_text(e)

print('built haemo/index.html, ecg/index.html, dist-haemo-artifact.html, dist-ecg-artifact.html')
