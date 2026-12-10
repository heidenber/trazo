// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import type { DfdDiagram } from "../model/dfd.js";
import type { Box, Scene, SceneEdge, SceneGroup, SceneNode, TextBlock } from "../scene.js";
import { firstBaseline, lineHeight } from "../text/measure.js";
import {
  buildBoxes,
  CARD_LABEL_SIZE,
  edgeLabel,
  EDGE_LABEL_PAD,
  EDGE_LABEL_SIZE,
  GROUP_TITLE_SIZE,
  GROUP_TITLE_TOP,
  GROUP_TITLE_X,
  half,
  sizeCard,
} from "./card.js";
import { layoutElk } from "./elk.js";
import { NOTE_SIZE, stackBaselines } from "./note.js";

const NUMBER_SIZE = 12;
// Process: height of the number band on top. Store: width of the id cell on the left.
const BAND_H = 22;
const CELL_W = 40;
const TEXT_PAD = 12;

export async function layoutDfd(d: DfdDiagram): Promise<Scene> {
  const groupById = new Map(d.boundaries.map((g) => [g.id, g]));
  const parentOf = new Map(d.boundaries.flatMap((g) => g.children.map((c) => [c, g.id] as const)));

  // Process 1, 2, ... and store D1, D2, ... in declaration order.
  const numbers = new Map<string, string>();
  let processes = 0;
  let stores = 0;
  for (const n of d.nodes) {
    if (n.kind === "process") numbers.set(n.id, String(++processes));
    else if (n.kind === "store") numbers.set(n.id, `D${++stores}`);
  }
  const header = (kind: string) =>
    kind === "process" ? BAND_H : kind === "store" ? CELL_W : undefined;

  const sizes = new Map(
    d.nodes.map((n) => {
      const s = sizeCard(n.label, n.note);
      // shortcut: reuses the shared card size, whose left icon room dfd nodes do not need; trim if cards look wide.
      return [
        n.id,
        {
          ...s,
          width: s.width + (n.kind === "store" ? CELL_W : 0),
          height: s.height + (n.kind === "process" ? BAND_H : 0),
        },
      ] as const;
    }),
  );

  const nested = new Set(d.boundaries.flatMap((g) => g.children));
  const roots = [...d.nodes.map((n) => n.id), ...d.boundaries.map((g) => g.id)].filter(
    (id) => !nested.has(id),
  );
  const labels = d.flows.map((f) => edgeLabel(f.label));
  const layout = await layoutElk(
    roots.map((id) => buildBoxes(id, groupById, sizes)),
    d.flows.map((f, i) => {
      const label = labels[i];
      const edge = { id: `f${i}`, from: f.from, to: f.to };
      return label ? { ...edge, label: { width: label.width, height: label.height } } : edge;
    }),
    d.direction === "down" ? "DOWN" : "RIGHT",
  );
  const boxOf = (id: string): Box => layout.boxes.get(id)!;

  const nodes: SceneNode[] = d.nodes.map((n) => {
    const box = boxOf(n.id);
    const size = sizes.get(n.id)!;
    const head = header(n.kind);
    const top = n.kind === "process" ? box.y + BAND_H : box.y;
    const at = stackBaselines(
      top,
      n.kind === "process" ? box.h - BAND_H : box.h,
      size.lines.length,
      CARD_LABEL_SIZE,
      size.note,
    );
    const x = half(box.x + (n.kind === "store" ? CELL_W : 0) + TEXT_PAD);
    const out: SceneNode = {
      id: n.id,
      kind: n.kind,
      shape: n.kind,
      ...box,
      label: {
        lines: size.lines,
        x,
        y: half(at.label),
        size: CARD_LABEL_SIZE,
        weight: 600,
        anchor: "start",
      },
    };
    const num = numbers.get(n.id);
    if (num !== undefined && head !== undefined) {
      out.header = head;
      const inBand = n.kind === "process";
      out.number = {
        lines: [num],
        x: half(inBand ? box.x + box.w / 2 : box.x + CELL_W / 2),
        y: half(
          (inBand ? box.y + BAND_H / 2 : box.y + box.h / 2) -
            lineHeight(NUMBER_SIZE) / 2 +
            firstBaseline(NUMBER_SIZE),
        ),
        size: NUMBER_SIZE,
        weight: 600,
        anchor: "middle",
      } satisfies TextBlock;
    }
    if (size.note.length > 0)
      out.subtitle = {
        lines: size.note,
        x,
        y: half(at.note),
        size: NOTE_SIZE,
        weight: 400,
        anchor: "start",
      };
    if (n.note !== undefined) out.note = n.note;
    if (n.source !== undefined) out.source = n.source;
    const parent = parentOf.get(n.id);
    if (parent !== undefined) out.parent = parent;
    return out;
  });

  const depths = new Map<string, number>();
  const walk = (id: string, depth: number) => {
    const group = groupById.get(id);
    if (!group) return;
    depths.set(id, depth);
    group.children.forEach((c) => walk(c, depth + 1));
  };
  roots.forEach((id) => walk(id, 0));
  const groups: SceneGroup[] = d.boundaries
    .map((g): SceneGroup => {
      const box = boxOf(g.id);
      return {
        id: g.id,
        ...box,
        depth: depths.get(g.id) ?? 0,
        variant: "group",
        label: {
          lines: [g.label],
          x: half(box.x + GROUP_TITLE_X),
          y: half(box.y + GROUP_TITLE_TOP + firstBaseline(GROUP_TITLE_SIZE)),
          size: GROUP_TITLE_SIZE,
          weight: 600,
          anchor: "start",
        },
      };
    })
    .sort((a, b) => a.depth - b.depth);

  const edges: SceneEdge[] = d.flows.map((f, i) => {
    const id = `f${i}`;
    const routed = layout.edges.get(id);
    const out: SceneEdge = {
      id,
      from: f.from,
      to: f.to,
      points: routed?.points ?? [],
      style: "sync",
    };
    const lines = labels[i]?.lines;
    if (lines && routed?.label) {
      const box = routed.label;
      out.label = {
        box,
        text: {
          lines,
          x: half(box.x + box.w / 2),
          y: half(box.y + EDGE_LABEL_PAD + firstBaseline(EDGE_LABEL_SIZE)),
          size: EDGE_LABEL_SIZE,
          weight: 400,
          anchor: "middle",
        },
      };
    }
    return out;
  });

  const scene: Scene = {
    type: d.type,
    title: d.title,
    theme: d.theme,
    width: layout.width,
    height: layout.height,
    groups,
    nodes,
    edges,
  };
  if (d.description !== undefined) scene.description = d.description;
  return scene;
}
