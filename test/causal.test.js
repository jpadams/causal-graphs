import { test } from "node:test";
import assert from "node:assert/strict";
import { graph } from "./helpers.js";
import { query, adjust, validate, impliedCorrelations, sampleLinear, regress } from "../src/lib/infer.js";
import { pathBlocked } from "../src/lib/graph.js";
import { kidneyStones, montyHall, berkson, wrightGuineaPigs } from "../src/lib/models.js";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test("Monty Hall: switching wins 2/3", () => {
  const m = graph(montyHall).snapshot();
  validate(m);
  const p = query(m, "C", { Y: "1", H: "3" });
  close(p["2"], 2 / 3);
  close(p["1"], 1 / 3);
});

test("Monty Hall: without conditioning on the host, your door and the car are independent", () => {
  const m = graph(montyHall).snapshot();
  close(query(m, "C", { Y: "1" })["1"], 1 / 3);
});

test("Kidney stones: the model reproduces Charig's raw rates", () => {
  const m = graph(kidneyStones).snapshot();
  validate(m);
  close(query(m, "R", { T: "A" }).yes, 273 / 350);
  close(query(m, "R", { T: "B" }).yes, 289 / 350);
  close(query(m, "R", { T: "A", S: "small" }).yes, 81 / 87);
  close(query(m, "R", { T: "B", S: "large" }).yes, 55 / 80);
});

test("Kidney stones: seeing favours B, doing favours A", () => {
  const g = graph(kidneyStones);
  const m = g.snapshot();
  assert.ok(query(m, "R", { T: "B" }).yes > query(m, "R", { T: "A" }).yes);
  const doA = query(g.intervene({ T: "A" }), "R").yes;
  const doB = query(g.intervene({ T: "B" }), "R").yes;
  assert.ok(doA > doB, `do(A)=${doA} do(B)=${doB}`);
  // graph surgery agrees with the back-door adjustment formula
  close(doA, adjust(m, "R", { T: "A" }, ["S"]).yes);
  close(doB, adjust(m, "R", { T: "B" }, ["S"]).yes);
});

test("do() is rolled back and leaves a valid mutilated model", () => {
  const g = graph(kidneyStones);
  const before = g.snapshot();
  const cut = g.intervene({ T: "A" });
  validate(cut);
  const t = cut.variables.find((v) => v.name === "T");
  assert.deepEqual(t.graphParents, []);
  assert.deepEqual(t.cpt, [1, 0]);
  assert.equal(cut.edges.length, 2);
  assert.deepEqual(g.snapshot(), before);
  // a failed hypothetical must not leave the connection in a transaction
  assert.throws(() => g.hypothetically((h) => h.run("THIS IS NOT CYPHER")));
  assert.deepEqual(g.snapshot(), before);
});

test("Berkson: independent causes become dependent once you condition on the collider", () => {
  const m = graph(berkson()).snapshot();
  close(query(m, "A", { B: "1" })["1"], query(m, "A", { B: "0" })["1"]);
  assert.ok(query(m, "A", { B: "1", H: "1" })["1"] < query(m, "A", { B: "0", H: "1" })["1"]);
});

test("Back-door paths and colliders from Cypher", () => {
  const g = graph(kidneyStones);
  const bd = g.backdoorPaths("T", "R");
  assert.deepEqual(bd.map((p) => p.nodes), [["T", "S", "R"]]);
  assert.equal(pathBlocked(bd[0], [], (n) => g.descendants(n)), false);
  assert.equal(pathBlocked(bd[0], ["S"], (n) => g.descendants(n)), true);
  assert.deepEqual(graph(montyHall).colliders(), [{ a: "C", collider: "H", b: "Y" }]);
});

test("Undirected paths are simple (no repeated nodes)", () => {
  // M-bias shaped graph with an extra loop that could tempt a revisit
  const g = graph({
    variables: ["A", "B", "M", "X", "Y"].map((name) => ({ name })),
    edges: [["A", "M"], ["B", "M"], ["A", "X"], ["B", "Y"], ["X", "Y"], ["M", "X"]]
  });
  for (const p of g.undirectedPaths("X", "Y")) assert.equal(new Set(p.nodes).size, p.nodes.length);
});

test("Wright path tracing: litter-mate correlation = h²·hh + e²", () => {
  const m = graph(wrightGuineaPigs({ h: 0.6, e: 0.3, hh: 0.5 })).snapshot();
  const { corr } = impliedCorrelations(m);
  close(corr.P1.P2, 0.36 * 0.5 + 0.09);
  const rows = sampleLinear(m, 20000, 7);
  close(regress(rows, "P1", "P2").r, corr.P1.P2, 0.03);
});

test("Same table, mediator story: do(T) equals the aggregate rates", async () => {
  const { kidneyAsMediator } = await import("../src/lib/models.js");
  const g = graph(kidneyAsMediator);
  const m = g.snapshot();
  validate(m);
  close(query(m, "R", { T: "A", S: "small" }).yes, 81 / 87);
  close(query(g.intervene({ T: "A" }), "R").yes, 273 / 350);
  close(query(g.intervene({ T: "B" }), "R").yes, 289 / 350);
});

test("Wright tracing over Cypher paths matches the matrix computation", async () => {
  const { traceWright } = await import("../src/lib/infer.js");
  const g = graph(wrightGuineaPigs({ h: 0.7, e: 0.2, hh: 0.5 }));
  const m = g.snapshot();
  const traced = traceWright(g.undirectedPaths("P1", "P2"), m.edges);
  close(traced.reduce((s, p) => s + p.contribution, 0), impliedCorrelations(m).corr.P1.P2);
});
