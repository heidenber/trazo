// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

// Layered tree placement shared by the hierarchy types (org-chart, wbs, ...).
// Pure and deterministic: no ELK, siblings keep input order, every depth sits
// on one level, and each subtree owns a band of the cross axis so boxes and
// the elbow links between levels never touch another box.

import type { Box, Point } from "../scene.js";

export interface TreeItem {
  id: string;
  w: number;
  h: number;
  children: TreeItem[];
}

export interface TreeLink {
  from: string;
  to: string;
  points: Point[];
}

export interface TreePlacement {
  boxes: Map<string, Box>;
  links: TreeLink[];
  width: number;
  height: number;
}

const SIBLING_GAP = 24;
const LEVEL_GAP = 48;

/** Lays the tree top-down ("down") or left-to-right ("right") from the origin. */
export function placeTree(root: TreeItem, direction: "down" | "right"): TreePlacement {
  // Work on a cross axis (b, breadth) and a main axis (m, depth); `right` swaps them.
  const down = direction === "down";
  const breadth = (n: TreeItem) => (down ? n.w : n.h);
  const depthSize = (n: TreeItem) => (down ? n.h : n.w);

  const span = new Map<TreeItem, number>();
  const levels: number[] = [];
  const measure = (n: TreeItem, depth: number): number => {
    levels[depth] = Math.max(levels[depth] ?? 0, depthSize(n));
    const kids = n.children.reduce((sum, c) => sum + measure(c, depth + 1), 0);
    const s = Math.max(breadth(n), kids + SIBLING_GAP * Math.max(0, n.children.length - 1));
    span.set(n, s);
    return s;
  };
  measure(root, 0);

  const levelStart: number[] = [0];
  for (let d = 1; d < levels.length; d++)
    levelStart[d] = levelStart[d - 1]! + levels[d - 1]! + LEVEL_GAP;

  const at = new Map<TreeItem, { b: number; m: number }>();
  const place = (n: TreeItem, b0: number, depth: number): void => {
    const s = span.get(n)!;
    let b = b0 + (s - breadth(n)) / 2;
    if (n.children.length > 0) {
      const total =
        n.children.reduce((sum, c) => sum + span.get(c)!, 0) +
        SIBLING_GAP * (n.children.length - 1);
      let start = b0 + (s - total) / 2;
      for (const c of n.children) {
        place(c, start, depth + 1);
        start += span.get(c)! + SIBLING_GAP;
      }
      const centre = (c: TreeItem) => at.get(c)!.b + breadth(c) / 2;
      const mid = (centre(n.children[0]!) + centre(n.children.at(-1)!)) / 2;
      // Uneven children can pull the centre off the band; stay inside it.
      b = Math.min(Math.max(mid - breadth(n) / 2, b0), b0 + s - breadth(n));
    }
    at.set(n, { b, m: levelStart[depth]! });
  };
  place(root, 0, 0);

  const point = (b: number, m: number): Point => (down ? { x: b, y: m } : { x: m, y: b });
  const boxes = new Map<string, Box>();
  const links: TreeLink[] = [];
  const emit = (n: TreeItem, depth: number): void => {
    const p = at.get(n)!;
    const corner = point(p.b, p.m);
    boxes.set(n.id, { x: corner.x, y: corner.y, w: n.w, h: n.h });
    const from = p.b + breadth(n) / 2;
    const bus = levelStart[depth]! + levels[depth]! + LEVEL_GAP / 2;
    for (const c of n.children) {
      const q = at.get(c)!;
      const to = q.b + breadth(c) / 2;
      const start = point(from, p.m + depthSize(n));
      const end = point(to, q.m);
      links.push({
        from: n.id,
        to: c.id,
        points: from === to ? [start, end] : [start, point(from, bus), point(to, bus), end],
      });
      emit(c, depth + 1);
    }
  };
  emit(root, 0);

  const all = [...boxes.values()];
  return {
    boxes,
    links,
    width: Math.max(...all.map((b) => b.x + b.w)),
    height: Math.max(...all.map((b) => b.y + b.h)),
  };
}
