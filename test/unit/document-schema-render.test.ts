// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { make } from "../../src/index.js";
import { layoutDiagram } from "../../src/layout/index.js";
import { layoutDocumentSchema } from "../../src/layout/document-schema.js";
import { addLegend } from "../../src/layout/legend.js";
import { DIAGRAM_TYPES, validateDiagram } from "../../src/model/index.js";
import { buildDocumentSchema, documentSchemaSchema } from "../../src/model/document-schema.js";
import { renderSvg } from "../../src/render/svg.js";

// Markup pinned here (a document-schema node is the ERD table card; the only new notation is the ref):
// - a node is `<g class="t-node t-shape-table ..." data-id>` with a `t-table-head` band, the name as
//   `t-node-label`, and per field a `t-row` separator, a `t-col-name`, a muted `t-col-type` and, on a
//   required field, a muted `t-col-marks` "*";
// - a tree connector is a plain `t-edge` path with no arrowhead and no dash;
// - a ref is `<path class="t-edge ... t-dotted" data-from data-to marker-end>`; the stylesheet gives
//   `.t-edge.t-dotted` a dash pattern, and only a diagram that draws a ref carries `t-dotted`;
// - there is no legend.
const raw = JSON.parse(
  readFileSync(new URL("../../examples/document-schema.json", import.meta.url), "utf8"),
);
const noRef = structuredClone(raw);
for (const f of noRef.root.fields) delete f.ref;

let svg = "";
let plainSvg = "";
let sceneHeight = 0;
async function scene(input: object) {
  const { diagram } = buildDocumentSchema(documentSchemaSchema.parse(input));
  expect(diagram, "buildDocumentSchema returned no diagram").toBeDefined();
  return layoutDocumentSchema(diagram!);
}

