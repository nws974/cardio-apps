import A from "./algorithm-v1.1.js";
import { initialState, currentNode, answer, back, summarise, tier2Score, bbbType } from "./engine.js";
import { getSketch } from "./ecgSketches.js";

const screen = document.querySelector("#vt");
let state = initialState(A);
let result;
let showBackground = false;

function el(tag, text, cls) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (cls) item.className = cls;
  return item;
}

function control(label, action, cls) {
  const button = el("button", label, cls);
  button.onclick = action;
  return button;
}

function strip(panel) {
  const wrap = el("div", "", "strip");
  if (panel.title) wrap.append(el("strong", panel.title));
  const paper = el("div", "", "paper");
  paper.append(el("strong", panel.label));
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", [0, 0, panel.width, panel.height].join(" "));
  function shape(tag, attrs) {
    const child = document.createElementNS(svg.namespaceURI, tag);
    for (const [key, val] of Object.entries(attrs)) child.setAttribute(key, val);
    svg.append(child);
  }
  for (let x = 0; x <= panel.width; x += 5)
    shape("line", {x1:x, x2:x, y1:0, y2:panel.height, stroke:x % 25 ? "#f3e3e6" : "#e6c3ca", "stroke-width":0.5});
  for (let y = 0; y <= panel.height; y += 5)
    shape("line", {y1:y, y2:y, x1:0, x2:panel.width, stroke:y % 25 ? "#f3e3e6" : "#e6c3ca", "stroke-width":0.5});
  const trace = (d, stroke, width) => shape("path", {d, stroke, fill:"none", "stroke-width":width, "stroke-linejoin":"round"});
  trace(panel.d, "#111", 1.6);
  panel.hl.forEach(d => trace(d, "#8b2242", 2.4));
  paper.append(svg);
  wrap.append(paper);
  return wrap;
}

function render(focus = false) {
  const ctx = {answers:state.answers, bbb:bbbType(state.answers)};
  const id = currentNode(A, state);
  const node = A.nodes[id];
  const label = key => typeof A.nodes[key].q === "function" ? A.nodes[key].q(ctx) : A.nodes[key].q;
  const page = el("div", "", "vt-inner");
  const actions = el("div", "", "actions");
  function goBack() {
    if (result) {
      // The terminal answer stays on the current node. Restore its unanswered state.
      const answers = {...state.answers};
      delete answers[id];
      state = {...state, answers};
      result = null;
    } else state = back(state);
    render(true);
  }
  if (result) {
    const out = A.outputs[result];
    const summary = summarise(A, state.answers);
    const banner = el("div", "", "outcome " + out.tone);
    banner.append(el("h2", out.title));
    if (out.subtitle) banner.append(el("p", out.subtitle));
    page.append(banner);
    if (summary.positive.length) page.append(el("h3", "Positive"), ...summary.positive.map(key => el("p", label(key))));
    if (out.note) page.append(el("p", out.note));
    if (summary.skipped.length) page.append(el("p", `You assessed ${summary.assessed} of ${summary.total} criteria. Skipped:`),
      ...summary.skipped.map(key => el("p", label(key))));
    actions.append(control("Back", goBack, "light"), control("Start over", () => {
      state = initialState(A);
      result = null;
      showBackground = false;
      render(true);
    }));
    page.append(actions);
  } else {
    if (node.tier >= 2) {
      const score = tier2Score(A, state.answers);
      const dots = el("div", "", "dots");
      dots.setAttribute("aria-label", `${score} supporting signs`);
      for (let i = 0; i < 2; i++) dots.append(el("span", "", i < score ? "filled" : ""));
      page.append(dots);
    }
    page.append(el("h2", label(id)));
    if (node.d) page.append(el("p", node.d));
    const sketch = getSketch(id, ctx);
    if (sketch) {
      const chart = el("div", "", "chart " + sketch.layout);
      if (sketch.layout === "concordance") {
        const half = sketch.panels.length / 2;
        for (const group of [sketch.panels.slice(0, half), sketch.panels.slice(half)]) {
          const column = el("div");
          column.append(...group.map(strip));
          chart.append(column);
        }
      } else chart.append(...sketch.panels.map(strip));
      page.append(chart);
    }
    for (const choice of ["yes", "no", "skip"]) {
      if (choice === "skip" && !node.skip && (node.noSkip || node.tier === 0)) continue;
      actions.append(control(choice[0].toUpperCase() + choice.slice(1), () => {
        const next = answer(A, state, choice);
        state = next.state;
        result = next.result;
        render(true);
      }, choice === "skip" ? "light" : ""));
    }
    page.append(actions);
    if (state.path.length > 1) page.append(control("← Back", goBack, "quiet"));
    const bg = el("details");
    bg.open = showBackground;
    bg.ontoggle = () => { if (bg.isConnected) showBackground = bg.open; };
    bg.append(el("summary", "Background"));
    if (node.why) bg.append(el("p", node.why));
    for (const entry of A.background) {
      const p = el("p");
      p.append(el("strong", entry.title + ". "), entry.text);
      bg.append(p);
    }
    page.append(bg);
  }
  const footer = el("footer", `Synthesised from Brugada, Vereckei, Wellens & Kindwall/Josephson · v${A.version}`);
  footer.append(el("br"), "For educational use. Not a substitute for clinical judgment.");
  page.append(footer);
  screen.replaceChildren(page);
  if (focus) {
    const heading = page.querySelector("h2");
    heading.tabIndex = -1;
    heading.focus({preventScroll:true});
    window.scrollTo(0, 0);
  }
}
render();
