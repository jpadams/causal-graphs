---
title: "Ch. 8 · Counterfactuals"
---

<div class="eyebrow">Chapter 8 · Counterfactuals: mining worlds that could have been</div>

# Same person, same world, one thing changed.

On the third rung of the ladder the question changes. Interventions ask what happens *on average* if we act. Counterfactuals ask about **this** case: the prisoner is dead, so would he be alive if rifleman A hadn't fired? To answer, keep everything about this case that you've learned, change one thing, and replay the mechanisms. Pearl gives the procedure in three steps: **abduction**, **action** and **prediction**.

```js
import { causalGraph } from "../components/relate.js";
import { renderDag } from "../components/dag.js";
import { verdict, pct } from "../components/cells.js";
import { query, counterfactual, linearCounterfactual } from "../lib/infer.js";
import { firingSquad, salary } from "../lib/models.js";
```

## 1 · The firing squad

A court orders an execution. The captain signals, and riflemen A and B both fire. Either shot is enough to kill. Pearl's version is fully deterministic. Here we add a source of uncertainty: rifleman A sometimes fires out of **nerves**, with no signal. The court order and A's nerves are the *exogenous* background facts. Every other variable is fixed by its parents.

```js
const pOrder = view(Inputs.range([0.01, 0.99], { label: "P(court order)", step: 0.01, value: 0.5 }));
const pNervous = view(Inputs.range([0, 0.5], { label: "P(A fires from nerves)", step: 0.01, value: 0.1 }));
```

```js
const questions = [
  { q: "The prisoner is dead. Had rifleman A not fired, would he be alive?", evidence: { D: "yes" }, act: { A: "no" } },
  { q: "The prisoner is dead. Had the captain not signalled, would he be alive?", evidence: { D: "yes" }, act: { C: "no" } },
  { q: "The prisoner is dead and there was no court order. Had A held his nerve, would he be alive?", evidence: { D: "yes", CO: "no" }, act: { N: "no" } },
  { q: "The prisoner is alive. Had the court ordered the execution, would he be dead?", evidence: { D: "no" }, act: { CO: "yes" } }
];
const question = view(Inputs.radio(questions, { label: "Question", format: (d) => d.q, value: questions[0] }));
```

```js
const fs = await causalGraph(firingSquad({ pOrder, pNervous }));
invalidation.then(() => fs.db.free());
const fsm = fs.snapshot();
const intervened = Object.keys(question.act);
const cutModel = fs.intervene(question.act);
const cut = fsm.edges.filter((e) => intervened.includes(e.to)).map((e) => [e.from, e.to]);
let answer, failure;
try {
  answer = counterfactual(fsm, cutModel, intervened, question.evidence, "D");
} catch (e) {
  failure = e.message;
}
```

```js
const label = (n) => fsm.variables.find((v) => v.name === n).label;
display(failure ? verdict("This evidence", "impossible", failure, "bad") : html`
<div class="side-by-side">
  <div class="card">
    <div class="eyebrow">1 · Abduction: what does the evidence say about this world?</div>
    ${renderDag(fsm, { observed: Object.keys(question.evidence), height: 260 })}
    ${Inputs.table(answer.worlds.map((w) => ({ "court order": w.world.CO, "A nervous": w.world.N, "posterior": pct(w.weight) })), { select: false })}
  </div>
  <div class="card">
    <div class="eyebrow">2 · Action: surgery on the graph, rolled back afterwards</div>
    ${renderDag(cutModel, { doNodes: intervened, cut, height: 260 })}
    <div class="eyebrow" style="margin-top:1rem">3 · Prediction: replay each world through the cut graph</div>
    ${Inputs.table(answer.worlds.map((w) => ({ "court order": w.world.CO, "A nervous": w.world.N, "weight": pct(w.weight), "prisoner dies?": w.outcome })), { select: false })}
  </div>
</div>
${verdict(question.q, `${pct(answer.distribution.yes, 0)} dead`, `${pct(answer.distribution.no, 0)} alive in the counterfactual world`, answer.distribution.yes > 0.5 ? "bad" : "ok")}`);
```

Compare with the second rung. *P(dies | do(A = no))* asks about a fresh prisoner and comes out at ${pct(query(fs.intervene({ A: "no" }), "D").yes, 0)}. The counterfactual is about *this* prisoner, whose death you've already seen. That evidence shifts what you believe about the court order and A's nerves, and those beliefs carry over into the imagined world.

<div class="note">

**Why the roots matter.** Abduction updates beliefs about the *exogenous* variables only. The mechanisms (signal → fire, any shot → death) stay as they are, except where surgery removes them. This is why counterfactuals need a **structural** model. A table of probabilities alone isn't enough.

</div>

## 2 · A linear counterfactual: what would her salary have been?

In a linear structural model each variable equals a weighted sum of its causes plus a disturbance *U*, which stands for everything about this individual that the model doesn't capture. Abduction is then plain arithmetic: subtract what the causes explain from what you observed, and what's left is *U*. The coefficients below are **illustrative**.

```js
const sm = (await causalGraph(salary)).snapshot();
const ed = view(Inputs.radio([0, 1, 2], { label: "Observed education", value: 0, format: (d) => ["high school", "college", "graduate"][d] }));
const ex = view(Inputs.range([0, 20], { label: "Observed experience (yrs)", step: 1, value: 6 }));
const sal = view(Inputs.range([30000, 150000], { label: "Observed salary ($)", step: 1000, value: 81000 }));
const edCf = view(Inputs.radio([0, 1, 2], { label: "Had she had", value: 1, format: (d) => ["high school", "college", "graduate"][d] }));
```

```js
const { U, counterfactual: cf } = linearCounterfactual(sm, { ED: ed, EX: ex, S: sal }, { ED: edCf });
const avg = linearCounterfactual(sm, { ED: 0, EX: 10, S: 70000 }, { ED: edCf }).counterfactual; // a unit with U = 0
const usd = (n) => `$${Math.round(n).toLocaleString()}`;
display(html`<div class="side-by-side">
  <div>${renderDag(sm, { coefs: true, height: 230 })}
    <p style="font-size:14px;color:#555">EX = 10 − 3·ED + U<sub>EX</sub> &nbsp;·&nbsp; S = 50,000 + 8,000·ED + 2,000·EX + U<sub>S</sub></p></div>
  <div>
    ${verdict("Abduction: her disturbances", html`U<sub>EX</sub> ${U.EX >= 0 ? "+" : "−"}${Math.abs(U.EX)}`, html`U<sub>S</sub> = ${U.S >= 0 ? "+" : "−"}${usd(Math.abs(U.S))}: what the model can't explain about her`, "sage")}
    ${verdict(html`Counterfactual: ${["high school", "college", "graduate"][edCf]}`, usd(cf.S), `with ${cf.EX} years' experience, her own U carried over`, "ok")}
    ${verdict(html`Population: E[S | do(ED = ${edCf})]`, usd(avg.S), "an average person (U = 0), rung two", "warn")}
  </div>
</div>`);
```

The counterfactual salary isn't the population average for that education level. It keeps her own *U*, her personal advantage or disadvantage. More education also means fewer years of work experience, and the model charges for that. These are the two things Pearl says a counterfactual has to get right: the **individual**, and the **mechanism**.

<div class="note">

**Sources.** Pearl & Mackenzie, *The Book of Why*, ch. 1 and 8 (firing squad; abduction–action–prediction). J. Pearl, *Causality*, 2nd ed. (Cambridge, 2009), ch. 7. The nervous rifleman and the salary coefficients are this notebook's illustrations.

</div>
