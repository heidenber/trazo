// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import type { DecisionNode, DecisionTree } from "../model/decision-tree.js";
import type { Box, Scene, SceneEdge, SceneNode, TextBlock } from "../scene.js";
import { firstBaseline, lineHeight, wrapText } from "../text/measure.js";
import {
  CARD_LABEL_SIZE,
  CARD_MIN_W,
  EDGE_LABEL_PAD,
  EDGE_LABEL_SIZE,
  edgeLabelSize,
  half,
  widest,
} from "./card.js";
import { NOTE_GAP, NOTE_SIZE, noteHeight, stackBaselines } from "./note.js";
import { placeTree, type TreeItem } from "./tree.js";

const MARGIN = 24;
const PAD_X = 12;
const PAD_Y = 10;
const MIN_H = 48;
const WRAP = 150;
/** Circles wrap tighter: the text must fit inside the shape. */
const ROUND_WRAP = 90;
const ROUND_PAD = 8;
/** An outcome is a small triangle; its label and value sit outside it, after the tip. */
const TRI = 28;
const TEXT_GAP = 8;
const EDGE_WRAP = 140;
/** Room on each side of a branch label along the connector. */
const BAND_PAD = 6;

/** Wraps at spaces only: a word wider than the wrap widens it, so the shape grows around the word. */
function wrap(text: string, max: number, size: number, weight: 400 | 600): string[] {
  const word = widest(text.split(/\s+/), size, weight);
  return wrapText(text, Math.max(max, Math.ceil(word)), size, weight);
}

interface Sized {
  w: number;
  h: number;
  lines: string[];
  /** Outcome only: the value lines, and the text block beside the triangle. */
  sub: string[];
  block: { w: number; h: number };
}

function size(n: DecisionNode): Sized {
  if (n.kind === "outcome") {
    const lines = wrap(n.label, WRAP, CARD_LABEL_SIZE, 600);
    const sub = n.value === undefined ? [] : wrap(n.value, WRAP, NOTE_SIZE, 400);
    const block = {
      w: Math.ceil(Math.max(widest(lines, CARD_LABEL_SIZE, 600), widest(sub, NOTE_SIZE, 400))),
      h: lines.length * lineHeight(CARD_LABEL_SIZE) + noteHeight(sub),
    };
    return { w: TRI, h: TRI, lines, sub, block };
  }
  const round = n.kind === "chance";
  const lines = wrap(n.label, round ? ROUND_WRAP : WRAP, CARD_LABEL_SIZE, 600);
  const tw = widest(lines, CARD_LABEL_SIZE, 600);
  const th = lines.length * lineHeight(CARD_LABEL_SIZE);
  const block = { w: tw, h: th };
  if (round) {
    const d = Math.max(MIN_H + 8, Math.ceil(Math.hypot(tw, th)) + 2 * ROUND_PAD);
    return { w: d, h: d, lines, sub: [], block };
  }
  return {
    w: Math.max(CARD_MIN_W, Math.ceil(tw + 2 * PAD_X)),
    h: Math.max(MIN_H, Math.ceil(th + 2 * PAD_Y)),
    lines,
    sub: [],
    block,
  };
}

