---
title: "Ch. 7 · Beyond adjustment"
---

<div class="eyebrow">Chapter 7 · Beyond adjustment: the conquest of Mount Intervention</div>

# When you can't adjust, go around.

Chapter 6 used the **back door**: measure the confounder, adjust for it, and read off the causal effect. Sometimes the confounder can't be measured. Pearl's **do-calculus** is a set of three rules for rewriting a *do* expression into ordinary probabilities. When the rules succeed, the effect can be estimated from observational data. This chapter covers two escape routes the rules justify: the **front door**, and the much older **instrumental variable**, which John Snow used before anyone had a name for it.

```js
import { causalGraph } from "../components/relate.js";
import { renderDag } from "../components/dag.js";
import { cypherCell, verdict, pct } from "../components/cells.js";
import { query, frontDoor, ivEstimate, sampleLinear, regress } from "../lib/infer.js";
import { pathBlocked } from "../lib/graph.js";
import { smokingFrontDoor, snowTableIX, snowInstrument } from "../lib/models.js";
```

## 1 · The front door: smoking, tar and a gene nobody can measure

In the 1950s the tobacco industry argued that a "constitutional" factor, perhaps a gene, might cause both smoking and cancer. If that factor can't be measured, there's no back door to adjust through. Pearl's answer: if smoking affects cancer **only through tar deposits**, and the gene doesn't affect tar directly, the effect can still be identified.

The numbers here are **illustrative**. The model contains the gene (dashed box), which lets this page compute the true effect as a check. The front-door formula never sees the gene.

```js
const gene = view(Inputs.range([0, 0.9], { label: "P(gene)", step: 0.01, value: 0.3 }));
const smokeIfGene = view(Inputs.range([0, 1], { label: "P(smoke | gene)", step: 0.01, value: 0.8 }));
const smokeOtherwise = view(Inputs.range([0, 1], { label: "P(smoke | no gene)", step: 0.01, value: 0.2 }));
```

```js
const fd = await causalGraph(smokingFrontDoor({ gene, smokeIfGene, smokeOtherwise }));
invalidation.then(() => fd.db.free());
const fdm = fd.snapshot();
const naive = query(fdm, "Y", { X: "1" })["1"] - query(fdm, "Y", { X: "0" })["1"];
const front = frontDoor(fdm, "X", "M", "Y", "1")["1"] - frontDoor(fdm, "X", "M", "Y", "0")["1"];
const truth = query(fd.intervene({ X: "1" }), "Y")["1"] - query(fd.intervene({ X: "0" }), "Y")["1"];
const signed = (d) => `${d >= 0 ? "+" : "−"}${pct(Math.abs(d) + 1e-12, 2)}`;
display(html`<div class="side-by-side">
  <div>${renderDag(fdm, { height: 250 })}</div>
  <div>
    ${verdict("Naive: P(cancer | smoker) − P(cancer | non-smoker)", signed(naive), "confounded by the gene", "warn")}
    ${verdict("Front-door estimate", signed(front), "from smoking, tar and cancer data only", "ok")}
    ${verdict("Truth, by surgery on the full model", signed(truth), "possible here only because the page knows the gene", "sage")}
  </div>
</div>`);
```

The front-door formula chains two effects that *can* be estimated. Smoking → tar has no back door. Tar → cancer has a back door through smoking, and smoking is measured, so it can be adjusted for:

<div class="card" style="max-width:640px">

*P(y | do(x))* = Σ<sub>m</sub> *P(m | x)* · Σ<sub>x′</sub> *P(y | m, x′) P(x′)*

</div>

### Checking the front-door criterion against the graph

Pearl's three conditions are all questions about paths, so the graph database can answer them:

```js
const directed = fd.run(`
  MATCH p = (:Variable {name: 'X'})-[:CAUSES*]->(:Variable {name: 'Y'})
  RETURN [n IN nodes(p) | n.name] AS path`);
const c1 = directed.every((r) => r.path.includes("M"));
const c2 = fd.backdoorPaths("X", "M").every((p) => pathBlocked(p, [], (n) => fd.descendants(n)));
const c3 = fd.backdoorPaths("M", "Y").every((p) => pathBlocked(p, ["X"], (n) => fd.descendants(n)));
const xyBack = fd.backdoorPaths("X", "Y");
display(html`
  ${verdict("1 · Tar intercepts every directed path from smoking to cancer", c1 ? "yes" : "no", directed.map((r) => r.path.join("→")).join(", "), c1 ? "ok" : "bad")}
  ${verdict("2 · No open back-door path from smoking to tar", c2 ? "yes" : "no", `${fd.backdoorPaths("X", "M").map((p) => p.nodes.join("–")).join(", ")}: blocked by the collider at cancer`, c2 ? "ok" : "bad")}
  ${verdict("3 · Smoking blocks every back-door path from tar to cancer", c3 ? "yes" : "no", fd.backdoorPaths("M", "Y").map((p) => p.nodes.join("–")).join(", "), c3 ? "ok" : "bad")}
  ${verdict("Back door from smoking to cancer", "unblockable", `${xyBack.map((p) => p.nodes.join("–")).join(", ")} runs through the unmeasured gene`, "bad")}
