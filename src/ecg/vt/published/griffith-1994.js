// Griffith algorithm (1994): published algorithm for the public app. Faithful to the paper; do not add custom criteria.
// Griffith MJ, Garratt CJ, Mounsey P, Camm AJ. Ventricular tachycardia as default diagnosis in broad complex
// tachycardia. Lancet. 1994;343(8894):386-388. doi:10.1016/s0140-6736(94)91223-8  PMID 7905552
//
// Rule (paper): VT is the default. SVT only if the QRS is a TYPICAL bundle branch block pattern:
//   LBBB-like: rS or QS in V1 and V2, delay from QRS onset to S-wave nadir <70 ms, and R wave with no Q wave in V6.
//   RBBB-like: rSR' in V1, and RS in V6 with R wave height > S wave depth.
// Anything else = VT. The app routes on V1 polarity, then checks V1 (and V2) and V6 in order and stops at the
// first criterion that fails. Same rule, fewer taps.
// "Skip" (not assessable) is app handling, not from the paper. By the paper's own logic an unconfirmed typical
// pattern defaults to VT, so a skip ends in "Favours VT (pattern not confirmed)".
// Not used: the paper's secondary step (search for independent P waves in SVT calls) is mentioned in the SVT note only.
// Engine format: see ../engine.js. Sketches: ./griffith-1994-sketches.js (true to scale, 5 px = 40 ms = 1 mm).

const R = (result) => ({ result });
const VT = R("VT"), SVT = R("SVT"), UNCONF = R("VT_UNCONFIRMED");

export const nodes = {
  "griffith-1": { tier: 1, isRouting: true, q: "V1: QRS mainly positive?",
    d: "Mainly upright in V1 = RBBB-like. Mainly negative = LBBB-like.",
    yes: "griffith-r1", no: "griffith-l1", skip: UNCONF,
    measure: "visual", lead: "V1",
    why: "Sorts the tachycardia into an RBBB-like or LBBB-like shape, so it can be compared with the matching typical bundle branch block." },

  // RBBB-like
  "griffith-r1": { tier: 1, q: "V1: rSR'?",
    d: "Small r, then S, then a taller R'. A monophasic R, qR or Rs is No.",
    yes: "griffith-r2", no: VT, skip: UNCONF,
    measure: "visual", lead: "V1",
    why: "Typical RBBB: septal activation is normal (small r), then late right ventricular activation gives the terminal R'. A monophasic R or qR in V1 is not a typical RBBB pattern." },
  "griffith-r2": { tier: 1, q: "V6: RS, R taller than S is deep?",
    d: "R wave height greater than S wave depth. An S deeper than the R, or a QS, is No.",
    yes: SVT, no: VT, skip: UNCONF,
    measure: "visual", lead: "V6",
    why: "Typical RBBB has a dominant R with a broad but shallow S in V6. R/S <1 in V6 means left ventricular activation is abnormal, which points to VT." },

  // LBBB-like
  "griffith-l1": { tier: 1, q: "V1 and V2: rS or QS?",
    d: "Both leads. Any other shape (e.g. qR, Qr, notched initial r) is No.",
    yes: "griffith-l2", no: VT, skip: UNCONF,
    measure: "visual", lead: "V1, V2",
    why: "Typical LBBB: no septal Q in V1–V2, just a small r (or none) and a deep S." },
  "griffith-l2": { tier: 1, q: "V1 and V2: QRS onset to S nadir <70 ms?",
    d: "Less than 1¾ small squares to the deepest point of the S = Yes.",
    yes: "griffith-l3", no: VT, skip: UNCONF,
    measure: "calipers", lead: "V1, V2", thresholdMs: 70, smallSquares: 1.75,
    why: "In LBBB the right ventricle still activates through the right bundle, so the downstroke is fast. A slow descent (≥70 ms) means slow muscle-to-muscle conduction, i.e. a ventricular origin." },
  "griffith-l3": { tier: 1, q: "V6: R wave, no Q wave?",
    d: "Upright R with no initial Q. A qR, QS or QR is No.",
    yes: SVT, no: VT, skip: UNCONF,
    measure: "visual", lead: "V6",
    why: "Typical LBBB has no septal q in V6, because septal activation is reversed. A Q wave in V6 in an LBBB-like tachycardia points to VT." },
};

export const outputs = {
  VT: { title: "Favours VT", subtitle: "Griffith: not a typical bundle branch block pattern", tone: "vt" },
  VT_UNCONFIRMED: { title: "Favours VT", subtitle: "Griffith: typical pattern not confirmed (criterion skipped)", tone: "vt",
    note: "Griffith's rule calls VT unless a typical BBB pattern is confirmed. Reassess:" },
  SVT: { title: "Favours SVT", subtitle: "Griffith: typical bundle branch block pattern", tone: "svt",
    note: "VT is not excluded: specificity was modest in validation, and VT can mimic typical BBB (e.g. bundle branch re-entry, fascicular VT). In the paper, then looking for AV dissociation raised VT sensitivity to 96%. If in doubt, manage as VT." },
};

export function evaluate(answers, key) { return key; }

// Factual data for the selector's bedside badge. The badge UI is built in the selector thread.
export const meta = {
  id: "griffith-1994",
  name: "Griffith algorithm",
  year: 1994,
  citation: "Griffith MJ, et al. Lancet. 1994;343(8894):386-388",
  doi: "10.1016/s0140-6736(94)91223-8",
  pmid: "7905552",
  criteria: 5,
  positiveMeans: "In this algorithm a Yes is a typical-BBB feature (favours SVT), not a VT feature. Don't show Yes answers as VT hits.",
  bedside: { history: 0, visual: 4, calipers: 1,
    note: "Morphology only, plus 1 visual routing step (V1 polarity). Only the LBBB-like path needs calipers: QRS onset to S nadir in V1–V2, 70 ms = 1¾ small squares. RBBB-like path is fully visual." },
  scope: "Derived in 102 consecutive regular broad-complex tachycardias (QRS >110 ms) with EP-confirmed diagnosis. Default-VT design: high sensitivity, low specificity. Pre-excited SVT and SVT with atypical aberrancy are called VT by design.",
  validation: [
    { cohort: "Derivation, observer 1", n: 102, vt: 69, svt: 33, sens: 91, spec: 85, source: "Griffith 1994 (63/69 VT, 28/33 SVT correct)" },
    { cohort: "Derivation, observer 2", n: 102, vt: 69, svt: 33, sens: 90, spec: 67, source: "Griffith 1994 (62/69 VT, 22/33 SVT correct)" },
    { cohort: "Independent (Poland, 5-method comparison)", n: 260, vt: 159, svt: 101, sens: 94.2, spec: 39.8, acc: 73.1,
      source: "Jastrzebski M, et al. Europace. 2012;14(8):1165-1171. doi:10.1093/europace/eus015" },
  ],
  caveats: [
    "The abstract lists sensitivity 90%/91% and specificity 67%/85% in an order that does not match its own counts; values above are computed from the counts.",
    "Whether the <70 ms S-nadir rule applies to V1 and V2 or V1 only is ambiguous in the abstract; built as V1 and V2 pending the full text.",
  ],
};

export default { version: "griffith-1994", start: "griffith-1", nodes, outputs, evaluate, meta, background: [] };
