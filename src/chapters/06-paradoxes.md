---
title: "Ch. 6 · Paradoxes galore"
---

<div class="eyebrow">Chapter 6 · Paradoxes galore</div>

# The data can't tell you. The diagram can.

Pearl's claim in this chapter is that the classic probability paradoxes aren't really about probability. Each one comes from a causal structure our intuition gets wrong: a **collider** we condition on without noticing, or a **confounder** we forget to adjust for. Every model below is a small graph stored in Relate, an embedded graph database running in your browser as WebAssembly, and every number is computed from it live.

```js
import { causalGraph } from "../components/relate.js";
import { renderDag } from "../components/dag.js";
import { cypherCell, verdict, pct } from "../components/cells.js";
import { query, adjust, sample } from "../lib/infer.js";
import { pathBlocked, INTERVENE_CYPHER, pathsCypher } from "../lib/graph.js";
import { montyHall, berkson, kidneyStones, kidneyAsMediator, kidneyCounts } from "../lib/models.js";
```

## 1 · Monty Hall: a collider in a game show

You pick a door. The host, who knows where the car is, opens a different door with a goat behind it. Should you switch?

The host's choice depends on **both** your door and the car's door, so it's a collider: `Your door → Host opens ← Car door`. Your door and the car's location start out independent. Once you see which door the host opens, they become linked, and that link is the whole puzzle.

```js
const monty = await causalGraph(montyHall);
const montyModel = monty.snapshot();
```

```js
const yourDoor = view(Inputs.radio(["1", "2", "3"], { label: "Your door", value: "1" }));
```

```js
const hostOptions = ["1", "2", "3"].filter((d) => d !== yourDoor);
const hostDoor = view(Inputs.radio(hostOptions, { label: "Host opens", value: hostOptions.at(-1) }));
```

```js
const post = query(montyModel, "C", { Y: yourDoor, H: hostDoor });
const other = ["1", "2", "3"].find((d) => d !== yourDoor && d !== hostDoor);
display(html`<div class="side-by-side">
  <div>${renderDag(montyModel, { observed: ["Y", "H"], height: 240 })}</div>
  <div>
    ${verdict(html`Stay with door ${yourDoor}`, pct(post[yourDoor], 0), "the probability you picked right never changed", "warn")}
    ${verdict(html`Switch to door ${other}`, pct(post[other], 0), "the host's choice carried information", "ok")}
  </div>
</div>`);
```

The shaded boxes are the variables you've observed. Before the host acts, *P(car = door 1 | you picked 1)* is ${pct(query(montyModel, "C", { Y: "1" })["1"], 0)}, so your pick says nothing about the car. Condition on the collider and that changes. Relate can find colliders with one pattern match:

```js
display(cypherCell(monty, `
  MATCH (a:Variable)-[:CAUSES]->(c:Variable)<-[:CAUSES]-(b:Variable)
  WHERE a.name < b.name
  RETURN a.label AS cause1, c.label AS collider, b.label AS cause2
`));
```

Check it by simulation: 3,000 games played forward from the same graph.

```js
const games = sample(montyModel, 3000, 42);
const wins = {
  stay: games.filter((g) => g.Y === g.C).length / games.length,
  switch: games.filter((g) => g.Y !== g.C).length / games.length
};
display(Plot.plot({
  height: 120, marginLeft: 60, x: { domain: [0, 100], label: "Win rate (%)" },
  y: { label: null },
  marks: [Plot.barX([{ s: "stay", p: 100 * wins.stay }, { s: "switch", p: 100 * wins.switch }], { y: "s", x: "p", fill: (d) => (d.s === "switch" ? "#5592bb" : "#d1a738") }), Plot.ruleX([0])]
}));
```

## 2 · Berkson's paradox: why hospital patients mislead

In 1946 Joseph Berkson noticed that two diseases can look associated among hospital patients even when they're independent in the population. Either disease can put you in hospital, so *Hospitalised* is a collider. Look only at hospital patients and you've conditioned on it.

