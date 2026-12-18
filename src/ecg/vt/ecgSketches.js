// ECG sketch generator. Plain JS, no React, no dependencies.
// Each trace is a sum of Gaussian bumps, sampled into an SVG path string.
// Coordinates: viewBox W x H (default 280 x 80), baseline y = H/2, positive = up.
// Grid scale used by the renderer: 5 px small square (0.04 s), 25 px large square (0.2 s).
// So beat spacing of 38 px ≈ 0.30 s ≈ 200 bpm.

const g = (x, mu, s, a) => a * Math.exp(-((x - mu) ** 2) / (2 * s * s));

// ---- Beat shapes (x relative to QRS centre, amplitude in px) ----
export const SHAPES = {
  vtWide:    x => g(x, 0, 4.5, 26) + g(x, 12, 5, -10),
  negWide:   x => g(x, 0, 5, -26) + g(x, 12, 5, 9),
  avrPos:    x => g(x, -3, 3, 12) + g(x, 3, 3.5, 22) + g(x, 14, 5, -8),
  lbbbV1:    x => g(x, -6, 1.3, 5) + g(x, 1, 4.5, -27) + g(x, 13, 5, 8),
  rbbbV1:    x => g(x, -7, 1.3, 9) + g(x, -3, 1.3, -5) + g(x, 3, 3, 25) + g(x, 14, 5, -8),
  v6qR:      x => g(x, -6, 1.5, -9) + g(x, 1, 3.5, 26) + g(x, 13, 5, -8),
  v6QS:      x => g(x, 0, 5, -27) + g(x, 13, 5, 8),
  v6tinyR:   x => g(x, -7, 1.2, 5) + g(x, 0, 4.5, -26) + g(x, 13, 5, 8),
  slur:      x => g(x, -4, 5, 14) + g(x, 1, 2.2, 14) + g(x, 13, 5, -8),
  rabbit:    x => g(x, -4, 3, 26) + g(x, 4, 3, 17) + g(x, 15, 5, -7),
  lbbbTypV1: x => g(x, -6, 1.3, 4) + g(x, -1, 2.5, -22) + g(x, 4, 2.5, -20) + g(x, 15, 5, 8),
  lbbbTypV6: x => g(x, -3, 2.5, 22) + g(x, 3, 2.5, 22) + g(x, 15, 5, -8),
  rbbbTypV1: x => g(x, -6, 1.3, 8) + g(x, -2.5, 1.2, -5) + g(x, 3, 2.5, 24) + g(x, 14, 5, -8),
  rbbbTypV6: x => g(x, -7, 1.2, -4) + g(x, -3, 1.6, 24) + g(x, 4, 3.5, -9) + g(x, 16, 5, 7),
  capture:   x => g(x, 0, 1.3, 24) + g(x, 12, 4, -6),
  fusion:    x => g(x, 0, 2.8, 25) + g(x, 12, 5, -8),
  sinus:     x => g(x, -14, 2.5, 4) + g(x, 0, 1.3, 26) + g(x, 2.5, 1.3, -5) + g(x, 16, 4, 7),
  pWave:     x => g(x, 0, 2.2, 6),
};

const afBaseline = x => 1.5 * Math.sin(x * 0.9) + 1.2 * Math.sin(x * 1.37 + 1) + 0.8 * Math.sin(x * 2.1);
const torsades = (x, W) => 26 * Math.sin((Math.PI * x) / (W / 2)) * Math.sin((2 * Math.PI * x) / 20);

function sample(fn, x0, x1, base, scale = 1) {
  let d = "";
  for (let x = x0; x <= x1 + 1e-9; x += 0.5) {
    const y = base - fn(x) * scale;
    d += (d ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1);
  }
  return d;
}

// beats: [{x, shape}], extra: optional fn(x) added (e.g. AF baseline, P waves)
// hl: x-ranges [[x0,x1],...] drawn in bordeaux on top
function strip({ beats = [], extra, raw, width = 280, height = 80, hl = [], scale = 1, label, title }) {
  const fn = raw
    ? x => raw(x, width)
    : x => beats.reduce((s, b) => s + SHAPES[b.shape](x - b.x), 0) + (extra ? extra(x) : 0);
  const base = height / 2;
  return {
    label, title, width, height,
    d: sample(fn, 0, width, base, scale),
    hl: hl.map(([a, b]) => sample(fn, Math.max(0, a), Math.min(width, b), base, scale)),
  };
}

const run = (shape, start, step, n) => Array.from({ length: n }, (_, i) => ({ x: start + i * step, shape }));
const qrsHl = x => [x - 13, x + 9];
const allHl = () => [[0, 1e9]];

