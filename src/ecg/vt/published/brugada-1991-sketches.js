// Sketches for the Brugada algorithm (brugada-1991.js). Same true-to-scale standard as drafts/captureFusion-draft.js v3:
// 5 px = 1 small square = 1 mm = 40 ms horizontally, and 5 px = 1 mm = 0.1 mV vertically. VT 160 bpm (RR 375 ms ≈ 47 px).
// Each complex = QRS polyline from onset to J point (so timings are exact) + Gaussian T wave (discordant), lightly smoothed.
// Panels with a ms threshold carry a caliper with the threshold shaded.
// Output per question: { layout: "row" | "grid" (columns, null = empty cell), panels: [{ title, label, width, height, base, d, hl, caliper?, markers? }] }.

const g = (x, mu, s, a) => a * Math.exp(-((x - mu) ** 2) / (2 * s * s));
const lerp = (pts, x) => {
  if (x <= pts[0][0] || x >= pts[pts.length - 1][0]) return 0;
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return 0;
};

// x from QRS onset (px), amplitude px (up = positive). qrs = J point (px). Optional mark = caliper end (px).
const S = {
  // RS family (counts as RS for step 1)
  rS:     { pts: [[0, 0], [2.5, 9], [5, 0], [9, -38], [15, -6], [17.5, 0]] },
  RS:     { pts: [[0, 0], [5, 30], [8, 0], [11, -30], [16, -4], [17.5, 0]] },
  Rs:     { pts: [[0, 0], [6, 42], [11, 0], [13, -10], [16, -3], [17.5, 0]] },
  // not RS
  QS:     { pts: [[0, 0], [3, -12], [8, -42], [11, -38], [18, -5], [20, 0]] },
  qR:     { pts: [[0, 0], [2, -7], [4, 0], [10, 45], [16, 8], [20, 0]] },
  monoR:  { pts: [[0, 0], [3, 8], [10, 46], [13, 42], [18, 6], [20, 0]] },
  rsRp:   { pts: [[0, 0], [2, 10], [4, 0], [6, -12], [8, 0], [13, 38], [17.5, 0]], smooth: 0.5 },
  // step 2: RS interval (onset → S nadir)
  rsLong: { pts: [[0, 0], [4, 10], [7, 14], [10, 2], [15, -36], [18, -12], [20, 0]], mark: 15 },   // 120 ms
  rsShort:{ pts: [[0, 0], [2, 8], [3.5, 0], [7.5, -38], [12, -14], [17.5, 0]], mark: 7.5 },          // 60 ms
  // step 4 RBBB-like, V6
  rSv6:   { pts: [[0, 0], [3, 12], [6, 0], [11, -30], [17, -6], [20, 0]] },
  QR:     { pts: [[0, 0], [3, -12], [6, 0], [11, 36], [16, 6], [20, 0]] },
  qRs:    { pts: [[0, 0], [1.5, -4], [3, 0], [6, 36], [9, 0], [12, -12], [17.5, 0]], smooth: 0.5 },   // typical RBBB V6
  // step 4 LBBB-like, V1–V2
  rBroad: { pts: [[0, 0], [2.5, 8], [5, 0], [11, -38], [16, -8], [20, 0]], mark: 5 },     // r 40 ms; nadir 88 ms
  rThin:  { pts: [[0, 0], [1.2, 6], [2.5, 0], [6, -40], [12, -14], [17.5, 0]], mark: 2.5 }, // r 20 ms; nadir 48 ms
  sSlow:  { pts: [[0, 0], [2.5, 8], [5, 0], [11, -38], [16, -8], [20, 0]], mark: 11 },    // onset → nadir 88 ms
  sFast:  { pts: [[0, 0], [1.2, 6], [2.5, 0], [6, -40], [12, -14], [17.5, 0]], mark: 6 },   // onset → nadir 48 ms
  sNotch: { pts: [[0, 0], [2, 6], [4, 0], [6.5, -20], [8, -15], [10.5, -38], [15.5, -8], [20, 0]], smooth: 0.35 },
  sSmooth:{ pts: [[0, 0], [1.2, 6], [2.5, 0], [6, -40], [12, -14], [17.5, 0]] },
  // step 4 LBBB-like, V6
  lbbbR:  { pts: [[0, 0], [5, 30], [8, 34], [10, 31], [13, 38], [17.5, 0]], smooth: 0.5 },  // typical LBBB V6
};
for (const k in S) { const d = S[k]; d.qrs = d.pts[d.pts.length - 1][0]; d.smooth ??= 0.7;
  const area = d.pts.reduce((a, p, i) => i ? a + (p[0] - d.pts[i - 1][0]) * (p[1] + d.pts[i - 1][1]) / 2 : 0, 0);
  const sign = area >= 0 ? -1 : 1; d.t = x => g(x, d.qrs + 10, 5, sign * 10); }

