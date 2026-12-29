// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import type { Wbs, WbsElement } from "../model/wbs.js";
import type { Box, Scene, SceneEdge, SceneNode, TextBlock } from "../scene.js";
import { firstBaseline, lineHeight, wrapText } from "../text/measure.js";
import { CARD_LABEL_SIZE, CARD_MIN_W, half, widest } from "./card.js";
import { placeTree, type TreeItem } from "./tree.js";

const MARGIN = 24;
/** Room for the work-package bar on the left, then the text. */
const PAD_L = 14;
const PAD_R = 12;
const PAD_Y = 8;
const WRAP = 150;
const CODE_SIZE = 12;
const CODE_GAP = 2;

/** A card with the computed code above the label, both left-aligned. */
function size(e: WbsElement) {
  const lines = wrapText(e.label, WRAP, CARD_LABEL_SIZE, 600);
  const text = Math.max(widest(lines, CARD_LABEL_SIZE, 600), widest([e.code], CODE_SIZE, 600));
  return {
    lines,
    width: Math.max(CARD_MIN_W, Math.ceil(text + PAD_L + PAD_R)),
    height: Math.ceil(
      2 * PAD_Y + lineHeight(CODE_SIZE) + CODE_GAP + lines.length * lineHeight(CARD_LABEL_SIZE),
    ),
  };
}

export async function layoutWbs(d: Wbs): Promise<Scene> {
  const sizes = new Map<string, ReturnType<typeof size>>();
  const order: WbsElement[] = [];
  const item = (e: WbsElement): TreeItem => {
    const s = size(e);
    sizes.set(e.id, s);
    order.push(e);
    return { id: e.id, w: s.width, h: s.height, children: e.children.map(item) };
  };
  const placed = placeTree(item(d.root), d.direction);

  const nodes: SceneNode[] = order.map((e) => {
    const b = placed.boxes.get(e.id)!;
    const box: Box = { x: b.x + MARGIN, y: b.y + MARGIN, w: b.w, h: b.h };
    const s = sizes.get(e.id)!;
    const x = half(box.x + PAD_L);
    const number: TextBlock = {
      lines: [e.code],
      x,
      y: half(box.y + PAD_Y + firstBaseline(CODE_SIZE)),
      size: CODE_SIZE,
      weight: 600,
      anchor: "start",
    };
    const label: TextBlock = {
      lines: s.lines,
      x,
      y: half(box.y + PAD_Y + lineHeight(CODE_SIZE) + CODE_GAP + firstBaseline(CARD_LABEL_SIZE)),
      size: CARD_LABEL_SIZE,
      weight: 600,
      anchor: "start",
    };
    const out: SceneNode = { id: e.id, kind: "element", shape: "box", ...box, label, number };
    if (e.children.length === 0) out.workPackage = true;
    if (e.note !== undefined) out.note = e.note;
    return out;
  });

  const rank = new Map(order.map((e, i) => [e.id, i]));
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
  if (d.description !== undefined) scene.description = d.description;
  return scene;
}
