// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { textWidth } from "../../src/text/measure.js";
import { describe, expect, it } from "vitest";
import { checkGeometry } from "../../src/check/geometry.js";
import { layoutModuleGraph } from "../../src/layout/module-graph.js";
import { buildModuleGraph, moduleGraphSchema } from "../../src/model/module-graph.js";
import type { Box, Scene, SceneEdge, SceneNode } from "../../src/scene.js";

const design = {
  type: "module-graph",
  title: "Shop imports",
  direction: "down",
  modules: [
    { id: "web", label: "web/app", imports: ["orders", "util"], group: "ui" },
    { id: "orders", label: "domain/orders", imports: ["billing", "util"], group: "domain" },
    {
      id: "billing",
      label: "domain/billing",
      imports: ["orders", "util"],
      note: "Reads order totals",
      group: "domain",
    },
    { id: "util", label: "shared/util" },
  ],
  groups: [
    { id: "ui", label: "UI" },
    { id: "domain", label: "Domain" },
  ],
};

const threeCycle = {
  type: "module-graph",
  title: "Loop",
  modules: [
    { id: "a", imports: ["b"] },
    { id: "b", imports: ["c"] },
    { id: "c", imports: ["a"] },
    { id: "d", imports: ["a"] },
  ],
};

async function scene(raw: object = design): Promise<Scene> {
  const { diagram, issues } = buildModuleGraph(moduleGraphSchema.parse(raw));
  expect(issues.filter((i) => i.severity === "error")).toEqual([]);
  return layoutModuleGraph(diagram!);
}

const EPS = 0.5;
function node(s: Scene, id: string): SceneNode {
  const n = s.nodes.find((x) => x.id === id);
  expect(n, `node ${id}`).toBeDefined();
  return n!;
}
function edge(s: Scene, from: string, to: string): SceneEdge {
  const e = s.edges.find((x) => x.from === from && x.to === to);
  expect(e, `edge ${from} -> ${to}`).toBeDefined();
  return e!;
}
const inside = (inner: Box, outer: Box) =>
  inner.x >= outer.x - EPS &&
  inner.y >= outer.y - EPS &&
  inner.x + inner.w <= outer.x + outer.w + EPS &&
  inner.y + inner.h <= outer.y + outer.h + EPS;
/** Distance of a point from the border of a box (0 on it, also from inside). */
function borderGap(n: Box, p: { x: number; y: number }): number {
  const dx = Math.max(n.x - p.x, 0, p.x - (n.x + n.w));
  const dy = Math.max(n.y - p.y, 0, p.y - (n.y + n.h));
  if (dx || dy) return Math.hypot(dx, dy);
  return Math.min(p.x - n.x, n.x + n.w - p.x, p.y - n.y, n.y + n.h - p.y);
}

describe("module-graph cards have no icon room", () => {
  const longLabel = {
    type: "module-graph",
    title: "T",
    modules: [{ id: "a", label: "src/features/checkout/payment-gateway-adapter" }],
  };

  it("starts every label and note at the normal card padding", async () => {
    const s = await scene();
    for (const n of s.nodes) {
      expect(n.label.x - n.x, n.id).toBeLessThanOrEqual(14);
      if (n.subtitle) expect(n.subtitle.x - n.x, n.id).toBeLessThanOrEqual(14);
    }
  });

  it("trims the width: the text is padded equally on both sides", async () => {
    const n = node(await scene(longLabel), "a");
    const text = Math.max(...n.label.lines.map((l) => textWidth(l, n.label.size, n.label.weight)));
    const left = n.label.x - n.x;
    expect(n.x + n.w - (n.label.x + text) - left).toBeLessThanOrEqual(2);
    expect(n.x + n.w - (n.label.x + text) - left).toBeGreaterThanOrEqual(-2);
  });
});

