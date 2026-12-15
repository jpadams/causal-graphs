// Inference over the plain-JS snapshots that CausalGraph.snapshot() returns.
// Exact enumeration: fine for the book's examples (a handful of variables).

/** Topological order of variable names; throws if the graph has a cycle. */
export function topoOrder(model) {
  const byName = new Map(model.variables.map((v) => [v.name, v]));
  const parents = (v) => (v.parents?.length ? v.parents : v.graphParents ?? []);
  const order = [];
  const state = new Map();
  const visit = (name) => {
    if (state.get(name) === "done") return;
    if (state.get(name) === "visiting") throw new Error(`cycle at ${name}`);
    state.set(name, "visiting");
    for (const p of parents(byName.get(name))) visit(p);
    state.set(name, "done");
    order.push(name);
  };
  for (const v of model.variables) visit(v.name);
  return order.map((n) => byName.get(n));
}

/** P(v = stateIndex | parent assignment) from the flat CPT. */
function cptLookup(v, assignment, stateIndex) {
  const k = v.states.length;
  let offset = 0;
  for (const p of v.parents) {
    const pv = assignment.__vars.get(p);
    offset = offset * pv.states.length + assignment[p];
  }
  return v.cpt[offset * k + stateIndex];
}

/** Check each CPT has the right length and rows that sum to 1. */
export function validate(model) {
  const byName = new Map(model.variables.map((v) => [v.name, v]));
  for (const v of model.variables) {
    if (!v.states?.length) continue;
    const graphParents = [...(v.graphParents ?? v.parents)].sort();
    if (JSON.stringify([...v.parents].sort()) !== JSON.stringify(graphParents))
      throw new Error(`${v.name}: CPT parents [${v.parents}] do not match graph parents [${graphParents}]`);
    const rows = v.parents.reduce((n, p) => n * byName.get(p).states.length, 1);
    if (v.cpt.length !== rows * v.states.length)
      throw new Error(`${v.name}: CPT has ${v.cpt.length} entries, expected ${rows * v.states.length}`);
    for (let r = 0; r < rows; r++) {
      const s = v.cpt.slice(r * v.states.length, (r + 1) * v.states.length).reduce((a, b) => a + b, 0);
      if (Math.abs(s - 1) > 1e-9) throw new Error(`${v.name}: CPT row ${r} sums to ${s}`);
    }
  }
  return true;
}

/** Iterate over every full assignment with its joint probability. */
function* joint(model) {
  const vars = topoOrder(model);
  const assignment = { __vars: new Map(vars.map((v) => [v.name, v])) };
  function* rec(i, p) {
    if (p === 0) return;
    if (i === vars.length) {
      yield [assignment, p];
      return;
    }
    const v = vars[i];
    for (let s = 0; s < v.states.length; s++) {
      assignment[v.name] = s;
      yield* rec(i + 1, p * cptLookup(v, assignment, s));
    }
  }
  yield* rec(0, 1);
}

/**
 * P(target | evidence): evidence maps names to state labels.
 * Returns { state: probability }. Pass an intervened snapshot to get P(target | do(...)).
 */
export function query(model, target, evidence = {}) {
  const byName = new Map(model.variables.map((v) => [v.name, v]));
  const t = byName.get(target);
  const ev = Object.entries(evidence).map(([n, s]) => {
    const i = byName.get(n).states.indexOf(String(s));
    if (i < 0) throw new Error(`${n} has no state ${s}`);
    return [n, i];
  });
  const totals = new Array(t.states.length).fill(0);
  for (const [a, p] of joint(model)) {
    if (ev.every(([n, i]) => a[n] === i)) totals[a[target]] += p;
  }
  const z = totals.reduce((x, y) => x + y, 0);
  if (z === 0) throw new Error(`evidence ${JSON.stringify(evidence)} has probability 0`);
  return Object.fromEntries(t.states.map((s, i) => [s, totals[i] / z]));
}

