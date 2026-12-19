// Framework-agnostic engine. An algorithm = { version, start, nodes, outputs, evaluate }.
// State = { path: [nodeId, ...], answers: { nodeId: "yes" | "no" | "skip" } }.
// A node's yes/no/skip is a node id, { result: KEY }, or fn(state) returning either.

export const initialState = (algo) => ({ path: [algo.start], answers: {} });

export const currentNode = (algo, state) => state.path[state.path.length - 1];

export function bbbType(answers) {
  if (answers["1.5a"] === "yes") return "LBBB";
  if (answers["1.6a"] === "yes") return "RBBB";
  return null;
}

// Returns { state } for the next node, or { state, result } when finished.
export function answer(algo, state, choice) {
  const id = currentNode(algo, state);
  const node = algo.nodes[id];
  const answers = { ...state.answers, [id]: choice };
  let target = choice === "skip" ? (node.skip ?? node.no) : node[choice];
  if (typeof target === "function") target = target({ answers });
  const next = { path: state.path, answers };
  if (typeof target === "object" && target !== null) {
    return { state: next, result: algo.evaluate(answers, target.result) };
  }
  return { state: { ...next, path: [...state.path, target] } };
}

export function back(state) {
  if (state.path.length <= 1) return state;
  const path = state.path.slice(0, -1);
  const answers = { ...state.answers };
  delete answers[path[path.length - 1]];
  return { path, answers };
}

// Helpers for results
export function summarise(algo, answers) {
  const ids = Object.keys(answers).filter(id => algo.nodes[id].tier >= 1);
  return {
    positive: Object.keys(answers).filter(id => answers[id] === "yes" && !algo.nodes[id].isRouting &&
      ((algo.nodes[id].tier >= 1 && algo.nodes[id].tier <= 2) || id === "3.2" || id === "pre-c")),
    skipped: ids.filter(id => answers[id] === "skip"),
    assessed: ids.filter(id => answers[id] !== "skip").length,
    total: ids.length,
  };
}

export const tier2Score = (algo, answers) =>
  Object.keys(answers).filter(id => algo.nodes[id].tier === 2 && answers[id] === "yes").length;
