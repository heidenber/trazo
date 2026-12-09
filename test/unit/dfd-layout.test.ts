// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { describe, expect, it } from "vitest";
import { checkGeometry } from "../../src/check/geometry.js";
import { layoutDfd } from "../../src/layout/dfd.js";
import { buildDfd, dfdSchema } from "../../src/model/dfd.js";
import type { Box, Scene, SceneEdge, SceneNode } from "../../src/scene.js";

const input = {
  type: "dfd",
  title: "Order handling",
  nodes: [
    { id: "customer", label: "Customer", kind: "external" },
    { id: "take", label: "Take order", kind: "process", note: "Validates the cart" },
    { id: "bill", label: "Bill order", kind: "process" },
    { id: "orders", label: "Orders", kind: "store" },
    { id: "stock", label: "Stock", kind: "store" },
    { id: "bank", label: "Bank", kind: "external" },
  ],
  flows: [
    "customer -> take: order details",
    "take -> orders: new order",
    "orders -> bill: order total",
    "bill -> bank: payment request",
    "bank -> bill: payment result",
    "bill -> customer: invoice",
    "take -> stock: reservation",
  ],
  boundaries: [{ id: "internal", label: "Shop backend", children: ["take", "bill", "orders"] }],
};

async function scene(raw: object = input): Promise<Scene> {
  const { diagram, issues } = buildDfd(dfdSchema.parse(raw));
  expect(issues.filter((i) => i.severity === "error")).toEqual([]);
  return layoutDfd(diagram!);
}

const EPS = 0.5;
const node = (s: Scene, id: string): SceneNode => s.nodes.find((n) => n.id === id)!;
const edge = (s: Scene, from: string, to: string): SceneEdge =>
  s.edges.find((e) => e.from === from && e.to === to)!;
const group = (s: Scene, id: string) => s.groups.find((g) => g.id === id)!;
const inside = (a: Box, b: Box) =>
  a.x >= b.x - EPS &&
  a.y >= b.y - EPS &&
  a.x + a.w <= b.x + b.w + EPS &&
  a.y + a.h <= b.y + b.h + EPS;
const overlap = (a: Box, b: Box) =>
  Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > EPS &&
  Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > EPS;
/** Distance of a point from the border of a box (0 on it, also from inside). */
function borderGap(n: Box, p: { x: number; y: number }): number {
  const dx = Math.max(n.x - p.x, 0, p.x - (n.x + n.w));
  const dy = Math.max(n.y - p.y, 0, p.y - (n.y + n.h));
  if (dx || dy) return Math.hypot(dx, dy);
  return Math.min(p.x - n.x, n.x + n.w - p.x, p.y - n.y, n.y + n.h - p.y);
}

