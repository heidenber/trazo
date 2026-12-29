// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { make } from "../../src/index.js";
import { addLegend } from "../../src/layout/legend.js";
import { layoutDiagram } from "../../src/layout/index.js";
import { layoutFaultTree } from "../../src/layout/fault-tree.js";
import { buildFaultTree, faultTreeSchema } from "../../src/model/fault-tree.js";
import { THEMES } from "../../src/model/common.js";
import { DIAGRAM_TYPES, validateDiagram } from "../../src/model/index.js";
import { renderSvg } from "../../src/render/svg.js";

// Markup pinned here:
// - an event is `<g class="t-node ..." data-id>`; a plain event holds a `<rect`, a basic event a
//   `<circle` or `<ellipse` (and no rect), an undeveloped event a `<polygon` or `<path` (and no
//   rect, circle or ellipse); the probability is its subtitle, a muted `t-node-note` text;
// - each gate is `<path class="t-gate t-gate-<and|or|xor>" data-id="<parent id>" d="...">` drawn
//   outside the cards, filled like a card and stroked like one; XOR is the OR shield plus a
//   second `<path class="t-gate-xor-bar">` (the extra curve) with the same data-id. Connectors
//   are plain `t-edge` paths without arrowheads;
// - the legend has one item per gate and event kind used; a gate glyph holds the same
//   `t-gate t-gate-<kind>` path (no data-id), an event glyph a rect, circle or diamond.
const raw = JSON.parse(
  readFileSync(new URL("../../examples/fault-tree.json", import.meta.url), "utf8"),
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
const gates = (s: string) =>
  [...s.matchAll(/<path class="t-gate t-gate-(and|or|xor)" data-id="([^"]+)" d="M[^"]+"/g)].map(
    (m) => [m[2], m[1]],
  );

async function scene(input: object) {
  const { diagram } = buildFaultTree(faultTreeSchema.parse(input));
  expect(diagram, "buildFaultTree returned no diagram").toBeDefined();
  return layoutFaultTree(diagram!);
}

describe("fault-tree registration", () => {
  it("lists fault-tree as a diagram type, after attack-tree", () => {
    expect(DIAGRAM_TYPES).toContain("fault-tree");
    expect(DIAGRAM_TYPES.indexOf("fault-tree" as never)).toBe(
      DIAGRAM_TYPES.indexOf("attack-tree") + 1,
    );
  });

  it("validates the example with no issues", () => {
    const r = validateDiagram(raw);
    expect(r.issues).toEqual([]);
    expect(r.diagram?.type).toBe("fault-tree");
  });

  it("lays out through layoutDiagram: 11 events, 10 connectors, 4 gates", async () => {
    const { diagram } = validateDiagram(raw);
    expect(diagram).toBeDefined();
    const s = await layoutDiagram(diagram!);
    expect(s.type).toBe("fault-tree");
    expect(s.nodes).toHaveLength(11);
    expect(s.edges).toHaveLength(10);
    expect((s as any).gates).toHaveLength(4);
  });
});

