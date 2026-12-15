---
title: "Ch. 3 · Bayes meets Holmes"
---

<div class="eyebrow">Chapter 3 · From evidence to causes: Reverend Bayes meets Mr. Holmes</div>

# Reason backwards from effects to causes.

Causes produce effects, but we usually see the effects first. Thomas Bayes worked out how to run the reasoning in reverse: how much should an observation shift your belief in each of its possible causes? Two centuries later, Judea Pearl scaled Bayes' rule up to networks of many variables, where evidence flows along arrows in both directions. He called them **Bayesian networks**. Every widget on this page is live, so click things.

```js
import { causalGraph } from "../components/relate.js";
import { renderDag } from "../components/dag.js";
import { bnExplorer } from "../components/explorer.js";
import { scrubber } from "../components/scrubber.js";
import { cypherCell, verdict, pct } from "../components/cells.js";
import { query, rng, beliefPropagation, betaDensity } from "../lib/infer.js";
import { holmes, sprinkler, luggage, junction } from "../lib/models.js";
```

## 1 · Bayes' billiard table

Bayes' essay, published after his death in 1763, starts with a thought experiment. A ball is rolled onto a table and stops at a position you can't see. More balls are rolled, and for each one you're told only whether it stopped **left or right** of the first. From that tally, where is the hidden ball?

```js
const tableSeed = view(Inputs.button("New table", { value: 1, reduce: (v) => v + 1 }));
```

```js
const throws = view(Inputs.button([["Roll 1", (n) => n + 1], ["Roll 10", (n) => n + 10], ["Roll 100", (n) => n + 100], ["Clear", () => 0]], { value: 0, label: "Balls" }));
const reveal = view(Inputs.toggle({ label: "Reveal the hidden ball" }));
```

```js
const table = (() => {
  const r = rng(1763 + 97 * tableSeed);
  const hidden = 0.08 + 0.84 * r();
  const balls = Array.from({ length: Math.min(throws, 2000) }, () => ({ x: r(), y: 0.08 + 0.84 * r() }));
  return { hidden, balls, left: balls.filter((b) => b.x < hidden).length };
})();
```

```js
const n = table.balls.length, k = table.left;
const post = d3.range(0.0025, 1, 0.0025).map((x) => ({ x, density: betaDensity(k + 1, n - k + 1, x) }));
const mean = (k + 1) / (n + 2);
const felt = svg`<svg viewBox="0 0 600 220" width="600" style="max-width:100%;height:auto" class="billiard">
  <rect x="0" y="0" width="600" height="220" rx="16" fill="#2f6b4f"></rect>
  <rect x="10" y="10" width="580" height="200" rx="10" fill="#3c8460"></rect>
  ${table.balls.slice(-400).map((b) => svg`<circle cx=${10 + 580 * b.x} cy=${10 + 200 * b.y} r="4.5" fill=${b.x < table.hidden ? "#f4e7c5" : "#e0a35e"} stroke="#0003"></circle>`)}
  ${reveal ? svg`<line x1=${10 + 580 * table.hidden} x2=${10 + 580 * table.hidden} y1="10" y2="210" stroke="#fff" stroke-dasharray="4 4"></line>
    <circle cx=${10 + 580 * table.hidden} cy="110" r="9" fill="#fff" stroke="#882914" stroke-width="3"></circle>` : null}
  <line x1=${10 + 580 * mean} x2=${10 + 580 * mean} y1="10" y2="210" stroke="#882914" stroke-width="2" opacity=${n ? 0.9 : 0}></line>
</svg>`;
display(html`<div class="side-by-side">
  <div>${felt}</div>
  <div>
    ${verdict("Balls left / right of the hidden one", `${k} / ${n - k}`, n ? "light = left, orange = right" : "roll some balls", "sage")}
    ${verdict("Best guess (posterior mean)", n ? pct(mean, 0) : "50%", "of the way across: (left + 1) ÷ (all + 2)", "ok")}
    ${reveal ? verdict("Truth", pct(table.hidden, 0), "the dashed line", "warn") : ""}
  </div>
</div>`);
display(Plot.plot({
  height: 180, x: { label: "Position across the table", domain: [0, 100], percent: true }, y: { label: "Belief", axis: null },
  marks: [
    Plot.areaY(post, { x: "x", y: "density", fill: "#5592bb", fillOpacity: 0.3 }),
    Plot.lineY(post, { x: "x", y: "density", stroke: "#2e6597" }),
    reveal ? Plot.ruleX([table.hidden], { stroke: "#882914", strokeDasharray: "4 3" }) : null,
    Plot.ruleY([0])
  ]
}));
```