describe("dfd layout", () => {
  it("draws each kind with its own shape and keeps the kind on the node", async () => {
    const s = await scene();
    expect(s.nodes).toHaveLength(6);
    for (const [id, kind] of [
      ["take", "process"],
      ["bill", "process"],
      ["orders", "store"],
      ["stock", "store"],
      ["customer", "external"],
      ["bank", "external"],
    ] as const) {
      expect(node(s, id).shape).toBe(kind);
      expect(node(s, id).kind).toBe(kind);
    }
    expect(node(s, "take").note).toBe("Validates the cart");
  });

  it("numbers processes 1, 2 and stores D1, D2 in declaration order; externals have no number", async () => {
    const s = await scene();
    expect(s.nodes).toHaveLength(6);
    expect(node(s, "take").number?.lines).toEqual(["1"]);
    expect(node(s, "bill").number?.lines).toEqual(["2"]);
    expect(node(s, "orders").number?.lines).toEqual(["D1"]);
    expect(node(s, "stock").number?.lines).toEqual(["D2"]);
    expect(node(s, "customer").number).toBeUndefined();
    expect(node(s, "bank").number).toBeUndefined();
  });

  it("puts a process number in a top band above its label and a store id in a cell left of it", async () => {
    const s = await scene();
    const p = node(s, "take");
    expect(p.number).toBeDefined();
    expect(p.header).toBeGreaterThan(0);
    expect(p.number!.y).toBeLessThan(p.y + p.header!);
    expect(p.label.y).toBeGreaterThan(p.y + p.header!);
    const st = node(s, "orders");
    expect(st.number).toBeDefined();
    expect(st.header).toBeGreaterThan(0);
    expect(st.number!.x).toBeLessThan(st.x + st.header!);
    expect(st.label.x).toBeGreaterThanOrEqual(st.x + st.header! - EPS);
    expect(node(s, "customer").header).toBeUndefined();
  });

  it("draws every flow as an edge with its data label on a box, none for an unlabeled flow", async () => {
    const s = await scene({
      ...input,
      flows: [...input.flows, { from: "stock", to: "take" }],
    });
    expect(s.edges).toHaveLength(8);
    expect(edge(s, "customer", "take").label?.text.lines.join(" ")).toBe("order details");
    expect(edge(s, "bill", "customer").label?.text.lines.join(" ")).toBe("invoice");
    expect(edge(s, "stock", "take").label).toBeUndefined();
    for (const e of s.edges) expect(e.style).toBe("sync");
    for (const e of s.edges.filter((x) => x.label)) {
      expect(e.label!.box.w).toBeGreaterThan(0);
      expect(e.label!.text.lines.length).toBeGreaterThan(0);
    }
  });

  it("draws two opposite flows between the same pair as two separate lines", async () => {
    const s = await scene();
    const a = edge(s, "bill", "bank");
    const b = edge(s, "bank", "bill");
    expect(a).toBeDefined();
    expect(b).toBeDefined();
    expect(a.id).not.toBe(b.id);
    expect(a.points).not.toEqual([...b.points].reverse());
    expect(overlap(a.label!.box, b.label!.box)).toBe(false);
  });

  it("draws boundaries as groups around their children, or none without boundaries", async () => {
    const s = await scene();
    expect(s.groups).toHaveLength(1);
    const g = group(s, "internal");
    expect(g).toMatchObject({ variant: "group", depth: 0 });
    expect(g.label.lines).toEqual(["Shop backend"]);
    for (const id of ["take", "bill", "orders"]) {
      expect(inside(node(s, id), g)).toBe(true);
      expect(node(s, id).parent).toBe("internal");
    }
    for (const id of ["customer", "bank", "stock"]) {
      expect(overlap(node(s, id), g)).toBe(false);
      expect(node(s, id).parent).toBeUndefined();
    }
    const { boundaries: _b, ...rest } = input;
    expect((await scene(rest)).groups).toEqual([]);
  });

  it("nests a boundary inside another, outer groups first", async () => {
    const s = await scene({
      ...input,
      boundaries: [
        { id: "outer", label: "Cloud", children: ["inner", "stock"] },
        { id: "inner", label: "Shop backend", children: ["take", "bill", "orders"] },
      ],
    });
    expect(s.groups.map((g) => g.id)).toEqual(["outer", "inner"]);
    expect(group(s, "outer").depth).toBe(0);
    expect(group(s, "inner").depth).toBe(1);
    expect(inside(group(s, "inner"), group(s, "outer"))).toBe(true);
    expect(inside(node(s, "stock"), group(s, "outer"))).toBe(true);
    expect(node(s, "take").parent).toBe("inner");
    expect(node(s, "stock").parent).toBe("outer");
  });

  it("flows left to right by default and top to bottom with direction down", async () => {
    const chain = {
      type: "dfd",
      title: "Chain",
      nodes: [
        { id: "a", kind: "external" },
        { id: "p", kind: "process" },
        { id: "s", kind: "store" },
      ],
      flows: ["a -> p: in", "p -> s: out"],
    };
    const right = await scene(chain);
    expect(right.nodes).toHaveLength(3);
    expect(node(right, "a").x + node(right, "a").w).toBeLessThanOrEqual(node(right, "p").x + EPS);
    expect(node(right, "p").x + node(right, "p").w).toBeLessThanOrEqual(node(right, "s").x + EPS);
    const down = await scene({ ...chain, direction: "down" });
    expect(down.nodes).toHaveLength(3);
    expect(node(down, "a").y + node(down, "a").h).toBeLessThanOrEqual(node(down, "p").y + EPS);
    expect(node(down, "p").y + node(down, "p").h).toBeLessThanOrEqual(node(down, "s").y + EPS);
  });

  it("is deterministic", async () => {
    const first = await scene();
    expect(first.nodes).toHaveLength(6);
    expect(first.edges).toHaveLength(7);
    expect(await scene()).toEqual(first);
    expect(JSON.stringify(await scene())).toBe(JSON.stringify(first));
  });

  it("never overlaps nodes and keeps everything inside the canvas", async () => {
    const s = await scene();
    expect(s.nodes).toHaveLength(6);
    expect(s.width).toBeGreaterThan(0);
    expect(s.height).toBeGreaterThan(0);
    s.nodes.forEach((a, i) => {
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.y).toBeGreaterThanOrEqual(0);
      expect(a.x + a.w).toBeLessThanOrEqual(s.width + EPS);
      expect(a.y + a.h).toBeLessThanOrEqual(s.height + EPS);
      for (const b of s.nodes.slice(i + 1)) expect(overlap(a, b)).toBe(false);
    });
  });

  it("starts and ends every edge on the outline of its nodes", async () => {
    const s = await scene();
    expect(s.edges).toHaveLength(7);
    for (const e of s.edges) {
      expect(e.points.length).toBeGreaterThanOrEqual(2);
      expect(borderGap(node(s, e.from), e.points[0]!)).toBeLessThanOrEqual(1.5);
      expect(borderGap(node(s, e.to), e.points.at(-1)!)).toBeLessThanOrEqual(1.5);
    }
  });

  it("keeps edge labels off every node and off each other, and passes the geometry check", async () => {
    const s = await scene();
    const labeled = s.edges.filter((e) => e.label);
    expect(labeled).toHaveLength(7);
    labeled.forEach((e, i) => {
      for (const n of s.nodes) expect(overlap(e.label!.box, n)).toBe(false);
      for (const o of labeled.slice(i + 1)) expect(overlap(e.label!.box, o.label!.box)).toBe(false);
    });
    expect(s.nodes).toHaveLength(6);
    expect(checkGeometry(s)).toEqual([]);
  });
});
