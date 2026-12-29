// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { make } from "../../src/index.js";
import { addLegend } from "../../src/layout/legend.js";
import { layoutDiagram } from "../../src/layout/index.js";
import { layoutWbs } from "../../src/layout/wbs.js";
import { buildWbs, wbsSchema } from "../../src/model/wbs.js";
import { DIAGRAM_TYPES, validateDiagram } from "../../src/model/index.js";
import { renderSvg } from "../../src/render/svg.js";

// Markup pinned here:
// - a card is `<g class="t-node ..." data-id>`; the computed code is a `<text class="t-wbs-code">`
//   (muted in the stylesheet), the label the usual `t-node-label`;
// - a work package (leaf) card holds one `<rect class="t-wbs-bar">`, the thin left accent bar;
//   parents have none;
// - connectors are plain `t-edge` paths without arrowheads; there is no legend.
const raw = JSON.parse(readFileSync(new URL("../../examples/wbs.json", import.meta.url), "utf8"));

let svg = "";
const cardOf = (s: string, id: string) =>
  new RegExp(`<g class="t-node[^"]*" data-id="${id}"[\\s\\S]*?</g>`).exec(s)![0];
const textOf = (s: string, cls: string) =>
  [...s.matchAll(new RegExp(`<text[^>]*class="[^"]*${cls}[^"]*"[^>]*>(.*?)</text>`, "gs"))].map(
    (m) => m[1]!.replace(/<[^>]+>/g, "").trim(),
  );
const rules = (s: string, ...frags: string[]) =>
  [...s.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .filter((m) => frags.every((f) => m[1]!.includes(f)))
    .map((m) => m[2]!);

async function scene(input: object) {
  const { diagram } = buildWbs(wbsSchema.parse(input));
  expect(diagram, "buildWbs returned no diagram").toBeDefined();
  return layoutWbs(diagram!);
}

describe("wbs registration", () => {
  it("lists wbs as a diagram type, after org-chart", () => {
    expect(DIAGRAM_TYPES).toContain("wbs");
    expect(DIAGRAM_TYPES.indexOf("wbs" as never)).toBe(DIAGRAM_TYPES.indexOf("org-chart") + 1);
  });

  it("validates the example with no issues", () => {
    const r = validateDiagram(raw);
    expect(r.issues).toEqual([]);
    expect(r.diagram?.type).toBe("wbs");
  });

  it("lays out through layoutDiagram: 11 cards, 10 connectors", async () => {
    const { diagram } = validateDiagram(raw);
    expect(diagram).toBeDefined();
    const s = await layoutDiagram(diagram!);
    expect(s.type).toBe("wbs");
    expect(s.nodes).toHaveLength(11);
    expect(s.edges).toHaveLength(10);
  });
});

describe("wbs render", () => {
  beforeEach(async () => {
    svg = renderSvg(addLegend(await scene(raw)));
  });

  it("draws one card per element", () => {
    expect(svg.match(/<g class="t-node[^"]*" data-id=/g)).toHaveLength(11);
  });

  it("writes every computed code as t-wbs-code text, in pre-order, and the labels as labels", () => {
    expect(textOf(svg, "t-wbs-code")).toEqual([
      "1",
      "1.1",
      "1.1.1",
      "1.1.2",
      "1.2",
      "1.2.1",
      "1.2.2",
      "1.2.3",
      "1.3",
      "1.3.1",
      "1.3.2",
    ]);
    expect(textOf(svg, "t-node-label")).toContain("CMS setup");
    expect(textOf(svg, "t-node-label")).not.toContain("1.2.3");
  });

  it("draws the code muted", () => {
    expect(rules(svg, ".t-wbs-code").join(" ")).toMatch(/var\(--t-muted\b/);
  });

  it("puts the left accent bar on work packages only", () => {
    expect(svg.match(/class="t-wbs-bar"/g)).toHaveLength(7);
    expect(cardOf(svg, "cms")).toContain('class="t-wbs-bar"');
    for (const id of ["web", "design", "build", "launch"])
      expect(cardOf(svg, id), id).not.toContain("t-wbs-bar");
  });

  it("draws connectors without arrowheads and adds no legend", async () => {
    expect(svg.match(/<path class="t-edge/g)).toHaveLength(10);
    expect(svg).not.toContain("marker-end");
    expect(svg).not.toContain('<g class="t-legend">');
    const s = await scene(raw);
    expect(addLegend(s).legend).toBeUndefined();
    expect(addLegend(s).height).toBe(s.height);
  });

  it("makes byte-identical html twice", async () => {
    const text = JSON.stringify(raw);
    const first = await make(text);
    const second = await make(text);
    expect(first.ok).toBe(true);
    expect(first.html).toBe(second.html);
  });
});
