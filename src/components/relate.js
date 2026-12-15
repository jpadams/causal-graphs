// Browser entry point: initialise Relate once, hand out fresh CausalGraphs.
import { FileAttachment } from "observablehq:stdlib";
import init, { RelateDb } from "@relate/relate-wasm";
import { CausalGraph } from "../lib/graph.js";

const ready = init({ module_or_path: FileAttachment("../data/relate_bg.wasm").href });

/** A new in-memory Relate graph, loaded with `model`. */
export async function causalGraph(model) {
  await ready;
  return new CausalGraph(RelateDb).load(model);
}
