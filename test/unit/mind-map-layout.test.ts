// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkGeometry } from "../../src/check/geometry.js";
import { layoutMindMap } from "../../src/layout/mind-map.js";
import { placeTree, type TreeItem } from "../../src/layout/tree.js";
import { buildMindMap, mindMapSchema } from "../../src/model/mind-map.js";
import type { Scene, SceneEdge, SceneNode } from "../../src/scene.js";

// Scene contract (proposed):
// - the central topic is a `pill` with a larger label and no family; every other topic is a `box`;
// - `SceneNode.family` of a topic is the family of its first-level branch (palette below, input
//   order, cycling); the edge to a topic carries the same `family` and `curve: true`;
//   both fields are new on SceneEdge (src/scene.ts) and edges have `noArrow`;
// - a curved connector has 4 points: start, two control points, end (one cubic Bézier). It starts
//   at the middle of the parent's side that faces the child and ends at the middle of the child's
//   near side; both control points keep the height of their end (horizontal tangents).
// - sides (D6): leaves of a branch = leaves of its subtree (a topic without children counts 1);
//   the first k branches in input order go right and the rest left, where k (>= 1) minimises
//   |2 * leaves(first k) - total|; a tie takes the larger k. One branch goes right.
// - each side is placeTree "right" with the central topic as root (left side mirrored about the
//   central topic's vertical axis), shifted so its vertical extent is centred on the central topic.
const example = JSON.parse(
  readFileSync(new URL("../../examples/mind-map.json", import.meta.url), "utf8"),
);
const PALETTE = ["compute", "data", "messaging", "client", "external"];

async function sceneOf(raw: object): Promise<Scene> {
  const { diagram, issues } = buildMindMap(mindMapSchema.parse(raw));
  expect(issues.filter((i) => i.severity === "error")).toEqual([]);
  expect(diagram, "buildMindMap returned no diagram").toBeDefined();
  return layoutMindMap(diagram!);
}

const node = (s: Scene, id: string): SceneNode => {
  const n = s.nodes.find((x) => x.id === id);
  expect(n, `node ${id}`).toBeDefined();
  return n!;
};
const walk = (p: any, f: (p: any, parent?: any) => void, parent?: any) => {
  f(p, parent);
  (p.children ?? []).forEach((c: any) => walk(c, f, p));
};
const cx = (n: SceneNode) => n.x + n.w / 2;
const cy = (n: SceneNode) => n.y + n.h / 2;
const doc = (root: unknown) => ({ type: "mind-map", title: "T", root });
/** A branch with `w` leaves: a bare topic for 1, else a topic with w leaf children. */
const branch = (id: string, w: number) => ({
  id,
  label: id,
  children:
    w === 1 ? undefined : Array.from({ length: w }, (_, i) => ({ id: `${id}${i}`, label: "x" })),
});

async function sides(weights: number[]) {
  const s = await sceneOf(
    doc({ id: "c", label: "C", children: weights.map((w, i) => branch(`b${i}`, w)) }),
  );
  const root = node(s, "c");
  const right = weights.map((_, i) => `b${i}`).filter((id) => cx(node(s, id)) > cx(root));
  const left = weights.map((_, i) => `b${i}`).filter((id) => cx(node(s, id)) < cx(root));
  expect(right.length + left.length, "every branch is on a side").toBe(weights.length);
  return { right, left };
}

