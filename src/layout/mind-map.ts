// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import type { MindMap, MindMapTopic } from "../model/mind-map.js";
import type { Point, Scene, SceneEdge, SceneNode, TextBlock } from "../scene.js";
import { firstBaseline, lineHeight, textWidth } from "../text/measure.js";
import { CARD_LABEL_SIZE, half } from "./card.js";
import { placeTree, type TreeItem } from "./tree.js";

const MARGIN = 24;
const FAMILIES = ["compute", "data", "messaging", "client", "external"];
const ROOT_SIZE = 18;
const ROOT_WRAP = 200;
const ROOT_PAD_X = 28;
const ROOT_PAD_Y = 16;
const ROOT_MIN_H = 52;
const WRAP = 150;
const PAD_X = 14;
const PAD_Y = 10;
const MIN_W = 96;
const MIN_H = 40;
/** The vertical run of a curve sits this far before the child, inside the clear gap between levels. */
const BEND = 24;

/** Greedy wrap at spaces only: a word wider than the line stays whole and the card grows. */
function wrap(text: string, max: number, size: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && textWidth(next, size, 600) > max) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  lines.push(line);
  return lines;
}

function size(t: MindMapTopic, root: boolean) {
  const fontSize = root ? ROOT_SIZE : CARD_LABEL_SIZE;
  const lines = wrap(t.label, root ? ROOT_WRAP : WRAP, fontSize);
  const text = Math.max(...lines.map((l) => textWidth(l, fontSize, 600)));
  const padX = root ? ROOT_PAD_X : PAD_X;
  const padY = root ? ROOT_PAD_Y : PAD_Y;
  return {
    fontSize,
    lines,
    w: Math.ceil(Math.max(root ? 0 : MIN_W, text + 2 * padX)),
    h: Math.ceil(
      Math.max(root ? ROOT_MIN_H : MIN_H, lines.length * lineHeight(fontSize) + 2 * padY),
    ),
  };
}

const leaves = (t: MindMapTopic): number =>
  t.children.length === 0 ? 1 : t.children.reduce((sum, c) => sum + leaves(c), 0);

/** Branches that go right: k >= 1 minimising |2 * leaves(first k) - total|; a tie takes the larger k. */
function rightCount(branches: MindMapTopic[]): number {
  const total = branches.reduce((sum, b) => sum + leaves(b), 0);
  let best = 0;
  let bestGap = Infinity;
  let run = 0;
  branches.forEach((b, i) => {
    run += leaves(b);
    const gap = Math.abs(2 * run - total);
    if (gap <= bestGap) {
      best = i + 1;
      bestGap = gap;
    }
  });
  return best;
}

interface Rel {
  x: number;
  y: number;
  w: number;
  h: number;
}

export async function layoutMindMap(d: MindMap): Promise<Scene> {
  const sizes = new Map<string, ReturnType<typeof size>>();
  const topics: MindMapTopic[] = [];
  const collect = (t: MindMapTopic, root: boolean): void => {
    sizes.set(t.id, size(t, root));
    topics.push(t);
    t.children.forEach((c) => collect(c, false));
  };
  collect(d.root, true);

  const item = (t: MindMapTopic): TreeItem => ({
    id: t.id,
    w: sizes.get(t.id)!.w,
    h: sizes.get(t.id)!.h,
    children: t.children.map(item),
  });
  const rootSize = sizes.get(d.root.id)!;
  const k = rightCount(d.root.children);
  const sides = [
    { right: true, branches: d.root.children.slice(0, k) },
    { right: false, branches: d.root.children.slice(k) },
  ].filter((s) => s.branches.length > 0);

  // Frame: x from the left of the central topic, y from its centre. Each side is a tidy tree with
  // the central topic as root; the left one is mirrored and both are centred on the topic.
  const rel = new Map<string, Rel>([
    [d.root.id, { x: 0, y: -rootSize.h / 2, w: rootSize.w, h: rootSize.h }],
  ]);
  const sideOf = new Map<string, boolean>();
  const family = new Map<string, string>();
  for (const { right, branches } of sides) {
    const placed = placeTree({ ...item(d.root), children: branches.map(item) }, "right");
    const ids: string[] = [];
    const mark = (t: MindMapTopic, fam: string): void => {
      ids.push(t.id);
      sideOf.set(t.id, right);
      family.set(t.id, fam);
      t.children.forEach((c) => mark(c, fam));
    };
    for (const b of branches) mark(b, FAMILIES[d.root.children.indexOf(b) % FAMILIES.length]!);
    const top = Math.min(...ids.map((id) => placed.boxes.get(id)!.y));
    const bottom = Math.max(...ids.map((id) => placed.boxes.get(id)!.y + placed.boxes.get(id)!.h));
    const dy = -(top + bottom) / 2;
    for (const id of ids) {
      const b = placed.boxes.get(id)!;
      rel.set(id, {
        x: right ? b.x : rootSize.w - (b.x + b.w),
        y: b.y + dy,
        w: b.w,
        h: b.h,
      });
    }
  }

  const all = [...rel.values()];
  const minX = Math.min(...all.map((b) => b.x));
  const maxX = Math.max(...all.map((b) => b.x + b.w));
  const halfH = Math.max(...all.map((b) => Math.max(-b.y, b.y + b.h)));
  const ox = MARGIN - minX;
  const oy = MARGIN + halfH;

  const nodes: SceneNode[] = topics.map((t) => {
    const r = rel.get(t.id)!;
    const s = sizes.get(t.id)!;
    const isRoot = t.id === d.root.id;
    const box = { x: r.x + ox, y: r.y + oy, w: r.w, h: r.h };
    const label: TextBlock = {
      lines: s.lines,
      x: half(box.x + box.w / 2),
      y: half(
        box.y + (box.h - s.lines.length * lineHeight(s.fontSize)) / 2 + firstBaseline(s.fontSize),
      ),
      size: s.fontSize,
      weight: 600,
      anchor: "middle",
    };
    const n: SceneNode = {
      id: t.id,
      kind: isRoot ? "central" : "topic",
      shape: isRoot ? "pill" : "box",
      ...box,
      label,
    };
    if (!isRoot) n.family = family.get(t.id)!;
    if (t.note !== undefined) n.note = t.note;
    return n;
  });

  const at = new Map(nodes.map((n) => [n.id, n]));
  const edges: SceneEdge[] = [];
  const link = (p: MindMapTopic): void => {
    for (const c of p.children) {
      const from = at.get(p.id)!;
      const to = at.get(c.id)!;
      const right = sideOf.get(c.id)!;
      const start: Point = { x: right ? from.x + from.w : from.x, y: from.y + from.h / 2 };
      const end: Point = { x: right ? to.x : to.x + to.w, y: to.y + to.h / 2 };
      const bend = end.x + (right ? -BEND : BEND);
      edges.push({
        id: `e${edges.length}`,
        from: p.id,
        to: c.id,
        points: [start, { x: bend, y: start.y }, { x: bend, y: end.y }, end],
        style: "sync",
        noArrow: true,
        curve: true,
        family: family.get(c.id)!,
      });
    }
    p.children.forEach(link);
  };
  link(d.root);

  const scene: Scene = {
    type: d.type,
    title: d.title,
    theme: d.theme,
    width: maxX - minX + 2 * MARGIN,
    height: 2 * halfH + 2 * MARGIN,
    groups: [],
    nodes,
    edges,
  };
  if (d.description !== undefined) scene.description = d.description;
  return scene;
}
