// Sketches for the Griffith algorithm (griffith-1994.js). Same true-to-scale standard as drafts/captureFusion-draft.js v3:
// 5 px = 1 small square = 1 mm = 40 ms horizontally, and 5 px = 1 mm = 0.1 mV vertically. 160 bpm (RR 375 ms ≈ 47 px).
// Each beat = QRS polyline from onset to J point (so timings are exact) + Gaussian T wave, lightly smoothed.
// Typical BBB (SVT) beats: QRS 140 ms. VT beats: QRS 160 ms. Calipers only where the paper has a threshold
// (griffith-l2: QRS onset → S nadir, 70 ms = 1¾ small squares).
// Output per panel: { title, label, width, height, base, d, hl, caliper?: { x0, x1, ms, thresholdX, thresholdMs, y } }.

const g = (x, mu, s, a) => a * Math.exp(-((x - mu) ** 2) / (2 * s * s));
const lerp = (pts, x) => {
  if (x <= pts[0][0] || x >= pts[pts.length - 1][0]) return 0;
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return 0;
};

// x from QRS onset (px), amplitude in px (up = positive). nadir = x of the S nadir (px), for calipers.
export const BEATS_DEF = {
  // Routing: V1 mainly positive (broad R, 160 ms) vs mainly negative (broad QS, 160 ms)
  v1Pos: { qrs: 20, base: 62, smooth: 1.0,
    pts: [[0, 0], [3, 7], [9, 46], [11, 42], [17, 6], [20, 0]], t: x => g(x, 30, 5, -14) },
  v1Neg: { qrs: 20, base: 20, smooth: 1.0,
    pts: [[0, 0], [3, -7], [9, -44], [11, -40], [17, -6], [20, 0]], t: x => g(x, 30, 5, 12) },
  // V1 typical RBBB: rSR', 140 ms. r 2 mm, S 2.8 mm, R' 8.4 mm. Discordant T.
  v1rsr: { qrs: 17.5, base: 58, smooth: 0.5,
    pts: [[0, 0], [2, 10], [4, 0], [6.5, -14], [9, 0], [12.5, 42], [16, 8], [17.5, 0]], t: x => g(x, 27, 4.8, -10) },
  // V1 atypical: monophasic R with slurred upstroke, 160 ms (VT)
  v1monoR: { qrs: 20, base: 62, smooth: 1.0,
    pts: [[0, 0], [3, 8], [9, 50], [11, 46], [17, 6], [20, 0]], t: x => g(x, 30, 5, -15) },
  // V6 typical RBBB: RS with R 8 mm > S 2.4 mm, broad slurred S, 140 ms
  v6RS: { qrs: 17.5, base: 54, smooth: 0.6,
    pts: [[0, 0], [4, 40], [7, 0], [9.5, -12], [14, -6], [17.5, 0]], t: x => g(x, 27, 4.8, 9) },
  // V6 atypical: rS with S deeper than R (R/S <1), 160 ms (VT)
  v6rS: { qrs: 20, base: 30, smooth: 0.9,
    pts: [[0, 0], [3, 10], [5, 0], [11, -40], [14, -32], [20, 0]], t: x => g(x, 30, 5, 10) },
  // V1 typical LBBB: small r, fast downstroke, S nadir at 6 px = 48 ms, 140 ms
  v1rSfast: { qrs: 17.5, base: 22, smooth: 0.5, nadir: 6,
    pts: [[0, 0], [2, 6], [3.5, 0], [6, -45], [8, -40], [14, -8], [17.5, 0]], t: x => g(x, 27, 4.8, 12) },
  // V1 atypical: broad r (56 ms), slow descent, S nadir at 12 px = 96 ms, 160 ms (VT)
  v1rSslow: { qrs: 20, base: 22, smooth: 0.8, nadir: 12,
    pts: [[0, 0], [2.5, 8], [5, 6], [7, 0], [12, -42], [14.5, -36], [18, -6], [20, 0]], t: x => g(x, 30, 5, 12) },
  // V1 atypical shape: Qr (initial Q, terminal r), 160 ms (VT)
  v1Qr: { qrs: 20, base: 26, smooth: 0.8,
    pts: [[0, 0], [6, -40], [10, -30], [14, 0], [16.5, 10], [20, 0]], t: x => g(x, 30, 5, 8) },
  // V6 typical LBBB: monophasic notched R, no q, 140 ms, discordant T
  v6R: { qrs: 17.5, base: 62, smooth: 0.6,
    pts: [[0, 0], [5, 38], [8, 34], [11, 42], [15, 10], [17.5, 0]], t: x => g(x, 27, 4.8, -10) },
  // V6 atypical: qR (Q 2 mm), 160 ms (VT)
  v6qR: { qrs: 20, base: 58, smooth: 0.8,
    pts: [[0, 0], [3, -10], [5, -6], [10, 44], [12, 40], [17, 4], [20, 0]], t: x => g(x, 30, 5, -12) },
};

const RR = 47; // 375 ms ≈ 160 bpm
const PX_MS = 8;

