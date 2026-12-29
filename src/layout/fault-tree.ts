// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import type { FaultEvent, FaultTree } from "../model/fault-tree.js";
import type { Box, Scene, SceneEdge, SceneGate, SceneNode, TextBlock } from "../scene.js";
import { lineHeight, wrapText } from "../text/measure.js";
import { CARD_LABEL_SIZE, CARD_MIN_W, half, widest } from "./card.js";
import { NOTE_SIZE, noteHeight, stackBaselines } from "./note.js";
import { placeTree, type TreeItem } from "./tree.js";

const MARGIN = 24;
const PAD_X = 12;
const PAD_Y = 10;
const MIN_H = 48;
const WRAP = 150;
/** Circles and diamonds wrap tighter: the text must fit inside the shape. */
const ROUND_WRAP = 90;
const ROUND_PAD = 8;
/** The gate symbol: along the connector (`GATE_MAIN`) and across it (`GATE_CROSS`), touching the card. */
const GATE_MAIN = 26;
const GATE_CROSS = 32;

function size(e: FaultEvent) {
  // Wrap at spaces only: a word wider than the wrap widens it, so the shape grows around the word.
  const word = widest(e.label.split(/\s+/), CARD_LABEL_SIZE, 600);
  const wrap = Math.max(e.kind === "event" ? WRAP : ROUND_WRAP, Math.ceil(word));
  const lines = wrapText(e.label, wrap, CARD_LABEL_SIZE, 600);
  const sub = e.probability === undefined ? [] : [`p = ${e.probability}`];
  const tw = Math.max(widest(lines, CARD_LABEL_SIZE, 600), widest(sub, NOTE_SIZE, 400));
  const th = lines.length * lineHeight(CARD_LABEL_SIZE) + noteHeight(sub);
  if (e.kind === "basic") {
    const d = Math.max(MIN_H + 8, Math.ceil(Math.hypot(tw, th)) + 2 * ROUND_PAD);
    return { lines, sub, width: d, height: d };
  }
  if (e.kind === "undeveloped")
    return {
      lines,
      sub,
      width: Math.max(CARD_MIN_W, Math.ceil(2 * tw) + 3 * ROUND_PAD),
      height: Math.max(MIN_H + 8, Math.ceil(2 * th) + 2 * ROUND_PAD),
    };
  return {
    lines,
    sub,
    width: Math.max(CARD_MIN_W, Math.ceil(tw + 2 * PAD_X)),
    height: Math.max(MIN_H, Math.ceil(th + 2 * PAD_Y)),
  };
}

export async function layoutFaultTree(d: FaultTree): Promise<Scene> {
  const down = d.direction === "down";
  const sizes = new Map<string, ReturnType<typeof size>>();
  const order: FaultEvent[] = [];
  const item = (e: FaultEvent): TreeItem => {
    const s = size(e);
    sizes.set(e.id, s);
    order.push(e);
    // The tree box of a gated event is the card plus the gate area after it, so spacing stays correct
    // and the connectors, which leave the box, start at the gate's far side.
    const gate = e.gate === undefined ? 0 : GATE_MAIN;
    return {
      id: e.id,
      w: down ? s.width : s.width + gate,
      h: down ? s.height + gate : s.height,
      children: e.children.map(item),
    };
  };
  const placed = placeTree(item(d.root), d.direction);

  const gates: SceneGate[] = [];
  const nodes: SceneNode[] = order.map((e) => {
    const s = sizes.get(e.id)!;
    const b = placed.boxes.get(e.id)!;
    const box: Box = { x: b.x + MARGIN, y: b.y + MARGIN, w: s.width, h: s.height };
    if (e.gate !== undefined)
      gates.push({
        parent: e.id,
        gate: e.gate,
        direction: d.direction,
        box: down
          ? { x: box.x + (box.w - GATE_CROSS) / 2, y: box.y + box.h, w: GATE_CROSS, h: GATE_MAIN }
          : { x: box.x + box.w, y: box.y + (box.h - GATE_CROSS) / 2, w: GATE_MAIN, h: GATE_CROSS },
      });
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
    const shape = { event: "box", basic: "circle", undeveloped: "diamond" } as const;
    const out: SceneNode = { id: e.id, kind: e.kind, shape: shape[e.kind], ...box, label };
    if (s.sub.length > 0)
      out.subtitle = {
        lines: s.sub,
        x,
        y: half(base.note),
        size: NOTE_SIZE,
        weight: 400,
        anchor: "middle",
      };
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
  if (gates.length > 0) scene.gates = gates;
  if (d.description !== undefined) scene.description = d.description;
  return scene;
}
