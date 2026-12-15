import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { graph } from "./helpers.js";
import { query, validate, frontDoor, adjust, ivEstimate, sampleLinear, counterfactual, linearCounterfactual, mediation, impliedCorrelations } from "../src/lib/infer.js";
import { smokingFrontDoor, snowInstrument, firingSquad, salary, burks, berkeleyModel } from "../src/lib/models.js";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test("Front door: observational formula equals surgery on the full model", () => {
  for (const params of [{}, { gene: 0.6, smokeIfGene: 0.9, smokeOtherwise: 0.1 }]) {
    const g = graph(smokingFrontDoor(params));
    const m = g.snapshot();
    validate(m);
    for (const x of ["1", "0"]) close(frontDoor(m, "X", "M", "Y", x)["1"], query(g.intervene({ X: x }), "Y")["1"]);
    // and the naive comparison is biased by the gene
    assert.ok(Math.abs(query(m, "Y", { X: "1" })["1"] - query(g.intervene({ X: "1" }), "Y")["1"]) > 0.01);
  }
});

test("Front door: the back door through the latent gene can't be blocked by observed variables", () => {
  const g = graph(smokingFrontDoor());
  assert.deepEqual(g.backdoorPaths("X", "Y").map((p) => p.nodes), [["X", "U", "Y"]]);
});

test("Instrument: IV recovers the causal slope, OLS is biased", () => {
  const g = graph(snowInstrument({ zx: 0.6, xy: 0.3, ux: 0.5, uy: 0.6 }));
  const rows = sampleLinear(g.snapshot(), 40000, 3);
  const { ols, iv } = ivEstimate(rows, "Z", "X", "Y");
  close(iv, 0.3, 0.03);
  assert.ok(ols > 0.45, `ols ${ols}`);
});

test("Firing squad: deterministic counterfactuals", () => {
  const g = graph(firingSquad({ pNervous: 0 }));
  const m = g.snapshot();
  validate(m);
  // prisoner is dead; had A not fired, would he still be dead? Yes — B fired.
  const cf = counterfactual(m, g.intervene({ A: "no" }), ["A"], { D: "yes" }, "D");
  close(cf.distribution.yes, 1);
});

test("Firing squad with a nervous rifleman: P(alive had the captain not signalled | dead)", () => {
  const p = { pOrder: 0.5, pNervous: 0.1 };
  const g = graph(firingSquad(p));
  const m = g.snapshot();
  const cf = counterfactual(m, g.intervene({ C: "no" }), ["C"], { D: "yes" }, "D");
  // dead worlds: order (0.5) or no order & nervous (0.05). Alive under do(C=no) unless nervous.
  const pDead = 0.5 + 0.5 * 0.1;
  const pNervousGivenDead = (0.5 * 0.1 + 0.5 * 0.1) / pDead;
  close(cf.distribution.no, 1 - pNervousGivenDead);
});

test("Linear counterfactual keeps the unit's own disturbances", () => {
  const g = graph(salary);
  const m = g.snapshot();
  const obs = { ED: 0, EX: 6, S: 81000 };
  const { U, counterfactual: cf } = linearCounterfactual(m, obs, { ED: 1 });
  close(U.EX, -4);
  close(U.S, 81000 - 50000 - 2000 * 6);
  close(cf.EX, 10 - 3 + U.EX);
  close(cf.S, 50000 + 8000 + 2000 * cf.EX + U.S);
});

test("Burks: linear natural effects are c and a·b", () => {
  const m = graph(burks({ a: 0.5, b: 0.4, c: 0.45 })).snapshot();
  close(impliedCorrelations(m).corr.P.C, 0.45 + 0.5 * 0.4);
});

test("Berkeley: model reproduces the data and the effect decomposition is consistent", () => {
  const csv = readFileSync(new URL("../src/data/ucb-admissions.csv", import.meta.url), "utf8").trim().split("\n").slice(1)
    .map((l) => l.split(",")).map(([, Admit, Gender, Dept, Freq]) => ({ Admit, Gender, Dept, Freq: +Freq }));
  const m = graph(berkeleyModel(csv)).snapshot();
  validate(m);
  close(query(m, "A", { G: "Male" }).yes, 1198 / 2691);
  close(query(m, "A", { G: "Female" }).yes, 557 / 1835);
  close(query(m, "A", { G: "Female", D: "A" }).yes, 89 / 108);
  const r = mediation(m, "G", "D", "A", "Male", "Female", "yes");
  close(r.te, 557 / 1835 - 1198 / 2691);
  close(r.te, r.nde + r.nieAt1);
  assert.ok(r.nde > 0, "direct effect favours women");
  assert.ok(r.nie < -0.1, "indirect effect via department choice is large and negative");
});

test("Front-door criterion holds for the smoking model (open-path semantics)", async () => {
  const { pathBlocked } = await import("../src/lib/graph.js");
  const g = graph(smokingFrontDoor());
  const d = (n) => g.descendants(n);
  // X–U–Y–M exists but is blocked by the collider at Y
  assert.ok(g.backdoorPaths("X", "M").length > 0);
  assert.ok(g.backdoorPaths("X", "M").every((p) => pathBlocked(p, [], d)));
  assert.ok(g.backdoorPaths("M", "Y").every((p) => pathBlocked(p, ["X"], d)));
  assert.ok(!g.backdoorPaths("X", "Y").every((p) => pathBlocked(p, [], d)));
});