describe("mind-map layout: the central topic", () => {
  it("draws one topic per node in a scene of the mind-map type", async () => {
    const s = await sceneOf(example);
    const ids: string[] = [];
    walk(example.root, (p) => ids.push(p.id));
    expect(s.type).toBe("mind-map");
    expect(s.title).toBe("Launch plan");
    expect(s.nodes.map((n) => n.id).sort()).toEqual([...ids].sort());
    expect(s.width).toBeGreaterThan(0);
    expect(s.height).toBeGreaterThan(0);
  });

  it("is a pill with a larger label and no family; the other topics are boxes", async () => {
    const s = await sceneOf(example);
    const root = node(s, "launch");
    expect(root.shape).toBe("pill");
    expect(root.family).toBeUndefined();
    for (const n of s.nodes.filter((x) => x.id !== "launch")) {
      expect(n.shape, n.id).toBe("box");
      expect(root.label.size, n.id).toBeGreaterThan(n.label.size);
    }
  });

  it("sits between the sides and in the vertical middle of the scene", async () => {
    const s = await sceneOf(example);
    const root = node(s, "launch");
    expect(cy(root)).toBeCloseTo(s.height / 2, 0);
    for (const id of ["audience", "segments", "video"])
      expect(node(s, id).x, id).toBeGreaterThan(root.x + root.w);
    for (const id of ["content", "timeline", "feedback"])
      expect(node(s, id).x + node(s, id).w, id).toBeLessThan(root.x);
  });

  it("is alone and clean when it has no branches", async () => {
    const s = await sceneOf(doc({ id: "a", label: "Solo" }));
    expect(s.nodes.map((n) => n.id)).toEqual(["a"]);
    expect(s.edges).toEqual([]);
    expect(checkGeometry(s)).toEqual([]);
  });
});

describe("mind-map layout: sides", () => {
  it("puts audience, message and channels right and content, timeline and metrics left", async () => {
    const s = await sceneOf(example);
    const root = node(s, "launch");
    for (const id of ["audience", "message", "channels"])
      expect(cx(node(s, id)), id).toBeGreaterThan(cx(root));
    for (const id of ["content", "timeline", "metrics"])
      expect(cx(node(s, id)), id).toBeLessThan(cx(root));
    // the whole subtree follows its branch
    for (const id of ["segments", "social", "posts"])
      expect(cx(node(s, id)), id).toBeGreaterThan(cx(root));
    for (const id of ["blog", "launchday", "signups"])
      expect(cx(node(s, id)), id).toBeLessThan(cx(root));
  });

  // [leaves per branch] -> number of branches on the right (the rest go left)
  it.each([
    [[1], 1],
    [[1, 1], 1],
    [[1, 1, 1], 2], // tie between 1 and 2 branches on the right: the larger k
    [[1, 1, 1, 1], 2],
    [[1, 2, 1], 2], // tie again
    [[1, 5], 1], // never everything on one side
    [[5, 1], 1],
    [[3, 1, 1, 1], 1], // balanced by leaves, not by branch count
    [[1, 1, 1, 3], 3],
    [[2, 3, 3, 2, 3, 2], 3], // the example
  ])("splits leaves %j with %i branches on the right", async (weights, k) => {
    const { right, left } = await sides(weights);
    expect(right).toEqual(weights.map((_, i) => `b${i}`).slice(0, k));
    expect(left).toEqual(weights.map((_, i) => `b${i}`).slice(k));
  });

  it("keeps input order top to bottom on each side, at every level", async () => {
    const s = await sceneOf(example);
    walk(example.root, (p) => {
      const ys = (p.children ?? []).map((c: any) => cy(node(s, c.id)));
      const bySide = (right: boolean) =>
        (p.children ?? [])
          .filter((c: any) => cx(node(s, c.id)) > cx(node(s, "launch")) === right)
          .map((c: any) => cy(node(s, c.id)));
      if (p.id === "launch") {
        for (const side of [bySide(true), bySide(false)])
          expect(side).toEqual([...side].sort((a, b) => a - b));
        expect(bySide(true)).toHaveLength(3);
        expect(bySide(false)).toHaveLength(3);
      } else {
        expect(ys).toEqual([...ys].sort((a, b) => a - b));
      }
    });
  });

  it("centres each side's vertical extent on the central topic", async () => {
    const s = await sceneOf(example);
    const root = node(s, "launch");
    for (const right of [true, false]) {
      const side = s.nodes.filter((n) => n.id !== "launch" && cx(n) > cx(root) === right);
      const top = Math.min(...side.map((n) => n.y));
      const bottom = Math.max(...side.map((n) => n.y + n.h));
      expect((top + bottom) / 2, right ? "right" : "left").toBeCloseTo(cy(root), 0);
    }
  });

  it("draws each side as a tidy tree: placeTree right, the left side mirrored", async () => {
    const s = await sceneOf(example);
    const root = node(s, "launch");
    const item = (p: any): TreeItem => ({
      id: p.id,
      w: node(s, p.id).w,
      h: node(s, p.id).h,
      children: (p.children ?? []).map(item),
    });
    for (const [ids, right] of [
      [["audience", "message", "channels"], true],
      [["content", "timeline", "metrics"], false],
    ] as const) {
      const sideRoot = {
        ...item(example.root),
        children: ids.map((id) => item(example.root.children.find((c: any) => c.id === id))),
      };
      const placed = placeTree(sideRoot, "right");
      const first = placed.boxes.get(ids[0])!;
      const f = node(s, ids[0]);
      const all: string[] = [];
      for (const id of ids)
        walk(
          example.root.children.find((c: any) => c.id === id),
          (p) => all.push(p.id),
        );
      for (const id of all) {
        const want = placed.boxes.get(id)!;
        const got = node(s, id);
        expect(got.y - f.y, `${id} dy`).toBeCloseTo(want.y - first.y, 1);
        const dx = right ? got.x - f.x : f.x + f.w - (got.x + got.w);
        expect(dx, `${id} dx`).toBeCloseTo(want.x - first.x, 1);
      }
      expect(
        right ? f.x - (root.x + root.w) : root.x - (f.x + f.w),
        "gap to the centre",
      ).toBeCloseTo(first.x - root.w, 1);
    }
  });

  it("mirrors two identical branches about the central topic", async () => {
    const twin = (id: string) => ({
      id,
      label: "Twin",
      children: [
        {
          id: `${id}1`,
          label: "One",
          children: [
            { id: `${id}1a`, label: "Deep" },
            { id: `${id}1b`, label: "Deeper still" },
          ],
        },
        { id: `${id}2`, label: "Two" },
      ],
    });
    const s = await sceneOf(doc({ id: "c", label: "Centre", children: [twin("l"), twin("r")] }));
    const root = node(s, "c");
    const axis = cx(root);
    for (const suffix of ["", "1", "2", "1a", "1b"]) {
      const a = node(s, `l${suffix}`);
      const b = node(s, `r${suffix}`);
      expect(a.w, suffix).toBe(b.w);
      expect(a.y, `${suffix} y`).toBeCloseTo(b.y, 1);
      expect(a.x + a.w / 2 - axis, `${suffix} x`).toBeCloseTo(axis - (b.x + b.w / 2), 1);
    }
    expect(cx(node(s, "l"))).toBeGreaterThan(axis); // the first branch goes right
    expect(cx(node(s, "r"))).toBeLessThan(axis);
  });
});

