# VT vs SVT — 12-lead decision tree, v1.1

Approved by Mathis on 5 Dec 2026. Identical to [v1.0](algorithm-v1.0.md) except for the changes below. Known v1.0 issues #1–#4 are **still open**.

**Motivating case:** a 29-year-old woman, 6 days postpartum, with repetitive nonsustained RVOT VT (Gallavardin pattern). Telemetry showed self-terminating monomorphic broad-complex runs with sinus beats in between and variable R–R. The PVC had an inferior axis, negative QRS in V1–V4 and positive QRS in V5–V6. v1.0 path: stable → irregular → symmetric → **"AF with fixed BBB or aberrancy"**. That is a miss: the irregularity came from runs starting and stopping, not from AF, and the AF exit was reached without any VT check.

## Change 1 — irregular pre-screen (pre-b Yes no longer terminal)
```
pre: Regular?            No → pre-b
pre-b: Symmetric QRS?    No  → ⚠️ Pre-excited AF or polymorphic VT   (unchanged)
                         Yes → pre-c   (was: AF with BBB/aberrancy)
pre-c: Short runs with sinus beats in between?
       "Or single broad beats (PVCs) scattered between normal beats?"
       sketch: sinus, sinus, 4-beat broad run (bordeaux), sinus, sinus — "Any lead"
       Yes        → VT — likely: repetitive monomorphic / nonsustained VT
       No / Skip  → pre-d
pre-d: AF throughout?
       "Sustained, irregularly irregular, with no P waves or organised atrial activity?"
       sketch: irregular RBBB-like WCT on fibrillatory baseline — "Any lead"
       Yes        → AF with fixed BBB or aberrancy
       No / Skip  → Tier 1 (1.1), then the full regular pathway
```
pre-b stays before pre-c, so torsades runs (which also start and stop) still reach the polymorphic warning instead of being labelled "monomorphic NSVT".

## Change 2 — new Tier 2 node 2.5
**Same shape as a PVC?** "Is there a single extra broad beat on the tracing with the same shape as the tachycardia?" +1 point.
Sketch: sinus, PVC (bordeaux), sinus, sinus, 3-beat run of the same shape (bordeaux), sinus.
Position: after 2.3/2.4, before 3.1. It applies on the regular path and on the irregular→Tier 1 path.

## Change 3 — Background note (not a decision node)
**Idiopathic VT (structurally normal heart).** The classic criteria were derived mostly in patients with structural heart disease and miss many idiopathic VTs, which can look like aberrancy, often in young patients.
- **Outflow-tract VT** (most often RVOT): LBBB-like pattern with an inferior axis (positive II, III, aVF). It often presents as frequent PVCs or repetitive salvos and is triggered by exercise or catecholamines. RVOT usually has its precordial transition at V3 or later; LVOT transitions earlier.
- **Fascicular VT:** RBBB-like pattern with a superior (left) axis and a relatively narrow QRS. Verapamil-sensitive.

## New output
| Result | Criteria |
|---|---|
| **VT — likely** (subtitle: repetitive monomorphic / nonsustained VT) | Irregular + symmetric + short runs with sinus beats or PVCs (pre-c Yes) |

All other outputs are unchanged from v1.0.
