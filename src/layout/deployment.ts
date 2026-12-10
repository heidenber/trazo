// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { ICON_TEXT_LEFT } from "../render/card.js";
import type { Deployment, DeploymentKind, DeploymentNode } from "../model/deployment.js";
import type { Scene, SceneEdge, SceneGroup, SceneNode, TextBlock } from "../scene.js";
import { firstBaseline, lineHeight } from "../text/measure.js";
import {
  CARD_LABEL_SIZE,
  edgeLabel,
  EDGE_LABEL_PAD,
  EDGE_LABEL_SIZE,
  half,
  sizeCard,
  widest,
} from "./card.js";
import {
  GROUP_PADDING,
  layoutElk,
  type LayoutBox,
  type LayoutEdge,
  type LayoutPort,
} from "./elk.js";
import { NOTE_SIZE, stackBaselines } from "./note.js";

const ICONS: Record<DeploymentKind, string> = { device: "cpu", executionEnvironment: "box" };
// Artifact rows sit below the header like component port rows.
const ARTIFACT_SIZE = 11;
const ARTIFACT_STEP = 22;
const ARTIFACT_PAD = 10;
const ARTIFACT_INSET = 18;

export async function layoutDeployment(d: Deployment): Promise<Scene> {
  const byId = new Map(d.nodes.map((n) => [n.id, n]));
  const parentOf = new Map(d.nodes.flatMap((n) => n.children.map((c) => [c, n.id] as const)));
  const isContainer = (n: DeploymentNode) => n.children.length > 0;
  const down = d.direction === "down";

  const heads = new Map(d.nodes.map((n) => [n.id, sizeCard(n.label, n.note)]));
  // A nested leaf is at least as wide as its ancestors' header, so a line entering at its right
  // end clears their title.
  const titleWidth = (id: string): number => {
    const parent = parentOf.get(id);
    return parent === undefined ? 0 : Math.max(heads.get(parent)!.width, titleWidth(parent));
  };
  const sizes = new Map(
    d.nodes.map((n) => {
      const card = heads.get(n.id)!;
      const rows = n.artifacts.length;
      const names = widest(n.artifacts, ARTIFACT_SIZE, 400);
      return [
        n.id,
        {
          header: card.height,
          width: Math.max(card.width, Math.ceil(names + 2 * ARTIFACT_INSET), titleWidth(n.id)),
          height: card.height + (rows > 0 ? rows * ARTIFACT_STEP + ARTIFACT_PAD : 0),
        },
      ] as const;
    }),
  );

  // Leaf links attach to a hidden port on a side center so they never leave at a corner.
  const linkOut = (id: string) => d.links.some((l) => l.from === id);
  const linkIn = (id: string) => d.links.some((l) => l.to === id);
  const leafPorts = (id: string): LayoutPort[] => {
    const s = sizes.get(id)!;
    const mid = Math.round(s.header / 2);
    // Down: nested leaves link at their right end, clear of the container title.
    const x = parentOf.has(id) ? s.width - ARTIFACT_INSET : Math.round(s.width / 2);
    const out = down
      ? { side: "SOUTH" as const, x, y: s.height }
      : { side: "EAST" as const, x: s.width, y: mid };
    const into = down
      ? { side: "NORTH" as const, x, y: 0 }
      : { side: "WEST" as const, x: 0, y: mid };
    return [
      ...(linkOut(id) ? [{ id: `${id}:link:out`, ...out }] : []),
      ...(linkIn(id) ? [{ id: `${id}:link:in`, ...into }] : []),
    ];
  };
  const build = (n: DeploymentNode): LayoutBox => {
    const s = sizes.get(n.id)!;
    if (!isContainer(n))
      return { id: n.id, width: s.width, height: s.height, ports: leafPorts(n.id) };
    return {
      id: n.id,
      width: s.width,
      height: 0,
      minWidth: s.width,
      padding: { ...GROUP_PADDING, top: s.header },
      children: n.children.map((c) => build(byId.get(c)!)),
    };
  };
  const roots = d.nodes.filter((n) => !parentOf.has(n.id));

  const edgeLabels = d.links.map((l) => edgeLabel(l.label));
  const elkEdges: LayoutEdge[] = d.links.map((l, i) => {
    const label = edgeLabels[i];
    const edge: LayoutEdge = { id: `l${i}`, from: l.from, to: l.to };
    // Links to or from a container meet its border: no port.
    if (!isContainer(byId.get(l.from)!)) edge.fromPort = `${l.from}:link:out`;
    if (!isContainer(byId.get(l.to)!)) edge.toPort = `${l.to}:link:in`;
    return label ? { ...edge, label: { width: label.width, height: label.height } } : edge;
  });
  const layout = await layoutElk(roots.map(build), elkEdges, down ? "DOWN" : "RIGHT", {
    edgeNodeClearance: 20,
  });
  const boxOf = (id: string) => layout.boxes.get(id)!;

  const text = (
    lines: string[],
    x: number,
    y: number,
    size: number,
    weight: 400 | 600,
  ): TextBlock => ({
    lines,
    x: half(x),
    y: half(y),
    size,
    weight,
    anchor: "start",
  });

  const nodes: SceneNode[] = d.nodes
    .filter((n) => !isContainer(n))
    .map((n) => {
      const box = boxOf(n.id);
      const { header } = sizes.get(n.id)!;
      const card = heads.get(n.id)!;
      const at = stackBaselines(box.y, header, card.lines.length, CARD_LABEL_SIZE, card.note);
      const x = box.x + ICON_TEXT_LEFT;
      const out: SceneNode = {
        id: n.id,
        kind: n.kind,
        icon: ICONS[n.kind],
        shape: "box",
        ...box,
        header,
        label: text(card.lines, x, at.label, CARD_LABEL_SIZE, 600),
      };
      if (card.note.length > 0) out.subtitle = text(card.note, x, at.note, NOTE_SIZE, 400);
      if (n.artifacts.length > 0)
        out.artifacts = n.artifacts.map((name, i) =>
          text(
            [name],
            box.x + ARTIFACT_INSET,
            box.y +
              header +
              i * ARTIFACT_STEP +
              ARTIFACT_STEP / 2 -
              lineHeight(ARTIFACT_SIZE) / 2 +
              firstBaseline(ARTIFACT_SIZE),
            ARTIFACT_SIZE,
            400,
          ),
        );
      if (n.note !== undefined) out.note = n.note;
      if (n.source !== undefined) out.source = n.source;
      const parent = parentOf.get(n.id);
      if (parent !== undefined) out.parent = parent;
      return out;
    });

  const depths = new Map<string, number>();
  const walk = (n: DeploymentNode, depth: number) => {
    depths.set(n.id, depth);
    n.children.forEach((c) => walk(byId.get(c)!, depth + 1));
  };
  roots.forEach((n) => walk(n, 0));
  const groups: SceneGroup[] = d.nodes
    .filter(isContainer)
    .map((n): SceneGroup => {
      const box = boxOf(n.id);
      const { header } = sizes.get(n.id)!;
      const card = heads.get(n.id)!;
      const at = stackBaselines(box.y, header, card.lines.length, CARD_LABEL_SIZE, card.note);
      const x = box.x + ICON_TEXT_LEFT;
      const out: SceneGroup = {
        id: n.id,
        ...box,
        depth: depths.get(n.id)!,
        variant: "node",
        kind: n.kind,
        icon: ICONS[n.kind],
        header,
        label: text(card.lines, x, at.label, CARD_LABEL_SIZE, 600),
      };
      if (card.note.length > 0) out.note = text(card.note, x, at.note, NOTE_SIZE, 400);
      return out;
    })
    .sort((a, b) => a.depth - b.depth);

  const edges: SceneEdge[] = d.links.map((l, i): SceneEdge => {
    const id = `l${i}`;
    const routed = layout.edges.get(id);
    const out: SceneEdge = {
      id,
      from: l.from,
      to: l.to,
      points: routed?.points ?? [],
      style: l.style,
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
