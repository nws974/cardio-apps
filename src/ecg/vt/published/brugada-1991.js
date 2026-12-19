// Brugada algorithm (1991): published algorithm for the public app. Faithful to the paper; do not add custom criteria.
// Brugada P, Brugada J, Mont L, Smeets J, Andries EW. A new approach to the differential diagnosis of a regular
// tachycardia with a wide QRS complex. Circulation. 1991;83(5):1649-1659. doi:10.1161/01.cir.83.5.1649  PMID 2022022
//
// DRAFT (6 Dec 2026). Built from the abstract plus secondary sources. The primary PDF could not be fetched here.
// Items marked VERIFY must be checked against the paper's step-4 figure before release.
//
// Rule (paper): 4 steps in order. Any step positive = VT, stop. If all 4 negative = SVT with aberrant conduction.
// Step 4 = morphology criteria for VT present in BOTH V1–V2 AND V6 (separate sets for RBBB- and LBBB-like WCT).
// App handling (not from the paper): each step-4 criterion is its own picture question; a set stops at its first Yes.
// "Skip" moves on; if the path ends in SVT but something was skipped, the result is "Unable to determine".
// Engine format: see ../engine.js. Sketches: ./brugada-1991-sketches.js (true to scale, 5 px = 40 ms = 1 mm).

const R = (result) => ({ result });

// Chains a step-4 criterion set: Yes → pass; No/Skip → next criterion; after the last → SVT.
function chain(ids, pass) {
  const out = {};
  ids.forEach((id, i) => { const next = ids[i + 1] ?? R("SVT"); out[id] = { yes: pass, no: next, skip: next }; });
  return out;
}
const RV1 = ["bru-4r-v1-monoR", "bru-4r-v1-qR", "bru-4r-v1-RS"];
const RV6 = ["bru-4r-v6-rS", "bru-4r-v6-QS"];
const LV1 = ["bru-4l-v1-r30", "bru-4l-v1-s60", "bru-4l-v1-notch"];
const LV6 = ["bru-4l-v6-Q"];
const link = { ...chain(RV1, RV6[0]), ...chain(RV6, R("VT_4")), ...chain(LV1, LV6[0]), ...chain(LV6, R("VT_4")) };