const RR = 47; // 375 ms ≈ 160 bpm

function render(beats, { width, height, base, smoothOf }) {
  const raw = x => beats.reduce((s, b) => s + lerp(S[b.s].pts, x - b.x) + S[b.s].t(x - b.x) + (b.p ? 0 : 0), 0);
  const sm = x => { const s = smoothOf(x); let acc = 0, w = 0;
    for (let k = -3 * s; k <= 3 * s; k += s / 4) { const wk = Math.exp(-(k * k) / (2 * s * s)); acc += raw(x + k) * wk; w += wk; }
    return acc / w; };
  const path = (a, b, extra = () => 0) => { let d = "";
    for (let x = a; x <= b + 1e-9; x += 0.25) d += (d ? "L" : "M") + x.toFixed(2) + " " + (base - sm(x) - extra(x)).toFixed(2);
    return d; };
  return { sm, path };
}

// Short strip: 2 complexes at 160 bpm in a 100 px (800 ms) window, or 1 complex in 60 px (480 ms). Centred vertically.
// Caliper and highlight on the first complex.
function tile(shape, { title, label, thresholdMs, n = 2 }) {
  const d = S[shape], width = n === 1 ? 60 : 100, height = 85, x0 = 10;
  const ys = d.pts.map(p => p[1]), up = Math.max(...ys, 10), dn = Math.min(...ys, -10);
  const base = Math.round((height + up + dn) / 2);
  const beats = Array.from({ length: n }, (_, i) => ({ x: x0 + i * RR, s: shape }));
  const { sm, path } = render(beats, { width, height, base, smoothOf: () => d.smooth });
  const p = { title, label, width, height, base, d: path(0, width), hl: [path(x0 - 1, x0 + d.qrs + 1)] };
  if (thresholdMs) p.caliper = { x0, x1: x0 + d.mark, ms: d.mark * 8, thresholdX: x0 + thresholdMs / 8, thresholdMs,
    y: base - sm(x0 + d.mark) };
  return p;
}

// Step 3: VT at 160 bpm with P waves at 75 bpm (PP 800 ms = 100 px), marching through.
function avDissociation() {
  const width = 330, height = 85, base = 52;
  const beats = []; for (let x = 6; x < width; x += RR) beats.push({ x, s: "monoR" });
  const ps = []; for (let x = 30; x < width; x += 100) ps.push(x);
  const { path } = render(beats, { width, height, base, smoothOf: () => 0.9 });
  const pw = x => ps.reduce((s, p) => s + g(x, p, 2.6, 7), 0);
  return { title: "P waves (▼) at their own rate: Yes", label: "II", width, height, base,
    d: path(0, width, pw), hl: [], markers: ps.map(x => ({ x, y: 10 })) };
}

export function getSketch(id) {
  const row = (...panels) => ({ layout: "row", panels });
  switch (id) {
    case "bru-1": return { layout: "grid", columns: 4, panels: [   // row 1: RS shapes, row 2: not RS
      tile("rS", { title: "rS: RS", label: "", n: 1 }), tile("RS", { title: "RS: RS", label: "", n: 1 }),
      tile("Rs", { title: "Rs: RS", label: "", n: 1 }), null,
      tile("QS", { title: "QS: not RS", label: "", n: 1 }), tile("qR", { title: "qR: not RS", label: "", n: 1 }),
      tile("monoR", { title: "R: not RS", label: "", n: 1 }), tile("rsRp", { title: "rSR′: not RS", label: "", n: 1 }) ] };
    case "bru-2": return row(
      tile("rsLong", { title: ">100 ms: Yes", label: "V3", thresholdMs: 100 }),
      tile("rsShort", { title: "≤100 ms: No", label: "V3", thresholdMs: 100 }));
    case "bru-3": return row(avDissociation());
    case "bru-4": return row(tile("monoR", { title: "Positive: Yes", label: "V1" }), tile("QS", { title: "Negative: No", label: "V1" }));
    case "bru-4r-v1-monoR": return row(tile("monoR", { title: "Mono R: Yes", label: "V1" }), tile("rsRp", { title: "rSR′: No", label: "V1" }));
    case "bru-4r-v1-qR": return row(tile("qR", { title: "qR: Yes", label: "V1" }), tile("rsRp", { title: "rSR′: No", label: "V1" }));
    case "bru-4r-v1-RS": return row(tile("RS", { title: "RS: Yes", label: "V1" }), tile("rsRp", { title: "rSR′: No", label: "V1" }));
    case "bru-4r-v6-rS": return row(tile("rSv6", { title: "R < S: Yes", label: "V6" }), tile("qRs", { title: "qRs: No", label: "V6" }));
    case "bru-4r-v6-QS": return row(tile("QS", { title: "QS: Yes", label: "V6" }), tile("QR", { title: "QR: Yes", label: "V6" }),
      tile("qRs", { title: "qRs: No", label: "V6" }));
    case "bru-4l-v1-r30": return row(
      tile("rBroad", { title: ">30 ms: Yes", label: "V1", thresholdMs: 30 }), tile("rThin", { title: "≤30 ms: No", label: "V1", thresholdMs: 30 }));
    case "bru-4l-v1-s60": return row(
      tile("sSlow", { title: ">60 ms: Yes", label: "V1", thresholdMs: 60 }), tile("sFast", { title: "≤60 ms: No", label: "V1", thresholdMs: 60 }));
    case "bru-4l-v1-notch": return row(tile("sNotch", { title: "Notched: Yes", label: "V1" }), tile("sSmooth", { title: "Smooth: No", label: "V1" }));
    case "bru-4l-v6-Q": return row(tile("QR", { title: "QR: Yes", label: "V6" }), tile("QS", { title: "QS: Yes", label: "V6" }),
      tile("lbbbR", { title: "Broad R: No", label: "V6" }));
    default: return null;
  }
}

