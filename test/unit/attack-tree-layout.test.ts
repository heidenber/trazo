// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkGeometry } from "../../src/check/geometry.js";
import { layoutAttackTree } from "../../src/layout/attack-tree.js";
import { addLegend } from "../../src/layout/legend.js";
import { placeTree, type TreeItem } from "../../src/layout/tree.js";
import { buildAttackTree, attackTreeSchema } from "../../src/model/attack-tree.js";
import type { Point, Scene, SceneNode } from "../../src/scene.js";

// Scene contract (proposed):
// - a goal is a card (`SceneNode`, shape box, kind "goal"), its label in `label`; a goal with a
//   cost and/or likelihood has `SceneNode.subtitle` = "cost 5k · likelihood low" (either half
//   alone when only one is written); goals with neither have no subtitle. `note` stays the tooltip.
// - connectors are elbow edges, one per link in pre-order, style "sync", `noArrow`.
// - each AND goal with two or more children has one arc in the new `Scene.andArcs`:
//   `{ parent, a, b, c }` = a quadratic curve from `a` (on the first child's connector) to `b`
//   (on the last child's connector) with control point `c`. The arc and its control hull lie in
//   the gap between the parent's face and its children's faces, and touch no card.
// - the legend (addLegend) lists AND then OR (glyphs "attack-and", "attack-or") only when at
//   least one arc is drawn; an and with one child draws no arc and asks for no legend.
const example = JSON.parse(
  readFileSync(new URL("../../examples/attack-tree.json", import.meta.url), "utf8"),
);

type Arc = { parent: string; a: Point; b: Point; c: Point };
const arcsOf = (s: Scene): Arc[] => (s as Scene & { andArcs?: Arc[] }).andArcs ?? [];

async function sceneOf(raw: object): Promise<Scene> {
  const { diagram, issues } = buildAttackTree(attackTreeSchema.parse(raw));
  expect(issues.filter((i) => i.severity === "error")).toEqual([]);
  expect(diagram, "buildAttackTree returned no diagram").toBeDefined();
  return layoutAttackTree(diagram!);
}

const node = (s: Scene, id: string): SceneNode => {
  const n = s.nodes.find((x) => x.id === id);
  expect(n, `node ${id}`).toBeDefined();
  return n!;
};
const walk = (p: any, f: (p: any) => void) => {
  f(p);
  (p.children ?? []).forEach((c: any) => walk(c, f));
};
const ids: string[] = [];
const leaves: string[] = [];
const ands: string[] = [];
walk(example.root, (p) => {
  ids.push(p.id);
  if ((p.children ?? []).length === 0) leaves.push(p.id);
  if (p.refine === "and" && p.children.length > 1) ands.push(p.id);
});

const onPolyline = (p: Point, pts: Point[]) =>
  pts.slice(1).some((q, i) => {
    const o = pts[i]!;
    return (
      p.x >= Math.min(o.x, q.x) - 0.6 &&
      p.x <= Math.max(o.x, q.x) + 0.6 &&
      p.y >= Math.min(o.y, q.y) - 0.6 &&
      p.y <= Math.max(o.y, q.y) + 0.6 &&
      (Math.abs(p.x - o.x) < 0.6 ||
        Math.abs(q.x - o.x) < 0.6 ||
        Math.abs(p.y - o.y) < 0.6 ||
        Math.abs(q.y - o.y) < 0.6) &&
      Math.abs((q.x - o.x) * (p.y - o.y) - (q.y - o.y) * (p.x - o.x)) <
        0.6 * Math.max(Math.abs(q.x - o.x), Math.abs(q.y - o.y), 1)
    );
  });
const inside = (p: Point, n: SceneNode) =>
  p.x > n.x && p.x < n.x + n.w && p.y > n.y && p.y < n.y + n.h;