const rules = (s: string, ...frags: string[]) =>
  [...s.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .filter((m) => frags.every((f) => m[1]!.includes(f)))
    .map((m) => m[2]!);
const edgeTag = (s: string, from: string, to: string) => {
  const m = new RegExp(`<path class="([^"]*)" data-from="${from}" data-to="${to}"([^>]*)>`).exec(s);
  expect(m, `no connector ${from}->${to} in the svg`).not.toBeNull();
  return m!;
};
const textOf = (s: string, cls: string) =>
  [...s.matchAll(new RegExp(`<text[^>]*class="[^"]*${cls}[^"]*"[^>]*>(.*?)</text>`, "gs"))].map(
    (m) => m[1]!.replace(/<[^>]+>/g, "").trim(),
  );
const cardOf = (s: string, id: string) => {
  const at = s.indexOf(`data-id="${id}"`);
  expect(at, `no node ${id} in the svg`).toBeGreaterThan(-1);
  const start = s.lastIndexOf('<g class="t-node', at);
  const end = s.indexOf('<g class="t-node', at);
  return s.slice(start, end === -1 ? undefined : end);
};

describe("document-schema registration", () => {
  it("lists document-schema as a diagram type, after decision-tree", () => {
    expect(DIAGRAM_TYPES).toContain("document-schema");
    expect(DIAGRAM_TYPES.indexOf("document-schema" as never)).toBe(
      DIAGRAM_TYPES.indexOf("decision-tree") + 1,
    );
  });

  it("validates the example with no issues", () => {
    const r = validateDiagram(raw);
    expect(r.issues).toEqual([]);
    expect(r.diagram?.type).toBe("document-schema");
  });

  it("lays out through layoutDiagram: 6 cards, 5 tree connectors and 1 ref", async () => {
    const { diagram } = validateDiagram(raw);
    expect(diagram).toBeDefined();
    const s = await layoutDiagram(diagram!);
    expect(s.type).toBe("document-schema");
    expect(s.nodes).toHaveLength(6);
    expect(s.edges).toHaveLength(6);
    expect(s.edges.filter((e) => e.dotted)).toHaveLength(1);
  });
});

for (const direction of ["right", "down"] as const) {
  describe(`document-schema render, direction ${direction}`, () => {
    beforeEach(async () => {
      const s = await scene({ ...raw, direction });
      svg = renderSvg(addLegend(s));
      sceneHeight = s.height;
      plainSvg = renderSvg(addLegend(await scene({ ...noRef, direction })));
    });

    it("draws one table card per node, each with a header band and its name", () => {
      expect(svg.match(/<g class="t-node[^"]*" data-id=/g) ?? []).toHaveLength(6);
      expect(svg.match(/<g class="t-node[^"]*t-shape-table/g) ?? []).toHaveLength(6);
      expect(svg.match(/<path class="t-table-head"/g) ?? []).toHaveLength(6);
      expect(textOf(svg, "t-node-label")).toEqual([
        "Order",
        "Customer",
        "Address",
        "Item",
        "Gift wrap",
        "Payment",
      ]);
    });

    it("draws one row per field, with its name and type, in document order", () => {
      expect(svg.match(/<line class="t-row"/g) ?? []).toHaveLength(23);
      const names = textOf(svg, "t-col-name");
      expect(names).toHaveLength(23);
      expect(names.slice(0, 8)).toEqual([
        "_id",
        "status",
        "placedAt",
        "shippingTo",
        "couponCode",
        "customer",
        "items",
        "payment",
      ]);
      expect(textOf(svg, "t-col-type")).toHaveLength(23);
      expect(textOf(svg, "t-col-type").slice(0, 3)).toEqual(["string", "string", "datetime"]);
      expect(textOf(cardOf(svg, "gift"), "t-col-name")).toEqual(["message", "color"]);
    });

    it("draws the type muted, in the muted theme role", () => {
      expect(rules(svg, ".t-col-type").join(" ")).toMatch(/var\(--t-muted\b/);
      expect(rules(svg, ".t-col-marks").join(" ")).toMatch(/var\(--t-muted\b/);
    });

    it("marks required fields with * and no other field", () => {
      expect(textOf(svg, "t-col-marks")).toEqual(Array(15).fill("*"));
      expect(textOf(cardOf(svg, "gift"), "t-col-marks")).toEqual([]);
      expect(textOf(cardOf(svg, "payment"), "t-col-marks")).toEqual(["*"]);
    });

    it("draws a tree connector in the connector stroke, solid and without an arrowhead", () => {
      expect(svg.match(/<path class="t-edge /g) ?? []).toHaveLength(6);
      for (const [from, to] of [
        ["order", "customer"],
        ["order", "item"],
        ["order", "payment"],
        ["customer", "address"],
        ["item", "gift"],
      ] as const) {
        const e = edgeTag(svg, from, to);
        expect(e[1]!.split(" ")).not.toContain("t-dotted");
        expect(e[2]).not.toContain("marker-end");
        expect(e[2]).not.toContain("stroke-dasharray");
      }
      expect(rules(svg, ".t-edge").join(" ")).toMatch(/stroke:\s*var\(--t-edge/);
    });

    it("draws the ref dashed, with an arrowhead, and only that link", () => {
      const e = edgeTag(svg, "order", "address");
      expect(e[1]!.split(" ")).toContain("t-dotted");
      expect(e[2]).toContain("marker-end");
      expect(
        rules(svg, ".t-edge", ".t-dotted").some((d) => /stroke-dasharray:\s*[0-9]/.test(d)),
      ).toBe(true);
      expect(svg.match(/<path class="t-edge[^"]*t-dotted/g) ?? []).toHaveLength(1);
      expect(plainSvg).not.toContain("t-dotted");
      expect(plainSvg.match(/<path class="t-edge /g) ?? []).toHaveLength(5);
    });

    it("draws no legend and keeps the scene height", async () => {
      const s = await scene({ ...raw, direction });
      expect(s.nodes).toHaveLength(6);
      expect(sceneHeight).toBeGreaterThan(0);
      expect(addLegend(s).legend).toBeUndefined();
      expect(addLegend(s).height).toBe(sceneHeight);
      expect(svg).not.toContain('<g class="t-legend">');
    });

    it("writes the node note as a tooltip, not as visible text", () => {
      expect(cardOf(svg, "item")).toContain("<desc>One entry per product in the array</desc>");
      expect(svg).not.toMatch(/<text[^>]*>[^<]*One entry per product/);
    });
  });
}

describe("document-schema make", () => {
  it("makes byte-identical html twice", async () => {
    const text = JSON.stringify(raw);
    const first = await make(text);
    const second = await make(text);
    expect(first.ok).toBe(true);
    expect(first.html).toBe(second.html);
    expect(first.html).toContain("t-dotted");
  });
});
