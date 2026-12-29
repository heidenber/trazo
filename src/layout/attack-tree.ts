// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import type { AttackGoal, AttackTree } from "../model/attack-tree.js";
import type { Box, Point, Scene, SceneAndArc, SceneEdge, SceneNode, TextBlock } from "../scene.js";
import { lineHeight, wrapText } from "../text/measure.js";
import { CARD_LABEL_SIZE, CARD_MIN_W, half, widest } from "./card.js";
import { NOTE_SIZE, noteHeight, stackBaselines } from "./note.js";
import { placeTree, type TreeItem } from "./tree.js";

const MARGIN = 24;
const PAD_X = 12;
const PAD_Y = 10;
const MIN_H = 48;
const WRAP = 150;
/** The arc crosses the child connectors this far above the children's faces (the bus is 24 above them). */
const ARC_OFFSET = 16;
/** How far the arc's control point sits below its ends: the curve bows about half of it toward the children. */
const ARC_SAG = 10;

/** "cost 5k · likelihood low", either half alone, as written; nothing when neither is set. */
function metrics(g: AttackGoal): string[] {
  const parts = [
    ...(g.cost !== undefined ? [`cost ${g.cost}`] : []),
    ...(g.likelihood !== undefined ? [`likelihood ${g.likelihood}`] : []),
  ];
  return parts.length === 0 ? [] : [parts.join(" · ")];
}

function size(g: AttackGoal) {
  const lines = wrapText(g.label, WRAP, CARD_LABEL_SIZE, 600);
  const sub = metrics(g);
  const text = Math.max(widest(lines, CARD_LABEL_SIZE, 600), widest(sub, NOTE_SIZE, 400));
  return {
    lines,
    sub,
    width: Math.max(CARD_MIN_W, Math.ceil(text + 2 * PAD_X)),
    height: Math.max(
      MIN_H,
      Math.ceil(lines.length * lineHeight(CARD_LABEL_SIZE) + noteHeight(sub) + 2 * PAD_Y),
    ),
  };
}

export async function layoutAttackTree(d: AttackTree): Promise<Scene> {
  const sizes = new Map<string, ReturnType<typeof size>>();
  const order: AttackGoal[] = [];
  const item = (g: AttackGoal): TreeItem => {
    const s = size(g);
    sizes.set(g.id, s);
    order.push(g);
    return { id: g.id, w: s.width, h: s.height, children: g.children.map(item) };
  };
  const placed = placeTree(item(d.root), d.direction);

  const nodes: SceneNode[] = order.map((g) => {
    const b = placed.boxes.get(g.id)!;
    const box: Box = { x: b.x + MARGIN, y: b.y + MARGIN, w: b.w, h: b.h };
    const s = sizes.get(g.id)!;
    const base = stackBaselines(box.y, box.h, s.lines.length, CARD_LABEL_SIZE, s.sub);
    const x = half(box.x + box.w / 2);
    const label: TextBlock = {
      lines: s.lines,
      x,
      y: half(base.label),
      size: CARD_LABEL_SIZE,
      weight: 600,
      anchor: "middle",
    };
    const out: SceneNode = { id: g.id, kind: "goal", shape: "box", ...box, label };
    if (s.sub.length > 0)
      out.subtitle = {
        lines: s.sub,
        x,
        y: half(base.note),
        size: NOTE_SIZE,
        weight: 400,
        anchor: "middle",
      };
    if (g.note !== undefined) out.note = g.note;
    return out;
  });

  const rank = new Map(order.map((g, i) => [g.id, i]));
  const edges: SceneEdge[] = [...placed.links]
    .sort((a, b) => rank.get(a.from)! - rank.get(b.from)!)
    .map((l, i) => ({
      id: `e${i}`,
      from: l.from,
      to: l.to,
      points: l.points.map((p) => ({ x: p.x + MARGIN, y: p.y + MARGIN })),
      style: "sync",
      noArrow: true,
    }));

  // An AND goal's arc crosses its child connectors in the last stretch above the children, below
  // the bus, from the first child's connector to the last one's, bowing toward the children.
  // shortcut: one-child ANDs draw no arc (nothing to span), no upgrade planned.
  const down = d.direction === "down";
  const pt = (cross: number, main: number): Point =>
    down ? { x: cross, y: main } : { x: main, y: cross };
  const andArcs: SceneAndArc[] = [];
  for (const g of order) {
    if (g.refine !== "and" || g.children.length < 2) continue;
    const end = (c: AttackGoal) =>
      edges.find((e) => e.from === g.id && e.to === c.id)!.points.at(-1)!;
    const first = end(g.children[0]!);
    const last = end(g.children.at(-1)!);
    const main = (p: Point) => (down ? p.y : p.x) - ARC_OFFSET;
    const cross = (p: Point) => (down ? p.x : p.y);
    andArcs.push({
      parent: g.id,
      a: pt(cross(first), main(first)),
      b: pt(cross(last), main(last)),
      c: pt((cross(first) + cross(last)) / 2, main(first) + ARC_SAG),
    });
  }

  const scene: Scene = {
    type: d.type,
    title: d.title,
    theme: d.theme,
    width: placed.width + 2 * MARGIN,
    height: placed.height + 2 * MARGIN,
    groups: [],
    nodes,
    edges,
  };
  if (andArcs.length > 0) scene.andArcs = andArcs;
  if (d.description !== undefined) scene.description = d.description;
  return scene;
}
