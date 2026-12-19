# VT vs SVT bedside tool

A zero-measurement visual decision aid for wide-complex tachycardia on a 12-lead ECG. Synthesised from Brugada, Vereckei, Wellens and Kindwall/Josephson. Diagnostic aid only; no treatment advice.

## Files
| File | What it is |
|---|---|
| `algorithm-v1.0.md` | Last agreed v1.0 spec (frozen) + known issues |
| `algorithm-v1.1.md` | v1.1 changes (irregular pre-screen, PVC-match node, idiopathic VT note) |
| `src/engine.js` | Navigation engine: answer / back / skip / summary. No framework |
| `src/algorithm-v1.0.js`, `src/algorithm-v1.1.js` | All clinical content and logic as data. **The only files to edit for algorithm changes** |
| `src/ecgSketches.js` | Generates every ECG sketch as an SVG path (Gaussian beat shapes). No framework |
| `src/VtSvtTool.jsx` | React UI. Presentation only. `<VtSvtTool algorithm={v11} />` |
| `src/original-first-build-2026-04-02.jsx` | Mathis's downloaded copy of the **first** React build (2 Apr). Its logic matches v1.0; its UI and sketches predate all the later iterations. Reference only |
| `demo.html` | Self-contained build of the React app. Open on a phone to try it. `demo.html?v=1.0` shows v1.0 |

## Important: this is a rebuild
The original React code from April 2026 was a chat artifact, and the chat export doesn't include it. These files were rebuilt on 5 Dec 2026 from the v1.0 spec and the build log (all agreed wording and UI decisions). **The logic matches the spec. The ECG sketches are new drawings**, made to the same brief (wide QRS throughout, fast rates, lead labels, bordeaux highlights, torsades for "asymmetric", P-wave notches for AV dissociation). They are not the hand-tuned originals; Mathis reviewed them on 5 Dec 2026 and accepted them as close enough. The only original code recovered is the first build from 2 Apr (see `src/original-first-build-2026-04-02.jsx`). Its result logic matches the rebuild, including "SVT likely" only when nothing was skipped. The final 4 Apr version, with the hand-tuned strips, would have to be copied from the original claude.ai chat's artifact panel.

## Porting to your phone web app
- **Any framework, or none:** take `engine.js` + `algorithm-v1.1.js` + `ecgSketches.js`. They are plain ES modules with no dependencies. Write the UI however your app does it; `VtSvtTool.jsx` shows how.
- **React app:** copy the whole `src/` folder and render `<VtSvtTool />`.
- **Quickest option:** host `demo.html` as-is or embed it in an iframe.
- **Prompt for ChatGPT:** "Integrate the VT vs SVT tool from these files as a new screen. Do not change anything in algorithm-v*.js or engine.js; they are a clinically reviewed spec. Only adapt VtSvtTool.jsx styling and routing to my app."

## Version history
| Version | Date | Change |
|---|---|---|
| v0.1 | ~1 Apr 2026 | First app, a reordered Brugada/Vereckei |
| v1.0 draft | 2 Apr 2026 | Tiered design: Gate → Pre-screen → Tier 1 (any = VT) → Tier 2 (≥2 = VT) → Tier 3 context. EP colleague's criteria added (initial slurring, negative lead I). 12-lead/telemetry split decided; 12-lead first |
| v1.0 build | 2–4 Apr 2026 | React app. Gate reworded to "stable?". "Not sure" became Skip. Tier labels hidden. Minimal text, centred. "Why" moved to the Background section. ECG strips redrawn repeatedly |
| v1.0 review | 16 Sep 2026 | Confirmed as last agreed. Flagged: 2.2/2.4 double count, 3.3 vs output table conflict, pre-excitation caveat for 1.1/1.4. Discussed (not adopted): "SVT anchor first" flow, old-ECG-identical-QRS node, renaming SVT output to "SVT possible — VT not excluded" |
| **v1.1** | 5 Dec 2026 | After the RVOT/Gallavardin case: irregular + symmetric now asks about runs/PVCs, then AF throughout, before calling AF + BBB. Otherwise it falls through to the VT criteria. New Tier 2 node 2.5 (matches PVC). Idiopathic VT note in Background. Rebuilt code as portable modules |

## Open items (not yet decided)
1. Fix the double count (merge 2.2 and 2.4, or make them mutually exclusive).
2. Settle 1 Tier 2 hit + structural heart disease: "VT likely" or "VT high confidence"?
3. Pre-excitation caveat on VT results triggered by 1.1-positive or 1.4.
4. Old ECG with identical QRS in sinus rhythm as the SVT anchor; rename the SVT output.
5. Telemetry version (planned after the 12-lead version is validated).
6. Validate against a set of real WCT ECGs, including idiopathic VT.
