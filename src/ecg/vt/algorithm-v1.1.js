// VT vs SVT — v1.1 (approved 5 Dec 2026). Built on v1.0; only the changes below differ.
// 1) Irregular + symmetric no longer ends at "AF with aberrancy". It first asks about short runs or PVCs (→ VT),
//    then requires AF throughout before calling AF+BBB. Otherwise it continues to the Tier 1 checks.
// 2) New Tier 2 node 2.5: tachycardia matches a PVC on the tracing (+1).
// 3) Background note on idiopathic VT (outflow tract / fascicular). Not a decision node.
// Known v1.0 issues #1–#3 are intentionally NOT fixed here.
import v10, { makeEvaluate } from "./algorithm-v1.0.js";
import { bbbType } from "./engine.js";

const R = (result) => ({ result });

export const nodes = {
  ...v10.nodes,
  "pre-b": { ...v10.nodes["pre-b"], yes: "pre-c" },
  "pre-c": { tier: 0, q: "Short runs with sinus beats in between?",
    d: "Or single broad beats (PVCs) scattered between normal beats?",
    yes: R("VT_NSVT"), no: "pre-d", skip: "pre-d",
    why: "Broad-complex salvos interrupted by sinus beats, with PVCs of the same shape, are repetitive monomorphic VT until proven otherwise. The irregularity comes from starting and stopping, not from AF." },
  "pre-d": { tier: 0, q: "AF throughout?",
    d: "Sustained, irregularly irregular, with no P waves or organised atrial activity?",
    yes: R("AF_BBB"), no: "1.1", skip: "1.1",
    why: "Call it AF with aberrancy or BBB only when the whole tracing is AF. If not, the VT criteria still apply." },
  "2.3": { ...v10.nodes["2.3"],
    yes: s => (bbbType(s.answers) ? "2.4" : "2.5"), no: s => (bbbType(s.answers) ? "2.4" : "2.5") },
  "2.4": { ...v10.nodes["2.4"], yes: "2.5", no: "2.5" },
  "2.5": { tier: 2, q: "Same shape as a PVC?",
    d: "Is there a single extra broad beat on the tracing with the same shape as the tachycardia?",
    yes: "3.1", no: "3.1",
    why: "A PVC with the same morphology as the tachycardia suggests the tachycardia comes from the same ventricular focus." },
};

export const outputs = {
  ...v10.outputs,
  VT_NSVT: { title: "VT — likely", subtitle: "Repetitive monomorphic / nonsustained VT", tone: "vt" },
};

const evaluate = makeEvaluate(nodes);

export const background = [
  { title: "Idiopathic VT (structurally normal heart)",
    text: "Classic criteria were derived mostly in patients with structural heart disease. They miss many idiopathic VTs, which can look like aberrancy and often occur in young patients. Outflow-tract VT (most often RVOT): LBBB-like pattern with inferior axis (positive II, III, aVF), often as frequent PVCs or repetitive salvos, and triggered by exercise or catecholamines. RVOT usually has a precordial transition at V3 or later; LVOT transitions earlier. Fascicular VT: RBBB-like pattern with a superior (left) axis and a relatively narrow QRS. It is verapamil-sensitive." },
];

export default { version: "1.1", start: "gate", nodes, outputs, evaluate, background };
