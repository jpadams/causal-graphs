import { test } from "node:test";
import assert from "node:assert/strict";
import { graph } from "./helpers.js";
import { query, validate, beliefPropagation, betaDensity } from "../src/lib/infer.js";
import { holmes, sprinkler, luggage, junction } from "../src/lib/models.js";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test("Holmes: explaining away", () => {
  const m = graph(holmes).snapshot();
  validate(m);
  const pW = query(m, "B", { W: "yes" }).yes;
  const pWR = query(m, "B", { W: "yes", R: "yes" }).yes;
  assert.ok(pW > 0.01 && pWR < pW, `${pW} ${pWR}`);
});

test("Belief propagation is exact on the Holmes polytree", () => {
  const m = graph(holmes).snapshot();
  for (const ev of [{}, { W: "yes" }, { W: "yes", R: "yes" }, { G: "no", A: "yes" }]) {
    const last = beliefPropagation(m, ev, 12).at(-1);
    for (const v of m.variables) close(last[v.name].yes, query(m, v.name, ev).yes, 1e-9);
  }
});

test("Belief propagation on the sprinkler loop is close but not exact", () => {
  const m = graph(sprinkler).snapshot();
  validate(m);
  const ev = { W: "yes" };
  const last = beliefPropagation(m, ev, 40).at(-1);
  const errs = m.variables.map((v) => Math.abs(last[v.name].yes - query(m, v.name, ev).yes));
  assert.ok(Math.max(...errs) < 0.1, `max error ${Math.max(...errs)}`);
  assert.ok(Math.max(...errs) > 1e-4, `loopy BP happened to be exact: ${Math.max(...errs)}`);
});

test("Luggage: posterior that the bag made the plane, after t minutes without it", () => {
  const m = graph(luggage()).snapshot();
  validate(m);
  for (const t of [0, 3, 5, 9, 10]) {
    const expected = (0.5 * (1 - t / 10)) / (0.5 * (1 - t / 10) + 0.5);
    close(query(m, "B", { T: String(t), C: "no" }).yes, expected);
  }
});

test("Junctions: chain and fork are blocked by the middle, collider is opened by it", () => {
  const dep = (m, ev = {}) => query(m, "C", { ...ev, A: "1" })["1"] - query(m, "C", { ...ev, A: "0" })["1"];
  for (const kind of ["chain", "fork"]) {
    const m = graph(junction(kind)).snapshot();
    validate(m);
    assert.ok(Math.abs(dep(m)) > 0.1);
    close(dep(m, { B: "1" }), 0);
  }
  const c = graph(junction("collider")).snapshot();
  close(dep(c), 0);
  assert.ok(Math.abs(dep(c, { B: "1" })) > 0.05);
});

test("Beta density integrates to 1", () => {
  const n = 2000;
  let s = 0;
  for (let i = 0; i < n; i++) s += betaDensity(4, 7, (i + 0.5) / n) / n;
  close(s, 1, 1e-3);
});
