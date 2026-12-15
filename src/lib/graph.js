// Thin wrapper over a Relate RelateDb handle, plus causal-graph helpers.
// Environment-agnostic: callers pass an already-initialised RelateDb class,
// so the same code runs in the browser (async init) and in node --test (initSync).

/** do(X = x): cut the arrows into X, make its mechanism a point mass on x. */
export const INTERVENE_CYPHER = `MATCH (v:Variable {name: $name})
OPTIONAL MATCH ()-[r:CAUSES]->(v)
DELETE r
WITH DISTINCT v
SET v.parents = [],
    v.cpt = [s IN v.states | CASE WHEN s = $value THEN 1.0 ELSE 0.0 END],
    v.doValue = $value`;

/** Simple paths between $a and $b, ignoring arrow direction (no node visited twice). */
export const pathsCypher = (maxLen = 6) => `MATCH p = (:Variable {name: $a})-[:CAUSES*1..${maxLen | 0}]-(:Variable {name: $b})
WITH p, [n IN nodes(p) | n.name] AS ns
WHERE size(ns) = size(reduce(acc = [], n IN ns | CASE WHEN n IN acc THEN acc ELSE acc + n END))
RETURN ns AS nodes,
       [r IN relationships(p) | [startNode(r).name, endNode(r).name]] AS arrows`;

export class CausalGraph {
  constructor(RelateDb) {
    this.db = new RelateDb();
  }

  /** Run one Cypher statement; return rows, or throw on an error envelope. */
  run(cypher, params) {
    const env = JSON.parse(this.db.execute(cypher, params ? JSON.stringify(params) : null));
    if (env.error) throw new Error(`${env.error}\n  in: ${cypher.trim().slice(0, 120)}`);
    return env.rows;
  }

  /**
   * Load a model: { variables: [{name, states, cpt?, x, y, label?, latent?}],
   *                 edges: [[from, to, coef?], ...] }.
   * CPT layout: a flat list, parents in `parents` order, the variable's own
   * state varying fastest. With no parents it is just the prior.
   */
  load(model) {
    this.run("MATCH (n) DETACH DELETE n");
    this.run(
      `UNWIND $vs AS v
       CREATE (:Variable {name: v.name, label: coalesce(v.label, v.name),
               states: coalesce(v.states, []), cpt: coalesce(v.cpt, []),
               parents: coalesce(v.parents, []), x: v.x, y: v.y, intercept: coalesce(v.intercept, 0.0),
               latent: coalesce(v.latent, false)})`,
      { vs: model.variables }
    );
    this.run(
      `UNWIND $es AS e
       MATCH (a:Variable {name: e[0]}), (b:Variable {name: e[1]})
       CREATE (a)-[:CAUSES {coef: e[2]}]->(b)`,
      { es: model.edges.map(([a, b, c]) => [a, b, c ?? null]) }
    );
    return this;
  }

  /** Plain JS snapshot of the graph (what the renderer and inference use). */
  snapshot() {
    const variables = this.run(
      `MATCH (v:Variable)
       OPTIONAL MATCH (p:Variable)-[:CAUSES]->(v)
       WITH v, collect(p.name) AS graphParents
       RETURN v.name AS name, v.label AS label, v.states AS states, v.cpt AS cpt,
              v.parents AS parents, graphParents, v.x AS x, v.y AS y, v.latent AS latent,
              v.intercept AS intercept
       ORDER BY name`
    );
    const edges = this.run(
      `MATCH (a:Variable)-[r:CAUSES]->(b:Variable)
       RETURN a.name AS from, b.name AS to, r.coef AS coef ORDER BY from, to`
    );
    return { variables, edges };
  }

  /**
   * Run `fn` inside a transaction that is always rolled back, so the stored
   * graph never changes: the same pattern as a what-if on a live Neo4j graph.
   */
  hypothetically(fn) {
    this.db.begin();
    try {
      return fn(this);
    } finally {
      this.db.rollback();
    }
  }

  /**
   * Pearl's do(X = x) as graph surgery: cut every arrow into X and replace
   * X's mechanism with a point mass on state x. Returns the surgically
   * altered model as a snapshot, then rolls back. `assignments` maps
   * variable name to state (or to a number, for linear models).
   */
  intervene(assignments) {
    return this.hypothetically((g) => {
      for (const [name, value] of Object.entries(assignments)) {
        g.run(INTERVENE_CYPHER, { name, value: String(value) });
      }
      return g.snapshot();
    });
  }

  /** Every simple path between a and b, ignoring arrow direction. */
  undirectedPaths(a, b, maxLen = 6) {
    return this.run(pathsCypher(maxLen), { a, b });
  }

  /** Back-door paths from x to y: paths that start with an arrow INTO x. */
  backdoorPaths(x, y, maxLen = 6) {
    return this.undirectedPaths(x, y, maxLen).filter((p) => p.arrows[0][1] === x);
  }

  /** Nodes where two arrows meet head-to-head: a -> c <- b. */
  colliders() {
    return this.run(
      `MATCH (a:Variable)-[:CAUSES]->(c:Variable)<-[:CAUSES]-(b:Variable)
       WHERE a.name < b.name
       RETURN a.name AS a, c.name AS collider, b.name AS b ORDER BY collider`
    );
  }

  descendants(name) {
    return this.run(
      `MATCH (:Variable {name: $name})-[:CAUSES*1..]->(d:Variable)
       RETURN collect(DISTINCT d.name) AS ds`,
      { name }
    )[0].ds;
  }
}

/**
 * Is an undirected path blocked by conditioning set Z? (d-separation, per path)
 * A non-collider on the path blocks if it is in Z; a collider blocks unless it,
 * or one of its descendants, is in Z.
 */
export function pathBlocked(path, Z, descendantsOf) {
  const z = new Set(Z);
  for (let i = 1; i < path.nodes.length - 1; i++) {
    const node = path.nodes[i];
    const inArrow = path.arrows[i - 1];
    const outArrow = path.arrows[i];
    const isCollider = inArrow[1] === node && outArrow[1] === node;
    if (isCollider) {
      const opened = z.has(node) || descendantsOf(node).some((d) => z.has(d));
      if (!opened) return true;
    } else if (z.has(node)) {
      return true;
    }
  }
  return false;
}
