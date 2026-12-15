// Notebook-style helpers: show the Cypher, then what Relate returned.
import { html } from "htl";
import * as Inputs from "npm:@observablehq/inputs";

/** Render a Cypher statement and its result rows, run against graph g. */
export function cypherCell(g, cypher, params, { title = "Cypher · Relate WASM" } = {}) {
  let rows, error;
  try {
    rows = g.run(cypher, params);
  } catch (e) {
    error = e.message;
  }
  const code = cypher.replace(/^\n+|\s+$/g, "").replace(/^ {0,8}/gm, "");
  return html`<figure class="cypher-cell">
    <div class="eyebrow">${title}</div>
    <pre><code>${code}</code></pre>
    ${error ? html`<div class="cypher-error">${error}</div>` : Inputs.table(rows.map(flatten), { rows: 8.5, select: false })}
  </figure>`;
}

function flatten(row) {
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [k, Array.isArray(v) ? v.map((x) => (Array.isArray(x) ? x.join("→") : x)).join(" · ") : v]));
}

/** Verdict row, like a result card: a question, a coloured pill, a note. */
export function verdict(question, pill, note, tone = "neutral") {
  return html`<div class="verdict ${tone}">
    <div class="verdict-q">${question}</div>
    <div class="pill">${pill}</div>
    <div class="verdict-note">${note}</div>
  </div>`;
}

export const pct = (p, d = 1) => `${(100 * p).toFixed(d)}%`;
