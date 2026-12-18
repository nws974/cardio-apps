// Run: node tests/ecg-vt-walkthrough.test.mjs src/ecg/vt   (prints the path and result of sample cases)
const dir = new URL(process.argv[2] + "/", "file://" + process.cwd() + "/").href.replace(/\/$/, "");
const E = await import(dir + "/engine.js");
const v10 = (await import(dir + "/algorithm-v1.0.js")).default;
const v11 = (await import(dir + "/algorithm-v1.1.js")).default;
const { getSketch } = await import(dir + "/ecgSketches.js");
function walk(algo, script) {
  let st = E.initialState(algo), out;
  for (const c of script) { out = E.answer(algo, st, c); st = out.state; if (out.result) break; }
  return { result: out.result, path: st.path.join(">"), sum: E.summarise(algo, st.answers) };
}
const cases = {
  "Gallavardin (stable, irregular, symmetric, runs)": ["yes","no","yes","yes"],
  "AF+BBB (irregular, symmetric, no runs, AF)": ["yes","no","yes","no","yes"],
  "Irregular symmetric, not AF -> tier 1 ... all no": ["yes","no","yes","no","no", "no","no","no","no","no","no", "no","no","no","no", "yes","no","no"],
  "Regular, LBBB-like, 2.2 yes + 2.4 yes (double count)": ["yes","yes","no","no","no","no","yes","no","no","yes","no","yes","no","no","no"],
  "Regular, no BBB, only 2.5 yes, typical BBB, no SHD": ["yes","yes","no","no","no","no","no","no","no","no","no","yes","yes","no","no"],
  "Regular, no hits, typical BBB, no SHD": ["yes","yes","no","no","no","no","no","no","no","no","no","no","yes","no","no"],
};
for (const [n, s] of Object.entries(cases)) for (const a of [v10, v11]) {
  try { const r = walk(a, s); console.log(`v${a.version} | ${n}\n   -> ${r.result} | ${r.path} | +${r.sum.positive}`); }
  catch (e) { console.log(`v${a.version} | ${n} ERR ${e.message}`); }
}
for (const id of Object.keys(v11.nodes)) { const s = getSketch(id, {bbb:"RBBB"}); if (s) for (const p of s.panels) if (!p.d.startsWith("M") || p.d.includes("NaN")) console.log("bad sketch", id); }
console.log("sketches ok");
