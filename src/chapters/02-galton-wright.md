---
title: "Ch. 2 · From Galton to Wright"
---

<div class="eyebrow">Chapter 2 · From buccaneers to guinea pigs</div>

# Regression has no arrow. Wright drew one anyway.

Francis Galton went looking for the causes of heredity and found **regression to the mean**, a relationship that runs equally well in both directions. His protégé Karl Pearson concluded that correlation was all science needed. A generation later, a young geneticist named Sewall Wright drew arrows between variables and turned correlations into causal claims. The rest of the book grows from that diagram.

```js
import { causalGraph } from "../components/relate.js";
import { renderDag } from "../components/dag.js";
import { cypherCell, verdict } from "../components/cells.js";
import { rng, regress, impliedCorrelations, sampleLinear, traceWright } from "../lib/infer.js";
import { wrightGuineaPigs } from "../lib/models.js";
```

## 1 · Galton's board, in two stages

Galton's quincunx drops balls through rows of pins, and each pin knocks a ball left or right. In 1877 he imagined a **two-stage** board: balls collect halfway down, then fall through a second set of pins. Pick balls by where they finish and ask where they were at the halfway point. On average they were closer to the middle, and that pull toward the middle is regression to the mean.

```js
const stage1 = view(Inputs.range([2, 20], { label: "Pins, stage 1", step: 1, value: 10 }));
const stage2 = view(Inputs.range([2, 20], { label: "Pins, stage 2", step: 1, value: 10 }));
```

```js
const balls = (() => {
  const r = rng(7);
  const drop = (k) => Array.from({ length: k }, () => (r() < 0.5 ? -1 : 1)).reduce((a, b) => a + b, 0);
  return Array.from({ length: 5000 }, () => {
    const mid = drop(stage1);
    return { mid, end: mid + drop(stage2) };
  });
})();
const maxEnd = stage1 + stage2;
```

```js
const pickEnd = view(Inputs.range([0, maxEnd], { label: "Select balls that finish at ≥", step: 2, value: Math.round(maxEnd / 3 / 2) * 2 }));
```

```js
const chosen = balls.filter((b) => b.end >= pickEnd);
const meanEnd = d3.mean(chosen, (b) => b.end), meanMid = d3.mean(chosen, (b) => b.mid);
display(html`<div class="side-by-side">
  <div>${Plot.plot({
    height: 260, x: { label: "Position" }, y: { label: "Balls" },
    marks: [
      Plot.rectY(balls, Plot.binX({ y: "count" }, { x: "end", interval: 2, fill: "#d9d4c7" })),
      Plot.rectY(chosen, Plot.binX({ y: "count" }, { x: "end", interval: 2, fill: "#882914" })),
      Plot.rectY(chosen, Plot.binX({ y: "count" }, { x: "mid", interval: 2, fill: "#5592bb", fillOpacity: 0.7 })),
      Plot.ruleY([0])
    ]
  })}</div>
  <div>
    ${verdict("Selected balls, where they finished", meanEnd?.toFixed(1) ?? "–", `${chosen.length} balls`, "bad")}
    ${verdict("The same balls, halfway down", meanMid?.toFixed(1) ?? "–", "nearer the middle: they regressed", "ok")}
  </div>
</div>`);
```

Red shows where the selected balls finished and blue shows where they were halfway down. Both stages add noise of the same kind, so the expected halfway position is the finishing position scaled by *stage 1 ÷ (stage 1 + stage 2)* = ${(stage1 / (stage1 + stage2)).toFixed(2)}. Nothing at the bottom of the board pulled the balls back. The shrinkage is purely statistical.

## 2 · Galton's families

These are Galton's 1886 data: 934 adult children in 205 families. Galton multiplied women's heights by 1.08 to put them on the men's scale, and his *mid-parent* height is the average of the father's height and the mother's transmuted height. We follow him here.

```js
const families = (await FileAttachment("../data/galton-families.csv").csv({ typed: true }))
  .map((d) => ({ ...d, child: d.gender === "female" ? d.childHeight * 1.08 : d.childHeight }));
const fit = regress(families, "midparentHeight", "child");
const back = regress(families, "child", "midparentHeight");
```

```js
display(Plot.plot({
  height: 420, grid: true, aspectRatio: 1,
  x: { label: "Mid-parent height (in)" }, y: { label: "Child height, daughters × 1.08 (in)" },
  marks: [
    Plot.dot(families, { x: "midparentHeight", y: "child", r: 2.2, fill: "#2e6597", fillOpacity: 0.35, tip: true }),
    Plot.line([[62, 62], [76, 76]], { stroke: "#999", strokeDasharray: "4 3" }),
    Plot.linearRegressionY(families, { x: "midparentHeight", y: "child", stroke: "#882914", ci: 0 }),
    Plot.linearRegressionX(families, { x: "midparentHeight", y: "child", stroke: "#d1a738", ci: 0 }),
    Plot.text([[63, 75.5]], { text: ["— child on parents   — parents on child   ··· no regression"], textAnchor: "start", fill: "#555" })
  ]
}));
```

```js
display(html`
  ${verdict("Child on mid-parent: slope", fit.slope.toFixed(2), "tall parents → children closer to average", "bad")}
  ${verdict("Mid-parent on child: slope", back.slope.toFixed(2), "tall children → parents closer to average", "warn")}
  ${verdict("Correlation r", fit.r.toFixed(2), "the same number whichever way round you ask", "ok")}
`);
```

Both slopes are below 1. Tall parents have children closer to the average, and tall children have parents closer to the average. In the second direction the "effect" comes before the "cause", so regression on its own can't be a causal mechanism. Pearson concluded that causation was a special case of correlation. In Pearl's telling, this is where statistics lost sight of causes.

