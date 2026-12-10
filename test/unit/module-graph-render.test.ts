// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { make } from "../../src/index.js";
import { addLegend } from "../../src/layout/legend.js";
import { layoutDiagram } from "../../src/layout/index.js";
import { layoutModuleGraph } from "../../src/layout/module-graph.js";
import { buildModuleGraph, moduleGraphSchema } from "../../src/model/module-graph.js";
import { DIAGRAM_TYPES, validateDiagram } from "../../src/model/index.js";
import { ROLES } from "../../src/render/roles.js";
import { renderHtml } from "../../src/render/html.js";
import { renderSvg } from "../../src/render/svg.js";
import type { Scene } from "../../src/scene.js";

// Markup pinned here (module-graph = architecture-style cards, so no new notation but the cycle cue):
// - a module card is `<g class="t-node ..." data-id>`; the cards of an import cycle also carry
//   class `t-cycle` and a heavier outline; an import is a `t-edge t-edge-sync` path with an arrowhead
//   at the imported end, cycle imports also carry `t-cycle` and are dashed AND heavier (never color alone);
// - theme roles are accent/bg/surface/text/muted: there is no warning role, so the cue is dash + weight;
// - the legend ("Import", plus "Import cycle") exists only when the diagram has a cycle;
// - the viewer card of a cycle module is the scene node `detail`; Flow is on, like architecture.
const raw = JSON.parse(
  readFileSync(new URL("../../examples/module-graph.json", import.meta.url), "utf8"),
);
const plainRaw = {
  type: "module-graph",
  title: "Flat",
  modules: [{ id: "a", imports: ["b"] }, { id: "b", imports: ["c"] }, { id: "c" }],
};
const loop3 = {
  type: "module-graph",
  title: "Loop",
  modules: [
    { id: "a", imports: ["b"] },
    { id: "b", imports: ["c"] },
    { id: "c", imports: ["a"] },
  ],
};

// Built directly (not through validateDiagram) so the render tests run before registration.
async function sceneOf(input: object): Promise<Scene> {
  const { diagram } = buildModuleGraph(moduleGraphSchema.parse(input));
  return layoutModuleGraph(diagram!);
}
const scene = await sceneOf(raw);
const plainScene = await sceneOf(plainRaw);
const svg = renderSvg(addLegend(scene));
const plainSvg = renderSvg(addLegend(plainScene));

const plain = (s: string) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const nodeTag = (s: string, id: string) =>
  new RegExp(`<g class="([^"]*)" data-id="${id}"`).exec(s)![1]!;
const edgeTag = (s: string, from: string, to: string) =>
  new RegExp(`<path class="([^"]*)" data-from="${from}" data-to="${to}"([^>]*)>`).exec(s)!;
