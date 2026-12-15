---
title: The Book of Why — a graph notebook
toc: false
---

<div class="eyebrow">A companion to Pearl &amp; Mackenzie</div>

# Causal diagrams you can query, cut and argue with.

Every model in this notebook is a property graph held in **Relate**, an embedded graph database that runs Cypher in your browser through WebAssembly. Causes are `(:Variable)-[:CAUSES]->(:Variable)`. Probabilities live on the nodes, and path coefficients on the edges. Pearl's **do(X)** is real graph surgery. It runs in a transaction that is always rolled back, so the stored graph never changes.

```js
import { causalGraph } from "./components/relate.js";
import { renderDag } from "./components/dag.js";
import { cypherCell } from "./components/cells.js";
import { kidneyStones } from "./lib/models.js";
const g = await causalGraph(kidneyStones);
```

```js
display(html`<div class="side-by-side">
  <div class="card"><div class="eyebrow">Observe</div>${renderDag(g.snapshot(), { height: 220 })}</div>
  <div class="card"><div class="eyebrow">Intervene · do(Treatment)</div>${renderDag(g.intervene({ T: "A" }), { doNodes: ["T"], cut: [["S", "T"]], height: 220 })}</div>
</div>`);
```

```js
display(cypherCell(g, `MATCH (a:Variable)-[r:CAUSES]->(b:Variable) RETURN a.label AS cause, b.label AS effect`, null, { title: "The stored graph is unchanged after do() · Relate WASM" }));
```

## Chapters

<div class="side-by-side">
<a class="card" href="./chapters/02-galton-wright"><div class="eyebrow">Chapter 2</div><b>From Galton to Wright</b><br>The two-stage quincunx, Galton's family heights, and Wright's path coefficients worked out as a graph query.</a>
<a class="card" href="./chapters/03-bayes"><div class="eyebrow">Chapter 3</div><b>Bayes meets Holmes</b><br>Bayes' billiard table, base rates, the airport carousel, the three junctions, a clickable Holmes network, and belief propagation step by step.</a>
<a class="card" href="./chapters/06-paradoxes"><div class="eyebrow">Chapter 6</div><b>Paradoxes galore</b><br>Monty Hall and Berkson as colliders, and Simpson's kidney stones as seeing vs. doing.</a>
</div>
<div class="side-by-side" style="margin-top:1rem">
<a class="card" href="./chapters/07-do-calculus"><div class="eyebrow">Chapter 7</div><b>Beyond adjustment</b><br>The front door around an unmeasured gene, and John Snow's water companies as an instrument.</a>
<a class="card" href="./chapters/08-counterfactuals"><div class="eyebrow">Chapter 8</div><b>Counterfactuals</b><br>The firing squad, worked through abduction, action and prediction, and one person's salary under a different past.</a>
<a class="card" href="./chapters/09-mediation"><div class="eyebrow">Chapter 9</div><b>Mediation</b><br>Burks' nature and nurture paths, and direct vs. indirect effects in Berkeley's 1973 admissions.</a>
</div>
