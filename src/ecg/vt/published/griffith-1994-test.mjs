// Run: node src/published/griffith-1994-test.mjs  (walks every path, rewrites strips/griffith-1994/*.svg + preview.html)
const src = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const E = await import(src + "/engine.js");
const A = (await import(src + "/published/griffith-1994.js")).default;
const S = await import(src + "/published/griffith-1994-sketches.js");
const fs = await import("fs");
function walk(script) { let st = E.initialState(A), out;
  for (const c of script) { out = E.answer(A, st, c); st = out.state; if (out.result) break; }
  return `${out.result} | ${st.path.join(">")} | +${E.summarise(A, st.answers).positive}`; }
const cases = {
  "RBBB typical": ["yes","yes","yes"], "RBBB, V1 atypical": ["yes","no"], "RBBB, V6 R<S": ["yes","yes","no"],
  "LBBB typical": ["no","yes","yes","yes"], "LBBB, V1 shape": ["no","no"], "LBBB, slow S": ["no","yes","no"],
  "LBBB, V6 Q": ["no","yes","yes","no"], "skip V1": ["skip"], "LBBB, skip calipers": ["no","yes","skip"],
  "RBBB, skip V6": ["yes","yes","skip"] };
for (const [n, s] of Object.entries(cases)) console.log(n.padEnd(22), walk(s));
const dir = src + "/../strips/griffith-1994";
let html = `<html><body style="margin:0;background:${S.THEME.page};font-family:system-ui;padding:14px;width:420px;box-sizing:border-box">`;
fs.mkdirSync(dir, { recursive: true });
for (const id of Object.keys(A.nodes)) { const sk = S.getSketch(id); if (!sk) continue;
  html += `<div style="font-weight:800;font-size:18px;margin:12px 0 6px;color:#1f2933">${A.nodes[id].q}</div><div style="display:flex;gap:6px">`;
  sk.panels.forEach((p, i) => { const svg = S.panelToSvg(p);
    if (p.d.includes("NaN")) console.log("NaN", id);
    fs.writeFileSync(`${dir}/${id}-${i ? "no" : "yes"}-${p.label}.svg`, svg);
    html += `<div style="flex:1"><div style="font-size:13px;font-weight:700;color:#1f2933;margin-bottom:2px">${p.title}</div>${svg}</div>`; });
  html += `</div>`; }
fs.writeFileSync(dir + "/griffith-1994-preview.html", html + "</body></html>");
console.log("strips written");