## 3 · Wright's path diagram

In 1920 Sewall Wright, working on the inheritance of coat patterns in guinea pigs, drew a diagram of what he believed **caused** what. He then asked what correlations it implied. Each arrow carries a *path coefficient*. The correlation between any two variables is the sum, over every connecting path that doesn't pass through a collider, of the product of the coefficients along it. Wright called this the method of path coefficients, and it turned a picture of causes into numbers you could test against data.

This is a simplified version of his litter-mate diagram. Each pup's coat pattern depends on its heredity, on environment it shares with its litter mate, and on everything else (irregular development, the unlabelled remainder). The two pups' heredities are linked through their parents. **The coefficients are yours to set.** We haven't checked Wright's published estimates against the 1920 paper, so this page doesn't quote them.

```js
const h = view(Inputs.range([0, 0.95], { label: "h: heredity → pattern", step: 0.01, value: 0.6 }));
const e = view(Inputs.range([0, 0.95], { label: "e: environment → pattern", step: 0.01, value: 0.3 }));
const hh = view(Inputs.range([0, 1], { label: "litter mates' genetic correlation", step: 0.01, value: 0.5 }));
```

```js
const wg = await causalGraph(wrightGuineaPigs({ h, e, hh }));
invalidation.then(() => wg.db.free());
const wm = wg.snapshot();
const valid = h * h + e * e <= 1;
const implied = impliedCorrelations(wm);
const traced = traceWright(wg.undirectedPaths("P1", "P2"), wm.edges);
display(html`<div class="side-by-side">
  <div>${renderDag(wm, { coefs: true, highlight: valid ? traced.filter((p) => !p.collider) : [], height: 320 })}</div>
  <div>${valid
    ? html`${verdict("Litter mates' predicted correlation", implied.corr.P1.P2.toFixed(3), html`= h²·${hh.toFixed(2)} + e² = ${(h * h * hh).toFixed(3)} + ${(e * e).toFixed(3)}`, "ok")}
           ${verdict("Left to development (residual)", implied.residual.P1.toFixed(3), "1 − h² − e²: Wright's irregular factors", "warn")}`
    : verdict("Not a valid standardised model", "h² + e² > 1", html`${(h * h + e * e).toFixed(2)}: the two causes would explain more than all of the variance. Lower h or e.`, "bad")}
  </div>
</div>`);
```

Here is the tracing rule as a graph query. Relate lists every simple path between the two pups' patterns, and we multiply the coefficients along each one:

```js
display(!valid ? html`<span></span>` : cypherCell(wg, `
  MATCH p = (:Variable {name: 'P1'})-[:CAUSES*1..6]-(:Variable {name: 'P2'})
  WITH p, [n IN nodes(p) | n.name] AS ns
  WHERE size(ns) = size(reduce(a = [], n IN ns | CASE WHEN n IN a THEN a ELSE a + n END))
  RETURN [n IN nodes(p) | n.label] AS path,
         reduce(x = 1.0, r IN relationships(p) | x * r.coef) AS product
`));
```

```js
display(!valid ? html`<span></span>` : Inputs.table(traced.map((p) => ({ path: p.nodes.join(" – "), collider: p.collider ?? "none", contributes: p.contribution.toFixed(3) })), { select: false }));
```

Paths through a collider contribute nothing. In this diagram none of the paths between the two pups has a collider. Add up the contributions and you get exactly the predicted correlation${valid ? ` of ${implied.corr.P1.P2.toFixed(3)}` : ""}. Wright's rule and the matrix algebra agree.

Wright's method also works in the other direction. Measure the correlations, assume the diagram, and solve for the coefficients. Below, 2,000 litters are simulated from your diagram, and the sample correlation lands close to the prediction:

```js
if (valid) {
  const litters = sampleLinear(wm, 2000, 11);
  const sampleR = regress(litters, "P1", "P2").r;
  display(Plot.plot({
    height: 300, aspectRatio: 1, grid: true, x: { label: "Pup 1 pattern (std. units)" }, y: { label: "Pup 2 pattern (std. units)" },
    marks: [Plot.dot(litters, { x: "P1", y: "P2", r: 1.6, fill: "#2e6597", fillOpacity: 0.3 }), Plot.linearRegressionY(litters, { x: "P1", y: "P2", stroke: "#882914" })]
  }));
  display(verdict("Simulated correlation", sampleR.toFixed(3), `predicted ${implied.corr.P1.P2.toFixed(3)}`, Math.abs(sampleR - implied.corr.P1.P2) < 0.05 ? "ok" : "warn"));
} else display(html`<p class="note">Simulation paused until the model is valid.</p>`);
```

<div class="note">

**The causal step.** The data can't supply the arrows. Wright had to assume the diagram, and said so. Statisticians attacked him for it at the time. Pearl's view is that the assumptions were the point: written down, they could be checked and argued over, which is how a science of causes gets started.

**Sources.** F. Galton, “Regression towards mediocrity in hereditary stature,” *J. Anthropological Institute* 15 (1886): 246–263. Family data as transcribed by B. Shipley (2001) from Galton's notebook, via J. A. Hanley and the R package *HistData* (`GaltonFamilies`). S. Wright, “The relative importance of heredity and environment in determining the piebald pattern of guinea-pigs,” *PNAS* 6 (1920): 320–332. S. Wright, “Correlation and causation,” *J. Agricultural Research* 20 (1921): 557–585. Pearl & Mackenzie, *The Book of Why*, ch. 2.

</div>
