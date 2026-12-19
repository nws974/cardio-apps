# Kardio

Personal bedside tools in one home-screen app. The start page opens the tool used last; ☰ in each tool returns to the menu.

| Tool | Page | Source |
|---|---|---|
| Hæmodynamik bedside: doses, diuresis, CO/CI, SVR, CPO, PAPi and more, each with normal range, meaning and source, plus a circulation walk-through | `haemo/` | `src/haemo/` |
| PVC localizer: likely exit region of a PVC / monomorphic VT from 12-lead polarity | `ecg/#pvc-localizer` | `src/ecg/page.html` |
| VT vs SVT: zero-measurement visual decision aid for wide-complex tachycardia (Brugada, Vereckei, Wellens, Kindwall/Josephson) | `ecg/#vt-svt` | `src/ecg/vt/` |

- Runs entirely on the phone. Nothing is sent anywhere. Hæmodynamik keeps typed values in the phone's local storage until "Ryd".
- Never enter patient identifiers.
- For personal use and education. Not a medical device. No diagnosis or treatment advice.

## Colour and interaction conventions
- Hæmodynamik: green = normal, blue = low, orange = high, red = marked deviation ("Markant lav/høj"), grey = unknown. The same colours tint inputs that are values in themselves (puls, BT, CVP …), the section chips (worst result in the section) and the circulation drawing.
- PVC localizer: ↑ positive (teal), ↓ negative (navy), – neither (grey). Leads still missing are listed and their names turn amber. A bar at the bottom shows the current result until the result panel is in view; amber = no site ranked, teal = a region is favoured.
- VT vs SVT: the answer buttons stay at the bottom of the screen, also below tall ECG sketches.

## Layout
- `index.html`, `manifest.json`, `sw.js`, `icon-*.png`: launcher and shared app shell (one offline cache for all tools)
- `src/haemo/calc.js`: every haemodynamic formula, normal range, plausibility limit and source; `src/haemo/page.html`: its interface
- `src/ecg/page.html`: PVC localizer (rules inline) + the VT vs SVT screen slot
- `src/ecg/vt/`: VT vs SVT engine, algorithm (`algorithm-v1.1.js` is the clinical content; edit only that for algorithm changes), ECG sketches, UI (`screen.js`). `published/` holds Brugada 1991 and Griffith 1994 as data, not yet wired into the app
- `docs/ecg/`: VT vs SVT spec (v1.0, v1.1), its README with open items, and the PVC localizer context
- `src/build.py`: builds `haemo/index.html`, `ecg/index.html` and single-file test copies `dist-*-artifact.html`

## Tests
`node tests/haemo-calc.test.js && node tests/haemo-clean.test.js && node tests/ecg-vt-walkthrough.test.mjs src/ecg/vt`

## Release
1. Edit `src/`, then run `python3 src/build.py` and the tests.
2. Bump `VERSION` in `sw.js` so phones fetch the new version.
3. Push to `main`. GitHub Pages serves the repo root.