describe("fault-tree render", () => {
  beforeEach(async () => {
    svg = renderSvg(addLegend(await scene(raw)));
  });

  it("draws one node per event and one connector per link, without arrowheads", () => {
    expect(svg.match(/<g class="t-node[^"]*" data-id=/g) ?? []).toHaveLength(11);
    expect(svg.match(/<path class="t-edge/g) ?? []).toHaveLength(10);
    expect(svg).not.toContain("marker-end");
  });

  it("draws one gate per event with children, tagged with the parent, by kind", () => {
    expect(gates(svg.slice(0, svg.indexOf('<g class="t-legend">')))).toEqual([
      ["checkout", "or"],
      ["payment", "and"],
      ["cart", "xor"],
      ["site", "or"],
    ]);
  });

  it("draws the XOR extra curve once, on the XOR gate only", () => {
    const bars = [...svg.matchAll(/<path class="t-gate-xor-bar" data-id="([^"]+)" d="M[^"]+"/g)];
    expect(bars.map((m) => m[1])).toEqual(["cart"]);
  });

  it("styles gates like a card and bars like a line", () => {
    expect(rules(svg, ".t-gate").length).toBeGreaterThan(0);
    expect(rules(svg, ".t-gate").join(" ")).toMatch(/stroke:\s*var\(--t-/);
    expect(rules(svg, ".t-gate").join(" ")).toMatch(/fill:\s*var\(--t-/);
    expect(rules(svg, ".t-gate-xor-bar").join(" ")).toMatch(/fill:\s*none/);
  });

  it("draws events as rectangles, basic events as circles, undeveloped events as diamonds", () => {
    for (const id of ["checkout", "payment", "cart", "site"]) {
      expect(cardOf(svg, id), id).toContain("<rect");
    }
    for (const id of ["gateway", "cache", "cartdb", "dns", "cert"]) {
      expect(cardOf(svg, id), id).toMatch(/<(circle|ellipse)/);
      expect(cardOf(svg, id), id).not.toContain("<rect");
    }
    for (const id of ["fallback", "cdn"]) {
      expect(cardOf(svg, id), id).toMatch(/<(polygon|path)/);
      expect(cardOf(svg, id), id).not.toMatch(/<(rect|circle|ellipse)/);
    }
  });

  it("writes each probability as a muted subtitle on the events that carry it", () => {
    expect(textOf(svg, "t-node-note")).toEqual(["p = 1e-3", "p = 2e-2", "p = 1e-5", "p = 5e-4"]);
    expect(cardOf(svg, "gateway")).toContain("p = 1e-3");
    expect(cardOf(svg, "checkout")).not.toContain("t-node-note");
    expect(rules(svg, ".t-node-note").join(" ")).toMatch(/var\(--t-muted\b/);
  });

  it("draws the legend: three gates, then the three event kinds", () => {
    expect(svg).toContain('<g class="t-legend">');
    expect(textOf(svg, "t-legend-label")).toEqual([
      "AND gate: all inputs",
      "OR gate: any input",
      "XOR gate: exactly one input",
      "Event",
      "Basic event",
      "Undeveloped event",
    ]);
    const items = svg.slice(svg.indexOf('<g class="t-legend">')).split('<g class="t-legend-item');
    expect(items).toHaveLength(7);
    expect(items[1]).toContain("t-gate-and");
    expect(items[2]).toContain("t-gate-or");
    expect(items[3]).toContain("t-gate-xor");
    expect(items[3]).toContain("t-gate-xor-bar");
    expect(items[4]).toContain("<rect");
    expect(items[5]).toMatch(/<(circle|ellipse)/);
    expect(items[6]).toMatch(/<(polygon|path)/);
    for (const i of items.slice(1, 4)) expect(i).not.toContain("data-id");
  });

  it("makes byte-identical html twice", async () => {
    const text = JSON.stringify(raw);
    const first = await make(text);
    const second = await make(text);
    expect(first.ok).toBe(true);
    expect(first.html).toContain("t-gate-xor");
    expect(first.html).toBe(second.html);
  });
});

describe("fault-tree render: only what the diagram uses", () => {
  it("draws no XOR bar and no legend for a lone root", async () => {
    const out = renderSvg(
      addLegend(await scene({ type: "fault-tree", title: "T", root: { id: "a", label: "A" } })),
    );
    expect(out.match(/<g class="t-node[^"]*" data-id=/g) ?? []).toHaveLength(1);
    expect(out).not.toContain('<path class="t-gate');
    expect(out).not.toContain('<g class="t-legend">');
  });

  it("legend lists only the OR gate and the used event kinds", async () => {
    const out = renderSvg(
      addLegend(
        await scene({
          type: "fault-tree",
          title: "T",
          root: {
            id: "a",
            label: "A",
            gate: "or",
            children: [
              { id: "b", label: "B", kind: "basic" },
              { id: "c", label: "C", kind: "basic" },
            ],
          },
        }),
      ),
    );
    expect(out.match(/<g class="t-node[^"]*" data-id=/g) ?? []).toHaveLength(3);
    expect(textOf(out, "t-legend-label")).toEqual(["OR gate: any input", "Event", "Basic event"]);
    expect(out).not.toContain("t-gate-xor-bar");
  });
});

// PRESERVE: the legend code the fault-tree legend extends keeps the attack-tree legend as it was.
describe("legend: attack-tree keeps its own", () => {
  it("lists AND then OR", async () => {
    const { diagram } = validateDiagram(
      JSON.parse(readFileSync(new URL("../../examples/attack-tree.json", import.meta.url), "utf8")),
    );
    expect(diagram, "attack-tree example did not validate").toBeDefined();
    const l = addLegend(await layoutDiagram(diagram!));
    expect((l.legend ?? []).map((i) => i.label.lines[0])).toEqual([
      "AND: all children",
      "OR: any child",
    ]);
  });
});

// Gates are line art like the connectors: the same stroke colour variable and width, in every theme.
describe("fault-tree render: gates look like connectors", () => {
  const rule = (s: string, selector: string) =>
    [...s.matchAll(/([^{}]+)\{([^}]*)\}/g)]
      .filter((m) => m[1]!.split(",").some((x) => x.trim() === selector))
      .map((m) => m[2]!)
      .join(" ");
  const stroke = (r: string) => /stroke:\s*(var\(--t-edge\b[^;]*\)|[^;]+)/.exec(r)?.[1]?.trim();
  const width = (r: string) => /stroke-width:\s*([\d.]+)/.exec(r)?.[1];

  const themed = [undefined, ...THEMES];
  it.each(themed.map((t) => t ?? "default"))(
    "theme %s: gate and XOR curve use the edge stroke",
    async (name) => {
      const r = await make(JSON.stringify(raw), name === "default" ? {} : { theme: name as never });
      expect(r.ok).toBe(true);
      const html = r.html!;
      expect(html).toContain("t-gate-xor-bar");
      const edge = rule(html, ".t-edge");
      expect(stroke(edge), "the connector stroke").toMatch(/^var\(--t-edge\b/);
      expect(width(edge), "the connector width").toBeDefined();
      for (const sel of [".t-gate", ".t-gate-xor-bar"]) {
        const g = rule(html, sel);
        expect(g, `a rule for ${sel}`).not.toBe("");
        expect(stroke(g), `${sel} stroke`).toBe(stroke(edge));
        expect(width(g), `${sel} width`).toBe(width(edge));
      }
    },
  );

  it("draws the legend gate glyphs with the same classes, so the same stroke", async () => {
    const out = renderSvg(addLegend(await scene(raw)));
    const items = out.slice(out.indexOf('<g class="t-legend">')).split('<g class="t-legend-item');
    expect(items).toHaveLength(7);
    for (const [i, kind] of [
      [1, "and"],
      [2, "or"],
      [3, "xor"],
    ] as const)
      expect(items[i], kind).toContain(`<path class="t-gate t-gate-${kind}"`);
    expect(rule(out, ".t-gate")).not.toBe("");
    // nothing in the legend restyles the gates
    expect(rules(out, ".t-legend", ".t-gate")).toEqual([]);
  });
});
