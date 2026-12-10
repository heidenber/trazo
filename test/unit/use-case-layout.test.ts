// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { describe, expect, it } from "vitest";
import { checkGeometry } from "../../src/check/geometry.js";
import { layoutUseCase } from "../../src/layout/use-case.js";
import { buildUseCase, useCaseSchema } from "../../src/model/use-case.js";
import type { Box, Scene, SceneEdge, SceneNode } from "../../src/scene.js";

const input = {
  type: "use-case",
  title: "Online shop",
  system: "Shop",
  actors: [
    { id: "customer", label: "Customer", uses: ["browse", "checkout"] },
    { id: "member", label: "Member", parent: "customer", uses: ["history"] },
    { id: "bank", label: "Payment provider", side: "right", uses: ["pay"] },
  ],
  useCases: [
    { id: "browse", label: "Browse catalog" },
    { id: "checkout", label: "Check out", includes: ["pay"] },
    { id: "pay", label: "Pay" },
    { id: "coupon", label: "Apply coupon", extends: ["checkout"] },
    { id: "history", label: "View order history", note: "Members only" },
  ],
};

async function scene(raw: object = input): Promise<Scene> {
  const { diagram, issues } = buildUseCase(useCaseSchema.parse(raw));
  expect(issues.filter((i) => i.severity === "error")).toEqual([]);
  return layoutUseCase(diagram!);
}

const EPS = 0.5;
const ids = (s: Scene, group: "actor" | "usecase") => s.nodes.filter((n) => n.shape === group);
const node = (s: Scene, id: string): SceneNode => s.nodes.find((n) => n.id === id)!;
const edge = (s: Scene, from: string, to: string): SceneEdge =>
  s.edges.find((e) => e.from === from && e.to === to)!;
const cy = (b: Box) => b.y + b.h / 2;
const inside = (a: Box, b: Box) =>
  a.x >= b.x - EPS &&
  a.y >= b.y - EPS &&
  a.x + a.w <= b.x + b.w + EPS &&
  a.y + a.h <= b.y + b.h + EPS;
const overlap = (a: Box, b: Box) =>
  Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > EPS &&
  Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > EPS;
const boundary = (s: Scene) => s.groups.find((g) => g.id === "system")!;

/** Distance of a point from the node outline: ellipse equation for use cases, box border for actors. */
function outlineGap(n: SceneNode, p: { x: number; y: number }): number {
  if (n.shape === "usecase") {
    const rx = n.w / 2;
    const ry = n.h / 2;
    const k = Math.hypot((p.x - (n.x + rx)) / rx, (p.y - cy(n)) / ry);
    return Math.abs(k - 1) * Math.min(rx, ry);
  }
  // An actor's outline is its box, or for an association the stick figure (28 x 44) atop it.
  if (n.shape === "actor")
    return Math.min(rectGap(n, p), rectGap({ x: n.x + n.w / 2 - 14, y: n.y, w: 28, h: 44 }, p));
  return rectGap(n, p);
}

function rectGap(n: Box, p: { x: number; y: number }): number {
  const dx = Math.max(n.x - p.x, 0, p.x - (n.x + n.w));
  const dy = Math.max(n.y - p.y, 0, p.y - (n.y + n.h));
  if (dx || dy) return Math.hypot(dx, dy);
  return Math.min(p.x - n.x, n.x + n.w - p.x, p.y - n.y, n.y + n.h - p.y);
}