// CSS rules of the stylesheet whose selector contains every given fragment.
const rules = (s: string, ...frags: string[]) =>
  [...s.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .filter((m) => frags.every((f) => m[1]!.includes(f)))
    .map((m) => m[2]!);
const rulesExact = (s: string, selector: string) =>
  [...s.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .filter((m) => m[1]!.trim() === selector)
    .map((m) => m[2]!);
const px = (decls: string[], prop: string) =>
  decls.map((d) => new RegExp(`${prop}:\\s*([0-9.]+)`).exec(d)?.[1]).find((v) => v !== undefined);

describe("module-graph registration", () => {
  it("lists module-graph as a diagram type", () => {
    expect(DIAGRAM_TYPES).toContain("module-graph");
  });

  it("validates the example with only the import-cycle warning", () => {
    const r = validateDiagram(raw);
    expect(r.issues.map((i) => i.code)).toEqual(["module-graph/import-cycle"]);
    expect(r.diagram?.type).toBe("module-graph");
  });

  it("lays out through layoutDiagram", async () => {
    const { diagram: d } = validateDiagram(raw);
    const s = await layoutDiagram(d!);
    expect(s.type).toBe("module-graph");
    expect(s.nodes).toHaveLength(4);
    expect(s.edges).toHaveLength(6);
  });
});

describe("module-graph render: cycle cue is not color alone", () => {
  it("marks exactly the cycle modules with t-cycle", () => {
    for (const id of ["orders", "billing"])
      expect(nodeTag(svg, id).split(" ")).toContain("t-cycle");
    for (const id of ["web", "util"]) expect(nodeTag(svg, id).split(" ")).not.toContain("t-cycle");
  });

  it("draws a cycle module with a heavier outline than a plain one", () => {
    const base = px(rulesExact(svg, ".t-node-box"), "stroke-width");
    const cyc = px(rules(svg, ".t-cycle", ".t-node-box"), "stroke-width");
    expect(base).toBeDefined();
    expect(cyc, "no .t-cycle .t-node-box stroke-width rule").toBeDefined();
    expect(Number(cyc)).toBeGreaterThan(Number(base));
  });

  it("outlines a cycle module in a theme role, not the plain card border", () => {
    const decls = rules(svg, ".t-cycle", ".t-node-box").join(" ");
    expect(decls).toMatch(/stroke:\s*var\(--t-(text|muted|accent)\b/);
    expect(decls).not.toContain("card-stroke");
    expect(rulesExact(svg, ".t-node-box").join(" ")).toContain("card-stroke");
  });

  it("draws the cycle imports dashed and heavier than a normal import", () => {
    expect(edgeTag(svg, "orders", "billing")[1]!.split(" ")).toContain("t-cycle");
    const decls = rules(svg, ".t-edge", ".t-cycle");
    expect(decls.some((d) => /stroke-dasharray:\s*[0-9]/.test(d))).toBe(true);
    expect(Number(px(decls, "stroke-width"))).toBeGreaterThan(
      Number(px(rulesExact(svg, ".t-edge"), "stroke-width")),
    );
  });

  it("flags both cycle edges and no other edge", () => {
    for (const [a, b] of [
      ["orders", "billing"],
      ["billing", "orders"],
    ] as const)
      expect(edgeTag(svg, a, b)[1]!.split(" ")).toContain("t-cycle");
    for (const [a, b] of [
      ["web", "orders"],
      ["web", "util"],
      ["orders", "util"],
      ["billing", "util"],
    ] as const)
      expect(edgeTag(svg, a, b)[1]!.split(" ")).not.toContain("t-cycle");
  });

  it("adds no warning color or theme role (S17)", () => {
    expect(rules(svg, ".t-cycle").length).toBeGreaterThan(0);
    const css = rules(svg, ".t-cycle").join("\n");
    expect(css).not.toMatch(/warn|danger|error|alert/i);
    expect(ROLES).toEqual(["accent", "bg", "surface", "text", "muted"]);
  });
});

describe("module-graph render: normal imports", () => {
  it("draws a plain import as a solid arrow ending at the imported module", () => {
    const e = edgeTag(svg, "web", "orders");
    expect(e[1]).toBe("t-edge t-edge-sync");
    expect(e[2]).toContain('marker-end="url(#t-arrowhead)"');
    expect(e[2]).not.toContain("marker-start");
  });

  it("keeps the arrowhead on a cycle import too", () => {
    expect(edgeTag(svg, "billing", "orders")[2]).toContain("marker-end=");
  });

  it("marks nothing as a cycle when there is no cycle", () => {
    expect(plainSvg).not.toMatch(/class="[^"]*t-cycle/);
  });

  it("writes the card label and the note", () => {
    expect(plain(svg)).toContain("domain/billing");
    expect(plain(svg)).toContain("Reads order totals");
  });
});

describe("module-graph legend (only when a cycle exists)", () => {
  const legendLabels = (s: Scene) =>
    (addLegend(s).legend ?? []).map((i) => i.label.lines.join(" "));

  it("shows exactly Import and Import cycle when the diagram has a cycle", async () => {
    expect(legendLabels(scene)).toEqual(["Import", "Import cycle"]);
    expect(legendLabels(await sceneOf(loop3))).toEqual(["Import", "Import cycle"]);
    expect(svg).toContain('<g class="t-legend">');
  });

  it("draws the cycle swatch with the same dashed + heavy cue as the cycle imports", () => {
    const items = [...svg.matchAll(/<g class="(t-legend-item[^"]*)">(.*?)<\/g>/gs)];
    expect(items).toHaveLength(2);
    expect(items[0]![2]).not.toContain("t-cycle");
    expect(items[1]![1]! + items[1]![2]!).toContain("t-cycle");
  });

  it("has no legend and keeps the scene height without a cycle", () => {
    expect(addLegend(plainScene).legend).toBeUndefined();
    expect(addLegend(plainScene).height).toBe(plainScene.height);
    expect(plainSvg).not.toContain('<g class="t-legend">');
  });

  it("grows the scene by the legend only when there is a cycle", () => {
    expect(addLegend(scene).height).toBeGreaterThan(scene.height);
  });
});

describe("module-graph viewer text", () => {
  const detailOf = (s: Scene, id: string) => s.nodes.find((n) => n.id === id)!.detail;

  it("tells each cycle module the loop, in declaration order, closing on itself", () => {
    expect(detailOf(scene, "orders")).toContain(
      "Part of an import cycle: orders -> billing -> orders.",
    );
    expect(detailOf(scene, "billing")).toContain(
      "Part of an import cycle: orders -> billing -> orders.",
    );
  });

  it("states a three-module cycle in full", async () => {
    const s = await sceneOf(loop3);
    for (const id of ["a", "b", "c"])
      expect(detailOf(s, id), id).toBe("Part of an import cycle: a -> b -> c -> a.");
  });

  it("keeps the module note in the card of a cycle module", () => {
    expect(detailOf(scene, "billing")).toContain("Reads order totals");
  });

  it("gives modules outside a cycle no cycle text", () => {
    for (const id of ["web", "util"])
      expect(detailOf(scene, id) ?? "").not.toContain("import cycle");
    expect(plainScene.nodes.every((n) => n.detail === undefined)).toBe(true);
  });

  it("embeds the card text in the html viewer", () => {
    const html = renderHtml(scene);
    const json = /<script[^>]*id="trazo-detail"[^>]*>(.*?)<\/script>/s.exec(html)![1]!;
    expect(JSON.parse(json).orders).toContain(
      "Part of an import cycle: orders -> billing -> orders.",
    );
  });
});

describe("module-graph html", () => {
  it("keeps the Flow toggle, like architecture (imports are directed edges)", async () => {
    const r = (await make(JSON.stringify(raw))) as { html: string };
    expect(r.html).toContain('id="flow"');
  });

  it("makes the page with the cycle styles", async () => {
    const r = (await make(JSON.stringify(raw))) as { html: string };
    expect(r.html).toContain("t-cycle");
    expect(r.html).toContain("Import cycle");
  });
});
