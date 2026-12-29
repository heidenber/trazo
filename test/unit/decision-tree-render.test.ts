// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { make } from "../../src/index.js";
import { addLegend } from "../../src/layout/legend.js";
import { layoutDiagram } from "../../src/layout/index.js";
import { layoutDecisionTree } from "../../src/layout/decision-tree.js";
import { buildDecisionTree, decisionTreeSchema } from "../../src/model/decision-tree.js";
import { DIAGRAM_TYPES, validateDiagram } from "../../src/model/index.js";
import { renderSvg } from "../../src/render/svg.js";

// Markup pinned here:
// - a node is `<g class="t-node ..." data-id>`: a decision holds a `<rect`, a chance a `<circle`
//   or `<ellipse` (no rect), an outcome a `<polygon` (no rect, circle or ellipse) and the class
//   `t-shape-triangle-<right|down>`; an outcome's value is its muted `t-node-note` subtitle;
// - an edge label is the shared `<g class="t-edge-label" data-edge>` with its `t-label-bg` pill
//   behind the `t-label` text; connectors are plain `t-edge` paths without arrowheads;
// - the legend has one item per kind used: a rect, a circle and a triangle glyph.
const raw = JSON.parse(
  readFileSync(new URL("../../examples/decision-tree.json", import.meta.url), "utf8"),
);

let svg = "";
const textOf = (s: string, cls: string) =>
  [...s.matchAll(new RegExp(`<text[^>]*class="[^"]*${cls}[^"]*"[^>]*>(.*?)</text>`, "gs"))].map(
    (m) => m[1]!.replace(/<[^>]+>/g, "").trim(),
  );