With no data the belief curve is flat. Every roll reshapes it, and it narrows around the truth. This is **inverse probability**. Rolling balls given the hidden position is easy to describe. Bayes showed how to turn that around and infer the hidden position from the rolls. The curve is the Beta(left + 1, right + 1) distribution, which is what Bayes' calculation amounts to.

## 2 · The test result

Here is the most famous trap in probabilistic reasoning. A disease affects a small fraction of people. A test catches most cases but sometimes flags healthy people. You test positive. How worried should you be? The numbers are **illustrative**, so drag them.

```js
const prevalence = view(Inputs.range([0.001, 0.2], { label: "Prevalence", step: 0.001, value: 0.01 }));
const sensitivity = view(Inputs.range([0.5, 1], { label: "Sensitivity: P(+ | disease)", step: 0.01, value: 0.9 }));
const falsePos = view(Inputs.range([0, 0.3], { label: "False positives: P(+ | healthy)", step: 0.005, value: 0.09 }));
const retest = view(Inputs.toggle({ label: "…and a second, independent test is also positive" }));
```

```js
const N = 1000;
const sick = Math.round(N * prevalence), tp = Math.round(sick * sensitivity), fp = Math.round((N - sick) * falsePos);
const kinds = [
  ...Array(tp).fill("sick, tests +"), ...Array(sick - tp).fill("sick, tests −"),
  ...Array(fp).fill("healthy, tests +"), ...Array(N - sick - fp).fill("healthy, tests −")
].map((kind, i) => ({ kind, x: i % 50, y: Math.floor(i / 50) }));
const bayes = (prior) => (prior * sensitivity) / (prior * sensitivity + (1 - prior) * falsePos);
const after1 = bayes(prevalence), after2 = bayes(after1);
display(Plot.plot({
  width: 640, height: 290, margin: 8, x: { axis: null, domain: [0, 49] }, y: { axis: null, reverse: true, domain: [0, 19] },
  color: { domain: ["sick, tests +", "sick, tests −", "healthy, tests +", "healthy, tests −"], range: ["#882914", "#e8b4a4", "#d1a738", "#dcd8cd"], legend: true },
  marks: [Plot.dot(kinds, { x: "x", y: "y", fill: "kind", r: 4.2, tip: true, title: "kind" })]
}));
display(html`
  ${verdict("Of everyone who tests positive, how many are sick?", `${tp} of ${tp + fp}`, `P(disease | +) = ${pct(after1, 1)}`, after1 < 0.5 ? "warn" : "bad")}
  ${retest ? verdict("After a second positive", pct(after2, 1), "yesterday's posterior is today's prior", after2 < 0.5 ? "warn" : "bad") : ""}
`);
```

Out of 1,000 people, the false positives from the large healthy group often outnumber the true positives from the small sick group. Bayes' rule is exactly that count: *P(disease | +) = P(+ | disease) P(disease) ÷ P(+)*. Turn on the second test to see why repeating a test is so informative. The first result becomes the new prior.

## 3 · Did my bag make the plane?

Pearl tells a story about waiting at the airport carousel. Your bag either made the connection or it didn't. Each minute it fails to appear is a little more evidence that it didn't. Here a bag that made the plane arrives at a random minute within the first ten. These are **illustrative** numbers in the spirit of Pearl's example.

```js
const bagPrior = view(Inputs.range([0.05, 0.95], { label: "Prior: P(bag made the plane)", step: 0.05, value: 0.5 }));
```

```js
const minute = view(scrubber(d3.range(0, 11), { label: "Minutes at the carousel, no bag yet", format: (t) => `${t} min`, delay: 700 }));
```

```js
const lug = await causalGraph(luggage({ prior: bagPrior }));
invalidation.then(() => lug.db.free());
const lugModel = lug.snapshot();
const curve = d3.range(0, 11).map((t) => ({ t, p: query(lugModel, "B", { T: String(t), C: "no" }).yes }));
const now = curve[minute];
display(html`<div class="side-by-side">
  <div>
    ${renderDag(lugModel, { observed: ["T", "C"], height: 200, caption: `observed: ${minute} minutes, no bag` })}
    ${verdict("P(bag made the plane | still not here)", pct(now.p, 0), minute === 10 ? "ten minutes: it's not coming" : "keeps falling as you wait", now.p > 0.3 ? "warn" : "bad")}
  </div>
  <div>${Plot.plot({
    height: 260, x: { label: "Minutes waited", domain: [0, 10] }, y: { label: "P(bag on plane)", domain: [0, 100], percent: true, grid: true },
    marks: [
      Plot.lineY(curve, { x: "t", y: "p", stroke: "#2e6597", strokeWidth: 2, curve: "monotone-x" }),
      Plot.dot([now], { x: "t", y: "p", r: 7, fill: "#882914" }),
      Plot.ruleY([0])
    ]
  })}</div>