/**
 * Back-door adjustment: sum_z P(y | x, z) P(z), computed from the observational model.
 * Equals query(intervened, ...) when Z satisfies the back-door criterion.
 */
export function adjust(model, target, treatment, adjustSet) {
  const byName = new Map(model.variables.map((v) => [v.name, v]));
  const [xName, xState] = Object.entries(treatment)[0];
  const zs = adjustSet.map((n) => byName.get(n));
  const out = Object.fromEntries(byName.get(target).states.map((s) => [s, 0]));
  const combos = zs.reduce((acc, z) => acc.flatMap((c) => z.states.map((s) => ({ ...c, [z.name]: s }))), [{}]);
  for (const zc of combos) {
    const pz = zs.length ? jointProb(model, zc) : 1;
    if (pz === 0) continue;
    const py = query(model, target, { ...zc, [xName]: xState });
    for (const s in out) out[s] += py[s] * pz;
  }
  return out;
}

function jointProb(model, partial) {
  const byName = new Map(model.variables.map((v) => [v.name, v]));
  const ev = Object.entries(partial).map(([n, s]) => [n, byName.get(n).states.indexOf(String(s))]);
  let total = 0;
  for (const [a, p] of joint(model)) if (ev.every(([n, i]) => a[n] === i)) total += p;
  return total;
}

/** Seeded PRNG (mulberry32) so simulated data is reproducible. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Forward-sample n rows of state labels. */
export function sample(model, n, seed = 1) {
  const r = rng(seed);
  const vars = topoOrder(model);
  const rows = [];
  for (let k = 0; k < n; k++) {
    const a = { __vars: new Map(vars.map((v) => [v.name, v])) };
    const row = {};
    for (const v of vars) {
      let u = r();
      let s = 0;
      for (; s < v.states.length - 1; s++) {
        u -= cptLookup(v, a, s);
        if (u < 0) break;
      }
      a[v.name] = s;
      row[v.name] = v.states[s];
    }
    rows.push(row);
  }
  return rows;
}

// ---------- Linear structural models (Wright's path analysis) ----------

/**
 * Correlations implied by a standardised linear SEM. Edges carry path
 * coefficients (`coef`); each variable has unit variance, and its residual
 * variance is whatever is left over. This is Wright's path-tracing rule,
 * computed rather than traced by hand.
 */
export function impliedCorrelations(model) {
  const vars = topoOrder({
    variables: model.variables.map((v) => ({ ...v, parents: [], graphParents: incoming(model, v.name).map((e) => e.from) }))
  });
  const names = vars.map((v) => v.name);
  const idx = new Map(names.map((n, i) => [n, i]));
  const n = names.length;
  const C = Array.from({ length: n }, () => new Array(n).fill(0));
  const residual = {};
  for (let j = 0; j < n; j++) {
    const ins = incoming(model, names[j]);
    for (let i = 0; i < j; i++) {
      C[i][j] = C[j][i] = ins.reduce((s, e) => s + e.coef * C[i][idx.get(e.from)], 0);
    }
    let explained = 0;
    for (const a of ins) for (const b of ins) explained += a.coef * b.coef * C[idx.get(a.from)][idx.get(b.from)];
    residual[names[j]] = 1 - explained;
    C[j][j] = 1;
  }
  const corr = {};
  for (const a of names) {
    corr[a] = {};
    for (const b of names) corr[a][b] = C[idx.get(a)][idx.get(b)];
  }
  return { names, corr, residual };
}

function incoming(model, name) {
  return model.edges.filter((e) => e.to === name).map((e) => ({ from: e.from, coef: Number(e.coef) }));
}

