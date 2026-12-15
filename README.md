# The Book of Why — a graph notebook

An interactive companion to Pearl & Mackenzie's *The Book of Why*. Each causal
model is a property graph in **Relate** (`@relate/relate-wasm`), an embedded
Cypher database running in the browser through WebAssembly. Pages are
[Observable Framework](https://observablehq.com/framework/) notebooks.

```
npm install
npm run dev      # http://127.0.0.1:3000
npm test         # inference and graph-surgery checks, run in Node against the same WASM
npm run build    # static site in dist/
```

Pushing to `main` runs the tests, builds the site, and deploys it to GitHub Pages (`.github/workflows/deploy.yml`).

## Layout

| Path | What |
|---|---|
| `src/lib/graph.js` | `CausalGraph`: load a model into Relate; `intervene()` = do(X) as surgery inside a rolled-back transaction; back-door paths, colliders, d-separation per path |
| `src/lib/infer.js` | Exact inference by enumeration, back-door and front-door adjustment, IV, counterfactuals, mediation, belief propagation, linear SEM / Wright path tracing |
| `src/lib/models.js` | The book's examples as seed data (hand-placed node positions) |
| `src/components/` | Browser glue: Relate init, SVG DAG renderer, `bnExplorer` (click to observe or intervene, live posterior bars), `scrubber` (play/step), Cypher cells, verdict rows |
| `src/data/` | Galton's family heights (HistData `GaltonFamilies`); `relate_bg.wasm.sh` serves the WASM from `node_modules` |
| `src/chapters/` | One page per chapter (2, 3, 6, 7, 8, 9) |

## Graph model

```cypher
(:Variable {name, label, states, cpt, parents, x, y, latent})-[:CAUSES {coef}]->(:Variable)
```

The CPT is a flat list: parents in `parents` order, with the variable's own state varying fastest.

`do(X = x)` deletes every `CAUSES` edge into X and replaces X's CPT with a
point mass at x, inside `db.begin()` … `db.rollback()`.

## Data provenance

Real data, checked against a source:
- Kidney stones: Charig et al., *BMJ* 292 (1986): 879–882.
- Galton: a transcription of Galton's notebook (Shipley 2001; Hanley 2004), via R `HistData::GaltonFamilies`.
- Cholera: Snow, *On the Mode of Communication of Cholera*, 2nd ed. (1855), Table IX.
- Berkeley admissions, 1973: Bickel, Hammel & O'Connell, *Science* (1975), via R `datasets::UCBAdmissions`.

Illustrative, and labelled that way on the pages:
- Wright (1920) and Burks (1926/28): the diagrams' structure only, with coefficients the user sets. Their published estimates haven't been checked.
- Chapter 3 throughout: the Holmes alarm network (adapted from the classic example), the sprinkler network, and the test, luggage and junction numbers. The billiard table is simulated.
- The front-door smoking/tar/gene probabilities, the Snow IV coefficients, the Berkson probabilities, the nervous rifleman, and the salary coefficients.