describe("mind-map layout: curved branches", () => {
  it("draws one curve per parent-child link, in pre-order, without arrowheads", async () => {
    const s = await sceneOf(example);
    const links: [string, string][] = [];
    walk(example.root, (p) => (p.children ?? []).forEach((c: any) => links.push([p.id, c.id])));
    expect(s.edges.map((e) => [e.from, e.to])).toEqual(links);
    for (const e of s.edges as (SceneEdge & { curve?: true })[]) {
      expect(e.noArrow, `${e.to} noArrow`).toBe(true);
      expect(e.curve, `${e.to} curve`).toBe(true);
      expect(e.points, `${e.to} points`).toHaveLength(4);
    }
  });

  it("starts on the parent's side facing the child and ends on the child's near side", async () => {
    const s = await sceneOf(example);
    expect(s.edges).toHaveLength(22);
    for (const e of s.edges) {
      const from = node(s, e.from);
      const to = node(s, e.to);
      const toRight = cx(to) > cx(from);
      const [a, c1, c2, b] = e.points as [any, any, any, any];
      expect(a.x, `${e.to} start x`).toBeCloseTo(toRight ? from.x + from.w : from.x, 1);
      expect(a.y, `${e.to} start y`).toBeCloseTo(cy(from), 1);
      expect(b.x, `${e.to} end x`).toBeCloseTo(toRight ? to.x : to.x + to.w, 1);
      expect(b.y, `${e.to} end y`).toBeCloseTo(cy(to), 1);
      expect(c1.y, `${e.to} c1`).toBeCloseTo(a.y, 1);
      expect(c2.y, `${e.to} c2`).toBeCloseTo(b.y, 1);
      const [lo, hi] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
      for (const c of [c1, c2]) {
        expect(c.x).toBeGreaterThanOrEqual(lo);
        expect(c.x).toBeLessThanOrEqual(hi);
      }
    }
  });

  it("draws every topic a branch family connector, with the children's side facing out", async () => {
    // A left-side child hangs off its parent's left side, a right-side child off its right side.
    const s = await sceneOf(example);
    const e = s.edges.find((x) => x.to === "blog");
    expect(e, "edge to blog").toBeDefined();
    expect(e!.points[0]!.x).toBeCloseTo(node(s, "content").x, 1);
    const f = s.edges.find((x) => x.to === "segments");
    expect(f, "edge to segments").toBeDefined();
    expect(f!.points[0]!.x).toBeCloseTo(node(s, "audience").x + node(s, "audience").w, 1);
  });
});