// ---- Sketch per node id. Returns { layout, panels[] } or null. ----
// layout: "single" | "row" (side by side) | "grid" (2x2) | "concordance"
export function getSketch(id, ctx = {}) {
  const S = (o) => ({ layout: "single", panels: [strip(o)] });
  switch (id) {
    case "pre":
      return S({ label: "Any lead", beats: run("vtWide", 16, 38, 7) });
    case "pre-b":
      return {
        layout: "row",
        panels: [
          strip({ title: "Symmetric", label: "Any lead", width: 200,
            beats: [14, 44, 66, 104, 128, 166, 188].map(x => ({ x, shape: "rbbbV1" })), extra: afBaseline }),
          strip({ title: "Asymmetric", label: "Any lead", width: 200, raw: torsades, hl: allHl() }),
        ],
      };
    case "pre-c": // v1.1: short runs between sinus beats
      return S({ label: "Any lead", width: 420,
        beats: [{ x: 25, shape: "sinus" }, { x: 95, shape: "sinus" }, ...run("vtWide", 150, 36, 4),
                { x: 330, shape: "sinus" }, { x: 400, shape: "sinus" }],
        hl: [[136, 274]] });
    case "pre-d": // v1.1: AF throughout
      return S({ label: "Any lead",
        beats: [16, 50, 74, 116, 142, 186, 212, 256].map(x => ({ x, shape: "rbbbV1" })), extra: afBaseline });
    case "1.1": {
      const leads = ["V1", "V2", "V3", "V4", "V5", "V6"];
      const mk = (shape, title) => leads.map((l, i) => strip({ label: l, title: i === 0 ? title : undefined,
        width: 140, height: 34, scale: 0.5, beats: run(shape, 12, 30, 5), hl: allHl() }));
      return { layout: "concordance", panels: [...mk("vtWide", "All positive"), ...mk("negWide", "All negative")] };
    }
    case "1.2":
      return { layout: "row", panels: [
        strip({ label: "I", width: 200, beats: run("negWide", 14, 38, 5), hl: [qrsHl(90)] }),
        strip({ label: "aVF", width: 200, beats: run("negWide", 14, 38, 5), hl: [qrsHl(90)] }),
      ] };
    case "1.3": {
      const beats = run("vtWide", 16, 38, 7);
      beats[2].shape = "capture"; beats[4].shape = "fusion";
      return S({ label: "Any lead", beats, hl: [qrsHl(beats[2].x), qrsHl(beats[4].x)] });
    }
    case "1.4":
      return S({ label: "aVR", beats: run("avrPos", 16, 38, 7), hl: [qrsHl(92)] });
    case "1.5a":
      return S({ label: "V1", beats: run("lbbbV1", 16, 38, 7), hl: [qrsHl(92)] });
    case "1.5b":
      return { layout: "row", panels: [
        strip({ title: "qR", label: "V6", width: 160, beats: run("v6qR", 16, 38, 4), hl: [qrsHl(54)] }),
        strip({ title: "QS", label: "V6", width: 160, beats: run("v6QS", 16, 38, 4), hl: [qrsHl(54)] }),
      ] };
    case "1.6a":
      return S({ label: "V1", beats: run("rbbbV1", 16, 38, 7), hl: [qrsHl(92)] });
    case "1.6b":
      return { layout: "row", panels: [
        strip({ title: "tiny r", label: "V6", width: 160, beats: run("v6tinyR", 16, 38, 4), hl: [qrsHl(54)] }),
        strip({ title: "QS", label: "V6", width: 160, beats: run("v6QS", 16, 38, 4), hl: [qrsHl(54)] }),
      ] };
    case "2.1":
      return S({ label: "Any lead", beats: run("slur", 16, 38, 7), hl: run("slur", 16, 38, 7).map(b => [b.x - 14, b.x]) });
    case "2.2":
      return S({ label: "I", beats: run("negWide", 16, 38, 7), hl: [qrsHl(92)] });
    case "2.3":
      return S({ label: "V1", beats: run("rabbit", 18, 44, 6), hl: [[102, 112]] });
    case "2.4":
      return S({ label: ctx.bbb === "RBBB" ? "aVF" : "I", beats: run("negWide", 16, 38, 7), hl: [qrsHl(92)] });
    case "2.5": // v1.1: run matches a PVC
      return S({ label: "Any lead", width: 420,
        beats: [{ x: 25, shape: "sinus" }, { x: 72, shape: "vtWide" }, { x: 145, shape: "sinus" },
                { x: 215, shape: "sinus" }, ...run("vtWide", 268, 36, 3), { x: 400, shape: "sinus" }],
        hl: [qrsHl(72), [255, 349]] });
    case "3.1":
      return { layout: "grid", panels: [
        strip({ title: "LBBB", label: "V1", width: 150, beats: run("lbbbTypV1", 20, 45, 3) }),
        strip({ title: "RBBB", label: "V1", width: 150, beats: run("rbbbTypV1", 20, 45, 3) }),
        strip({ label: "V6", width: 150, beats: run("lbbbTypV6", 20, 45, 3) }),
        strip({ label: "V6", width: 150, beats: run("rbbbTypV6", 20, 45, 3) }),
      ] };
    case "3.2": {
      // VT ~200 bpm (38 px), sinus P waves ~120 bpm (62 px) buried in the trace as notches
      const ps = [30, 92, 154, 216, 278].filter(x => x < 280);
      return S({ label: "Any lead", beats: run("vtWide", 16, 38, 7),
        extra: x => ps.reduce((s, p) => s + SHAPES.pWave(x - p), 0),
        hl: ps.map(p => [p - 5, p + 5]) });
    }
    default:
      return null;
  }
}
