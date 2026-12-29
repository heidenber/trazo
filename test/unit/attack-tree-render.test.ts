// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { make } from "../../src/index.js";
import { addLegend } from "../../src/layout/legend.js";
import { layoutDiagram } from "../../src/layout/index.js";
import { layoutAttackTree } from "../../src/layout/attack-tree.js";
import { buildAttackTree, attackTreeSchema } from "../../src/model/attack-tree.js";
import { DIAGRAM_TYPES, validateDiagram } from "../../src/model/index.js";
import { renderSvg } from "../../src/render/svg.js";

// Markup pinned here:
// - a goal is `<g class="t-node ..." data-id>`; cost/likelihood is its subtitle, a muted
//   `t-node-note` text;
// - each AND arc is `<path class="t-and-arc" data-id="<parent id>" d="M.. Q.. ..">` (no fill,
//   edge colour); connectors are plain `t-edge` paths without arrowheads;
// - the legend has two items, AND (its glyph holds a `t-and-arc` path, no data-id) and OR (a
//   plain fork, no arc).
const raw = JSON.parse(
  readFileSync(new URL("../../examples/attack-tree.json", import.meta.url), "utf8"),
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
const cardOf = (s: string, id: string) =>
  new RegExp(`<g class="t-node[^"]*" data-id="${id}"[\\s\\S]*?</g>`).exec(s)![0];

async function scene(input: object) {
  const { diagram } = buildAttackTree(attackTreeSchema.parse(input));
  expect(diagram, "buildAttackTree returned no diagram").toBeDefined();
  return layoutAttackTree(diagram!);
}

describe("attack-tree registration", () => {
  it("lists attack-tree as a diagram type, after wbs", () => {
    expect(DIAGRAM_TYPES).toContain("attack-tree");
    expect(DIAGRAM_TYPES.indexOf("attack-tree" as never)).toBe(DIAGRAM_TYPES.indexOf("wbs") + 1);
  });

  it("validates the example with no issues", () => {
    const r = validateDiagram(raw);
    expect(r.issues).toEqual([]);
    expect(r.diagram?.type).toBe("attack-tree");
  });

  it("lays out through layoutDiagram: 13 cards, 12 connectors, 2 arcs", async () => {
    const { diagram } = validateDiagram(raw);
    expect(diagram).toBeDefined();
    const s = await layoutDiagram(diagram!);
    expect(s.type).toBe("attack-tree");
    expect(s.nodes).toHaveLength(13);
    expect(s.edges).toHaveLength(12);
    expect((s as any).andArcs).toHaveLength(2);
  });
});

describe("attack-tree render", () => {
  beforeEach(async () => {
    svg = renderSvg(addLegend(await scene(raw)));
  });

  it("draws one card per goal and one connector per link, without arrowheads", () => {
    expect(svg.match(/<g class="t-node[^"]*" data-id=/g) ?? []).toHaveLength(13);
    expect(svg.match(/<path class="t-edge/g) ?? []).toHaveLength(12);
    expect(svg).not.toContain("marker-end");
  });

  it("draws one t-and-arc per AND goal, tagged with the parent, no fill", () => {
    const arcs = [...svg.matchAll(/<path class="t-and-arc" data-id="([^"]+)" d="M[^"]*Q[^"]*"/g)];
    expect(arcs.map((m) => m[1])).toEqual(["session", "database"]);
    expect(rules(svg, ".t-and-arc").join(" ")).toMatch(/fill:\s*none/);
    expect(rules(svg, ".t-and-arc").join(" ")).toMatch(/stroke:\s*var\(--t-edge\b/);
  });

  it("writes cost and likelihood as a muted subtitle on the goals that carry them", () => {
    expect(textOf(svg, "t-node-note")).toEqual([
      "cost 200 · likelihood medium",
      "cost 50 · likelihood low",
      "cost 2k · likelihood low",
      "cost 5k · likelihood low",
      "cost 20k · likelihood low",
      "likelihood medium",
      "cost 10k",
    ]);
    expect(cardOf(svg, "phish")).toContain("cost 200 · likelihood medium");
    expect(cardOf(svg, "read")).not.toContain("t-node-note");
    expect(rules(svg, ".t-node-note").join(" ")).toMatch(/var\(--t-muted\b/);
  });

  it("draws the legend with AND (an arc glyph) and OR (no arc)", () => {
    expect(svg).toContain('<g class="t-legend">');
    expect(textOf(svg, "t-legend-label")).toEqual(["AND: all children", "OR: any child"]);
    const items = svg.slice(svg.indexOf('<g class="t-legend">')).split('<g class="t-legend-item');
    expect(items[1]).toContain('<path class="t-and-arc"');
    expect(items[1]).not.toContain("data-id");
    expect(items[2]).not.toContain("t-and-arc");
    expect(items[2]).toContain("<path");
  });

  it("makes byte-identical html twice", async () => {
    const text = JSON.stringify(raw);
    const first = await make(text);
    const second = await make(text);
    expect(first.ok).toBe(true);
    expect(first.html).toContain("t-and-arc");
    expect(first.html).toBe(second.html);
  });
});

describe("attack-tree render: no legend without an arc", () => {
  it("draws neither arcs nor a legend for an OR-only tree", async () => {
    const out = renderSvg(
      addLegend(
        await scene({
          type: "attack-tree",
          title: "T",
          root: {
            id: "a",
            label: "A",
            children: [
              { id: "b", label: "B" },
              { id: "c", label: "C" },
            ],
          },
        }),
      ),
    );
    expect(out.match(/<g class="t-node[^"]*" data-id=/g) ?? []).toHaveLength(3);
    expect(out).not.toContain('<path class="t-and-arc"');
    expect(out).not.toContain('<g class="t-legend">');
  });
});

// PRESERVE: the legend code the attack-tree legend extends still gives the other types the same keys.
describe("legend: other types keep theirs", () => {
  const legendOf = async (file: string) => {
    const { diagram } = validateDiagram(
      JSON.parse(readFileSync(new URL(`../../examples/${file}.json`, import.meta.url), "utf8")),
    );
    return (addLegend(await layoutDiagram(diagram!)).legend ?? []).map((i) => i.label.lines[0]);
  };

  it("architecture lists its families and edge styles", async () => {
    expect(await legendOf("architecture")).toEqual([
      "Compute",
      "Data",
      "Messaging",
      "Client",
      "External",
      "Sync",
      "Async",
    ]);
  });

  it("module-graph lists Import and Import cycle; wbs and org-chart have none", async () => {
    expect(await legendOf("module-graph")).toEqual(["Import", "Import cycle"]);
    expect(await legendOf("wbs")).toEqual([]);
    expect(await legendOf("org-chart")).toEqual([]);
  });
});