function makeStrip(shape, { width = 150, height = 85, title, label, caliper = false, thresholdMs = 70 }) {
  const def = BEATS_DEF[shape], base = def.base;
  const beats = []; for (let x = 6; x < width; x += RR) beats.push(x);
  const raw = x => beats.reduce((s, b) => s + lerp(def.pts, x - b) + def.t(x - b), 0);
  const sm = x => { const s = def.smooth; let acc = 0, w = 0;
    for (let k = -3 * s; k <= 3 * s; k += s / 4) { const wk = Math.exp(-(k * k) / (2 * s * s)); acc += raw(x + k) * wk; w += wk; }
    return acc / w; };
  const path = (a, b) => { let d = "";
    for (let x = a; x <= b + 1e-9; x += 0.25) d += (d ? "L" : "M") + x.toFixed(2) + " " + (base - sm(x)).toFixed(2);
    return d; };
  const b = beats[1]; // highlight (and caliper) on the second beat
  const p = { title, label, width, height, base, d: path(0, width), hl: [path(b - 1, b + def.qrs + 1)] };
  if (caliper) p.caliper = { x0: b, x1: b + def.nadir, ms: def.nadir * PX_MS, thresholdMs,
    thresholdX: b + thresholdMs / PX_MS, y: base - sm(b + def.nadir) };
  return p;
}

export function getSketch(id) {
  switch (id) {
    case "griffith-1": return { layout: "row", panels: [
      makeStrip("v1Pos", { title: "Positive: Yes (RBBB-like)", label: "V1" }),
      makeStrip("v1Neg", { title: "Negative: No (LBBB-like)", label: "V1" }) ] };
    case "griffith-r1": return { layout: "row", panels: [
      makeStrip("v1rsr", { title: "rSR': Yes", label: "V1" }),
      makeStrip("v1monoR", { title: "Monophasic R: No", label: "V1" }) ] };
    case "griffith-r2": return { layout: "row", panels: [
      makeStrip("v6RS", { title: "R > S: Yes", label: "V6" }),
      makeStrip("v6rS", { title: "R < S: No", label: "V6" }) ] };
    case "griffith-l1": return { layout: "row", panels: [
      makeStrip("v1rSfast", { title: "rS: Yes", label: "V1" }),
      makeStrip("v1Qr", { title: "Qr: No", label: "V1" }) ] };
    case "griffith-l2": return { layout: "row", panels: [
      makeStrip("v1rSfast", { title: "<70 ms: Yes", label: "V1", caliper: true }),
      makeStrip("v1rSslow", { title: "≥70 ms: No", label: "V1", caliper: true }) ] };
    case "griffith-l3": return { layout: "row", panels: [
      makeStrip("v6R", { title: "R, no Q: Yes", label: "V6" }),
      makeStrip("v6qR", { title: "qR: No", label: "V6" }) ] };
    default: return null;
  }
}

// Light theme (same values as the Basel sketches). Suggested, the UI may override.
export const THEME = { page: "#f7f5f0", paper: "#fffdfa", gridMinor: "#f1dde1", gridMajor: "#e0b6bf",
  trace: "#1f2933", highlight: "#8b1e3f", caliper: "#1d5fa8", threshold: "rgba(29,95,168,0.12)" };

// Renders one panel to an SVG string (grid + trace + highlight + caliper). Framework-free.
export function panelToSvg(p, t = THEME) {
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${p.width} ${p.height}">`;
  s += `<rect width="${p.width}" height="${p.height}" fill="${t.paper}"/>`;
  for (let x = 0; x <= p.width; x += 5) s += `<line x1="${x}" y1="0" x2="${x}" y2="${p.height}" stroke="${x % 25 ? t.gridMinor : t.gridMajor}" stroke-width="0.4"/>`;
  for (let y = 0; y <= p.height; y += 5) s += `<line x1="0" y1="${y}" x2="${p.width}" y2="${y}" stroke="${y % 25 ? t.gridMinor : t.gridMajor}" stroke-width="0.4"/>`;
  const c = p.caliper;
  if (c) s += `<rect x="${c.x0}" y="0" width="${c.thresholdX - c.x0}" height="${p.height}" fill="${t.threshold}"/>`;
  s += `<path d="${p.d}" fill="none" stroke="${t.trace}" stroke-width="0.9" stroke-linejoin="round"/>`;
  for (const h of p.hl) s += `<path d="${h}" fill="none" stroke="${t.highlight}" stroke-width="1.3" stroke-linejoin="round"/>`;
  if (c) {
    const yc = p.height - 4, col = t.caliper; // caliper bar at the bottom (S nadir is below baseline)
    s += `<line x1="${c.x0}" y1="4" x2="${c.x0}" y2="${yc}" stroke="${col}" stroke-width="0.5" stroke-dasharray="1.2 1"/>`;
    s += `<line x1="${c.x1}" y1="${c.y}" x2="${c.x1}" y2="${yc}" stroke="${col}" stroke-width="0.5" stroke-dasharray="1.2 1"/>`;
    s += `<line x1="${c.x0}" y1="${yc}" x2="${c.x1}" y2="${yc}" stroke="${col}" stroke-width="0.7"/>`;
    s += `<text x="${Math.max(c.x1, c.thresholdX) + 2}" y="${yc + 2.3}" font-size="6" fill="${col}" font-family="system-ui,sans-serif" font-weight="700">${c.ms} ms</text>`;
    s += `<text x="${c.x0 + 0.5}" y="7" font-size="4.2" fill="${col}" font-family="system-ui,sans-serif">${c.thresholdMs} ms</text>`;
  }
  s += `<text x="${p.width - 3}" y="8" font-size="7" text-anchor="end" fill="${t.trace}" font-family="system-ui,sans-serif" font-weight="700">${p.label}</text>`;
  return s + `</svg>`;
}
