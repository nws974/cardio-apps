// VT vs SVT 12-lead decision tree — v1.0 (last agreed). Do not change; make a new version file instead.
import { bbbType, tier2Score } from "./engine.js";

const R = (result) => ({ result });

export const nodes = {
  gate: { tier: 0, noSkip: true, q: "Is the patient hemodynamically stable?",
    yes: "pre", no: R("UNSTABLE") },
  pre: { tier: 0, noSkip: true, q: "Is the rhythm regular?",
    d: "Similar spacing between QRS complexes? Small variations are OK.",
    yes: "1.1", no: "pre-b" },
  "pre-b": { tier: 0, noSkip: true, q: "Symmetric QRS morphology?", d: "Same width and shape beat to beat?",
    yes: R("AF_BBB"), no: R("PREEXC_POLY") },

  "1.1": { tier: 1, q: "Precordial concordance?",
    d: "Are ALL QRS complexes in V1–V6 positive, or ALL negative? Even one exception = No.",
    yes: R("VT_HIGH"), no: "1.2",
    why: "Concordance means activation spreads front-to-back or back-to-front, not via the bundle branches. Highly specific, insensitive. Caveat: positive concordance also occurs in antidromic AVRT over a left posterior pathway." },
  "1.2": { tier: 1, q: "Northwest axis?", d: "Is the QRS negative in both lead I and aVF?",
    yes: R("VT_HIGH"), no: "1.3",
    why: "An axis between −90° and ±180° means activation starts at the apex and spreads upward and rightward. This is very unusual with aberrant conduction." },
  "1.3": { tier: 1, q: "Capture or fusion beats?",
    d: "Any beats that are suddenly narrower, or look like a mix of wide and narrow?",
    yes: R("VT_HIGH"), no: "1.4",
    why: "A sinus impulse that reaches the ventricles through the normal conduction system, wholly (capture) or partly (fusion), proves the atria and ventricles are dissociated." },
  "1.4": { tier: 1, q: "Initial dominant R in aVR?", d: "Is the QRS in aVR mostly positive?",
    yes: R("VT_HIGH"), no: "1.5a",
    why: "Vereckei: activation starting at the inferior or apical ventricle and moving toward aVR. Normal and aberrant conduction move away from aVR. Shares the pre-excitation caveat." },
  "1.5a": { tier: 1, q: "LBBB-like morphology in V1?", d: "Is the QRS in V1 predominantly negative?",
    yes: "1.5b", no: "1.6a", isRouting: true },
  "1.5b": { tier: 1, q: "qR or QS in V6?", yes: R("VT_HIGH"), no: "2.1",
    why: "True LBBB gives a broad monophasic R in V6. A Q wave or QS in V6 with an LBBB-like V1 favours VT (Kindwall/Wellens)." },
  "1.6a": { tier: 1, q: "RBBB-like morphology in V1?", d: "Is the QRS in V1 predominantly positive?",
    yes: "1.6b", no: "2.1", isRouting: true },
  "1.6b": { tier: 1, q: "QS or only tiny r in V6?", yes: R("VT_HIGH"), no: "2.1",
    why: "True RBBB keeps a dominant R in V6 (qRs). An R/S < 1 or QS in V6 with an RBBB-like V1 favours VT (Wellens)." },

  "2.1": { tier: 2, q: "Initial slurring?", d: "Is the initial slope slower or thicker than the terminal slope?",
    yes: "2.2", no: "2.2",
    why: "Visual version of Vereckei's Vi/Vt ratio. In SVT, early activation runs through the His–Purkinje system and is fast. In VT it starts in muscle and is slow: fat start, thin finish." },
  "2.2": { tier: 2, q: "Negative lead I?", yes: "2.3", no: "2.3",
    why: "Activation moving right to left away from lead I suggests a left-sided ventricular origin (EP colleague's criterion)." },
  "2.3": { tier: 2, q: "RSr′ in V1?", d: "If V1 has two peaks, is the first peak taller than the second?",
    yes: s => (bbbType(s.answers) ? "2.4" : "3.1"), no: s => (bbbType(s.answers) ? "2.4" : "3.1"),
    why: "Left rabbit ear taller favours VT; a taller right ear (rsR′) is typical RBBB. A qR or smooth monophasic R in V1 also favours VT (Wellens)." },
  "2.4": { tier: 2, q: s => (bbbType(s.answers) === "RBBB" ? "aVF negative?" : "Lead I negative?"),
    yes: "3.1", no: "3.1",
    why: "Axis–BBB mismatch. LBBB-like with a right axis, or RBBB-like with a superior axis, is atypical for aberrancy." },

  "3.1": { tier: 3, q: "Typical RBBB or LBBB pattern?", yes: "3.2", no: "3.2",
    why: "Only supports SVT if there are no VT signs and no structural heart disease. Some VTs closely mimic BBB." },
  "3.2": { tier: 3, q: "AV dissociation?",
    d: "⏱ This takes time. Skip if urgent. Can you see P waves marching at their own rate, independent of the QRS?",
    yes: R("VT_HIGH"), no: "3.3",
    why: "P waves at their own, slower rate prove the ventricles are driven independently. Diagnostic of VT, but seen in only about 20–50% of cases." },
  "3.3": { tier: 3, q: "Structural heart disease?", d: "Known structural heart disease, prior MI, or heart failure?",
    yes: R("EVAL"), no: R("EVAL"),
    why: "With prior MI or structural heart disease, about 90% of WCTs are VT." },
};

export const outputs = {
  UNSTABLE: { title: "Treat as VT", tone: "vt" },
  VT_HIGH: { title: "VT — high confidence", tone: "vt" },
  VT_LIKELY: { title: "VT — likely", tone: "vt" },
  UNDETERMINED: { title: "Unable to determine", tone: "warn",
    note: "The safer assumption is VT. Reassess these criteria for higher confidence:" },
  SVT_LIKELY: { title: "SVT — likely", tone: "svt" },
  AF_BBB: { title: "AF with fixed BBB or aberrancy", tone: "svt" },
  PREEXC_POLY: { title: "⚠️ Pre-excited AF (WPW) or polymorphic VT", tone: "warn" },
};

const t1Hit = a => ["1.1", "1.2", "1.3", "1.4", "1.5b", "1.6b"].some(id => a[id] === "yes");

export const makeEvaluate = (nodeSet) => (answers, key) => {
  if (key !== "EVAL") return key;
  const score = tier2Score({ nodes: nodeSet }, answers);
  if (t1Hit(answers) || answers["3.2"] === "yes" || score >= 2) return "VT_HIGH";
  if (score === 1) return "VT_LIKELY"; // v1.0 known issue #2: 3.3 text vs output table
  const skipped = Object.keys(answers).some(id => answers[id] === "skip");
  if (skipped) return "UNDETERMINED"; // v1.0 unspecified (#3): safer choice
  if (answers["3.1"] === "yes" && answers["3.3"] === "no") return "SVT_LIKELY";
  return "UNDETERMINED";
};

export const evaluate = makeEvaluate(nodes);

export const background = [];

export default { version: "1.0", start: "gate", nodes, outputs, evaluate, background };