The numbers here are illustrative, not from Berkson's paper.

```js
const pA = view(Inputs.range([0.05, 0.6], { label: "P(disease A)", step: 0.01, value: 0.3 }));
const pB = view(Inputs.range([0.05, 0.6], { label: "P(disease B)", step: 0.01, value: 0.3 }));
```

```js
const bg = await causalGraph(berkson(pA, pB));
invalidation.then(() => bg.db.free());
const bm = bg.snapshot();
const everyone = [query(bm, "A", { B: "1" })["1"], query(bm, "A", { B: "0" })["1"]];
const inHospital = [query(bm, "A", { B: "1", H: "1" })["1"], query(bm, "A", { B: "0", H: "1" })["1"]];
display(html`<div class="side-by-side">
  <div>${renderDag(bm, { observed: ["H"], height: 220 })}</div>
  <div>
    ${verdict("Everyone: P(A | B) vs P(A | not B)", `${pct(everyone[0], 0)} · ${pct(everyone[1], 0)}`, "independent: knowing B tells you nothing", "ok")}
    ${verdict("In hospital: P(A | B) vs P(A | not B)", `${pct(inHospital[0], 0)} · ${pct(inHospital[1], 0)}`, "B “explains away” the admission, so A looks less likely", "bad")}
  </div>
</div>`);
```

## 3 · Simpson's paradox: kidney stones

These are real data from Charig et al. (*BMJ*, 1986), comparing open surgery (**A**) with percutaneous nephrolithotomy (**B**). Success means the stones were gone, or under 2 mm, at three months.

```js
display(Inputs.table(
  [
    ...kidneyCounts.map((d) => ({ treatment: d.treatment, stones: d.size, success: d.success, patients: d.n, rate: pct(d.success / d.n) })),
    { treatment: "A", stones: "all", success: 273, patients: 350, rate: pct(273 / 350) },
    { treatment: "B", stones: "all", success: 289, patients: 350, rate: pct(289 / 350) }
  ],
  { select: false, sort: "treatment" }
));
```

A wins for small stones **and** for large stones, but B wins overall. The reason is that doctors gave the harder cases, large stones, to open surgery. Stone size causes both the choice of treatment and the outcome, so it's a confounder.

### Seeing vs. doing, as graph surgery

*Seeing* means filtering the data: *P(success | T = A)*. *Doing* means Pearl's **do(T = A)**: assign treatment A to everyone, whatever their stone size. On the graph, that's surgery. Cut every arrow into *Treatment* and fix its value.

In Relate, the surgery runs inside a transaction that is always rolled back:

```js
const ks = await causalGraph(kidneyStones);
const ksModel = ks.snapshot();
```

```js
display(html`<pre class="card" style="max-width:760px"><code>// CausalGraph.intervene({ T: "A" }), from src/lib/graph.js
db.begin();
try {
  for each assignment: g.run(INTERVENE_CYPHER, { name: "T", value: "A" })
  return g.snapshot();       // read the mutilated graph
} finally {
  db.rollback();             // the stored graph never changes
}

// INTERVENE_CYPHER
${INTERVENE_CYPHER}</code></pre>`);
```

```js
const mode = view(Inputs.radio(["See: P(R | T)", "Do: P(R | do(T))"], { value: "Do: P(R | do(T))", label: "Question" }));
```