</div>`);
```

The bag's whereabouts **cause** what you see on the carousel. You run that arrow backwards to get a belief about the cause. The belief doesn't fall linearly. It drops slowly at first, then faster as the window closes.

## 4 · The three junctions

Every Bayesian network is built from three kinds of junction. How information flows through each one, and whether observing the middle node blocks it, is the whole grammar of the subject. The rest of the book depends on it.

```js
const kind = view(Inputs.radio(["chain", "fork", "collider"], { label: "Junction", value: "chain" }));
const conditionB = view(Inputs.toggle({ label: "Observe the middle node B = 1" }));
```

```js
const jx = await causalGraph(junction(kind));
invalidation.then(() => jx.db.free());
const jm = jx.snapshot();
const ev = conditionB ? { B: "1" } : {};
const pc1 = query(jm, "C", { ...ev, A: "1" })["1"], pc0 = query(jm, "C", { ...ev, A: "0" })["1"];
const linked = Math.abs(pc1 - pc0) > 1e-9;
const explain = {
  chain: ["A → B → C: information about A flows through B to C.", "Once you know B, A tells you nothing more about C. The chain is blocked."],
  fork: ["A ← B → C: a common cause makes A and C move together.", "Once you know the common cause, A and C are independent. The fork is blocked."],
  collider: ["A → B ← C: two independent causes of one effect. A says nothing about C.", "Observing the common effect links its causes. One explains the other away."]
};
display(html`<div class="side-by-side">
  <div>${renderDag(jm, { observed: conditionB ? ["B"] : [], height: 150 })}<p class="note">${explain[kind][conditionB ? 1 : 0]}</p></div>
  <div>
    ${verdict("P(C = 1 | A = 1)", pct(pc1), "", "sage")}
    ${verdict("P(C = 1 | A = 0)", pct(pc0), "", "sage")}
    ${verdict("Do A and C carry information about each other?", linked ? "yes" : "no", linked ? "the path is open" : "the path is blocked", linked ? "warn" : "ok")}
  </div>
</div>`);
```

The graph database can find every junction in a network by pattern matching. Here are all of them in Pearl's Holmes network, which comes next:

```js
const hg = await causalGraph(holmes);
display(cypherCell(hg, `
  MATCH (a:Variable)-[:CAUSES]->(b:Variable)-[:CAUSES]->(c:Variable)
  RETURN 'chain' AS kind, a.label + ' → ' + b.label + ' → ' + c.label AS junction
  UNION ALL
  MATCH (a:Variable)<-[:CAUSES]-(b:Variable)-[:CAUSES]->(c:Variable) WHERE a.name < c.name
  RETURN 'fork' AS kind, a.label + ' ← ' + b.label + ' → ' + c.label AS junction
  UNION ALL
  MATCH (a:Variable)-[:CAUSES]->(b:Variable)<-[:CAUSES]-(c:Variable) WHERE a.name < c.name
  RETURN 'collider' AS kind, a.label + ' → ' + b.label + ' ← ' + c.label AS junction
`));
```

## 5 · Mr. Holmes's alarm: explore the network

Pearl's own running example: Mr. Holmes is at work when his neighbour Dr. Watson calls to say Holmes's burglar alarm is ringing. Was it a burglar, or an earthquake? His other neighbour, Mrs. Gibbon, sometimes calls too. The radio might report a quake. The numbers are **illustrative**.

**Click any node** to observe it. Clicks cycle through its states and then back to unobserved. The bars show the updated belief in every other node. Switch to **intervene** to apply *do()* instead. That runs as surgery in Relate, inside a rolled-back transaction. The cut arrows show as dashed lines.

```js
const holmesState = view(bnExplorer(hg, { height: 430, caption: "Try: Watson calls = yes, then Radio report = yes. Watch Burglary rise, then fall." }));
```

