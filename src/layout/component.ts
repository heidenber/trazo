// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { ICON_TEXT_LEFT } from "../render/card.js";
import type { Component, ComponentKind } from "../model/component.js";
import type { Scene, SceneEdge, SceneGroup, SceneNode, ScenePort, TextBlock } from "../scene.js";
import { firstBaseline, lineHeight, textWidth } from "../text/measure.js";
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
  widest,
} from "./card.js";
import { layoutElk, type LayoutEdge, type LayoutPort } from "./elk.js";
import { NOTE_SIZE, stackBaselines } from "./note.js";

const ICONS: Record<ComponentKind, string> = {
  component: "server",
  client: "monitor",
  external: "globe",
  database: "database",
};
const PORT_SIZE = 11;
const PORT_STEP = 22;
const PORT_PAD = 10;
const PORT_INSET = 18;
// Room between layers for the port lines and their bends.
const LAYER_GAP = 100;

const portId = (node: string, role: string, name: string) => `${node}:${role}:${name}`;

export async function layoutComponent(d: Component): Promise<Scene> {
  const groupById = new Map(d.groups.map((g) => [g.id, g]));
  const providerOf = new Map(
    d.components.flatMap((c) => c.provides.map((p) => [p, c.id] as const)),
  );
  // Provided interfaces first, then required, one row each below the header.
  const rows = new Map(
    d.components.map((c) => [
      c.id,
      [
        ...c.provides.map((name) => ({ name, role: "provided" as const })),
        ...c.requires.map((name) => ({ name, role: "required" as const })),
      ],
    ]),
  );
  const sizes = new Map(
    d.components.map((c) => {
      const card = sizeCard(c.label, c.note);
      const n = rows.get(c.id)!.length;
      const labels = widest(
        rows.get(c.id)!.map((r) => r.name),
        PORT_SIZE,
        400,
      );
      return [
        c.id,
        {
          ...card,
          header: card.height,
          width: Math.max(card.width, Math.ceil(labels + 2 * PORT_INSET)),
          height: card.height + (n > 0 ? n * PORT_STEP + PORT_PAD : 0),
        },
      ] as const;
    }),
  );

  // Links attach to a hidden port mid-header so they never leave at a card corner.
  const isComponent = (id: string) => sizes.has(id);
  const linkOut = (id: string) => d.links.some((l) => l.from === id);
  const linkIn = (id: string) => d.links.some((l) => l.to === id);
  const layoutPorts = (id: string): LayoutPort[] => {
    const s = sizes.get(id)!;
    const mid = Math.round(s.header / 2);
    const hidden: LayoutPort[] = [
      ...(linkOut(id) ? [{ id: `${id}:link:out`, side: "EAST" as const, x: s.width, y: mid }] : []),
      ...(linkIn(id) ? [{ id: `${id}:link:in`, side: "WEST" as const, x: 0, y: mid }] : []),
    ];
    return [
      ...hidden,
      ...rows.get(id)!.map((r, i) => ({
        id: portId(id, r.role, r.name),
        side: r.role === "provided" ? ("WEST" as const) : ("EAST" as const),
        x: r.role === "provided" ? 0 : s.width,
        y: s.header + i * PORT_STEP + PORT_STEP / 2,
      })),
    ];
  };
  const nested = new Set(d.groups.flatMap((g) => g.children));
  const roots = [...d.components.map((c) => c.id), ...d.groups.map((g) => g.id)].filter(
    (id) => !nested.has(id),
  );
  const withPorts = (id: string): ReturnType<typeof buildBoxes> => {
    const box = buildBoxes(id, groupById, sizes);
    if (box.children) return { ...box, children: box.children.map((c) => withPorts(c.id)) };
    return { ...box, ports: layoutPorts(id) };
  };

  const edgeLabels = d.links.map((l) => edgeLabel(l.label));
  const assemblies = d.components.flatMap((c) =>
    c.requires.flatMap((name) => {
      const to = providerOf.get(name);
      return to === undefined ? [] : [{ from: c.id, to, name }];
    }),
  );
  const elkEdges: LayoutEdge[] = [
    ...assemblies.map((a, i) => ({
      id: `a${i}`,
      from: a.from,
      to: a.to,
      fromPort: portId(a.from, "required", a.name),
      toPort: portId(a.to, "provided", a.name),
    })),
    ...d.links.map((l, i) => {
      const label = edgeLabels[i];
      const edge: LayoutEdge = { id: `l${i}`, from: l.from, to: l.to };
      if (isComponent(l.from)) edge.fromPort = `${l.from}:link:out`;
      if (isComponent(l.to)) edge.toPort = `${l.to}:link:in`;
      return label ? { ...edge, label: { width: label.width, height: label.height } } : edge;
    }),
  ];
  const layout = await layoutElk(roots.map(withPorts), elkEdges, "RIGHT", {
    layerSpacing: LAYER_GAP,
    edgeNodeSpacing: 24,
    edgeNodeClearance: 20,
  });
  const boxOf = (id: string) => layout.boxes.get(id)!;
  const parentOf = new Map(d.groups.flatMap((g) => g.children.map((c) => [c, g.id] as const)));

  const nodes: SceneNode[] = d.components.map((c) => {
    const box = boxOf(c.id);
    const size = sizes.get(c.id)!;
    const at = stackBaselines(box.y, size.header, size.lines.length, CARD_LABEL_SIZE, size.note);
    const x = half(box.x + ICON_TEXT_LEFT);
    const text = (lines: string[], y: number, fontSize: number, weight: 400 | 600): TextBlock => ({
      lines,
      x,
      y: half(y),
      size: fontSize,
      weight,
      anchor: "start",
    });
    const ports: ScenePort[] = rows.get(c.id)!.map((r, i) => {
      const west = r.role === "provided";
      const y = half(box.y + size.header + i * PORT_STEP + PORT_STEP / 2);
      return {
        side: west ? "west" : "east",
        role: r.role,
        x: west ? box.x : box.x + box.w,
        y,
        label: {
          lines: [r.name],
          x: half(
            west
              ? box.x + PORT_INSET
              : box.x + box.w - PORT_INSET - textWidth(r.name, PORT_SIZE, 400),
          ),
          y: half(y - lineHeight(PORT_SIZE) / 2 + firstBaseline(PORT_SIZE)),
          size: PORT_SIZE,
          weight: 400,
          anchor: "start",
        },
      };
    });
    const out: SceneNode = {
      id: c.id,
      kind: c.kind,
      icon: ICONS[c.kind],
      shape: "box",
      ...box,
      header: size.header,
      label: text(size.lines, at.label, CARD_LABEL_SIZE, 600),
    };
    if (size.note.length > 0) out.subtitle = text(size.note, at.note, NOTE_SIZE, 400);
    if (ports.length > 0) out.ports = ports;
    const names = (role: string) =>
      rows
        .get(c.id)!
        .filter((r) => r.role === role)
        .map((r) => r.name)
        .join(", ");
    const detail = [
      c.provides.length > 0 && `Provides ${names("provided")}.`,
      c.requires.length > 0 && `Requires ${names("required")}.`,
    ].filter(Boolean);
    if (detail.length > 0) out.detail = detail.join(" ");
    if (c.note !== undefined) out.note = c.note;
    if (c.source !== undefined) out.source = c.source;
    const parent = parentOf.get(c.id);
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

  const edges: SceneEdge[] = [
    ...assemblies.map((a, i): SceneEdge => ({
      id: `a${i}`,
      from: a.from,
      to: a.to,
      points: layout.edges.get(`a${i}`)?.points ?? [],
      style: "sync",
    })),
    ...d.links.map((l, i): SceneEdge => {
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
    }),
  ];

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