for (const direction of ["down", "right"] as const) {
  describe(`attack-tree layout, direction ${direction}`, () => {
    const raw = { ...example, direction };
    const main = direction === "down" ? "y" : "x";
    const cross = direction === "down" ? "x" : "y";
    const size = direction === "down" ? "h" : "w";

    it("draws one card per goal in a scene of the attack-tree type", async () => {
      const s = await sceneOf(raw);
      expect(s.type).toBe("attack-tree");
      expect(s.title).toBe("Read a customer's account");
      expect(s.nodes.map((n) => n.id).sort()).toEqual([...ids].sort());
      expect(s.width).toBeGreaterThan(0);
      expect(s.height).toBeGreaterThan(0);
    });

    it("puts the cards where placeTree puts them", async () => {
      const s = await sceneOf(raw);
      const item = (p: any): TreeItem => ({
        id: p.id,
        w: node(s, p.id).w,
        h: node(s, p.id).h,
        children: (p.children ?? []).map(item),
      });
      const placed = placeTree(item(example.root), direction);
      const root = node(s, "read");
      for (const id of ids) {
        const want = placed.boxes.get(id)!;
        expect(node(s, id).x - root.x, `${id} x`).toBeCloseTo(
          want.x - placed.boxes.get("read")!.x,
          1,
        );
        expect(node(s, id).y - root.y, `${id} y`).toBeCloseTo(
          want.y - placed.boxes.get("read")!.y,
          1,
        );
      }
    });

    it("draws one elbow connector per link, in pre-order, without arrowheads", async () => {
      const s = await sceneOf(raw);
      const links: [string, string][] = [];
      walk(example.root, (p) => (p.children ?? []).forEach((c: any) => links.push([p.id, c.id])));
      expect(s.edges.map((e) => [e.from, e.to])).toEqual(links);
      for (const e of s.edges) {
        expect(e.points.length).toBeGreaterThanOrEqual(2);
        expect(e.noArrow).toBe(true);
        expect(e.style).toBe("sync");
      }
    });

    it("draws one arc per AND goal with two or more children, none for OR goals", async () => {
      const s = await sceneOf(raw);
      expect(arcsOf(s).map((a) => a.parent)).toEqual(ands);
      expect(ands).toEqual(["session", "database"]);
    });

    it("ends each arc on the first and last child connectors", async () => {
      const s = await sceneOf(raw);
      expect(arcsOf(s)).toHaveLength(2);
      for (const arc of arcsOf(s)) {
        const kids = example.root.children.find((c: any) => c.id === arc.parent).children;
        const first = s.edges.find((e) => e.from === arc.parent && e.to === kids[0].id)!;
        const last = s.edges.find((e) => e.from === arc.parent && e.to === kids.at(-1).id)!;
        expect(onPolyline(arc.a, first.points), `${arc.parent} a`).toBe(true);
        expect(onPolyline(arc.b, last.points), `${arc.parent} b`).toBe(true);
        // it spans the connectors: the ends are as far apart across as the two connectors are
        expect(Math.abs(arc.b[cross] - arc.a[cross])).toBeGreaterThan(20);
        expect(arc.a[cross]).toBeLessThan(arc.b[cross]);
      }
    });

    it("sits in the gap just below the parent, touching no card", async () => {
      const s = await sceneOf(raw);
      expect(arcsOf(s)).toHaveLength(2);
      for (const arc of arcsOf(s)) {
        const p = node(s, arc.parent);
        const kids = example.root.children.find((c: any) => c.id === arc.parent).children;
        const faceParent = p[main] + p[size];
        const faceKids = Math.min(...kids.map((k: any) => node(s, k.id)[main]));
        for (const pt of [arc.a, arc.b, arc.c]) {
          expect(pt[main], `${arc.parent} past the parent`).toBeGreaterThan(faceParent);
          expect(pt[main], `${arc.parent} before the children`).toBeLessThan(faceKids);
          for (const n of s.nodes)
            expect(inside(pt, n), `${arc.parent} point in ${n.id}`).toBe(false);
        }
      }
    });

    it("puts cost and likelihood in a subtitle of the goals that carry them, as written", async () => {
      const s = await sceneOf(raw);
      const sub = (id: string) => node(s, id).subtitle?.lines.join(" ");
      expect(sub("phish")).toBe("cost 200 · likelihood medium");
      expect(sub("bribe")).toBe("cost 20k · likelihood low");
      expect(sub("foothold")).toBe("cost 10k");
      expect(sub("social")).toBe("likelihood medium");
      for (const id of ["read", "password", "session", "support", "database", "dbreach"])
        expect(node(s, id).subtitle, id).toBeUndefined();
      const sub0 = node(s, "phish").subtitle!;
      expect(sub0.y).toBeGreaterThan(node(s, "phish").label.y);
      expect(sub0.y).toBeLessThan(node(s, "phish").y + node(s, "phish").h);
    });

    it("keeps the geometry clean", async () => {
      const s = await sceneOf(raw);
      expect(s.nodes).toHaveLength(13);
      expect(arcsOf(s)).toHaveLength(2);
      expect(checkGeometry(s)).toEqual([]);
    });
  });
}