const rules = (s: string, ...frags: string[]) =>
  [...s.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .filter((m) => frags.every((f) => m[1]!.includes(f)))
    .map((m) => m[2]!);
const cardOf = (s: string, id: string) => {
  const m = new RegExp(`<g class="t-node[^"]*" data-id="${id}"[\\s\\S]*?</g>`).exec(s);
  expect(m, `no node ${id} in the svg`).not.toBeNull();
  return m![0];
};
const labelGroups = (s: string) =>
  [...s.matchAll(/<g class="t-edge-label" data-edge="[^"]+">[\s\S]*?<\/g>/g)].map((m) => m[0]);

async function scene(input: object) {
  const { diagram } = buildDecisionTree(decisionTreeSchema.parse(input));
  expect(diagram, "buildDecisionTree returned no diagram").toBeDefined();
  return layoutDecisionTree(diagram!);
}

describe("decision-tree registration", () => {
  it("lists decision-tree as a diagram type, after fault-tree", () => {
    expect(DIAGRAM_TYPES).toContain("decision-tree");
    expect(DIAGRAM_TYPES.indexOf("decision-tree" as never)).toBe(
      DIAGRAM_TYPES.indexOf("fault-tree") + 1,
    );
  });

  it("validates the example with no issues", () => {
    const r = validateDiagram(raw);
    expect(r.issues).toEqual([]);
    expect(r.diagram?.type).toBe("decision-tree");
  });

  it("lays out through layoutDiagram: 9 nodes, 8 labelled connectors", async () => {
    const { diagram } = validateDiagram(raw);
    expect(diagram).toBeDefined();
    const s = await layoutDiagram(diagram!);
    expect(s.type).toBe("decision-tree");
    expect(s.nodes).toHaveLength(9);
    expect(s.edges).toHaveLength(8);
    expect(s.edges.filter((e) => e.label)).toHaveLength(8);
  });
});

for (const direction of ["right", "down"] as const) {
  describe(`decision-tree render, direction ${direction}`, () => {
    beforeEach(async () => {
      svg = renderSvg(addLegend(await scene({ ...raw, direction })));
    });

    it("draws one node per node and one connector per link, without arrowheads", () => {
      expect(svg.match(/<g class="t-node[^"]*" data-id=/g) ?? []).toHaveLength(9);
      expect(svg.match(/<path class="t-edge/g) ?? []).toHaveLength(8);
      expect(svg).not.toContain("marker-end");
    });

    it("draws decisions as rectangles, chances as circles, outcomes as triangles", () => {
      for (const id of ["launch", "wait"]) expect(cardOf(svg, id), id).toContain("<rect");
      expect(cardOf(svg, "now")).toMatch(/<(circle|ellipse)/);
      expect(cardOf(svg, "now")).not.toContain("<rect");
      for (const id of ["strong", "modest", "weak", "features", "asis", "cancel"]) {
        const g = cardOf(svg, id);
        expect(g, id).toContain("<polygon");
        expect(g, id).toContain(`t-shape-triangle-${direction}`);
        expect(g, id).not.toMatch(/<(rect|circle|ellipse)/);
      }
    });

    it("writes each branch label on its connector, over a backing pill like other edge labels", () => {
      const groups = labelGroups(svg);
      expect(groups).toHaveLength(8);
      for (const g of groups) {
        expect(g).toContain('class="t-label-bg"');
        expect(g).toMatch(/<text[^>]*class="[^"]*t-label[^"]*"/);
      }
      expect(textOf(svg, "t-label")).toEqual([
        "Launch now",
        "p = 0.5",
        "p = 0.3",
        "p = 0.2",
        "Wait a quarter",
        "Build them",
        "Ship as is",
        "Cancel",
      ]);
      expect(rules(svg, ".t-label-bg").join(" ")).toMatch(/fill:\s*var\(--t-/);
    });

    it("writes each value as a muted subtitle on the outcomes only", () => {
      expect(textOf(svg, "t-node-note")).toEqual([
        "+$900k",
        "+$250k",
        "-$300k",
        "+$450k",
        "+$200k",
        "-$50k",
      ]);
      expect(cardOf(svg, "strong")).toContain("+$900k");
      expect(cardOf(svg, "launch")).not.toContain("t-node-note");
      expect(cardOf(svg, "now")).not.toContain("t-node-note");
      expect(rules(svg, ".t-node-note").join(" ")).toMatch(/var\(--t-muted\b/);
    });

    it("draws the legend: decision, chance, outcome", () => {
      expect(svg).toContain('<g class="t-legend">');
      expect(textOf(svg, "t-legend-label")).toEqual(["Decision", "Chance", "Outcome"]);
      const items = svg.slice(svg.indexOf('<g class="t-legend">')).split('<g class="t-legend-item');
      expect(items).toHaveLength(4);
      expect(items[1]).toContain("<rect");
      expect(items[2]).toMatch(/<(circle|ellipse)/);
      expect(items[3]).toContain("<polygon");
      // The outcome glyph is line art like the triangles in the diagram.
      expect(items[3]).toMatch(/class="t-shape-triangle-right"[^>]*>\s*<polygon/);
      for (const i of items.slice(1)) expect(i).not.toContain("data-id");
    });
  });
}

describe("decision-tree render: determinism and only what the diagram uses", () => {
  it("makes byte-identical html twice", async () => {
    const text = JSON.stringify(raw);
    const first = await make(text);
    const second = await make(text);
    expect(first.ok).toBe(true);
    expect(first.html).toContain("t-shape-triangle-right");
    expect(first.html).toBe(second.html);
  });

  it("draws no branch label for a branch without an edge, and a two-item legend", async () => {
    const out = renderSvg(
      addLegend(
        await scene({
          type: "decision-tree",
          title: "T",
          root: {
            id: "a",
            kind: "decision",
            label: "A",
            children: [
              { id: "b", kind: "outcome", label: "B" },
              { id: "c", kind: "outcome", label: "C" },
            ],
          },
        }),
      ),
    );
    expect(out.match(/<g class="t-node[^"]*" data-id=/g) ?? []).toHaveLength(3);
    expect(labelGroups(out)).toEqual([]);
    expect(textOf(out, "t-legend-label")).toEqual(["Decision", "Outcome"]);
  });
});

// Connectors, and the new triangle, use the connector stroke variable in every theme (lesson of U5).
describe("decision-tree render: triangle strokes look like connectors", () => {
  const rule = (s: string, selector: string) =>
    [...s.matchAll(/([^{}]+)\{([^}]*)\}/g)]
      .filter((m) => m[1]!.split(",").some((x) => x.trim() === selector))
      .map((m) => m[2]!)
      .join(" ");

  it("has a stroke rule for the triangle that uses the same colour variable as the edge", async () => {
    const r = await make(JSON.stringify(raw));
    expect(r.ok).toBe(true);
    const edge = /stroke:\s*(var\(--t-edge\b[^;]*\))/.exec(rule(r.html!, ".t-edge"))?.[1];
    expect(edge, "the connector stroke").toBeDefined();
    const tri = rules(r.html!, ".t-shape-triangle-right").join(" ");
    expect(tri, "a rule for the triangle").not.toBe("");
    expect(tri).toContain(`stroke: ${edge}`);
  });
});
