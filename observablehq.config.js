export default {
  title: "The Book of Why — a graph notebook",
  style: "style.css",
  root: "src",
  pages: [
    { name: "Ch. 2 · From Galton to Wright", path: "/chapters/02-galton-wright" },
    { name: "Ch. 3 · Bayes meets Holmes", path: "/chapters/03-bayes" },
    { name: "Ch. 6 · Paradoxes", path: "/chapters/06-paradoxes" },
    { name: "Ch. 7 · Beyond adjustment", path: "/chapters/07-do-calculus" },
    { name: "Ch. 8 · Counterfactuals", path: "/chapters/08-counterfactuals" },
    { name: "Ch. 9 · Mediation", path: "/chapters/09-mediation" }
  ],
  head: '<link rel="icon" href="data:,">',
  footer: "Built with Relate (Cypher in WebAssembly) and Observable Framework. A companion to Pearl &amp; Mackenzie, <i>The Book of Why</i> (2018).",
  toc: true,
  pager: true,
  search: false
};
