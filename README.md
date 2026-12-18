# Hæmodynamik bedside

Personal bedside calculator for haemodynamic values (doses, diuresis, CO/CI, SVR, CPO, PAPi and more), each shown with its normal range, its meaning and its source, plus a circulation walk-through view.

- Runs entirely on the phone. Nothing is sent anywhere. Typed values stay in the phone's local storage until "Ryd".
- Never enter patient identifiers.
- For personal use as a calculation aid. Not a medical device, and it gives no diagnosis or treatment advice.

## Layout
- `src/calc.js`: every formula, normal range, plausibility limit and source
- `src/page.html`: the interface (`/*CALC*/` is replaced by calc.js at build)
- `src/build.py`: builds `index.html` (home-screen app) and `dist-artifact.html` (test copy)
- `tests/`: `node tests/calc.test.js && node tests/clean.test.js`

## Release
1. Edit `src/`, then run `python3 src/build.py` and the tests.
2. Bump `VERSION` in `sw.js` so phones fetch the new version.
3. Push to `main`. GitHub Pages serves the repo root.
