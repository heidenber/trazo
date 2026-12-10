// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { describe, expect, it } from "vitest";
import { checkGeometry } from "../../src/check/geometry.js";
import { layoutActivity } from "../../src/layout/activity.js";
import { activitySchema, buildActivity } from "../../src/model/activity.js";
import type { Box, Scene, SceneEdge, SceneNode } from "../../src/scene.js";

const input = {
  type: "activity",
  title: "Order fulfilment",
  partitions: [
    { id: "customer", label: "Customer", nodes: ["start", "place", "paid"] },
    {
      id: "shop",
      label: "Shop",
      nodes: ["check", "ok", "pay", "split", "pack", "ship", "sync", "order", "done", "rejected"],
    },
  ],
  nodes: [
    { id: "start", kind: "initial" },
    { id: "place", label: "Place order", kind: "action" },
    { id: "check", label: "Check stock", kind: "action" },
    { id: "ok", kind: "decision" },
    { id: "split", kind: "fork" },
    { id: "pay", label: "Charge card", kind: "action" },
    { id: "pack", label: "Pack items", kind: "action" },
    { id: "sync", kind: "join" },
    { id: "order", label: "Order", kind: "object", state: "paid" },
    { id: "ship", label: "Ship order", kind: "action" },
    { id: "done", kind: "final" },
    { id: "rejected", kind: "flow-final" },
    { id: "paid", label: "Notify customer", kind: "action" },
  ],
  flows: [
    "start -> place",
    "place -> check: submit",
    "check -> ok",
    "ok -> split: in stock",
    "ok -> rejected: out of stock",
    "split -> pay",
    "split -> pack",
    "pay -> sync",
    "pack -> sync",
    "sync -> order",
    "order -> ship",
    "ship -> paid",
    "paid -> done",
  ],
};

// A fork with three branches and a join with three feeders, so several edges meet one bar.
const wide = {
  type: "activity",
  title: "Wide",
  nodes: [
    { id: "s", kind: "initial" },
    { id: "f", kind: "fork" },
    { id: "a", label: "A", kind: "action" },
    { id: "b", label: "B", kind: "action" },
    { id: "c", label: "C", kind: "action" },
    { id: "j", kind: "join" },
    { id: "e", kind: "final" },
  ],
  flows: ["s -> f", "f -> a", "f -> b", "f -> c", "a -> j", "b -> j", "c -> j", "j -> e"],
};