describe("attack-tree layout: arcs and legend rule", () => {
  const leaf = (id: string) => ({ id, label: id });
  const t = (root: object) => ({ type: "attack-tree", title: "T", root });

  it("draws a three-child AND arc from the first to the last connector", async () => {
    const s = await sceneOf(
      t({ id: "a", label: "A", refine: "and", children: [leaf("b"), leaf("c"), leaf("d")] }),
    );
    expect(arcsOf(s)).toHaveLength(1);
    const arc = arcsOf(s)[0]!;
    expect(arc.parent).toBe("a");
    expect(onPolyline(arc.a, s.edges.find((e) => e.to === "b")!.points)).toBe(true);
    expect(onPolyline(arc.b, s.edges.find((e) => e.to === "d")!.points)).toBe(true);
    expect(checkGeometry(s)).toEqual([]);
  });

  it("draws no arc for an AND with one child or an OR", async () => {
    for (const root of [
      { id: "a", label: "A", refine: "and", children: [leaf("b")] },
      { id: "a", label: "A", children: [leaf("b"), leaf("c")] },
    ]) {
      const s = await sceneOf(t(root));
      expect(s.nodes.length).toBeGreaterThan(1);
      expect(arcsOf(s)).toEqual([]);
    }
  });

  it("adds the legend, AND then OR, below the diagram only when an arc is drawn", async () => {
    const s = await sceneOf(example);
    const l = addLegend(s);
    expect(l.legend!.map((i) => [i.glyph, i.label.lines[0]])).toEqual([
      ["attack-and", "AND: all children"],
      ["attack-or", "OR: any child"],
    ]);
    const lowest = Math.max(...s.nodes.map((n) => n.y + n.h));
    for (const i of l.legend!) expect(i.swatch.y).toBeGreaterThan(lowest);
    expect(l.height).toBeGreaterThan(s.height);
  });

  it("adds no legend for an OR-only tree or an AND with one child", async () => {
    for (const root of [
      { id: "a", label: "A", children: [leaf("b"), leaf("c")] },
      { id: "a", label: "A", refine: "and", children: [leaf("b")] },
    ]) {
      const s = await sceneOf(t(root));
      expect(s.nodes.length).toBeGreaterThan(0);
      expect(addLegend(s).legend).toBeUndefined();
      expect(addLegend(s).height).toBe(s.height);
    }
  });

  it("makes a lone root a card with no subtitle, arc or connector", async () => {
    const s = await sceneOf(t({ id: "a", label: "Solo" }));
    expect(s.nodes).toHaveLength(1);
    expect(s.edges).toEqual([]);
    expect(arcsOf(s)).toEqual([]);
    expect(s.nodes[0]!.subtitle).toBeUndefined();
  });

  it("wraps a long label and stays clean", async () => {
    const s = await sceneOf(
      t({
        id: "a",
        label: "A very long attack goal name that has to wrap onto several lines",
        cost: "1",
        children: [leaf("b")],
      }),
    );
    expect(node(s, "a").label.lines.length).toBeGreaterThan(1);
    expect(checkGeometry(s)).toEqual([]);
  });

  it("is deterministic", async () => {
    const s = await sceneOf(example);
    expect(s.nodes).toHaveLength(13);
    expect(s).toEqual(await sceneOf(example));
  });
});
