---
title: "Ch. 9 · Mediation"
---

<div class="eyebrow">Chapter 9 · Mediation: the search for a mechanism</div>

# How much of the effect goes through the middle?

Once you know *that* X causes Y, the next question is *how*. Does the effect travel directly, or through a mediator M? Pearl's answer uses counterfactuals to define two effects. The **natural direct effect** changes X while holding M at whatever value it would have taken anyway. The **natural indirect effect** leaves X alone and moves M to where X would have pushed it.

```js
import { causalGraph } from "../components/relate.js";
import { renderDag } from "../components/dag.js";
import { cypherCell, verdict, pct } from "../components/cells.js";
import { query, mediation, impliedCorrelations } from "../lib/infer.js";
import { burks, berkeleyModel } from "../lib/models.js";
```

## 1 · Barbara Burks: nature, nurture and the home

In the 1920s Barbara Burks, a psychologist at Stanford, studied how intelligence passes from parents to children. Parents pass on genes, but they also build the home a child grows up in. Pearl credits her with using a causal diagram to separate the two routes, and with seeing that standard partial correlation couldn't do it. This simplified version keeps her question. **The coefficients are yours to set.** Burks' own estimates aren't reproduced here.

```js
const a = view(Inputs.range([0, 0.9], { label: "a: parents → home", step: 0.01, value: 0.5 }));
const b = view(Inputs.range([0, 0.9], { label: "b: home → child", step: 0.01, value: 0.4 }));
const c = view(Inputs.range([0, 0.9], { label: "c: parents → child (direct)", step: 0.01, value: 0.45 }));
```

```js
const bk = await causalGraph(burks({ a, b, c }));
invalidation.then(() => bk.db.free());
const bm = bk.snapshot();
const imp = impliedCorrelations(bm);
const ok = imp.residual.C >= 0;
const total = c + a * b;
display(html`<div class="side-by-side">
  <div>${renderDag(bm, { coefs: true, height: 240 })}</div>
  <div>${ok ? html`
    ${verdict("Total effect of parents", total.toFixed(3), "c + a·b", "sage")}
    ${verdict("Direct: nature", c.toFixed(3), `${pct(c / total, 0)} of the total`, "ok")}
    ${verdict("Indirect, through the home: nurture", (a * b).toFixed(3), `${pct((a * b) / total, 0)} of the total`, "warn")}`
    : verdict("Not a valid standardised model", "too strong", "the paths explain more than all of the child's variance", "bad")}
  </div>
</div>`);
```

In a linear model the decomposition is just arithmetic. The direct effect is *c*, the indirect effect is the product *a·b* along the path through the home, and the two add up to the total. Wright's tracing rule gives the same answer. That only works because nothing interacts. Real mechanisms often aren't linear, and that's where Pearl's definitions earn their keep.

## 2 · Berkeley, 1973: is the bias direct?

In fall 1973, 44% of men who applied to UC Berkeley's six largest graduate departments were admitted, against 30% of women. Bickel, Hammel and O'Connell (1975) found that within departments the gap mostly vanished or reversed. Women had applied in larger numbers to the departments that rejected most applicants. In mediation terms, the department is a **mediator** between gender and admission.

```js
const ucb = await FileAttachment("../data/ucb-admissions.csv").csv({ typed: true });
const byDept = d3.flatRollup(ucb, (v) => {
  const n = d3.sum(v, (d) => d.Freq), adm = d3.sum(v.filter((d) => d.Admit === "Admitted"), (d) => d.Freq);
  return { applicants: n, rate: adm / n };
}, (d) => d.Dept, (d) => d.Gender).map(([dept, gender, s]) => ({ dept, gender, ...s }));
```

```js
display(Plot.plot({
  height: 260, marginLeft: 50, x: { label: "Department" }, y: { label: "Admitted (%)", domain: [0, 100] },
  color: { domain: ["Male", "Female"], range: ["#5592bb", "#882914"], legend: true },
  r: { range: [3, 18] },
  marks: [
    Plot.dot(byDept, { x: "dept", y: (d) => 100 * d.rate, r: "applicants", fill: "gender", fillOpacity: 0.75, tip: true }),
    Plot.ruleY([0])
  ]
}));
```

Each dot's area is proportional to the number of applicants. Women applied heavily to C through F, where admission rates were low, and men applied heavily to A and B.

```js
const ug = await causalGraph(berkeleyModel(ucb));
invalidation.then(() => ug.db.free());
const um = ug.snapshot();
const med = mediation(um, "G", "D", "A", "Male", "Female", "yes");
const sgn = (d) => `${d >= 0 ? "+" : "−"}${(100 * Math.abs(d)).toFixed(1)} pts`;
display(html`<div class="side-by-side">
  <div>${renderDag(um, { height: 240 })}</div>
  <div>
    ${verdict("Total effect: woman vs man", sgn(med.te), `${pct(query(um, "A", { G: "Female" }).yes)} vs ${pct(query(um, "A", { G: "Male" }).yes)} admitted`, "bad")}
    ${verdict("Natural direct effect", sgn(med.nde), "change gender, keep each applicant's choice of department", med.nde >= 0 ? "ok" : "bad")}
    ${verdict("Natural indirect effect", sgn(med.nie), "keep gender, shift department choice to women's pattern", "warn")}
  </div>
</div>`);
```

The whole gap runs **through department choice**, and then some. The direct effect is the part you'd attribute to the admissions desk: the same applicants, the same departments, only the gender changed. It is ${sgn(med.nde)}, *in women's favour*, driven mostly by department A. The effects don't simply add: total = NDE (${sgn(med.nde)}) plus the indirect effect measured from the women's baseline (${sgn(med.nieAt1)}). Whether the indirect route is itself a problem, for example because women are steered away from some departments, is a separate question, and the data can't settle it.

The **controlled direct effect** fixes the department for everyone. There's one per department:

```js
display(Inputs.table(Object.entries(med.cde).map(([dept, d]) => ({ dept, "women − men (admission rate)": sgn(d) })), { select: false }));
```

```js
display(cypherCell(ug, `
  // the model as Relate stores it: P(department | gender) on the Department node
  MATCH (g:Variable {name: 'G'})-[:CAUSES]->(d:Variable {name: 'D'})
  RETURN g.states AS gender, d.states AS departments,
         [p IN d.cpt | round(p * 1000) / 1000.0] AS cpt
`));
```

<div class="note">

**The assumption behind the numbers.** Pearl's mediation formula assumes nothing unmeasured affects both department choice and admission. Suppose something does, for example applicants' qualifications varying by department and by gender. Then the direct effect isn't identified from this table alone. Pearl discusses this objection to the Berkeley analysis in chapter 9.

**Sources.** P. J. Bickel, E. A. Hammel & J. W. O'Connell, “Sex bias in graduate admissions: data from Berkeley,” *Science* 187 (1975): 398–404; data as R `datasets::UCBAdmissions`. B. S. Burks, “On the inadequacy of the partial and multiple correlation technique,” *J. Educational Psychology* 17 (1926): 532–540; B. S. Burks, “The relative influence of nature and nurture upon mental development,” *27th Yearbook of the NSSE* (1928). J. Pearl, “Direct and indirect effects,” *UAI* (2001). Pearl & Mackenzie, *The Book of Why*, ch. 9.

</div>