async function scene(raw: object = input): Promise<Scene> {
  const { diagram, issues } = buildActivity(activitySchema.parse(raw));
  expect(issues.filter((i) => i.severity === "error")).toEqual([]);
  return layoutActivity(diagram!);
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

describe("activity layout", () => {
  it("draws each kind with its own shape and keeps the kind on the node", async () => {
    const s = await scene({
      ...input,
      nodes: [...input.nodes, { id: "m", kind: "merge" }],
      flows: [
        ...input.flows.filter((f) => f !== "paid -> done"),
        "paid -> m",
        "check -> m",
        "m -> done",
      ],
      partitions: [
        input.partitions[0],
        { ...input.partitions[1], nodes: [...input.partitions[1]!.nodes, "m"] },
      ],
    });
    expect(s.nodes).toHaveLength(14);
    for (const [id, kind, shape] of [
      ["place", "action", "state"],
      ["start", "initial", "initial"],
      ["done", "final", "final"],
      ["rejected", "flow-final", "flow-final"],
      ["ok", "decision", "diamond"],
      ["m", "merge", "diamond"],
      ["split", "fork", "bar"],
      ["sync", "join", "bar"],
      ["order", "object", "object"],
    ] as const) {
      expect(node(s, id).kind).toBe(kind);
      expect(node(s, id).shape).toBe(shape);
    }
  });

  it("labels actions and objects, leaves control nodes unlabeled, and shows an object state as [state]", async () => {
    const s = await scene();
    expect(s.nodes).toHaveLength(13);
    expect(node(s, "place").label.lines.join(" ")).toBe("Place order");
    expect(node(s, "order").label.lines.join(" ")).toBe("Order");
    expect(node(s, "order").subtitle?.lines).toEqual(["[paid]"]);
    expect(node(s, "ship").subtitle).toBeUndefined();
    const plain = await scene({
      ...input,
      nodes: input.nodes.map((n) => (n.id === "order" ? { ...n, state: undefined } : n)),
    });
    expect(node(plain, "order").subtitle).toBeUndefined();
    for (const id of ["start", "ok", "split", "sync", "done", "rejected"])
      expect(node(s, id).label.lines.join("")).toBe("");
  });

  it("sizes initial, final and flow-final as small circles and decisions as diamonds with room", async () => {
    const s = await scene();
    expect(s.nodes).toHaveLength(13);
    for (const id of ["start", "done", "rejected"]) {
      const n = node(s, id);
      expect(n.w).toBe(n.h);
      expect(n.w).toBeGreaterThanOrEqual(16);
      expect(n.w).toBeLessThanOrEqual(24);
    }
    expect(node(s, "ok").w).toBeGreaterThanOrEqual(24);
    expect(node(s, "ok").h).toBeGreaterThanOrEqual(24);
    expect(node(s, "place").w).toBeGreaterThan(node(s, "ok").w);
  });

  it("draws fork and join as thin bars across the flow: wide when down, tall when right", async () => {
    const down = await scene();
    expect(down.nodes).toHaveLength(13);
    for (const id of ["split", "sync"]) {
      const b = node(down, id);
      expect(b.h).toBeLessThanOrEqual(10);
      expect(b.w).toBeGreaterThan(b.h * 4);
    }
    const right = await scene({ ...input, direction: "right" });
    expect(right.nodes).toHaveLength(13);
    for (const id of ["split", "sync"]) {
      const b = node(right, id);
      expect(b.w).toBeLessThanOrEqual(10);
      expect(b.h).toBeGreaterThan(b.w * 4);
    }
  });

  it("draws a guard on a flow leaving a decision as [text], and other labels as written", async () => {
    const s = await scene();
    expect(s.edges).toHaveLength(13);
    expect(edge(s, "ok", "split").label?.text.lines.join(" ")).toBe("[in stock]");
    expect(edge(s, "ok", "rejected").label?.text.lines.join(" ")).toBe("[out of stock]");
    expect(edge(s, "place", "check").label?.text.lines.join(" ")).toBe("submit");
    expect(edge(s, "check", "ok").label).toBeUndefined();
    expect(s.edges.filter((e) => e.label)).toHaveLength(3);
  });

  it("draws partitions as lanes holding exactly their nodes: columns when down, rows when right", async () => {
    for (const direction of ["down", "right"] as const) {
      const s = await scene({ ...input, direction });
      expect(s.nodes).toHaveLength(13);
      expect(s.groups).toHaveLength(2);
      const [c, sh] = [group(s, "customer"), group(s, "shop")];
      expect(c).toMatchObject({ variant: "lane", depth: 0 });
      expect(c.header).toBeGreaterThan(0);
      expect(c.label.lines).toEqual(["Customer"]);
      expect(sh.label.lines).toEqual(["Shop"]);
      if (direction === "down") {
        expect(c.columns).toBe(true);
        expect(c.x + c.w).toBeLessThanOrEqual(sh.x + EPS);
      } else {
        expect(c.columns).toBeUndefined();
        expect(c.y + c.h).toBeLessThanOrEqual(sh.y + EPS);
      }
      for (const p of input.partitions) {
        const g = group(s, p.id);
        for (const n of s.nodes) {
          if (p.nodes.includes(n.id)) {
            expect(inside(n, g)).toBe(true);
            expect(n.parent).toBe(p.id);
          } else {
            expect(overlap(n, g)).toBe(false);
          }
        }
      }
      expect(overlap(c, sh)).toBe(false);
    }
    const { partitions: _p, ...rest } = input;
    const flat = await scene(rest);
    expect(flat.nodes).toHaveLength(13);
    expect(flat.groups).toEqual([]);
    expect(flat.nodes.every((n) => n.parent === undefined)).toBe(true);
  });

  it("flows top to bottom by default and left to right with direction right", async () => {
    const down = await scene();
    expect(down.nodes).toHaveLength(13);
    for (const [a, b] of [
      ["place", "check"],
      ["check", "ok"],
      ["pay", "sync"],
      ["ship", "paid"],
    ] as const)
      expect(node(down, a).y + node(down, a).h).toBeLessThanOrEqual(node(down, b).y + EPS);
    const right = await scene({ ...input, direction: "right" });
    expect(right.nodes).toHaveLength(13);
    for (const [a, b] of [
      ["place", "check"],
      ["check", "ok"],
      ["pay", "sync"],
      ["ship", "paid"],
    ] as const)
      expect(node(right, a).x + node(right, a).w).toBeLessThanOrEqual(node(right, b).x + EPS);
    expect(await scene({ ...input, direction: "down" })).toEqual(down);
  });

  it("is deterministic", async () => {
    const first = await scene();
    expect(first.nodes).toHaveLength(13);
    expect(first.edges).toHaveLength(13);
    expect(await scene()).toEqual(first);
    expect(JSON.stringify(await scene())).toBe(JSON.stringify(first));
  });

  it("never overlaps nodes and keeps everything inside the canvas, down and right", async () => {
    for (const direction of ["down", "right"]) {
      const s = await scene({ ...input, direction });
      expect(s.nodes).toHaveLength(13);
      expect(s.width).toBeGreaterThan(0);
      expect(s.height).toBeGreaterThan(0);
      s.nodes.forEach((a, i) => {
        expect(a.x).toBeGreaterThanOrEqual(0);
        expect(a.y).toBeGreaterThanOrEqual(0);
        expect(a.x + a.w).toBeLessThanOrEqual(s.width + EPS);
        expect(a.y + a.h).toBeLessThanOrEqual(s.height + EPS);
        for (const b of s.nodes.slice(i + 1)) expect(overlap(a, b)).toBe(false);
      });
    }
  });

  it("starts and ends every edge on the outline of its nodes", async () => {
    const s = await scene();
    expect(s.edges).toHaveLength(13);
    for (const e of s.edges) {
      expect(e.points.length).toBeGreaterThanOrEqual(2);
      expect(borderGap(node(s, e.from), e.points[0]!)).toBeLessThanOrEqual(1.5);
      expect(borderGap(node(s, e.to), e.points.at(-1)!)).toBeLessThanOrEqual(1.5);
    }
  });

  it("keeps several edges on one fork or join bar on distinct points of its outline", async () => {
    for (const direction of ["down", "right"]) {
      const s = await scene({ ...wide, direction });
      expect(s.edges).toHaveLength(8);
      for (const id of ["f", "j"]) {
        const bar = node(s, id);
        const ends = s.edges.flatMap((e) => [
          ...(e.from === id ? [e.points[0]!] : []),
          ...(e.to === id ? [e.points.at(-1)!] : []),
        ]);
        expect(ends).toHaveLength(4);
        for (const p of ends) expect(borderGap(bar, p)).toBeLessThanOrEqual(1.5);
        ends.forEach((p, i) => {
          for (const q of ends.slice(i + 1))
            expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(4);
        });
      }
    }
  });

  it("keeps edge labels off every node and off each other, and passes the geometry check", async () => {
    for (const direction of ["down", "right"]) {
      const s = await scene({ ...input, direction });
      const labeled = s.edges.filter((e) => e.label);
      expect(labeled).toHaveLength(3);
      labeled.forEach((e, i) => {
        for (const n of s.nodes) expect(overlap(e.label!.box, n)).toBe(false);
        for (const o of labeled.slice(i + 1))
          expect(overlap(e.label!.box, o.label!.box)).toBe(false);
      });
      expect(s.nodes).toHaveLength(13);
      expect(checkGeometry(s)).toEqual([]);
    }
    expect((await scene(wide)).nodes).toHaveLength(7);
    expect(checkGeometry(await scene(wide))).toEqual([]);
  });
});

describe("activity layout: interleaved partitions", () => {
  const trip = {
    type: "activity",
    title: "Handover",
    partitions: [
      { id: "a", label: "A", nodes: ["s", "a1", "a2", "a3"] },
      { id: "b", label: "B", nodes: ["b1", "b2"] },
      { id: "c", label: "C", nodes: ["c1", "c2", "e"] },
    ],
    nodes: [
      { id: "s", kind: "initial" },
      { id: "a1", label: "A one", kind: "action" },
      { id: "b1", label: "B one", kind: "action" },
      { id: "c1", label: "C one", kind: "action" },
      { id: "a2", label: "A two", kind: "action" },
      { id: "b2", label: "B two", kind: "action" },
      { id: "c2", label: "C two", kind: "action" },
      { id: "a3", label: "A three", kind: "action" },
      { id: "e", kind: "final" },
    ],
    flows: [
      "s -> a1",
      "a1 -> b1",
      "b1 -> c1",
      "c1 -> a2",
      "a2 -> b2",
      "b2 -> c2",
      "c2 -> a3",
      "a3 -> e",
    ],
  };

  it("goes through three partitions and back with no backward edge, down and right", async () => {
    for (const direction of ["down", "right"] as const) {
      const s = await scene({ ...trip, direction });
      expect(s.nodes).toHaveLength(9);
      expect(s.edges).toHaveLength(8);
      for (const e of s.edges) {
        const [from, to] = [node(s, e.from), node(s, e.to)];
        const [a, b] = [e.points[0]!, e.points.at(-1)!];
        if (direction === "down") {
          expect(b.y).toBeGreaterThan(a.y - EPS);
          expect(from.y + from.h).toBeLessThanOrEqual(to.y + EPS);
        } else {
          expect(b.x).toBeGreaterThan(a.x - EPS);
          expect(from.x + from.w).toBeLessThanOrEqual(to.x + EPS);
        }
      }
      expect(checkGeometry(s)).toEqual([]);
    }
  });
});
