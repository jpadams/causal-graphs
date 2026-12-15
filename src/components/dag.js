// Plain-SVG DAG renderer: hand-placed nodes from the graph snapshot.
import { svg } from "htl";

const W = 560, H = 300, PAD = 46, NW = 136, NH = 42;

/**
 * renderDag(snapshot, options)
 *   cut:        [[from, to], ...] edges removed by surgery, drawn as ghosts
 *   doNodes:    names set by do(), drawn with a hammer outline
 *   observed:   names conditioned on, drawn shaded
 *   highlight:  [{nodes, arrows}] paths to emphasise
 *   coefs:      true to label edges with their coefficients
 */
export function renderDag(model, { cut = [], doNodes = [], observed = [], highlight = [], coefs = false, width = W, height = H, caption } = {}) {
  const sx = (x) => PAD + (x / 100) * (width - 2 * PAD);
  const sy = (y) => PAD / 1.5 + (y / 100) * (height - PAD * 1.4);
  const pos = new Map(model.variables.map((v) => [v.name, [sx(v.x ?? 50), sy(v.y ?? 50)]]));
  const label = new Map(model.variables.map((v) => [v.name, v.label ?? v.name]));
  const hot = new Set(highlight.flatMap((p) => p.arrows.map(([a, b]) => `${a}>${b}`)));
  const id = `m${Math.random().toString(36).slice(2, 8)}`;

  const edgeEl = ({ from, to, coef }, ghost) => {
    const [x1, y1] = pos.get(from), [x2, y2] = pos.get(to);
    const [ax, ay] = clip(x1, y1, x2, y2), [bx, by] = clip(x2, y2, x1, y1);
    const isHot = hot.has(`${from}>${to}`);
    const cls = ghost ? "dag-edge ghost" : isHot ? "dag-edge hot" : "dag-edge";
    const mx = (ax + bx) / 2, my = (ay + by) / 2;
    return svg`<g>
      <line class=${cls} x1=${ax} y1=${ay} x2=${bx} y2=${by} marker-end=${ghost ? null : `url(#${id}${isHot ? "h" : ""})`}></line>
      ${ghost ? svg`<text class="dag-cut" x=${mx} y=${my} dy="0.35em">✂</text>` : null}
      ${coefs && !ghost && coef != null ? svg`<text class="dag-coef" x=${mx} y=${my} dy="-0.5em">${(+coef).toFixed(2)}</text>` : null}
    </g>`;
  };

  return svg`<svg class="dag" viewBox="0 0 ${width} ${height}" width=${width} style="max-width:100%;height:auto">
    <defs>
      <marker id=${id} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" class="dag-head"></path></marker>
      <marker id=${id + "h"} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" class="dag-head hot"></path></marker>
    </defs>
    ${cut.map(([from, to]) => edgeEl({ from, to }, true))}
    ${model.edges.map((e) => edgeEl(e, false))}
    ${model.variables.map((v) => {
      const [x, y] = pos.get(v.name);
      const cls = ["dag-node", doNodes.includes(v.name) && "do", observed.includes(v.name) && "observed", v.latent && "latent"].filter(Boolean).join(" ");
      return svg`<g class=${cls} transform="translate(${x},${y})">
        <rect x=${-NW / 2} y=${-NH / 2} width=${NW} height=${NH} rx="10"></rect>
        <text dy="0.35em">${doNodes.includes(v.name) ? `do(${label.get(v.name)})` : label.get(v.name)}</text>
      </g>`;
    })}
    ${caption ? svg`<text class="dag-caption" x="8" y=${height - 8}>${caption}</text>` : null}
  </svg>`;
}

// Point where the segment from (x1,y1) toward (x2,y2) leaves the node box at (x1,y1).
function clip(x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const t = Math.min(Math.abs((NW / 2 + 4) / dx || Infinity), Math.abs((NH / 2 + 4) / dy || Infinity));
  return [x1 + dx * t, y1 + dy * t];
}