`);
```

```js
display(cypherCell(fd, `
  // which back-door paths pass through something we cannot measure?
  MATCH p = (:Variable {name: 'X'})<-[:CAUSES]-(u:Variable)-[:CAUSES*1..4]-(:Variable {name: 'Y'})
  RETURN [n IN nodes(p) | n.label] AS path,
         any(n IN nodes(p) WHERE n.latent) AS throughLatent
`));
```

### The three rules, in brief

The front-door formula follows from three rewriting rules, each allowed only when a condition holds in a modified graph:

1. **Ignoring observations.** You can add or drop an observed variable when, once the arrows into the intervened variables are cut, it's independent of the outcome.
2. **Swapping action and observation.** *do(z)* can be replaced by seeing *z* when *z* has no open back door to the outcome. This is the back-door criterion in rule form.
3. **Ignoring actions.** *do(z)* can be dropped entirely when *z* has no causal path to the outcome.

Shpitser and Pearl (and, independently, Huang and Valtorta) later proved the rules are **complete**: if repeated use of them can't remove every *do*, no method can identify the effect from that graph.

## 2 · John Snow's natural experiment

In 1854, two companies piped water to the same south London streets. Southwark & Vauxhall drew it from the Thames below the sewage outfalls. Lambeth had moved its intake upstream. Neighbours on the same street were often served by different companies, and the households hadn't chosen their supplier in any meaningful way. Here is Snow's Table IX from 1855:

```js
const snow = snowTableIX.map((d) => ({ ...d, "deaths per 10,000 houses": Math.round((d.deaths / d.houses) * 10000) }));
display(Inputs.table(snow, { select: false, format: { houses: (d) => d.toLocaleString(), deaths: (d) => d.toLocaleString() } }));
display(verdict("Southwark & Vauxhall vs Lambeth", `${((1263 / 40046) / (98 / 26107)).toFixed(1)}× the deaths`, "per house, in the first seven weeks of the epidemic", "bad"));
```

Snow couldn't measure what else differed between households: poverty, crowding, the "bad air" his opponents blamed. In Pearl's terms, though, the **water company** is an instrument. It affects cholera only through how much sewage was in the water, and it isn't linked to those hidden factors. An instrument lets you estimate an effect even when the confounder stays hidden.

Below, a linear version simulates 5,000 households. Make the hidden confounding stronger and watch the naive regression go wrong while the instrument stays on target. The coefficients are illustrative.

```js
const confounding = view(Inputs.range([0, 0.7], { label: "Hidden confounding (U → sewage, U → cholera)", step: 0.01, value: 0.5 }));
const strength = view(Inputs.range([0.1, 0.8], { label: "Instrument strength (S&V → sewage)", step: 0.01, value: 0.6 }));
```

```js
const xy = 0.3;
const iv = await causalGraph(snowInstrument({ zx: strength, xy, ux: confounding, uy: confounding }));
invalidation.then(() => iv.db.free());
const ivm = iv.snapshot();
const homes = sampleLinear(ivm, 5000, 1854);
const est = ivEstimate(homes, "Z", "X", "Y");
display(html`<div class="side-by-side">
  <div>${renderDag(ivm, { coefs: true, height: 240 })}</div>
  <div>
    ${verdict("True effect of sewage on cholera", xy.toFixed(2), "the coefficient we set", "sage")}
    ${verdict("Regression of cholera on sewage", est.ols.toFixed(2), "absorbs the hidden confounding", Math.abs(est.ols - xy) > 0.05 ? "bad" : "ok")}
    ${verdict("Instrument: cov(Z,Y) ÷ cov(Z,X)", est.iv.toFixed(2), "uses only the variation the company causes", Math.abs(est.iv - xy) < 0.05 ? "ok" : "warn")}
  </div>
</div>`);
```

A weak instrument (low strength) makes the estimate noisy, which is a standard caveat with this method. Why does it work? The company's effect on cholera has to pass through the sewage in the water, so dividing *company → cholera* by *company → sewage* leaves the effect of the sewage itself. The hidden factors never enter either measurement.

<div class="note">

**Sources.** J. Snow, *On the Mode of Communication of Cholera*, 2nd ed. (London: Churchill, 1855), Table IX. J. Pearl, “Causal diagrams for empirical research,” *Biometrika* 82 (1995): 669–710 (do-calculus, front-door criterion). I. Shpitser & J. Pearl, “Identification of joint interventional distributions in recursive semi-Markovian causal models,” *AAAI* (2006); Y. Huang & M. Valtorta, “Pearl's calculus of intervention is complete,” *UAI* (2006). Pearl & Mackenzie, *The Book of Why*, ch. 7.

</div>
