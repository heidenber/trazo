// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

// Scene contract assumed (design D1, D2, D4):
// - A leaf package is a SceneNode { shape: "box", kind: "package", header, label } whose element
//   names are `artifacts` TextBlocks (one per element, in order) below the header.
// - A package with children is a SceneGroup { variant: "package", kind: "package", depth, header,
//   label, tab }: `tab` is the name tab Box on the top-left of the body, `label` sits in the tab,
//   `header` is the height of the title band, nested packages sit below it. Outer groups first.
// - A dependency is a SceneEdge from -> to with rel.kind "dependency"; import/access/merge carry a
//   label «import» / «access» / «merge»; a plain dependency has no label.
import { describe, expect, it } from "vitest";
import { checkGeometry } from "../../src/check/geometry.js";
import { layoutPackage } from "../../src/layout/package.js";
import { buildPackage, packageSchema } from "../../src/model/package.js";
import type { Box, Point, Scene, SceneEdge, SceneGroup, SceneNode } from "../../src/scene.js";
import { textWidth } from "../../src/text/measure.js";

const shop = {
  type: "package",
  title: "Shop modules",
  direction: "down",
  packages: [
    { id: "shop", label: "shop", children: ["web", "orders", "billing"] },
    { id: "web", elements: ["CartPage", "CheckoutPage"], imports: ["orders"] },
    { id: "orders", elements: ["Order", "OrderLine"], dependsOn: ["billing"] },
    { id: "billing", elements: ["Invoice"], accesses: ["util"] },
    { id: "util", label: "shared.util", note: "No domain types" },
  ],
};

// Adds leaf -> container (ext -> shop), container -> container (shop -> lib) and a merge.
const wide = {
  ...shop,
  packages: [
    ...shop.packages,
    { id: "lib", label: "lib", children: ["core"] },
    { id: "core", elements: ["Base"] },
    { id: "ext", dependsOn: ["shop"] },
  ].map((p) => (p.id === "shop" ? { ...p, merges: ["lib"] } : p)),
};

async function scene(raw: object = shop, extra: object = {}): Promise<Scene> {
  const { diagram, issues } = buildPackage(packageSchema.parse({ ...raw, ...extra }));
  expect(issues.filter((i) => i.severity === "error")).toEqual([]);
  return layoutPackage(diagram!);
}

const EPS = 0.5;
const inside = (a: Box, b: Box) =>
  a.x >= b.x - EPS &&
  a.y >= b.y - EPS &&
  a.x + a.w <= b.x + b.w + EPS &&
  a.y + a.h <= b.y + b.h + EPS;
const overlap = (a: Box, b: Box) =>
  Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > EPS &&
  Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > EPS;
const found = <T>(x: T | undefined, what: string): T => {
  expect(x, what).toBeDefined();
  return x as T;
};
const node = (s: Scene, id: string): SceneNode =>
  found(
    s.nodes.find((n) => n.id === id),
    `node ${id}`,
  );
const group = (s: Scene, id: string): SceneGroup =>
  found(
    s.groups.find((g) => g.id === id),
    `group ${id}`,
  );
const box = (s: Scene, id: string): Box =>
  found(s.nodes.find((n) => n.id === id) ?? s.groups.find((g) => g.id === id), `box ${id}`);
const edge = (s: Scene, from: string, to: string): SceneEdge =>
  found(
    s.edges.find((e) => e.from === from && e.to === to),
    `edge ${from} -> ${to}`,
  );
const ink = (t: {
  lines: string[];
  x: number;
  y: number;
  size: number;
  weight: 400 | 600;
}): Box => ({
  x: t.x,
  y: t.y - t.size,
  w: Math.max(...t.lines.map((l) => textWidth(l, t.size, t.weight))),
  h: t.size * 1.25 * t.lines.length,
});
const onBorder = (b: Box, p: Point) =>
  (Math.abs(p.x - b.x) < 2 ||
    Math.abs(p.x - b.x - b.w) < 2 ||
    Math.abs(p.y - b.y) < 2 ||
    Math.abs(p.y - b.y - b.h) < 2) &&
  inside({ x: p.x, y: p.y, w: 0, h: 0 }, { x: b.x - 2, y: b.y - 2, w: b.w + 4, h: b.h + 4 });