describe("module-graph layout", () => {
  it("draws one card per module with its label and note, and one edge per import", async () => {
    const s = await scene();
    expect(s.type).toBe("module-graph");
    expect(s.title).toBe("Shop imports");
    expect(s.nodes.map((n) => n.id).sort()).toEqual(["billing", "orders", "util", "web"]);
    expect(node(s, "web").shape).toBe("box");
    expect(node(s, "web").label.lines).toEqual(["web/app"]);
    expect(node(s, "billing").subtitle?.lines.join(" ")).toBe("Reads order totals");
    expect(s.edges).toHaveLength(6);
    for (const e of s.edges) expect(e.points.length).toBeGreaterThanOrEqual(2);
    expect(s.width).toBeGreaterThan(0);
    expect(s.height).toBeGreaterThan(0);
  });

  it("draws each group around its modules, with its title, and leaves ungrouped modules outside", async () => {
    const s = await scene();
    expect(s.groups.map((g) => g.id).sort()).toEqual(["domain", "ui"]);
    const domain = s.groups.find((g) => g.id === "domain")!;
    expect(domain.label.lines).toEqual(["Domain"]);
    expect(domain.variant).toBe("group");
    for (const id of ["orders", "billing"]) {
      expect(node(s, id).parent).toBe("domain");
      expect(inside(node(s, id), domain)).toBe(true);
    }
    expect(node(s, "web").parent).toBe("ui");
    expect(
      inside(
        node(s, "web"),
        s.groups.find((g) => g.id === "ui")!,
      ),
    ).toBe(true);
    expect(node(s, "util").parent).toBeUndefined();
    for (const g of s.groups) expect(inside(node(s, "util"), g)).toBe(false);
  });

  it("flags the modules and the imports of a cycle, and only those", async () => {
    const s = await scene();
    expect(node(s, "orders").cycle).toBe(true);
    expect(node(s, "billing").cycle).toBe(true);
    expect(node(s, "web").cycle).toBeUndefined();
    expect(node(s, "util").cycle).toBeUndefined();
    expect(edge(s, "orders", "billing").cycle).toBe(true);
    expect(edge(s, "billing", "orders").cycle).toBe(true);
    for (const [a, b] of [
      ["web", "orders"],
      ["web", "util"],
      ["orders", "util"],
      ["billing", "util"],
    ] as const) {
      expect(edge(s, a, b).cycle).toBeUndefined();
    }
  });

  it("flags a three-module cycle but not the module that imports into it", async () => {
    const s = await scene(threeCycle);
    for (const id of ["a", "b", "c"]) expect(node(s, id).cycle).toBe(true);
    expect(node(s, "d").cycle).toBeUndefined();
    for (const [a, b] of [
      ["a", "b"],
      ["b", "c"],
      ["c", "a"],
    ] as const) {
      expect(edge(s, a, b).cycle).toBe(true);
    }
    expect(edge(s, "d", "a").cycle).toBeUndefined();
  });

  it("puts importers above their imports when direction is down (the default)", async () => {
    for (const raw of [design, { ...design, direction: undefined }]) {
      const s = await scene(raw);
      expect(node(s, "web").y).toBeLessThan(node(s, "orders").y);
      expect(node(s, "orders").y).toBeLessThan(node(s, "util").y);
    }
  });

  it("puts importers left of their imports when direction is right", async () => {
    const s = await scene({ ...design, direction: "right" });
    expect(node(s, "web").x + node(s, "web").w).toBeLessThan(node(s, "orders").x);
    expect(node(s, "orders").x + node(s, "orders").w).toBeLessThan(node(s, "util").x);
  });

  it("starts every edge on the importer and ends it on the imported module, also when ELK reverses it", async () => {
    for (const raw of [design, threeCycle, { ...threeCycle, direction: "right" }]) {
      const s = await scene(raw);
      expect(s.edges.length).toBeGreaterThan(0);
      for (const e of s.edges) {
        const first = e.points[0]!;
        const last = e.points[e.points.length - 1]!;
        // The arrowhead is drawn at the last point: it must touch the imported module only.
        expect(borderGap(node(s, e.from), first)).toBeLessThanOrEqual(EPS);
        expect(borderGap(node(s, e.to), last)).toBeLessThanOrEqual(EPS);
        expect(borderGap(node(s, e.to), first)).toBeGreaterThan(EPS);
        expect(borderGap(node(s, e.from), last)).toBeGreaterThan(EPS);
      }
    }
  });

  it("leaves no edge through a card or a group title", async () => {
    for (const raw of [design, threeCycle, { ...design, direction: "right" }]) {
      const s = await scene(raw);
      expect(s.nodes.length).toBeGreaterThan(0);
      expect(checkGeometry(s)).toEqual([]);
    }
  });

  it("is deterministic", async () => {
    const a = JSON.stringify(await scene());
    expect(a).toContain("billing");
    expect(JSON.stringify(await scene())).toBe(a);
    const b = JSON.stringify(await scene(threeCycle));
    expect(JSON.stringify(await scene(threeCycle))).toBe(b);
  });

  it("lays out a graph without groups or cycles with no group, parent or cycle flag", async () => {
    const s = await scene({
      type: "module-graph",
      title: "Flat",
      modules: [{ id: "a", imports: ["b", "c"] }, { id: "b", imports: ["c"] }, { id: "c" }],
    });
    expect(s.groups).toEqual([]);
    expect(s.nodes).toHaveLength(3);
    for (const n of s.nodes) {
      expect(n.parent).toBeUndefined();
      expect(n.cycle).toBeUndefined();
    }
    expect(s.edges).toHaveLength(3);
    for (const e of s.edges) expect(e.cycle).toBeUndefined();
    expect(checkGeometry(s)).toEqual([]);
  });
});