describe("mind-map layout: family colours", () => {
  it("gives each first-level branch one family, from the palette in input order, cycling", async () => {
    const s = await sceneOf(example);
    example.root.children.forEach((b: any, i: number) => {
      walk(b, (p) => expect(node(s, p.id).family, p.id).toBe(PALETTE[i % PALETTE.length]));
    });
    expect(node(s, "metrics").family).toBe("compute"); // the sixth branch starts the palette again
  });

  it("gives each connector the family of the branch it belongs to", async () => {
    const s = await sceneOf(example);
    expect(s.edges).toHaveLength(22);
    for (const e of s.edges as (SceneEdge & { family?: string })[]) {
      if (e.from === "launch") expect(e.family, e.to).toBe(node(s, e.to).family);
      else expect(e.family, e.to).toBe(node(s, e.from).family);
      expect(e.family, e.to).toBeDefined();
    }
  });
});

describe("mind-map layout: shapes and text", () => {
  it("never overlaps two topics and keeps the geometry clean", async () => {
    const s = await sceneOf(example);
    expect(s.nodes).toHaveLength(23);
    expect(s.legend).toBeUndefined();
    expect(checkGeometry(s)).toEqual([]);
    for (let i = 0; i < s.nodes.length; i++)
      for (let j = i + 1; j < s.nodes.length; j++) {
        const a = s.nodes[i]!;
        const b = s.nodes[j]!;
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        expect(apart, `${a.id} vs ${b.id}`).toBe(true);
      }
  });

  it("wraps at spaces only and keeps the words whole", async () => {
    const label = "Reach every customer segment through partner channels";
    const s = await sceneOf(doc({ id: "c", label: "C", children: [{ id: "a", label }] }));
    const n = node(s, "a");
    expect(n.label.lines.length).toBeGreaterThan(1);
    expect(n.label.lines.join(" ")).toBe(label);
    expect(checkGeometry(s)).toEqual([]);
  });

  it("grows the card for a word that does not fit instead of cutting it", async () => {
    const word = "Internationalisation-and-localisation-workstream";
    const s = await sceneOf(doc({ id: "c", label: "C", children: [{ id: "a", label: word }] }));
    expect(node(s, "a").label.lines).toEqual([word]);
    expect(checkGeometry(s)).toEqual([]);
  });

  it("wraps a long central label inside the pill", async () => {
    const label = "A central topic with a rather long name that must wrap";
    const s = await sceneOf(doc({ id: "c", label, children: [{ id: "a", label: "A" }] }));
    expect(node(s, "c").label.lines.length).toBeGreaterThan(1);
    expect(node(s, "c").label.lines.join(" ")).toBe(label);
    expect(checkGeometry(s)).toEqual([]);
  });

  it("keeps the note for the viewer", async () => {
    const s = await sceneOf(example);
    expect(node(s, "personas").note).toBe("Three personas from the interviews");
  });

  it("is deterministic", async () => {
    const first = await sceneOf(example);
    expect(first.nodes).toHaveLength(23);
    expect(first).toEqual(await sceneOf(example));
  });
});