export async function layoutDecisionTree(d: DecisionTree): Promise<Scene> {
  const down = d.direction === "down";
  const info = new Map<string, { s: Sized; band: number; label?: ReturnType<typeof branch> }>();
  const order: DecisionNode[] = [];

  /** The branch label into a node: wrapped text and its box size. */
  function branch(text: string) {
    const lines = wrap(text, EDGE_WRAP, EDGE_LABEL_SIZE, 400);
    return { lines, ...edgeLabelSize(lines) };
  }

  const item = (n: DecisionNode, isRoot: boolean): TreeItem => {
    const s = size(n);
    const label = !isRoot && n.edge !== undefined ? branch(n.edge) : undefined;
    // The band is the stretch of connector, before the shape, that carries the branch label.
    const band = label ? (down ? label.height : label.width) + 2 * BAND_PAD : 0;
    info.set(n.id, label ? { s, band, label } : { s, band });
    order.push(n);
    // Along the main axis: band, shape, and for an outcome the text after the tip.
    // Across it: the widest of the shape, the label and an outcome's text when below the tip.
    let mainSize = down ? s.h : s.w;
    let cross = down ? s.w : s.h;
    if (n.kind === "outcome") {
      mainSize += TEXT_GAP + (down ? s.block.h : s.block.w);
      cross = Math.max(cross, down ? s.block.w : s.block.h);
    }
    if (label) cross = Math.max(cross, down ? label.width : label.height);
    mainSize += band;
    return {
      id: n.id,
      w: down ? cross : mainSize,
      h: down ? mainSize : cross,
      children: n.children.map((c) => item(c, false)),
    };
  };
  const placed = placeTree(item(d.root, true), d.direction);

  const shapes = new Map<string, Box>();
  const nodes: SceneNode[] = order.map((n) => {
    const { s, band } = info.get(n.id)!;
    const b = placed.boxes.get(n.id)!;
    const ox = b.x + MARGIN;
    const oy = b.y + MARGIN;
    const box: Box = down
      ? { x: ox + (b.w - s.w) / 2, y: oy + band, w: s.w, h: s.h }
      : { x: ox + band, y: oy + (b.h - s.h) / 2, w: s.w, h: s.h };
    shapes.set(n.id, box);
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    const shape =
      n.kind === "decision" ? "box" : n.kind === "chance" ? "circle" : `triangle-${d.direction}`;
    const out: SceneNode = {
      id: n.id,
      kind: n.kind,
      shape,
      ...box,
      label: { lines: s.lines, x: 0, y: 0, size: CARD_LABEL_SIZE, weight: 600, anchor: "middle" },
    } as SceneNode;
    if (n.kind !== "outcome") {
      const base = stackBaselines(box.y, box.h, s.lines.length, CARD_LABEL_SIZE, []);
      out.label = { ...out.label, x: cx, y: half(base.label) };
    } else {
      // Label, then value, as one block after the tip (right) or below it (down).
      const top = down ? box.y + box.h + TEXT_GAP : cy - s.block.h / 2;
      const x = down ? cx : box.x + box.w + TEXT_GAP;
      const anchor = down ? "middle" : "start";
      const label: TextBlock = {
        lines: s.lines,
        x,
        y: half(top + firstBaseline(CARD_LABEL_SIZE)),
        size: CARD_LABEL_SIZE,
        weight: 600,
        anchor,
      };
      out.label = label;
      if (s.sub.length > 0)
        out.subtitle = {
          lines: s.sub,
          x,
          y: half(
            top +
              s.lines.length * lineHeight(CARD_LABEL_SIZE) +
              NOTE_GAP +
              firstBaseline(NOTE_SIZE),
          ),
          size: NOTE_SIZE,
          weight: 400,
          anchor,
        };
    }
    if (n.note !== undefined) out.note = n.note;
    return out;
  });

  // placeTree lists the links in pre-order of the child.
  const edges: SceneEdge[] = placed.links.map((l, i) => {
    const points = l.points.map((p) => ({ x: p.x + MARGIN, y: p.y + MARGIN }));
    // The tree box starts at the label band; the connector runs on to the shape's near face.
    const near = shapes.get(l.to)!;
    const last = points.length - 1;
    points[last] = down ? { x: points[last]!.x, y: near.y } : { x: near.x, y: points[last]!.y };
    const edge: SceneEdge = {
      id: `e${i}`,
      from: l.from,
      to: l.to,
      points,
      style: "sync",
      noArrow: true,
    };
    const { label, band } = info.get(l.to)!;
    if (label) {
      const end = points[last]!;
      const w = label.width;
      const h = label.height;
      // Centered in the band, on the connector's last segment.
      const box: Box = down
        ? { x: end.x - w / 2, y: end.y - band + BAND_PAD, w, h }
        : { x: end.x - band + BAND_PAD, y: end.y - h / 2, w, h };
      edge.label = {
        box,
        text: {
          lines: label.lines,
          x: box.x + w / 2,
          y: half(box.y + EDGE_LABEL_PAD + firstBaseline(EDGE_LABEL_SIZE)),
          size: EDGE_LABEL_SIZE,
          weight: 400,
          anchor: "middle",
        },
      };
    }
    return edge;
  });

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