export const nodes = {
  "bru-1": { tier: 1, q: "No RS complex in any chest lead?",
    d: "Look at V1–V6. RS = an R wave followed by an S wave, any size (rS, RS, Rs). QS, qR, QR, monophasic R and rSR′ are not RS. Yes = no RS in any of the six leads.",
    yes: R("VT_1"), no: "bru-2", skip: "bru-2", measure: "visual", leads: "V1–V6",
    why: "Paper: absence of an RS complex in all precordial leads is easily recognised and highly specific for VT. With bundle branch aberrancy, at least one chest lead almost always shows an RS." },
  "bru-2": { tier: 1, q: "RS interval >100 ms in any chest lead?",
    d: "From the start of the R to the deepest point of the S. More than 2.5 small squares in any lead = Yes. Exactly 2.5 = No.",
    yes: R("VT_2"), no: "bru-3", skip: "bru-3", measure: "calipers", leads: "V1–V6", thresholdMs: 100, smallSquares: 2.5,
    why: "Paper: when an RS is present, an RS interval >100 ms is highly specific for VT. Aberrancy starts through the His–Purkinje system, so the R-to-S-nadir time stays short. Use the lead with the longest interval." },
  "bru-3": { tier: 1, q: "AV dissociation?",
    d: "P waves marching at their own, slower rate, unrelated to the QRS? More QRS complexes than P waves = Yes.",
    yes: R("VT_3"), no: "bru-4", skip: "bru-4", measure: "visual", leads: "Any (often II, V1)",
    why: "Atria and ventricles running independently proves the tachycardia comes from the ventricles. Specific but often hard to see at fast rates. A 1:1 relationship does not exclude VT (retrograde conduction)." },

  // Step 4 routing: which morphology set applies.
  "bru-4": { tier: 1, q: "V1 mainly positive (RBBB-like)?",
    d: "Yes = QRS in V1 mostly upright (RBBB-like). No = mostly negative (LBBB-like).",
    yes: RV1[0], no: LV1[0], skip: R("UNDETERMINED"), isRouting: true, measure: "visual", leads: "V1",
    why: "Step 4 uses different morphology criteria for RBBB-like and LBBB-like tachycardias. VT needs a VT pattern in BOTH V1–V2 and V6." },

  // RBBB-like, V1 (part 1 of 2)
  "bru-4r-v1-monoR": { tier: 1, q: "V1: single broad R?", d: "One upright R with no S and no second peak (monophasic R).",
    ...link["bru-4r-v1-monoR"], measure: "visual", leads: "V1",
    why: "Typical RBBB gives a triphasic rSR′ in V1. A monophasic R means the right ventricle is not being activated late through the left bundle." },
  "bru-4r-v1-qR": { tier: 1, q: "V1: QR or qR?", d: "A Q wave first, then a tall R.",
    ...link["bru-4r-v1-qR"], measure: "visual", leads: "V1",
    why: "An initial Q in V1 means septal activation is not left-to-right as in normal and RBBB conduction." },
  // VERIFY: exact RS wording in V1, and whether a triphasic complex with R > R′ is included.
  "bru-4r-v1-RS": { tier: 1, q: "V1: RS?", d: "An R followed by an S, with no second R (not rSR′).",
    ...link["bru-4r-v1-RS"], measure: "visual", leads: "V1",
    why: "Paper lists RS in V1 among the VT patterns for RBBB-like WCT. Typical RBBB is rSR′." },
  // RBBB-like, V6 (part 2 of 2)
  "bru-4r-v6-rS": { tier: 1, q: "V6: R smaller than S?", d: "R/S ratio <1: the S is deeper than the R is tall.",
    ...link["bru-4r-v6-rS"], measure: "visual", leads: "V6",
    why: "Typical RBBB keeps a dominant R in V6 (qRs). R/S <1 in V6 means activation is moving away from the left lateral wall." },
  "bru-4r-v6-QS": { tier: 1, q: "V6: QS or QR?", d: "All negative (QS), or a Q wave before the R (QR).",
    ...link["bru-4r-v6-QS"], measure: "visual", leads: "V6",
    why: "With RBBB-like V1, a QS or QR in V6 is not explained by bundle branch block." },
    // VERIFY: does the paper also list monophasic R in V6 as a VT sign? Not included until checked.

  // LBBB-like, V1–V2 (part 1 of 2)
  "bru-4l-v1-r30": { tier: 1, q: "V1 or V2: r wave >30 ms?", d: "Initial r wider than ¾ of a small square.",
    ...link["bru-4l-v1-r30"], measure: "calipers", leads: "V1–V2", thresholdMs: 30, smallSquares: 0.75,
    why: "In LBBB the initial r in V1 is thin because the septum is activated fast from the right bundle. A broad r means slow muscle-to-muscle conduction." },
  "bru-4l-v1-s60": { tier: 1, q: "V1 or V2: >60 ms to S nadir?", d: "From QRS onset to the deepest point of the S: more than 1.5 small squares.",
    ...link["bru-4l-v1-s60"], measure: "calipers", leads: "V1–V2", thresholdMs: 60, smallSquares: 1.5,
    why: "In LBBB the S downstroke in V1 is fast, so its nadir comes early. A slow descent means the impulse is not using the conduction system." },
  "bru-4l-v1-notch": { tier: 1, q: "V1 or V2: notched S?", d: "A notch or slur on the downstroke of the S wave.",
    ...link["bru-4l-v1-notch"], measure: "visual", leads: "V1–V2",
    why: "A smooth, steep S downstroke is typical of LBBB. A notched downstroke reflects slow, non-uniform activation." },
  // LBBB-like, V6 (part 2 of 2)
  "bru-4l-v6-Q": { tier: 1, q: "V6: QR or QS?", d: "Any Q wave in V6, or all negative.",
    ...link["bru-4l-v6-Q"], measure: "visual", leads: "V6",
    why: "True LBBB gives a broad monophasic R in V6 with no Q. A Q or QS in V6 with LBBB-like V1 is not explained by LBBB." },
};

