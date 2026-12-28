// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { describe, expect, it } from "vitest";
import { segmentEntersBox } from "../../src/check/geometry.js";
import { placeTree, type TreeItem, type TreePlacement } from "../../src/layout/tree.js";
import type { Box } from "../../src/scene.js";

const item = (id: string, w: number, h: number, children: TreeItem[] = []): TreeItem => ({
  id,
  w,
  h,
  children,
});

// Mixed sizes, a wide parent over narrow children, a lone child and a deep branch.
const mixed = item("ceo", 160, 60, [
  item("cto", 120, 80, [
    item("dev1", 100, 40),
    item("dev2", 140, 50, [item("intern", 90, 40, [item("deep", 80, 40)])]),
    item("dev3", 100, 40),
  ]),
  item("cfo", 300, 40, [item("acct", 60, 40), item("tax", 60, 40)]),
  item("coo", 100, 40, [item("ops", 100, 70)]),
]);

const box = (p: TreePlacement, id: string): Box => {
  const b = p.boxes.get(id);
  if (b === undefined) throw new Error(`no box for ${id}`);
  return b;
};

const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const depths = (root: TreeItem): Map<string, number> => {
  const out = new Map<string, number>();
  const walk = (n: TreeItem, d: number) => {
    out.set(n.id, d);
    n.children.forEach((c) => walk(c, d + 1));
  };
  walk(root, 0);
  return out;
};

