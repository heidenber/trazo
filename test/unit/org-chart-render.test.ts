// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { make } from "../../src/index.js";
import { addLegend } from "../../src/layout/legend.js";
import { layoutDiagram } from "../../src/layout/index.js";
import { layoutOrgChart } from "../../src/layout/org-chart.js";
import { buildOrgChart, orgChartSchema } from "../../src/model/org-chart.js";
import { DIAGRAM_TYPES, validateDiagram } from "../../src/model/index.js";
import { renderSvg } from "../../src/render/svg.js";

// Markup pinned here (org-chart = cards + bus connectors, no new notation but the dotted line):
// - a person card is `<g class="t-node ..." data-id>`; the name is the `t-node-label` text and the
//   title the `t-node-note` text, which the stylesheet draws muted (smaller, lighter);
// - a reporting line is `<path class="t-edge ...">` with no `t-dotted` class and no dash;
// - a dotted line is `<path class="t-edge ... t-dotted" data-from data-to>`, and the stylesheet
//   gives `.t-edge.t-dotted` a dash pattern;
// - reporting lines carry no arrowhead (an org chart is not a flow);
// - there is no legend: the dashed line explains itself with its optional label.
const raw = JSON.parse(
  readFileSync(new URL("../../examples/org-chart.json", import.meta.url), "utf8"),
);
const noDotted = { ...raw, dotted: [] };

let svg = "";
let plainSvg = "";
let sceneHeight = 0;
async function render(input: object) {
  const { diagram } = buildOrgChart(orgChartSchema.parse(input));
  expect(diagram, "buildOrgChart returned no diagram").toBeDefined();
  return layoutOrgChart(diagram!);
}

const rules = (s: string, ...frags: string[]) =>
  [...s.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .filter((m) => frags.every((f) => m[1]!.includes(f)))
    .map((m) => m[2]!);
const edgeTag = (s: string, from: string, to: string) =>
  new RegExp(`<path class="([^"]*)" data-from="${from}" data-to="${to}"([^>]*)>`).exec(s)!;
const textOf = (s: string, cls: string) =>
  [...s.matchAll(new RegExp(`<text[^>]*class="[^"]*${cls}[^"]*"[^>]*>(.*?)</text>`, "gs"))].map(
    (m) => m[1]!.replace(/<[^>]+>/g, "").trim(),
  );

describe("org-chart registration", () => {
  it("lists org-chart as a diagram type", () => {
    expect(DIAGRAM_TYPES).toContain("org-chart");
  });

  it("validates the example with no issues", () => {
    const r = validateDiagram(raw);
    expect(r.issues).toEqual([]);
    expect(r.diagram?.type).toBe("org-chart");
  });

  it("lays out through layoutDiagram", async () => {
    const { diagram } = validateDiagram(raw);
    expect(diagram).toBeDefined();
    const s = await layoutDiagram(diagram!);
    expect(s.type).toBe("org-chart");
    expect(s.nodes).toHaveLength(9);
    expect(s.edges).toHaveLength(9); // 8 reporting lines + 1 dotted
  });
});

describe("org-chart render", () => {
  // beforeEach (not beforeAll) so a failed build fails each test instead of skipping them.
  beforeEach(async () => {
    const scene = await render(raw);
    svg = renderSvg(addLegend(scene));
    sceneHeight = scene.height;
    plainSvg = renderSvg(addLegend(await render(noDotted)));
  });
  describe("org-chart render: cards", () => {
    it("writes the name as the label and the title as the muted note text", () => {
      expect(textOf(svg, "t-node-label")).toContain("Luis Gómez");
      expect(textOf(svg, "t-node-note")).toContain("Chief Technology Officer");
      expect(textOf(svg, "t-node-label")).not.toContain("Chief Technology Officer");
      expect(textOf(svg, "t-node-note")).not.toContain("Luis Gómez");
    });

    it("draws the title muted, in the muted theme role", () => {
      const decls = rules(svg, ".t-node-note").join(" ");
      expect(decls).toMatch(/var\(--t-muted\b/);
    });

    it("draws one card per person", () => {
      expect(svg.match(/<g class="t-node[^"]*" data-id=/g)).toHaveLength(9);
    });
  });

  describe("org-chart render: lines", () => {
    it("draws a reporting line solid and without an arrowhead", () => {
      const e = edgeTag(svg, "ceo", "cto");
      expect(e[1]!.split(" ")).not.toContain("t-dotted");
      expect(e[2]).not.toContain("marker-end");
      expect(e[2]).not.toContain("marker-start");
      expect(e[2]).not.toContain("stroke-dasharray");
    });

    it("draws the dotted line with the t-dotted class and a dash pattern in the stylesheet", () => {
      const e = edgeTag(svg, "data", "cfo");
      expect(e[1]!.split(" ")).toContain("t-dotted");
      expect(
        rules(svg, ".t-edge", ".t-dotted").some((d) => /stroke-dasharray:\s*[0-9]/.test(d)),
      ).toBe(true);
    });

    it("marks only the dotted line as dotted", () => {
      expect(svg.match(/<path class="t-edge[^"]*t-dotted/g)).toHaveLength(1);
      expect(plainSvg).not.toContain("t-dotted");
    });

    it("writes the dotted label", () => {
      expect(textOf(svg, "t-label")).toContain("budget");
    });
  });

  describe("org-chart render: no legend", () => {
    it("adds no legend and keeps the scene height", async () => {
      const scene = await render(raw);
      expect(addLegend(scene).legend).toBeUndefined();
      expect(addLegend(scene).height).toBe(sceneHeight);
      expect(svg).not.toContain('<g class="t-legend">');
    });
  });

  describe("org-chart make", () => {
    it("makes byte-identical html twice", async () => {
      const text = JSON.stringify(raw);
      const first = await make(text);
      const second = await make(text);
      expect(first.ok).toBe(true);
      expect(first.html).toBe(second.html);
    });
  });
});