export const THEME = { page: "#f7f5f0", paper: "#fffdfa", gridMinor: "#f1dde1", gridMajor: "#e0b6bf",
  trace: "#1f2933", highlight: "#8b1e3f", caliper: "#1d5fa8", threshold: "rgba(29,95,168,0.12)" };

// Renders one panel to an SVG string. Framework-free.
export function panelToSvg(p, t = THEME) {
  const f = 'font-family="system-ui,sans-serif"';
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${p.width} ${p.height}">`;
  s += `<rect width="${p.width}" height="${p.height}" fill="${t.paper}"/>`;
  for (let x = 0; x <= p.width; x += 5) s += `<line x1="${x}" y1="0" x2="${x}" y2="${p.height}" stroke="${x % 25 ? t.gridMinor : t.gridMajor}" stroke-width="0.4"/>`;
  for (let y = 0; y <= p.height; y += 5) s += `<line x1="0" y1="${y}" x2="${p.width}" y2="${y}" stroke="${y % 25 ? t.gridMinor : t.gridMajor}" stroke-width="0.4"/>`;
  const c = p.caliper;
  if (c) s += `<rect x="${c.x0}" y="0" width="${c.thresholdX - c.x0}" height="${p.height}" fill="${t.threshold}"/>`;
  s += `<path d="${p.d}" fill="none" stroke="${t.trace}" stroke-width="0.9" stroke-linejoin="round"/>`;
  for (const h of p.hl) s += `<path d="${h}" fill="none" stroke="${t.highlight}" stroke-width="1.3" stroke-linejoin="round"/>`;
  for (const m of p.markers ?? []) s += `<path d="M${m.x - 2.5} ${m.y - 3}L${m.x + 2.5} ${m.y - 3}L${m.x} ${m.y + 1}Z" fill="${t.caliper}"/>`;
  if (c) {
    const yc = 4, col = t.caliper;
    s += `<line x1="${c.x0}" y1="${yc}" x2="${c.x0}" y2="${p.height - 3}" stroke="${col}" stroke-width="0.5" stroke-dasharray="1.2 1"/>`;
    s += `<line x1="${c.x1}" y1="${yc}" x2="${c.x1}" y2="${c.y}" stroke="${col}" stroke-width="0.5" stroke-dasharray="1.2 1"/>`;
    s += `<line x1="${c.x0}" y1="${yc}" x2="${c.x1}" y2="${yc}" stroke="${col}" stroke-width="0.7"/>`;
    s += `<text x="${Math.max(c.x1, c.thresholdX) + 1.5}" y="${yc + 2.3}" font-size="6" fill="${col}" ${f} font-weight="700">${c.ms} ms</text>`;
    s += `<text x="${c.x0 + 0.5}" y="${p.height - 2}" font-size="4.2" fill="${col}" ${f}>${c.thresholdMs} ms</text>`;
  }
  s += `<text x="${p.width - 3}" y="8" font-size="7" text-anchor="end" fill="${t.trace}" ${f} font-weight="700">${p.label}</text>`;
  return s + `</svg>`;
}