describe("use-case layout", () => {
  it("draws use cases as usecase ellipses and actors as figures with the label below", async () => {
    const s = await scene();
    expect(
      ids(s, "usecase")
        .map((n) => n.id)
        .sort(),
    ).toEqual(["browse", "checkout", "coupon", "history", "pay"]);
    expect(
      ids(s, "actor")
        .map((n) => n.id)
        .sort(),
    ).toEqual(["bank", "customer", "member"]);
    expect(s.nodes).toHaveLength(8);
    for (const a of ids(s, "actor")) {
      expect(a.kind).toBe("actor");
      expect(a.label.anchor).toBe("middle");
      expect(a.label.x).toBeCloseTo(a.x + a.w / 2, 0);
      expect(a.label.y).toBeGreaterThan(a.y + a.h / 2);
      expect(a.label.y).toBeLessThanOrEqual(a.y + a.h + EPS);
    }
    for (const u of ids(s, "usecase")) expect(u.kind).toBe("usecase");
    expect(node(s, "history").note).toBe("Members only");
  });

  it("draws the system boundary as one group around the use cases, or none without system", async () => {
    const s = await scene();
    expect(s.groups).toHaveLength(1);
    expect(boundary(s)).toMatchObject({ variant: "group", depth: 0 });
    expect(boundary(s).label.lines).toEqual(["Shop"]);
    const { system: _system, ...rest } = input;
    expect((await scene(rest)).groups).toEqual([]);
  });

  it("keeps every use case fully inside the boundary and every actor fully outside", async () => {
    const s = await scene();
    const g = boundary(s);
    expect(g).toBeDefined();
    expect(ids(s, "usecase")).toHaveLength(5);
    expect(ids(s, "actor")).toHaveLength(3);
    for (const u of ids(s, "usecase")) expect(inside(u, g)).toBe(true);
    for (const a of ids(s, "actor")) expect(overlap(a, g)).toBe(false);
  });

  it("puts left actors left of the boundary and right actors right of it", async () => {
    const s = await scene();
    const g = boundary(s);
    for (const id of ["customer", "member"])
      expect(node(s, id).x + node(s, id).w).toBeLessThanOrEqual(g.x + EPS);
    expect(node(s, "bank").x).toBeGreaterThanOrEqual(g.x + g.w - EPS);
  });

  it("centers an actor vertically on the use cases it uses", async () => {
    const s = await scene({
      ...input,
      actors: [
        { id: "customer", uses: ["browse", "checkout", "pay"] },
        { id: "bank", side: "right", uses: ["pay"] },
      ],
      useCases: input.useCases.filter((u) => u.id !== "history"),
    });
    const mean = (xs: string[]) => xs.reduce((t, id) => t + cy(node(s, id)), 0) / xs.length;
    expect(Math.abs(cy(node(s, "customer")) - mean(["browse", "checkout", "pay"]))).toBeLessThan(3);
    expect(Math.abs(cy(node(s, "bank")) - cy(node(s, "pay")))).toBeLessThan(3);
  });

  it("never overlaps actors of one column and keeps a gap, even when they share a use case", async () => {
    const s = await scene({
      ...input,
      actors: [
        { id: "a", uses: ["browse"] },
        { id: "b", uses: ["browse"] },
        { id: "c", uses: ["browse", "pay"] },
      ],
      useCases: input.useCases.filter((u) => u.id !== "history"),
    });
    const col = ["a", "b", "c"].map((id) => node(s, id)).sort((p, q) => p.y - q.y);
    for (let i = 1; i < col.length; i++) {
      expect(col[i]!.y - (col[i - 1]!.y + col[i - 1]!.h)).toBeGreaterThanOrEqual(8 - EPS);
    }
    expect(new Set(col.map((n) => n.x)).size).toBe(1);
  });

  it("draws one association per `uses` entry: plain line, no arrowhead, actor to use case", async () => {
    const s = await scene();
    const pairs = [
      ["customer", "browse"],
      ["customer", "checkout"],
      ["member", "history"],
      ["bank", "pay"],
    ];
    for (const [a, u] of pairs) {
      const e = edge(s, a!, u!);
      expect(e.rel?.kind).toBe("association");
      expect(e.label).toBeUndefined();
      expect(e.ends).toBeUndefined();
    }
    expect(s.edges.filter((e) => e.rel?.kind === "association")).toHaveLength(pairs.length);
  });

  it("draws include and extend as dependency edges labelled «include» / «extend»", async () => {
    const s = await scene();
    const inc = edge(s, "checkout", "pay");
    expect(inc.rel?.kind).toBe("dependency");
    expect(inc.label?.text.lines).toEqual(["«include»"]);
    const ext = edge(s, "coupon", "checkout");
    expect(ext.rel?.kind).toBe("dependency");
    expect(ext.label?.text.lines).toEqual(["«extend»"]);
    expect(s.edges.filter((e) => e.rel?.kind === "dependency")).toHaveLength(2);
  });

  it("draws generalization from child to parent, for actors and for use cases", async () => {
    const s = await scene({
      ...input,
      useCases: [...input.useCases, { id: "guest-pay", label: "Pay as guest", parent: "pay" }],
    });
    for (const [c, p] of [
      ["member", "customer"],
      ["guest-pay", "pay"],
    ]) {
      const e = edge(s, c!, p!);
      expect(e.rel?.kind).toBe("generalization");
      expect(e.label).toBeUndefined();
    }
    expect(s.edges.filter((e) => e.rel?.kind === "generalization")).toHaveLength(2);
  });

  it("ends every edge on the outline of its two nodes", async () => {
    const s = await scene();
    expect(s.edges).toHaveLength(7);
    for (const e of s.edges) {
      expect(e.points.length).toBeGreaterThanOrEqual(2);
      expect(outlineGap(node(s, e.from), e.points[0]!)).toBeLessThan(2);
      expect(outlineGap(node(s, e.to), e.points[e.points.length - 1]!)).toBeLessThan(2);
    }
  });

  it("keeps edge labels off every node and passes the geometry checks for the design example", async () => {
    const s = await scene();
    expect(s.nodes).toHaveLength(8);
    expect(s.edges.filter((x) => x.label)).toHaveLength(2);
    for (const e of s.edges.filter((x) => x.label)) {
      for (const n of s.nodes) expect(overlap(e.label!.box, n)).toBe(false);
    }
    expect(checkGeometry(s).filter((i) => i.severity === "error")).toEqual([]);
    expect(checkGeometry(s)).toEqual([]);
  });

  it("is deterministic", async () => {
    const first = await scene();
    expect(first.nodes).toHaveLength(8);
    expect(first.edges).toHaveLength(7);
    expect(first).toEqual(await scene());
  });

  it("starts each association at the stick figure, not at the edge of the wider label", async () => {
    const s = await scene();
    const FIGURE_HALF = 14;
    const associations = s.edges.filter((e) => e.rel?.kind === "association");
    expect(associations).toHaveLength(4);
    for (const e of associations) {
      const a = node(s, e.from);
      expect(a.shape).toBe("actor");
      expect(Math.abs(e.points[0]!.x - (a.x + a.w / 2)), e.id).toBeLessThanOrEqual(FIGURE_HALF + 2);
    }
  });
});
