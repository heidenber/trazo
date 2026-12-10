// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import type { ModuleGraph } from "../model/module-graph.js";
import type { Box, Scene, SceneEdge, SceneGroup, SceneNode, TextBlock } from "../scene.js";
import { firstBaseline } from "../text/measure.js";
import {
  buildBoxes,
  CARD_LABEL_SIZE,
  CARD_MIN_W,
  GROUP_TITLE_SIZE,
  GROUP_TITLE_TOP,
  GROUP_TITLE_X,
  half,
  sizeCard,
  widest,
} from "./card.js";
import { layoutElk } from "./elk.js";
import { NOTE_SIZE, stackBaselines } from "./note.js";

const CARD_PAD_X = 12;

/** A card without the icon column the shared sizing reserves: the text sits at a normal padding. */
function sizeModule(label: string, note?: string) {
  const size = sizeCard(label, note);
  const text = Math.max(
    widest(size.lines, CARD_LABEL_SIZE, 600),
    widest(size.note, NOTE_SIZE, 400),
  );
  return { ...size, width: Math.max(CARD_MIN_W, Math.ceil(text + 2 * CARD_PAD_X)) };
}

/** Module cards in ELK compound groups; imports are edges, cycle flags come from the model. */
export async function layoutModuleGraph(d: ModuleGraph): Promise<Scene> {
  const sizes = new Map(d.modules.map((m) => [m.id, sizeModule(m.label, m.note)]));
  const groupById = new Map(
    d.groups.map((g) => [
      g.id,
      { label: g.label, children: d.modules.filter((m) => m.group === g.id).map((m) => m.id) },
    ]),
  );
  const roots = [
    ...d.modules.filter((m) => m.group === undefined).map((m) => m.id),
    ...groupById.keys(),
  ];

  const layout = await layoutElk(
    roots.map((id) => buildBoxes(id, groupById, sizes)),
    d.imports.map((e, i) => ({ id: `e${i}`, from: e.from, to: e.to })),
    d.direction === "down" ? "DOWN" : "RIGHT",
  );
  const boxOf = (id: string): Box => layout.boxes.get(id)!;
  const cyclic = new Set(d.cycles.flat());

  const nodes: SceneNode[] = d.modules.map((m) => {
    const box = boxOf(m.id);
    const size = sizes.get(m.id)!;
    const at = stackBaselines(box.y, box.h, size.lines.length, CARD_LABEL_SIZE, size.note);
    const x = half(box.x + CARD_PAD_X);
    const label: TextBlock = {
      lines: size.lines,
      x,
      y: half(at.label),
      size: CARD_LABEL_SIZE,
      weight: 600,
      anchor: "start",
    };
    const out: SceneNode = { id: m.id, kind: "module", shape: "box", ...box, label };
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
    if (m.note !== undefined) out.note = m.note;
    if (m.source !== undefined) out.source = m.source;
    if (m.group !== undefined) out.parent = m.group;
    if (cyclic.has(m.id)) {
      out.cycle = true;
      const loop = d.cycles.find((c) => c.includes(m.id))!;
      const text = `Part of an import cycle: ${[...loop, loop[0]].join(" -> ")}.`;
      out.detail =
        m.note === undefined
          ? text
          : `${m.note}
${text}`;
    }
    return out;
  });

  // Groups are flat (one level), so every group has depth 0.
  const groups: SceneGroup[] = d.groups.map((g) => {
    const box = boxOf(g.id);
    return {
      id: g.id,
      ...box,
      depth: 0,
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
  });

  const edges: SceneEdge[] = d.imports.map((e, i) => {
    const id = `e${i}`;
    const out: SceneEdge = {
      id,
      from: e.from,
      to: e.to,
      points: layout.edges.get(id)?.points ?? [],
      style: "sync",
    };
    if (e.cycle) out.cycle = true;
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