const sub = "Brugada algorithm";
export const outputs = {
  VT_1: { title: "Favours VT", subtitle: `${sub}, step 1: no RS in V1–V6`, tone: "vt" },
  VT_2: { title: "Favours VT", subtitle: `${sub}, step 2: RS interval >100 ms`, tone: "vt" },
  VT_3: { title: "Favours VT", subtitle: `${sub}, step 3: AV dissociation`, tone: "vt" },
  VT_4: { title: "Favours VT", subtitle: `${sub}, step 4: VT morphology in V1–V2 and V6`, tone: "vt" },
  SVT: { title: "Favours SVT with aberrancy", subtitle: `${sub}: all 4 steps negative`, tone: "svt",
    note: "VT is not excluded. In an independent EP cohort only 65% of Brugada 'SVT' calls were SVT (Vereckei 2007). If in doubt, manage as VT." },
  UNDETERMINED: { title: "Unable to determine", tone: "warn",
    note: "A step was skipped, so SVT cannot be called. If in doubt, manage as VT. Reassess:" },
};

export function evaluate(answers, key) {
  if (key === "SVT" && Object.values(answers).includes("skip")) return "UNDETERMINED";
  return key;
}

// Factual data for the selector's bedside badge (format: ../../published-selector.md).
// Counted per criterion question, routing excluded. RBBB path: 3+5 questions max; LBBB path: 3+4.
export const badge = {
  visual: 9,      // step 1, step 3, RBBB V1 ×3, RBBB V6 ×2, LBBB notched S, LBBB V6 Q
  calipers: 3,    // step 2 (100 ms = 2.5 sq), LBBB r >30 ms (0.75 sq), LBBB onset→S nadir >60 ms (1.5 sq)
  total: 12,
  validation: "554 WCTs in the original paper; 2 independent cohorts (n=120, 453) with lower specificity",
};

export const meta = {
  id: "brugada-1991",
  name: "Brugada algorithm",
  year: 1991,
  citation: "Brugada P, et al. Circulation. 1991;83(5):1649-1659",
  doi: "10.1161/01.cir.83.5.1649",
  pmid: "2022022",
  criteria: 12,
  bedside: { history: 0, visual: 9, calipers: 3,
    note: "On one path you answer at most 8 questions. Calipers: RS >2.5 small squares; on the LBBB path also r >¾ square and onset-to-S-nadir >1.5 squares." },
  // VERIFY in paper: exclusion of pre-excited tachycardia and of pre-existing BBB.
  scope: "Regular WCT, QRS ≥120 ms.",
  validation: [
    { cohort: "Original (prospective)", n: 554, vt: 384, svt: 170, sens: 98.7, spec: 96.5, source: "Brugada 1991" },
    { cohort: "Independent (Brazil)", n: 120, sens: 87.2, spec: 68.9, acc: 81.4,
      source: "Santos Neto F, et al. Arq Bras Cardiol. 2021;116(3):454-463. doi:10.36660/abc.20190501" },
    { cohort: "Independent (EP-confirmed, Hungary/USA)", n: 453, note: "PPV for SVT 65.2%; lower accuracy than Vereckei 2007",
      source: "Vereckei A, et al. Eur Heart J. 2007;28(5):589-600. doi:10.1093/eurheartj/ehl473" },
  ],
};

export default { version: "brugada-1991", start: "bru-1", nodes, outputs, evaluate, meta, badge, background: [] };