```js
const bNow = query(holmesState.do && Object.keys(holmesState.do).length ? hg.intervene(holmesState.do) : hg.snapshot(), "B", holmesState.evidence).yes;
const watsonOnly = query(hg.snapshot(), "B", { W: "yes" }).yes, watsonRadio = query(hg.snapshot(), "B", { W: "yes", R: "yes" }).yes;
display(html`
  ${verdict("Your current P(Burglary)", pct(bNow, 1), Object.keys(holmesState.evidence).length || Object.keys(holmesState.do).length ? "given what you clicked" : "the prior", "sage")}
  ${verdict("Explaining away", `${pct(watsonOnly, 1)} → ${pct(watsonRadio, 1)}`, "Watson calls; then the radio reports a quake", "warn")}
`);
```

Evidence travels **against** the arrows (from Watson's call back to the alarm and on to its causes) as easily as along them. Interventions work differently. *do(Alarm = yes)*, say from Holmes setting it off himself, tells you nothing about burglars, because the arrows into Alarm have been cut. Try it in intervene mode and Burglary stays at its prior.

### The Markov blanket

Which variables shield a node from the rest of the network? Its parents, its children, and its children's other parents. Together they're called its **Markov blanket**. Once you know them, nothing else in the network changes your belief about the node. Pick a node:

```js
const mbNode = view(Inputs.select(holmes.variables, { label: "Node", format: (v) => v.label, value: holmes.variables.find((v) => v.name === "A") }));
```

```js
const blanketRows = hg.run(`
  MATCH (x:Variable {name: $n})
  OPTIONAL MATCH (p:Variable)-[:CAUSES]->(x)
  OPTIONAL MATCH (x)-[:CAUSES]->(c:Variable)
  OPTIONAL MATCH (x)-[:CAUSES]->(:Variable)<-[:CAUSES]-(sp:Variable) WHERE sp <> x
  RETURN collect(DISTINCT p.name) AS parents, collect(DISTINCT c.name) AS children, collect(DISTINCT sp.name) AS spouses`, { n: mbNode.name })[0];
const blanket = [...new Set([...blanketRows.parents, ...blanketRows.children, ...blanketRows.spouses])];
const hm = hg.snapshot();
const blanketEv = Object.fromEntries(blanket.map((n) => [n, "yes"]));
const others = hm.variables.map((v) => v.name).filter((n) => n !== mbNode.name && !blanket.includes(n));
const base = query(hm, mbNode.name, blanketEv).yes;
display(html`<div class="side-by-side">
  <div>${renderDag(hm, { observed: blanket, doNodes: [], height: 260, caption: `blanket of ${mbNode.label}: shaded` })}</div>
  <div>
    ${verdict(html`P(${mbNode.label} | blanket all “yes”)`, pct(base, 2), blanket.map((n) => hm.variables.find((v) => v.name === n).label).join(", ") || "no blanket", "sage")}
    ${others.map((o) => verdict(html`…and also ${hm.variables.find((v) => v.name === o).label} = no`, pct(query(hm, mbNode.name, { ...blanketEv, [o]: "no" }).yes, 2), "unchanged: shielded by the blanket", "ok"))}
  </div>
</div>`);
```

```js
display(cypherCell(hg, `
  MATCH (x:Variable {name: $n})
  OPTIONAL MATCH (p:Variable)-[:CAUSES]->(x)
  OPTIONAL MATCH (x)-[:CAUSES]->(c:Variable)
  OPTIONAL MATCH (x)-[:CAUSES]->(:Variable)<-[:CAUSES]-(sp:Variable) WHERE sp <> x
  RETURN collect(DISTINCT p.label) AS parents, collect(DISTINCT c.label) AS children,
         collect(DISTINCT sp.label) AS childrensOtherParents
`, { n: mbNode.name }, { title: "Markov blanket · Relate WASM" }));
```

## 6 · Belief propagation: how the network does it

Summing over every combination of values, as the explorer above does, takes time exponential in the number of variables. In the early 1980s Pearl found a local alternative. Each node passes **messages** to its neighbours, summarising what it has heard from everyone else. On a network with no undirected loops (a *polytree*), the messages settle on the exact answer after a few rounds. With loops there's no such guarantee, but the method often works well anyway. Decades later, the turbo codes used in mobile phones turned out to be running this "loopy" belief propagation.

Set some evidence, then **step** through the rounds of message passing. Compare the network with no loops against the one with a loop.

```js
const network = view(Inputs.radio(["Holmes (polytree)", "Sprinkler (has a loop)"], { label: "Network", value: "Holmes (polytree)" }));
```

```js
const bpModelSeed = network.startsWith("Holmes") ? holmes : sprinkler;
const bpg = await causalGraph(bpModelSeed);
invalidation.then(() => bpg.db.free());
const bpEvidence = view(bnExplorer(bpg, { height: network.startsWith("Holmes") ? 430 : 380, allowDo: false, initial: { evidence: network.startsWith("Holmes") ? { W: "yes", R: "yes" } : { W: "yes" } }, caption: "Exact posteriors. Click to change the evidence." }));
```

```js
// rebuilt (back to round 0) whenever the network or the evidence changes
const round = view(scrubber(d3.range(0, 16), { label: "Round of message passing", format: (i) => `round ${i}`, delay: 500, key: [network, JSON.stringify(bpEvidence.evidence)] }));
```

```js
const bpm = bpg.snapshot();
const bpHistory = beliefPropagation(bpm, bpEvidence.evidence, 15);
let exact = null;
try {
  exact = Object.fromEntries(bpm.variables.map((v) => [v.name, query(bpm, v.name, bpEvidence.evidence).yes]));
} catch {}
if (!exact) {
  display(verdict("This evidence can't happen", "P = 0", "e.g. wet grass with neither sprinkler nor rain: change a click above", "bad"));
} else {
const bars = bpm.variables.flatMap((v) => [
  { node: v.label, method: "belief propagation", p: bpHistory[round][v.name].yes },
  { node: v.label, method: "exact", p: exact[v.name] }
]);
const errors = bpHistory.map((h, i) => ({ round: i, error: d3.max(bpm.variables, (v) => Math.abs(h[v.name].yes - exact[v.name])) }));
display(html`<div class="side-by-side">
  <div>${Plot.plot({
    height: 260, marginLeft: 100, x: { label: "P(yes)", domain: [0, 100], percent: true, grid: true }, y: { label: null, axis: null },
    color: { domain: ["belief propagation", "exact"], range: ["#5592bb", "#d9d4c7"], legend: true }, fy: { label: null },
    marks: [Plot.barX(bars, { y: "method", fy: "node", x: "p", fill: "method" }), Plot.ruleX([0])]
  })}</div>
  <div>${Plot.plot({
    height: 260, x: { label: "Round", domain: [0, 15] }, y: { label: "Largest error", grid: true, domain: [0, Math.max(0.05, d3.max(errors, (d) => d.error))] },
    marks: [Plot.lineY(errors, { x: "round", y: "error", stroke: "#2e6597" }), Plot.dot([errors[round]], { x: "round", y: "error", r: 6, fill: "#882914" }), Plot.ruleY([0])]
  })}
  ${verdict(`Largest error after round ${round}`, errors[round].error < 1e-9 ? "exact" : errors[round].error.toFixed(4), network.startsWith("Holmes") ? "a polytree: the messages settle on the exact answer" : errors.at(-1).error < 1e-9 ? "an observation on the loop has cut it: exact" : "a loop: messages circle round and settle near, not on, the answer", errors[round].error < 1e-6 ? "ok" : "warn")}</div>
</div>`);
}
```

In round 0 nothing has been heard, so every belief is flat apart from the observed nodes. Each round, information spreads one step further. In the Holmes network the error falls to zero once the messages have crossed the whole graph. In the sprinkler network, evidence goes around the loop and is counted twice. The beliefs settle close to the truth, but never exactly on it. Now click **Sprinkler** to observe it. A fixed observation stops messages from circling, so the loop is effectively cut and belief propagation is exact again.

<div class="note">

**Further: Bonaparte.** Pearl describes Bonaparte, a Dutch Bayesian-network system that identifies disaster victims from the DNA of their relatives. Each relative's genetic profile is evidence, and the family tree is the network.

**Sources.** T. Bayes, “An essay towards solving a problem in the doctrine of chances,” *Phil. Trans. R. Soc.* 53 (1763): 370–418. J. Pearl, “Reverend Bayes on inference engines: a distributed hierarchical approach,” *AAAI* (1982). J. Pearl, *Probabilistic Reasoning in Intelligent Systems* (Morgan Kaufmann, 1988). Pearl & Mackenzie, *The Book of Why*, ch. 3. All the probabilities on this page are illustrative. The Holmes network is adapted from the classic alarm example, and the sprinkler network follows the familiar textbook one. The billiard table is simulated.

</div>