/** Simulate n rows from a standardised linear SEM (Gaussian residuals). */
export function sampleLinear(model, n, seed = 1, fixed = {}) {
  const r = rng(seed);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const { names, residual } = impliedCorrelations(model);
  const rows = [];
  for (let k = 0; k < n; k++) {
    const row = {};
    for (const name of names) {
      if (name in fixed) {
        row[name] = fixed[name];
        continue;
      }
      const ins = incoming(model, name);
      row[name] = ins.reduce((s, e) => s + e.coef * row[e.from], 0) + Math.sqrt(Math.max(residual[name], 0)) * gauss();
    }
    rows.push(row);
  }
  return rows;
}

/** Least-squares slope and intercept of y on x. */
export function regress(rows, x, y) {
  const n = rows.length;
  const mx = rows.reduce((s, d) => s + d[x], 0) / n;
  const my = rows.reduce((s, d) => s + d[y], 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (const d of rows) {
    sxy += (d[x] - mx) * (d[y] - my);
    sxx += (d[x] - mx) ** 2;
    syy += (d[y] - my) ** 2;
  }
  const slope = sxy / sxx;
  return { slope, intercept: my - slope * mx, r: sxy / Math.sqrt(sxx * syy), mx, my };
}

/**
 * Wright's tracing rule on explicit paths: a path contributes the product of
 * its coefficients if it has no collider (it never goes forward then back).
 * `paths` come from CausalGraph.undirectedPaths.
 */
export function traceWright(paths, edges) {
  const coef = new Map(edges.map((e) => [`${e.from}>${e.to}`, Number(e.coef)]));
  return paths.map((p) => {
    let collider = null;
    for (let i = 1; i < p.nodes.length - 1; i++) {
      if (p.arrows[i - 1][1] === p.nodes[i] && p.arrows[i][1] === p.nodes[i]) collider = p.nodes[i];
    }
    const product = p.arrows.reduce((s, [a, b]) => s * coef.get(`${a}>${b}`), 1);
    return { ...p, collider, contribution: collider ? 0 : product };
  });
}

// ---------- Chapter 7: front door and instruments ----------

/**
 * Front-door adjustment: P(y | do(x)) = Σ_m P(m | x) Σ_x' P(y | m, x') P(x'),
 * using only observational quantities. Latent variables in `model` are
 * marginalised away by query(), exactly as if we only had data on X, M, Y.
 */
export function frontDoor(model, X, M, Y, x) {
  const byName = new Map(model.variables.map((v) => [v.name, v]));
  const px = query(model, X);
  const pmx = query(model, M, { [X]: x });
  const out = Object.fromEntries(byName.get(Y).states.map((s) => [s, 0]));
  for (const m of byName.get(M).states) {
    for (const xp of byName.get(X).states) {
      if (px[xp] === 0 || pmx[m] === 0) continue;
      const py = query(model, Y, { [M]: m, [X]: xp });
      for (const s in out) out[s] += pmx[m] * py[s] * px[xp];
    }
  }
  return out;
}

/** Covariance-based slopes: ordinary least squares of y on x, and IV (Wald) with instrument z. */
export function ivEstimate(rows, z, x, y) {
  const mean = (k) => rows.reduce((s, d) => s + d[k], 0) / rows.length;
  const cov = (a, b) => {
    const ma = mean(a), mb = mean(b);
    return rows.reduce((s, d) => s + (d[a] - ma) * (d[b] - mb), 0) / (rows.length - 1);
  };
  return { ols: cov(x, y) / cov(x, x), iv: cov(z, y) / cov(z, x), firstStage: cov(z, x) / cov(z, z) };
}

// ---------- Chapter 8: counterfactuals ----------

/**
 * Counterfactual query in a discrete SCM where every root is exogenous and
 * every other variable is a deterministic function of its parents.
 *   1. Abduction: posterior over the roots given `evidence` (original model).
 *   2. Action: `mutilated` is the model after do(...) surgery (from Relate).
 *   3. Prediction: push each abduced world through the mutilated mechanisms.
 * Returns { state: probability } for `target`, plus the abduced worlds.
 */
export function counterfactual(original, mutilated, intervened, evidence, target) {
  const roots = original.variables.filter((v) => !v.parents.length).map((v) => v.name);
  for (const v of original.variables) {
    if (!v.parents.length) continue;
    if (v.cpt.some((p) => p > 1e-12 && p < 1 - 1e-12)) throw new Error(`${v.name} is not deterministic; add an exogenous parent`);
  }
  const byName = new Map(original.variables.map((v) => [v.name, v]));
  const ev = Object.entries(evidence).map(([n, s]) => [n, byName.get(n).states.indexOf(String(s))]);
  const worlds = new Map();
  let z = 0;
  for (const [a, p] of joint(original)) {
    if (!ev.every(([n, i]) => a[n] === i)) continue;
    const key = roots.map((r) => a[r]).join(",");
    worlds.set(key, (worlds.get(key) ?? 0) + p);
    z += p;
  }
  if (z === 0) throw new Error("evidence is impossible");
  const order = topoOrder(mutilated);
  const tVar = order.find((v) => v.name === target);
  const out = Object.fromEntries(tVar.states.map((s) => [s, 0]));
  const abduced = [];
  for (const [key, p] of worlds) {
    const rootVals = key.split(",").map(Number);
    const a = { __vars: new Map(order.map((v) => [v.name, v])) };
    for (const v of order) {
      const ri = roots.indexOf(v.name);
      if (ri >= 0 && !intervened.includes(v.name)) a[v.name] = rootVals[ri];
      else a[v.name] = v.states.findIndex((_, s) => cptLookup(v, a, s) > 0.5);
    }
    out[tVar.states[a[target]]] += p / z;
    abduced.push({ world: Object.fromEntries(roots.map((r, i) => [r, byName.get(r).states[rootVals[i]]])), weight: p / z, outcome: tVar.states[a[target]] });
  }
  return { distribution: out, worlds: abduced };
}

/**
 * Linear SCM counterfactual: each variable = intercept + Σ coef·parent + U.
 * Abduction recovers every U from one fully observed unit; action fixes the
 * intervened variables; prediction recomputes the rest with the same U.
 */
export function linearCounterfactual(model, observed, intervention) {
  const order = topoOrder({ variables: model.variables.map((v) => ({ ...v, parents: [], graphParents: incoming(model, v.name).map((e) => e.from) })) });
  const structural = (v, vals) => (v.intercept ?? 0) + incoming(model, v.name).reduce((s, e) => s + e.coef * vals[e.from], 0);
  const U = {};
  for (const v of order) U[v.name] = observed[v.name] - structural(v, observed);
  const cf = {};
  for (const v of order) cf[v.name] = v.name in intervention ? intervention[v.name] : structural(v, cf) + U[v.name];
  return { U, counterfactual: cf };
}

// ---------- Chapter 9: mediation ----------

/**
 * Pearl's mediation formula (no unmeasured confounding of X–M, X–Y or M–Y):
 *   TE  = Σ_m P(y|x1,m)P(m|x1) − Σ_m P(y|x0,m)P(m|x0)
 *   NDE = Σ_m [P(y|x1,m) − P(y|x0,m)] P(m|x0)
 *   NIE = Σ_m P(y|x0,m) [P(m|x1) − P(m|x0)]
 * Also returns controlled direct effects, one per mediator value.
 */
export function mediation(model, X, M, Y, x0, x1, y) {
  const mStates = model.variables.find((v) => v.name === M).states;
  const pm0 = query(model, M, { [X]: x0 }), pm1 = query(model, M, { [X]: x1 });
  const py = (x, m) => query(model, Y, { [X]: x, [M]: m })[y];
  let te = 0, nde = 0, nie = 0, nieAt1 = 0;
  const cde = {};
  for (const m of mStates) {
    te += py(x1, m) * pm1[m] - py(x0, m) * pm0[m];
    nde += (py(x1, m) - py(x0, m)) * pm0[m];
    nie += py(x0, m) * (pm1[m] - pm0[m]);
    nieAt1 += py(x1, m) * (pm1[m] - pm0[m]);
    cde[m] = py(x1, m) - py(x0, m);
  }
  return { te, nde, nie, nieAt1, cde };
}

// ---------- Chapter 3: belief propagation ----------

/**
 * Sum-product message passing on the factor graph (one factor per CPT).
 * Flooding schedule: every message updates once per iteration. Returns the
 * beliefs (normalised) after each iteration, starting from iteration 0.
 * Exact on polytrees once messages have crossed the graph; approximate
 * ("loopy") when the graph has undirected cycles.
 */
export function beliefPropagation(model, evidence = {}, iterations = 12) {
  const vars = model.variables;
  const byName = new Map(vars.map((v) => [v.name, v]));
  const k = (n) => byName.get(n).states.length;
  const factors = vars.map((v) => ({ v, scope: [...v.parents, v.name] }));
  const indicator = (n) => {
    const s = evidence[n];
    const i = s == null ? -1 : byName.get(n).states.indexOf(String(s));
    return byName.get(n).states.map((_, j) => (i < 0 || i === j ? 1 : 0));
  };
  const norm = (a) => {
    const z = a.reduce((x, y) => x + y, 0);
    return z > 0 ? a.map((x) => x / z) : a.map(() => 1 / a.length);
  };
  const fval = (f, idx) => {
    let offset = 0;
    for (let i = 0; i < f.v.parents.length; i++) offset = offset * k(f.scope[i]) + idx[i];
    return f.v.cpt[offset * k(f.v.name) + idx[idx.length - 1]];
  };
  const assignments = (scope) => scope.reduce((acc, n) => acc.flatMap((a) => Array.from({ length: k(n) }, (_, s) => [...a, s])), [[]]);
  const varFactors = new Map(vars.map((v) => [v.name, factors.map((f, i) => (f.scope.includes(v.name) ? i : -1)).filter((i) => i >= 0)]));
  const ones = (n) => new Array(k(n)).fill(1);
  let f2v = factors.map((f) => Object.fromEntries(f.scope.map((n) => [n, ones(n)])));
  const beliefs = () =>
    Object.fromEntries(vars.map((v) => {
      let b = indicator(v.name);
      for (const fi of varFactors.get(v.name)) b = b.map((x, s) => x * f2v[fi][v.name][s]);
      return [v.name, Object.fromEntries(norm(b).map((p, s) => [v.states[s], p]))];
    }));
  const history = [beliefs()];
  for (let it = 0; it < iterations; it++) {
    const v2f = factors.map((f, fi) => Object.fromEntries(f.scope.map((n) => {
      let m = indicator(n);
      for (const g of varFactors.get(n)) if (g !== fi) m = m.map((x, s) => x * f2v[g][n][s]);
      return [n, norm(m)];
    })));
    f2v = factors.map((f, fi) => {
      const out = Object.fromEntries(f.scope.map((n) => [n, new Array(k(n)).fill(0)]));
      for (const idx of assignments(f.scope)) {
        const val = fval(f, idx);
        if (val === 0) continue;
        f.scope.forEach((n, i) => {
          let prod = val;
          f.scope.forEach((u, j) => { if (j !== i) prod *= v2f[fi][u][idx[j]]; });
          out[n][idx[i]] += prod;
        });
      }
      for (const n of f.scope) out[n] = norm(out[n]);
      return out;
    });
    history.push(beliefs());
  }
  return history;
}

/** Posterior of Bayes' billiard ball after k of n balls land to its left: Beta(k+1, n−k+1). */
export function betaDensity(a, b, x) {
  if (x <= 0 || x >= 1) return 0;
  const lgamma = (z) => {
    const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lgamma(1 - z);
    z -= 1;
    let s = c[0];
    for (let i = 1; i < g + 2; i++) s += c[i] / (z + i);
    const t = z + g + 0.5;
    return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(s);
  };
  return Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + (a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x));
}