describe("placeTree", () => {
  it("places a lone root at the origin with no links", () => {
    const p = placeTree(item("a", 100, 40), "down");
    expect(box(p, "a")).toEqual({ x: 0, y: 0, w: 100, h: 40 });
    expect(p.links).toEqual([]);
    expect([p.width, p.height]).toEqual([100, 40]);
  });

  for (const direction of ["down", "right"] as const) {
    describe(direction, () => {
      const p = placeTree(mixed, direction);
      const ids = [...depths(mixed).keys()];
      const main = direction === "down" ? "y" : "x";
      const cross = direction === "down" ? "x" : "y";
      const size = direction === "down" ? "h" : "w";
      const breadth = direction === "down" ? "w" : "h";

      it("keeps every box at its given size", () => {
        const sizes = new Map<string, [number, number]>();
        const walk = (n: TreeItem) => {
          sizes.set(n.id, [n.w, n.h]);
          n.children.forEach(walk);
        };
        walk(mixed);
        expect(p.boxes.size).toBe(ids.length);
        for (const [id, [w, h]] of sizes) expect([box(p, id).w, box(p, id).h]).toEqual([w, h]);
      });

      it("never overlaps two boxes, with the sibling gap between neighbours", () => {
        const all = ids.map((id) => [id, box(p, id)] as const);
        for (let i = 0; i < all.length; i++)
          for (let j = i + 1; j < all.length; j++)
            expect(overlap(all[i]![1], all[j]![1]), `${all[i]![0]} vs ${all[j]![0]}`).toBe(false);
        const kids = mixed.children.map((c) => box(p, c.id));
        for (let i = 1; i < kids.length; i++)
          expect(
            kids[i]![cross] - (kids[i - 1]![cross] + kids[i - 1]![breadth]),
          ).toBeGreaterThanOrEqual(24);
      });

      it("puts each depth on one level, levels in order with the level gap", () => {
        const byDepth = new Map<number, Box[]>();
        for (const [id, d] of depths(mixed))
          byDepth.set(d, [...(byDepth.get(d) ?? []), box(p, id)]);
        const starts: number[] = [];
        const ends: number[] = [];
        for (const [d, boxes] of [...byDepth].sort((a, b) => a[0] - b[0])) {
          expect(new Set(boxes.map((b) => b[main])).size, `depth ${d}`).toBe(1);
          starts.push(boxes[0]![main]);
          ends.push(Math.max(...boxes.map((b) => b[main] + b[size])));
        }
        for (let d = 1; d < starts.length; d++)
          expect(starts[d]! - ends[d - 1]!).toBeGreaterThanOrEqual(48);
      });

      it("keeps siblings in input order", () => {
        const walk = (n: TreeItem) => {
          const at = n.children.map((c) => box(p, c.id)[cross]);
          expect(at).toEqual([...at].sort((a, b) => a - b));
          n.children.forEach(walk);
        };
        walk(mixed);
      });

      it("centres a parent over its children", () => {
        const centre = (b: Box) => b[cross] + b[breadth] / 2;
        const cto = mixed.children[0]!;
        const kids = cto.children.map((c) => centre(box(p, c.id)));
        expect(centre(box(p, cto.id))).toBeCloseTo((kids[0]! + kids.at(-1)!) / 2, 5);
        expect(centre(box(p, "coo"))).toBeCloseTo(centre(box(p, "ops")), 5);
      });

      // cfo is wide across the down axis only.
      it.runIf(direction === "down")("keeps the children of a wide parent within its span", () => {
        const cfo = box(p, "cfo");
        for (const id of ["acct", "tax"]) {
          const b = box(p, id);
          expect(b[cross]).toBeGreaterThanOrEqual(cfo[cross]);
          expect(b[cross] + b[breadth]).toBeLessThanOrEqual(cfo[cross] + cfo[breadth]);
        }
      });

      it("starts at the origin and reports the bounds", () => {
        const all = [...p.boxes.values()];
        expect(Math.min(...all.map((b) => b.x))).toBe(0);
        expect(Math.min(...all.map((b) => b.y))).toBe(0);
        expect(p.width).toBe(Math.max(...all.map((b) => b.x + b.w)));
        expect(p.height).toBe(Math.max(...all.map((b) => b.y + b.h)));
      });

      it("links each parent to each child with an elbow that touches no other box", () => {
        const pairs: string[] = [];
        const walk = (n: TreeItem) =>
          n.children.forEach((c) => {
            pairs.push(`${n.id}>${c.id}`);
            walk(c);
          });
        walk(mixed);
        expect(p.links.map((l) => `${l.from}>${l.to}`)).toEqual(pairs);
        for (const link of p.links) {
          const from = box(p, link.from);
          const to = box(p, link.to);
          const first = link.points[0]!;
          const last = link.points.at(-1)!;
          // Leaves the middle of the parent's far side, enters the middle of the child's near side.
          if (direction === "down") {
            expect(first).toEqual({ x: from.x + from.w / 2, y: from.y + from.h });
            expect(last).toEqual({ x: to.x + to.w / 2, y: to.y });
          } else {
            expect(first).toEqual({ x: from.x + from.w, y: from.y + from.h / 2 });
            expect(last).toEqual({ x: to.x, y: to.y + to.h / 2 });
          }
          expect(link.points.length === 2 || link.points.length === 4).toBe(true);
          for (let i = 1; i < link.points.length; i++) {
            const a = link.points[i - 1]!;
            const b = link.points[i]!;
            expect(a.x === b.x || a.y === b.y, `${link.from}>${link.to} segment ${i}`).toBe(true);
            for (const [id, other] of p.boxes)
              expect(segmentEntersBox(a, b, other), `${link.from}>${link.to} enters ${id}`).toBe(
                false,
              );
          }
        }
      });

      it("is deterministic", () => {
        const again = placeTree(mixed, direction);
        expect(again.boxes.size).toBe(ids.length);
        expect([...again.boxes]).toEqual([...p.boxes]);
        expect(again.links).toEqual(p.links);
      });
    });
  }

  it("lays right as the transpose of down for square boxes", () => {
    const square = item("r", 40, 40, [item("a", 40, 40, [item("c", 40, 40)]), item("b", 40, 40)]);
    const down = placeTree(square, "down");
    const right = placeTree(square, "right");
    expect(down.boxes.size).toBe(4);
    for (const [id, b] of down.boxes)
      expect(right.boxes.get(id)).toEqual({ x: b.y, y: b.x, w: 40, h: 40 });
    expect([right.width, right.height]).toEqual([down.height, down.width]);
  });
});