```js
const doing = mode.startsWith("Do");
const seeA = query(ksModel, "R", { T: "A" }).yes, seeB = query(ksModel, "R", { T: "B" }).yes;
const cutA = ks.intervene({ T: "A" });
const doA = query(cutA, "R").yes, doB = query(ks.intervene({ T: "B" }), "R").yes;
const [a, b] = doing ? [doA, doB] : [seeA, seeB];
display(html`<div class="side-by-side">
  <div>${doing
    ? renderDag(cutA, { doNodes: ["T"], cut: [["S", "T"]], height: 240, caption: "after do(Treatment): the arrow from stone size is cut" })
    : renderDag(ksModel, { observed: ["T"], height: 240, caption: "observational graph: stone size drives both" })}</div>
  <div>
    ${verdict(doing ? "do(open surgery for everyone)" : "Patients who had open surgery", pct(a), "", a > b ? "ok" : "warn")}
    ${verdict(doing ? "do(PCNL for everyone)" : "Patients who had PCNL", pct(b), "", b > a ? "ok" : "warn")}
    ${verdict("Verdict", a > b ? "A is better" : "B is better", doing ? "the causal effect, stone size held fixed" : "a comparison confounded by who got which", a > b ? "ok" : "bad")}
  </div>
</div>`);
```

The *do* numbers come from inference on the mutilated graph. They match the **back-door adjustment** formula, *Σₛ P(R | T, s) P(s)*, computed from the observational graph: ${pct(adjust(ksModel, "R", { T: "A" }, ["S"]).yes, 2)} for A and ${pct(adjust(ksModel, "R", { T: "B" }, ["S"]).yes, 2)} for B. They match because *{Stone size}* blocks the only back-door path:

```js
display(cypherCell(ks, pathsCypher(6), { a: "T", b: "R" }, { title: "Simple paths, Treatment to Success · Relate WASM" }));
display(html`<p>A path is a <b>back-door path</b> when its first arrow points <i>into</i> Treatment: ${ks.backdoorPaths("T", "R").map((p) => p.nodes.map((n, i) => i === 0 ? n : `${p.arrows[i - 1][1] === n ? "→" : "←"} ${n}`).join(" ")).join(", ")}.</p>`);
```

```js
const adjustFor = view(Inputs.checkbox(["S"], { label: "Adjust for", format: () => "Stone size" }));
```

```js
const bd = ks.backdoorPaths("T", "R");
const blocked = bd.every((p) => pathBlocked(p, adjustFor, (n) => ks.descendants(n)));
display(html`<div class="side-by-side">
  <div>${renderDag(ksModel, { highlight: blocked ? [] : bd, observed: adjustFor, height: 220 })}</div>
  <div>${verdict("Back-door path T ← S → R", blocked ? "blocked" : "open", blocked ? "adjusting gives the causal effect" : "the raw comparison is confounded", blocked ? "ok" : "bad")}</div>
</div>`);
```

### Same table, different story

Pearl's sharpest point is that the data can't tell you whether to adjust. Keep every number above, but suppose the third variable came **after** treatment, as blood pressure does after a drug. It's now a mediator, part of how the treatment works, and adjusting for it would hide the effect you're trying to measure.

```js
const med = await causalGraph(kidneyAsMediator);
const medModel = med.snapshot();
const mA = query(med.intervene({ T: "A" }), "R").yes, mB = query(med.intervene({ T: "B" }), "R").yes;
display(html`<div class="side-by-side">
  <div>${renderDag(medModel, { height: 220, caption: "T → S → R: no back-door path at all" })}</div>
  <div>
    ${verdict("do(A) vs do(B), mediator story", `${pct(mA)} · ${pct(mB)}`, "now the aggregate rows are the causal answer", mB > mA ? "warn" : "ok")}
    ${verdict("Back-door paths T → R", String(med.backdoorPaths("T", "R").length), "nothing to adjust for", "ok")}
  </div>
</div>`);
```

Same 700 patients, two diagrams, opposite answers. The causal assumptions live in the graph, so the graph is what you have to defend.

<div class="note">

**Sources.** C. R. Charig, D. R. Webb, S. R. Payne, J. E. A. Wickham, “Comparison of treatment of renal calculi by open surgery, percutaneous nephrolithotomy, and extracorporeal shockwave lithotripsy,” *BMJ* 292 (1986): 879–882. J. Berkson, “Limitations of the application of fourfold table analysis to hospital data,” *Biometrics Bulletin* 2 (1946): 47–53. Pearl & Mackenzie, *The Book of Why*, ch. 6.

</div>
