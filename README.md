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
- Hæmodynamik: green = normal, blue = low, orange = high, red = marked deviation ("Markant lav/høj"), grey = unknown. The colours show in the result cards, the section chips (worst result in the section) and the circulation drawing. Inputs are not tinted (status lives in the card below, and a red field read as a wrong entry); only implausible numbers get a red warning line.
- Hæmodynamik tips are fixed decision trees: the same branches always show (nothing shifts while typing); the branch the typed values point to is bold with ▸, the others muted. A branch highlights only when its data are typed (unknown = no highlight).
- Hæmodynamik "Samlet vurdering" (top of Kredsløb, `assess()` in calc.js): profile (varm/kold, tør/våd, NBV Figur 4.1), LV/RV/biventricular, low CO vs vasoplegia (CI × SVR), perfusion course, support vs NBV Tabel 4.2, then at most 4 steps in NBV 4.5.3 order (findings, pressure, preload, flow, congestion, escalation).
- Hæmodynamik bedside signs (`SIGNS`): "Kølig/marmoreret hud" (Patient) counts as hypoperfusion/"kold"; "B-linjer bilateralt" (Ekko, lunge-UL) counts as stase/"våd". Pleural effusion and oedema left out on purpose: slow and unspecific in the ICU.
- Hæmodynamik "Til chat" (Journal tab): "Kopiér" puts every typed and calculated value as plain text (status, normal range, missing values, echo findings) on the clipboard for discussing a case in a chat. No identifiers.
- Hæmodynamik arrows: ↓ low, ↑ high, ↓↓/↑↑ marked (red can be either direction). Arrows show position relative to normal, never trend. Vessels in the drawing are neutral grey; only chambers and values carry status colour.
- Hæmodynamik "!" tips (purple box, a colour no status uses): short reminders from DCS NBV kap. 4 (`ADVICE` in `calc.js`: headline, 1–5 short bullets, source), shown only when a value is off. Not orders, no diagnosis.
- Hæmodynamik clearing: the top "Ryd" clears everything (tap twice). Each section has its own small "Ryd" (NA and inotropi separately), shown only when the section has values; for 6 s it turns into "Fortryd". An explicit "nej"/"ingen" for NA/inotropi overrides leftover dose fields, which are dimmed.
- Wording: clinical terms (vasoplegi, lav CO, systemkredsløb), not lay phrasing.
- Ekko: TAPSE and LVEF are judged values; "Betydende fund" chips (TI, PS, MI, LVOT-obstruktion, mekanisk komplikation, AS, tamponade) turn red, mark their place in the drawing (red pill; tamponade = dashed ring round every chamber) and walk, and give a tip only where a guideline is clear.
- Laktat trend (first → now) is shown in words and colour (fall green, rise red), never with ↓/↑, which are reserved for position relative to normal.
- Hæmodynamik has three views of one set of inputs: Regner (inputs in SmartPhrase order, with detail and source per value), Kredsløb (the same values on the circulation, in blood-flow order) and Journal (one line per SmartPhrase item, to type over). Input units: VCI and LVOT in mm, TR as gradient in mmHg.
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
