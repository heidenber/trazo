// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkGeometry } from "../../src/check/geometry.js";
import { layoutWbs } from "../../src/layout/wbs.js";
import { placeTree, type TreeItem } from "../../src/layout/tree.js";
import { buildWbs, wbsSchema } from "../../src/model/wbs.js";
import type { Scene, SceneNode } from "../../src/scene.js";

// Scene contract (proposed): the computed code is `SceneNode.number` (a TextBlock, like dfd), the
// label is `SceneNode.label`, and a leaf (work package) has `SceneNode.workPackage === true`
// (absent on parents). Edges carry no arrowhead (`noArrow`), as in org-chart.
const example = JSON.parse(
  readFileSync(new URL("../../examples/wbs.json", import.meta.url), "utf8"),
);

async function sceneOf(raw: object): Promise<Scene> {
  const { diagram, issues } = buildWbs(wbsSchema.parse(raw));
  expect(issues.filter((i) => i.severity === "error")).toEqual([]);
  expect(diagram, "buildWbs returned no diagram").toBeDefined();
  return layoutWbs(diagram!);
}

const node = (s: Scene, id: string): SceneNode & { workPackage?: true } => {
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
const parents: string[] = [];
walk(example.root, (p) => {
  ids.push(p.id);
  ((p.children ?? []).length === 0 ? leaves : parents).push(p.id);
});

for (const direction of ["down", "right"] as const) {
  describe(`wbs layout, direction ${direction}`, () => {
    const raw = { ...example, direction };

    it("draws one card per element in a scene of the wbs type", async () => {
      const s = await sceneOf(raw);
      expect(s.type).toBe("wbs");
      expect(s.title).toBe("Website relaunch");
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
      const root = node(s, "web");
      for (const id of ids) {
        const want = placed.boxes.get(id)!;
        expect(node(s, id).x - root.x, `${id} x`).toBeCloseTo(
          want.x - placed.boxes.get("web")!.x,
          1,
        );
        expect(node(s, id).y - root.y, `${id} y`).toBeCloseTo(
          want.y - placed.boxes.get("web")!.y,
          1,
        );
      }
    });

    it("draws one elbow connector per parent-child link, in pre-order, without arrowheads", async () => {
      const s = await sceneOf(raw);
      const links: [string, string][] = [];
      walk(example.root, (p) => (p.children ?? []).forEach((c: any) => links.push([p.id, c.id])));
      expect(s.edges.map((e) => [e.from, e.to])).toEqual(links);
      for (const e of s.edges) {
        expect(e.points.length).toBeGreaterThanOrEqual(2);
        expect(e.noArrow).toBe(true);
      }
    });

    it("goes one level per generation", async () => {
      const s = await sceneOf(raw);
      const main = direction === "down" ? "y" : "x";
      expect(node(s, "web")[main]).toBeLessThan(node(s, "build")[main]);
      expect(node(s, "build")[main]).toBeLessThan(node(s, "cms")[main]);
    });

    it("has no legend and keeps the geometry clean", async () => {
      const s = await sceneOf(raw);
      expect(s.legend).toBeUndefined();
      expect(checkGeometry(s)).toEqual([]);
    });
  });
}

describe("wbs layout: cards", () => {
  it("holds the computed code (number) above the label, both inside the card", async () => {
    const s = await sceneOf(example);
    const n = node(s, "cms");
    expect(n.shape).toBe("box");
    expect(n.number?.lines).toEqual(["1.2.3"]);
    expect(n.label.lines).toEqual(["CMS setup"]);
    for (const t of [n.number!, n.label]) {
      expect(t.y).toBeGreaterThan(n.y);
      expect(t.y).toBeLessThan(n.y + n.h);
    }
    expect(n.number!.y).toBeLessThan(n.label.y);
  });

  it("gives every card its code in input order, including the root and depth 3", async () => {
    const s = await sceneOf(example);
    expect(Object.fromEntries(s.nodes.map((n) => [n.id, n.number?.lines.join("")]))).toEqual({
      web: "1",
      design: "1.1",
      wire: "1.1.1",
      brand: "1.1.2",
      build: "1.2",
      front: "1.2.1",
      back: "1.2.2",
      cms: "1.2.3",
      launch: "1.3",
      migrate: "1.3.1",
      golive: "1.3.2",
    });
  });

  it("flags only leaves as work packages", async () => {
    const s = await sceneOf(example);
    for (const id of leaves) expect(node(s, id).workPackage, id).toBe(true);
    for (const id of parents) expect(node(s, id).workPackage, id).toBeUndefined();
  });

  it("makes a lone root a work package too, and keeps the note for the viewer", async () => {
    const s = await sceneOf({
      type: "wbs",
      title: "T",
      root: { id: "a", label: "Solo", note: "Why" },
    });
    expect(node(s, "a").workPackage).toBe(true);
    expect(node(s, "a").number?.lines).toEqual(["1"]);
    expect(node(s, "a").note).toBe("Why");
  });

  it("wraps a long label in the card and stays clean", async () => {
    const s = await sceneOf({
      type: "wbs",
      title: "T",
      root: { id: "a", label: "A very long work package name that has to wrap onto several lines" },
    });
    expect(node(s, "a").label.lines.length).toBeGreaterThan(1);
    expect(checkGeometry(s)).toEqual([]);
  });

  it("is deterministic", async () => {
    expect(await sceneOf(example)).toEqual(await sceneOf(example));
  });
});
