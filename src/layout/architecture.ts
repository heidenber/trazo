// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { ICON_TEXT_LEFT } from "../render/card.js";
import type { Architecture, NodeKind } from "../model/architecture.js";
import type { Box, Scene, SceneEdge, SceneGroup, SceneNode, TextBlock } from "../scene.js";
import { firstBaseline } from "../text/measure.js";
import {
  buildBoxes,
  CARD_LABEL_SIZE as NODE_LABEL_SIZE,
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

const ICONS: Record<NodeKind, string> = {
  client: "monitor",
  user: "user",
  gateway: "network",
  service: "server",
  function: "zap",
  database: "database",
  cache: "layers",
  queue: "inbox",
  storage: "hard-drive",
  external: "globe",
};

export async function layoutArchitecture(d: Architecture): Promise<Scene> {
  const groupById = new Map(d.groups.map((g) => [g.id, g]));
  const sizes = new Map(d.nodes.map((n) => [n.id, sizeCard(n.label, n.note)]));
  const nested = new Set(d.groups.flatMap((g) => g.children));

  const roots = [...d.nodes.map((n) => n.id), ...d.groups.map((g) => g.id)].filter(
    (id) => !nested.has(id),
  );

  const edgeLabels = d.edges.map((e) => edgeLabel(e.label));
  const layout = await layoutElk(
    roots.map((id) => buildBoxes(id, groupById, sizes)),
    d.edges.map((e, i) => {
      const label = edgeLabels[i];
      const edge = { id: `e${i}`, from: e.from, to: e.to };
      return label ? { ...edge, label: { width: label.width, height: label.height } } : edge;
    }),
    d.direction === "down" ? "DOWN" : "RIGHT",
  );

  const boxOf = (id: string): Box => layout.boxes.get(id)!;
  const parentOf = new Map(d.groups.flatMap((g) => g.children.map((c) => [c, g.id] as const)));

  const nodes: SceneNode[] = d.nodes.map((n) => {
    const box = boxOf(n.id);
    const size = sizes.get(n.id)!;
    const at = stackBaselines(box.y, box.h, size.lines.length, NODE_LABEL_SIZE, size.note);
    const x = half(box.x + ICON_TEXT_LEFT);
    const label: TextBlock = {
      lines: size.lines,
      x,
      y: half(at.label),
      size: NODE_LABEL_SIZE,
      weight: 600,
      anchor: "start",
    };
    const out: SceneNode = {
      id: n.id,
      kind: n.kind,
      icon: ICONS[n.kind],
      shape: "box",
      ...box,
      label,
    };
    if (size.note.length > 0) {
      out.subtitle = {
        lines: size.note,
        x,
        y: half(at.note),
        size: NOTE_SIZE,
        weight: 400,
        anchor: "start",
      };
    }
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
  const groups: SceneGroup[] = d.groups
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

  const edges: SceneEdge[] = d.edges.map((e, i) => {
    const id = `e${i}`;
    const routed = layout.edges.get(id);
    const out: SceneEdge = {
      id,
      from: e.from,
      to: e.to,
      points: routed?.points ?? [],
      style: e.style,
    };
    const lines = edgeLabels[i]?.lines;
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
