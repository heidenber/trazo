// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { make } from "../../src/index.js";
import { addLegend } from "../../src/layout/legend.js";
import { layoutDiagram } from "../../src/layout/index.js";
import { DIAGRAM_TYPES, validateDiagram } from "../../src/model/index.js";
import { renderSvg } from "../../src/render/svg.js";

// Markup pinned here:
// - the central topic is `<g class="t-node t-shape-pill" data-id>` with no `t-fam-*`; every other
//   topic is a plain card carrying `t-fam-<family>` of its first-level branch;
// - a branch is `<path class="t-edge t-edge-sync t-edge-curve t-fam-<family>" data-from data-to d>`
//   whose d is one cubic Bézier (M ... C ...), no marker; the stylesheet strokes it in the family;
// - there is no legend.
const raw = JSON.parse(
  readFileSync(new URL("../../examples/mind-map.json", import.meta.url), "utf8"),
);

let svg = "";
const nodeTag = (s: string, id: string) => {
  const m = new RegExp(`<g class="(t-node[^"]*)" data-id="${id}"`).exec(s);
  expect(m, `card ${id}`).not.toBeNull();
  return m![1]!.split(" ");
};
const edgeTag = (s: string, from: string, to: string) => {
  const m = new RegExp(`<path class="([^"]*)" data-from="${from}" data-to="${to}"([^>]*)>`).exec(s);
  expect(m, `branch ${from} -> ${to}`).not.toBeNull();
  return m!;
};
const rules = (s: string, ...frags: string[]) =>
  [...s.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .filter((m) => frags.every((f) => m[1]!.includes(f)))
    .map((m) => m[2]!);

describe("mind-map registration", () => {
  it("lists mind-map as a diagram type, after document-schema", () => {
    expect(DIAGRAM_TYPES).toContain("mind-map");
    expect(DIAGRAM_TYPES.indexOf("mind-map" as never)).toBe(
      DIAGRAM_TYPES.indexOf("document-schema") + 1,
    );
  });

  it("validates the example with no issues", () => {
    const r = validateDiagram(raw);
    expect(r.issues).toEqual([]);
    expect(r.diagram?.type).toBe("mind-map");
  });

  it("rejects direction through validateDiagram", () => {
    const r = validateDiagram({ ...raw, direction: "right" });
    expect(r.diagram).toBeUndefined();
    expect(r.issues.map((i) => [i.code, i.path])).toEqual([["schema/unknown-field", "direction"]]);
  });

  it("lays out through layoutDiagram: 23 topics, 22 branches", async () => {
    const { diagram } = validateDiagram(raw);
    expect(diagram).toBeDefined();
    const s = await layoutDiagram(diagram!);
    expect(s.type).toBe("mind-map");
    expect(s.nodes).toHaveLength(23);
    expect(s.edges).toHaveLength(22);
  });
});

describe("mind-map render", () => {
  beforeEach(async () => {
    const { diagram } = validateDiagram(raw);
    expect(diagram, "mind-map is not registered").toBeDefined();
    svg = renderSvg(addLegend(await layoutDiagram(diagram!)));
  });

  it("draws the central topic as a pill with no family, and one card per other topic", () => {
    expect(svg.match(/<g class="t-node[^"]*" data-id=/g)).toHaveLength(23);
    expect(nodeTag(svg, "launch")).toContain("t-shape-pill");
    expect(nodeTag(svg, "launch").some((c) => c.startsWith("t-fam-"))).toBe(false);
    expect(svg.match(/<g class="t-node[^"]*t-shape-pill/g)).toHaveLength(1);
    expect(nodeTag(svg, "segments")).not.toContain("t-shape-pill");
  });

  it("takes the family colour of the first-level branch for the whole subtree", () => {
    expect(nodeTag(svg, "audience")).toContain("t-fam-compute");
    expect(nodeTag(svg, "personas")).toContain("t-fam-compute");
    expect(nodeTag(svg, "message")).toContain("t-fam-data");
    expect(nodeTag(svg, "posts")).toContain("t-fam-messaging");
    expect(nodeTag(svg, "blog")).toContain("t-fam-client");
    expect(nodeTag(svg, "launchday")).toContain("t-fam-external");
    expect(nodeTag(svg, "feedback")).toContain("t-fam-compute");
  });

  it("draws each branch as one cubic curve without arrowheads, in its family", () => {
    expect(svg.match(/<path class="t-edge/g)).toHaveLength(22);
    const e = edgeTag(svg, "launch", "message");
    expect(e[1]!.split(" ")).toEqual(
      expect.arrayContaining(["t-edge", "t-edge-curve", "t-fam-data"]),
    );
    expect(e[0]).toMatch(/ d="M[^"]*C[^"]*"/);
    expect(e[0]).not.toMatch(/ d="[^"]*[LQ]/);
    expect(e[2]).not.toContain("marker-end");
    expect(svg).not.toContain("marker-end");
    expect(edgeTag(svg, "social", "video")[1]!.split(" ")).toContain("t-fam-messaging");
  });

  it("strokes a curve in its family colour in the stylesheet, without a fill", () => {
    const decls = rules(svg, ".t-edge", ".t-fam-compute").join(" ");
    expect(decls).toMatch(/stroke:\s*var\(--t-(f|fam-compute)-stroke/);
    expect(rules(svg, ".t-edge-curve").join(" ")).toMatch(/fill:\s*none/);
  });

  it("adds no legend", async () => {
    expect(svg).toContain("t-shape-pill");
    expect(svg).not.toContain('<g class="t-legend">');
    const { diagram } = validateDiagram(raw);
    const s = await layoutDiagram(diagram!);
    expect(addLegend(s).legend).toBeUndefined();
    expect(addLegend(s).height).toBe(s.height);
  });

  it("makes byte-identical html twice", async () => {
    const text = JSON.stringify(raw);
    const first = await make(text);
    const second = await make(text);
    expect(first.ok).toBe(true);
    expect(first.html).toContain("t-shape-pill");
    expect(first.html).toBe(second.html);
  });
});