/** Boxes that an edge must not cross: every title ink and every name tab. */
const titleBoxes = (s: Scene): Box[] => [
  ...s.nodes.map((n) => ink(n.label)),
  ...s.groups.flatMap((g) => [ink(g.label), g.tab!]),
];
const crosses = (pts: Point[], b: Box) =>
  pts.slice(1).some((q, i) => {
    const p = pts[i]!;
    for (let t = 0; t <= 20; t++) {
      const x = p.x + ((q.x - p.x) * t) / 20;
      const y = p.y + ((q.y - p.y) * t) / 20;
      if (x > b.x + EPS && x < b.x + b.w - EPS && y > b.y + EPS && y < b.y + b.h - EPS) return true;
    }
    return false;
  });

describe("package layout", () => {
  it("draws leaf packages as box nodes and packages with children as package groups", async () => {
    const s = await scene();
    expect(s.nodes.map((n) => n.id).sort()).toEqual(["billing", "orders", "util", "web"]);
    for (const n of s.nodes) expect(n).toMatchObject({ shape: "box", kind: "package" });
    expect(s.groups.map((g) => [g.id, g.variant, g.kind, g.depth])).toEqual([
      ["shop", "package", "package", 0],
    ]);
    const g = group(s, "shop");
    expect(g.header).toBeGreaterThan(0);
    expect(g.tab).toBeDefined();
    expect(g.label.lines).toEqual(["shop"]);
    expect(node(s, "util").label.lines).toEqual(["shared.util"]);
  });

  it("nests packages inside the parent body, below the header band, outer groups first", async () => {
    const s = await scene(wide);
    for (const id of ["web", "orders", "billing"]) {
      const n = node(s, id);
      expect(n.parent).toBe("shop");
      expect(inside(n, group(s, "shop"))).toBe(true);
      expect(n.y).toBeGreaterThanOrEqual(group(s, "shop").y + group(s, "shop").header! - EPS);
    }
    expect(node(s, "core")).toMatchObject({ parent: "lib" });
    expect(s.groups.map((g) => g.id).sort()).toEqual(["lib", "shop"]);
    const nested = await scene({
      ...shop,
      packages: [{ id: "root", children: ["shop"] }, ...shop.packages],
    });
    const [outer, inner] = nested.groups;
    expect([outer?.id, outer?.depth, inner?.id, inner?.depth]).toEqual(["root", 0, "shop", 1]);
    expect(inner).toMatchObject({ variant: "package" });
    expect(inside(inner!, outer!)).toBe(true);
    expect(inner!.y).toBeGreaterThanOrEqual(outer!.y + outer!.header! - EPS);
  });

  it("puts element rows in order inside the package box, below the header, without overlap", async () => {
    const s = await scene();
    const web = node(s, "web");
    expect(web.artifacts?.map((a) => a.lines[0])).toEqual(["CartPage", "CheckoutPage"]);
    const title = ink(web.label);
    const rows = web.artifacts!.map(ink);
    expect(rows).toHaveLength(2);
    for (const r of rows) {
      expect(inside(r, web)).toBe(true);
      expect(r.y).toBeGreaterThanOrEqual(web.y + web.header! - EPS);
      expect(overlap(r, title)).toBe(false);
    }
    expect(overlap(rows[0]!, rows[1]!)).toBe(false);
    expect(rows[1]!.y).toBeGreaterThan(rows[0]!.y);
    expect(node(s, "util").artifacts).toBeUndefined();
  });

  it("sizes the name tab to the title and puts it on the top-left of the body", async () => {
    const s = await scene({
      ...shop,
      packages: shop.packages.map((p) =>
        p.id === "shop" ? { ...p, label: "shop.platform.core" } : p,
      ),
    });
    const g = group(s, "shop");
    expect(g).toBeDefined();
    const tab = g.tab!;
    expect(tab.w).toBeGreaterThanOrEqual(textWidth("shop.platform.core", g.label.size, 600));
    expect(Math.abs(tab.x - g.x)).toBeLessThan(2);
    expect(Math.abs(tab.y - g.y)).toBeLessThan(2);
    expect(tab.w).toBeLessThan(g.w);
    expect(inside(tab, g)).toBe(true);
    expect(inside(ink(g.label), tab)).toBe(true);
  });

  it("draws one dependency edge per dependency, from -> to, kind dependency, with kind labels", async () => {
    const s = await scene({
      ...shop,
      packages: [...shop.packages, { id: "a", merges: ["util"] }, { id: "b", dependsOn: ["util"] }],
    });
    expect(s.edges.map((e) => [e.from, e.to]).sort()).toEqual(
      [
        ["web", "orders"],
        ["orders", "billing"],
        ["billing", "util"],
        ["a", "util"],
        ["b", "util"],
      ].sort(),
    );
    for (const e of s.edges) expect(e.rel!.kind).toBe("dependency");
    const label = (a: string, b: string) => edge(s, a, b).label?.text.lines;
    expect(label("web", "orders")).toEqual(["«import»"]);
    expect(label("billing", "util")).toEqual(["«access»"]);
    expect(label("a", "util")).toEqual(["«merge»"]);
    expect(edge(s, "orders", "billing").label).toBeUndefined();
    expect(edge(s, "b", "util").label).toBeUndefined();
    expect(edge(s, "b", "util").points.length).toBeGreaterThanOrEqual(2);
  });

  it("routes edges between a leaf and a container and between two containers on the borders", async () => {
    const s = await scene(wide);
    expect(s.edges).toHaveLength(5);
    for (const [from, to] of [
      ["ext", "shop"],
      ["shop", "lib"],
    ] as const) {
      const e = edge(s, from, to);
      expect(e.points.length).toBeGreaterThanOrEqual(2);
      expect(onBorder(box(s, from), e.points[0]!)).toBe(true);
      expect(onBorder(box(s, to), e.points[e.points.length - 1]!)).toBe(true);
    }
    expect(edge(s, "shop", "lib").label?.text.lines).toEqual(["«merge»"]);
  });

  it("keeps edges off every title and tab and labels off every title", async () => {
    for (const raw of [shop, wide]) {
      const s = await scene(raw);
      const boxes = titleBoxes(s);
      expect(boxes.length).toBeGreaterThanOrEqual(s.nodes.length + s.groups.length);
      expect(s.edges.length).toBeGreaterThanOrEqual(3);
      for (const e of s.edges) {
        for (const b of boxes) expect(crosses(e.points, b)).toBe(false);
        if (e.label) for (const b of boxes) expect(overlap(e.label.box, b)).toBe(false);
      }
    }
  });

  it("passes the geometry checks for the design example, down and right", async () => {
    for (const direction of ["down", "right"]) {
      const s = await scene(shop, { direction });
      expect(s.nodes).toHaveLength(4);
      expect(s.edges).toHaveLength(3);
      expect(checkGeometry(s)).toEqual([]);
    }
  });

  it("stacks dependents top to bottom for down and left to right for right", async () => {
    const down = await scene(shop, { direction: "down" });
    const right = await scene(shop, { direction: "right" });
    const [w, o, b, u] = ["web", "orders", "billing", "util"].map((id) => box(down, id));
    expect(w!.y + w!.h).toBeLessThanOrEqual(o!.y + EPS);
    expect(o!.y).toBeLessThan(b!.y);
    expect(b!.y).toBeLessThan(u!.y);
    const [rw, ro, rb, ru] = ["web", "orders", "billing", "util"].map((id) => box(right, id));
    expect(rw!.x + rw!.w).toBeLessThanOrEqual(ro!.x + EPS);
    expect(ro!.x).toBeLessThan(rb!.x);
    expect(rb!.x).toBeLessThan(ru!.x);
  });

  it("is deterministic", async () => {
    const a = await scene(wide);
    expect(a.nodes.length).toBeGreaterThan(0);
    expect(a).toEqual(await scene(wide));
  });
});
