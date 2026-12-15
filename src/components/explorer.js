// Interactive Bayesian-network explorer: posterior bars inside each node.
// Click a node to observe it (cycles through its states, then back to
// unobserved). In "intervene" mode a click applies do(), as graph surgery in
// Relate inside a rolled-back transaction. Usable with view(): its value is
// { evidence, do }.
import { html, svg } from "htl";
import { query } from "../lib/infer.js";

const NW = 158, ROW = 16, HEAD = 24;

export function bnExplorer(g, { width = 640, height = 400, allowDo = true, beliefs, caption, initial = {} } = {}) {
  const base = g.snapshot();
  const state = { evidence: { ...(initial.evidence ?? {}) }, do: { ...(initial.do ?? {}) }, mode: "observe" };
  const root = html`<div class="bn-explorer"></div>`;
  const nodeH = (v) => HEAD + ROW * v.states.length + 6;
  const maxH = Math.max(...base.variables.map(nodeH));
  const sx = (x) => NW / 2 + 6 + (x / 100) * (width - NW - 12);
  const sy = (y) => maxH / 2 + 6 + (y / 100) * (height - maxH - 12);

  function cycle(dict, v) {
    const cur = dict[v.name];
    const i = cur == null ? 0 : v.states.indexOf(cur) + 1;
    if (i >= v.states.length) delete dict[v.name];
    else dict[v.name] = v.states[i];
  }

  function onNode(v, e) {
    const intervene = allowDo && (state.mode === "intervene" || e.shiftKey);
    if (intervene) {
      delete state.evidence[v.name];
      cycle(state.do, v);
    } else {
      delete state.do[v.name];
      cycle(state.evidence, v);
    }
    render();
  }

  function render() {
    const doNames = Object.keys(state.do);
    const model = doNames.length ? g.intervene(state.do) : base;
    const cut = base.edges.filter((e) => doNames.includes(e.to));
    const ev = Object.fromEntries(Object.entries(state.evidence).filter(([k]) => !doNames.includes(k)));
    let post = {}, error = null;
    try {
      post = beliefs ? beliefs(model, ev) : Object.fromEntries(model.variables.map((v) => [v.name, query(model, v.name, ev)]));
    } catch (e) {
      error = e.message;
    }
    const pos = new Map(base.variables.map((v) => [v.name, [sx(v.x ?? 50), sy(v.y ?? 50), nodeH(v)]]));
    const edge = (e, ghost) => {
      const [x1, y1, h1] = pos.get(e.from), [x2, y2, h2] = pos.get(e.to);
      const [ax, ay] = clip(x1, y1, x2, y2, h1), [bx, by] = clip(x2, y2, x1, y1, h2);
      return svg`<line class=${ghost ? "dag-edge ghost" : "dag-edge"} x1=${ax} y1=${ay} x2=${bx} y2=${by} marker-end=${ghost ? null : "url(#bnx-head)"}></line>`;
    };
    const node = (v) => {
      const [x, y, h] = pos.get(v.name);
      const observed = v.name in ev, done = doNames.includes(v.name);
      const p = post[v.name] ?? {};
      const cls = ["dag-node", "bn-node", observed && "observed", done && "do", v.latent && "latent"].filter(Boolean).join(" ");
      const barW = NW - 98;
      return svg`<g class=${cls} transform="translate(${x},${y})" onclick=${(e) => onNode(v, e)} style="cursor:pointer">
        <title>Click to ${state.mode === "intervene" ? "intervene on" : "observe"} ${v.label}</title>
        <rect x=${-NW / 2} y=${-h / 2} width=${NW} height=${h} rx="10"></rect>
        <text class="bn-title" x=${-NW / 2 + 9} y=${-h / 2 + 16}>${done ? `do(${v.label})` : v.label}</text>
        ${v.states.map((s, i) => {
          const yy = -h / 2 + HEAD + i * ROW;
          const val = p[s] ?? 0;
          const fixed = (observed && ev[v.name] === s) || (done && state.do[v.name] === s);
          return svg`<g transform="translate(0,${yy})">
            <text class="bn-state" x=${-NW / 2 + 9} y="11">${s}</text>
            <rect class="bn-track" x=${-NW / 2 + 44} y="2" width=${barW} height="10" rx="2"></rect>
            <rect class=${fixed ? "bn-bar fixed" : "bn-bar"} x=${-NW / 2 + 44} y="2" width=${Math.max(0, barW * val)} height="10" rx="2"></rect>
            <text class="bn-pct" x=${NW / 2 - 8} y="11">${(100 * val).toFixed(val < 0.1 && val > 0 ? 1 : 0)}%</text>
          </g>`;
        })}
      </g>`;
    };
    const modeCtl = allowDo
      ? html`<span class="bn-mode">Click to:
          <label><input type="radio" name="m" checked=${state.mode === "observe"} onchange=${() => ((state.mode = "observe"), render())}> observe</label>
          <label><input type="radio" name="m" checked=${state.mode === "intervene"} onchange=${() => ((state.mode = "intervene"), render())}> intervene (do)</label>
        </span>`
      : "";
    const summary = [
      ...Object.entries(ev).map(([k, s]) => `${base.variables.find((v) => v.name === k).label} = ${s}`),
      ...Object.entries(state.do).map(([k, s]) => `do(${base.variables.find((v) => v.name === k).label} = ${s})`)
    ];
    root.replaceChildren(
      html`<div class="bn-toolbar">
        ${modeCtl}
        <button type="button" onclick=${() => ((state.evidence = {}), (state.do = {}), render())}>Reset</button>
        <span class="bn-summary">${summary.length ? summary.join(" · ") : "nothing observed"}</span>
      </div>`,
      svg`<svg class="dag bn" viewBox="0 0 ${width} ${height}" width=${width} style="max-width:100%;height:auto">
        <defs><marker id="bnx-head" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" class="dag-head"></path></marker></defs>
        ${cut.map((e) => edge(e, true))}
        ${model.edges.map((e) => edge(e, false))}
        ${base.variables.map(node)}
      </svg>`,
      error ? html`<div class="cypher-error">${error}: that combination of observations can't happen.</div>` : "",
      caption ? html`<div class="bn-caption">${caption}</div>` : ""
    );
    root.value = { evidence: { ...ev }, do: { ...state.do } };
    root.dispatchEvent(new CustomEvent("input", { bubbles: true }));
  }

  render();
  return root;
}

function clip(x1, y1, x2, y2, h) {
  const dx = x2 - x1, dy = y2 - y1;
  const t = Math.min(Math.abs((NW / 2 + 4) / dx || Infinity), Math.abs((h / 2 + 4) / dy || Infinity));
  return [x1 + dx * t, y1 + dy * t];
}
