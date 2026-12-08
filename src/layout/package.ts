// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import type { PackageDependency, PackageDiagram, PackageNode } from "../model/package.js";
import type { Box, Scene, SceneEdge, SceneGroup, SceneNode, TextBlock } from "../scene.js";
import { firstBaseline, lineHeight } from "../text/measure.js";
import {
  CARD_LABEL_SIZE,
  edgeLabel,
  EDGE_LABEL_PAD,
  EDGE_LABEL_SIZE,
  GROUP_TITLE_X,
  half,
  widest,
} from "./card.js";
import {
  GROUP_PADDING,
  layoutElk,
  type LayoutBox,
  type LayoutEdge,
  type LayoutPort,
} from "./elk.js";
import { NOTE_SIZE, noteHeight, noteLines } from "./note.js";

// Element rows sit below the header like deployment artifacts.
const ELEMENT_SIZE = 11;
const ELEMENT_STEP = 22;
const ELEMENT_PAD = 10;
const ELEMENT_INSET = 18;
const TAB_H = 28;
const TAB_MIN_W = 56;
const BODY_GAP = 10;
const NOTE_WRAP = 200;
// A package body is wider than its tab, so the tab never spans the whole top edge.
const TAB_SLACK = 24;

const LABELS: Record<PackageDependency["kind"], string | undefined> = {
  dependency: undefined,
  import: "«import»",
  access: "«access»",
  merge: "«merge»",
};

/** The name tab on the top-left of a package box, as wide as its title needs. */
export function packageTab(box: { x: number; y: number }, label: string): Box {
  const w = Math.max(
    TAB_MIN_W,
    Math.ceil(widest([label], CARD_LABEL_SIZE, 600) + 2 * GROUP_TITLE_X),
  );
  return { x: box.x, y: box.y, w, h: TAB_H };
}

export async function layoutPackage(d: PackageDiagram): Promise<Scene> {
  const byId = new Map(d.packages.map((p) => [p.id, p]));
  const parentOf = new Map(d.packages.flatMap((p) => p.children.map((c) => [c, p.id] as const)));
  const isContainer = (p: PackageNode) => p.children.length > 0;
  const down = d.direction === "down";

  const tabWidth = (p: PackageNode) => packageTab({ x: 0, y: 0 }, p.label).w;
  const noteOf = (p: PackageNode) => (p.note === undefined ? [] : noteLines(p.note, NOTE_WRAP));
  // A nested leaf is at least as wide as its ancestors' tabs, so a line entering at its right end
  // clears them.
  const ancestorTab = (id: string): number => {
    const parent = parentOf.get(id);
    return parent === undefined
      ? 0
      : Math.max(tabWidth(byId.get(parent)!) + TAB_SLACK, ancestorTab(parent));
  };
  const sizes = new Map(
    d.packages.map((p) => {
      const rows = p.elements.length;
      const names = widest(p.elements, ELEMENT_SIZE, 400);
      // Every package is a folder: the name tab, then the note, then the element rows.
      const header = TAB_H + BODY_GAP + noteHeight(noteOf(p));
      return [
        p.id,
        {
          header,
          width: isContainer(p)
            ? tabWidth(p) + TAB_SLACK
            : Math.max(
                tabWidth(p) + TAB_SLACK,
                Math.ceil(names + 2 * ELEMENT_INSET),
                Math.ceil(widest(noteOf(p), NOTE_SIZE, 400) + 2 * GROUP_TITLE_X),
                ancestorTab(p.id),
              ),
          // An empty leaf still gets a body as tall as its tab, so it reads as a folder.
          height: Math.max(header + (rows > 0 ? rows * ELEMENT_STEP + ELEMENT_PAD : 0), 2 * TAB_H),
        },
      ] as const;
    }),
  );

  // Leaf links attach to a hidden port on a side center so they never leave at a corner.
  const linkOut = (id: string) => d.dependencies.some((l) => l.from === id);
  const linkIn = (id: string) => d.dependencies.some((l) => l.to === id);
  const leafPorts = (id: string): LayoutPort[] => {
    const s = sizes.get(id)!;
    const mid = Math.round((TAB_H + s.header) / 2);
    // Down: links meet the body top at its right end, clear of the tab (and of ancestor tabs).
    const x = s.width - ELEMENT_INSET;
    const out = down
      ? { side: "SOUTH" as const, x, y: s.height }
      : { side: "EAST" as const, x: s.width, y: mid };
    const into = down
      ? { side: "NORTH" as const, x, y: TAB_H }
      : { side: "WEST" as const, x: 0, y: mid };
    return [
      ...(linkOut(id) ? [{ id: `${id}:link:out`, ...out }] : []),
      ...(linkIn(id) ? [{ id: `${id}:link:in`, ...into }] : []),
    ];
  };
  const build = (p: PackageNode): LayoutBox => {
    const s = sizes.get(p.id)!;
    if (!isContainer(p))
      return { id: p.id, width: s.width, height: s.height, ports: leafPorts(p.id) };
    return {
      id: p.id,
      width: s.width,
      height: 0,
      minWidth: s.width,
      padding: { ...GROUP_PADDING, top: s.header },
      children: p.children.map((c) => build(byId.get(c)!)),
    };
  };
  const roots = d.packages.filter((p) => !parentOf.has(p.id));

  const labels = d.dependencies.map((l) => edgeLabel(LABELS[l.kind]));
  const elkEdges: LayoutEdge[] = d.dependencies.map((l, i) => {
    const label = labels[i];
    const edge: LayoutEdge = { id: `l${i}`, from: l.from, to: l.to };
    // Links to or from a container meet its border: no port.
    if (!isContainer(byId.get(l.from)!)) edge.fromPort = `${l.from}:link:out`;
    if (!isContainer(byId.get(l.to)!)) edge.toPort = `${l.to}:link:in`;
    return label ? { ...edge, label: { width: label.width, height: label.height } } : edge;
  });
  const layout = await layoutElk(roots.map(build), elkEdges, down ? "DOWN" : "RIGHT", {
    edgeNodeClearance: 20,
    layerSpacing: 72, // every dependency line stays long enough to show its arrowhead
  });
  const boxOf = (id: string) => layout.boxes.get(id)!;

  const text = (
    lines: string[],
    x: number,
    y: number,
    size: number,
    weight: 400 | 600,
  ): TextBlock => ({ lines, x: half(x), y: half(y), size, weight, anchor: "start" });

  const nodes: SceneNode[] = d.packages
    .filter((p) => !isContainer(p))
    .map((p) => {
      const box = boxOf(p.id);
      const { header } = sizes.get(p.id)!;
      const note = noteOf(p);
      const out: SceneNode = {
        id: p.id,
        kind: "package",
        shape: "box",
        ...box,
        header,
        label: text(
          [p.label],
          box.x + GROUP_TITLE_X,
          box.y + (TAB_H - lineHeight(CARD_LABEL_SIZE)) / 2 + firstBaseline(CARD_LABEL_SIZE),
          CARD_LABEL_SIZE,
          600,
        ),
      };
      if (note.length > 0)
        out.subtitle = text(
          note,
          box.x + GROUP_TITLE_X,
          box.y + TAB_H + BODY_GAP / 2 + firstBaseline(NOTE_SIZE),
          NOTE_SIZE,
          400,
        );
      if (p.elements.length > 0)
        out.artifacts = p.elements.map((name, i) =>
          text(
            [name],
            box.x + ELEMENT_INSET,
            box.y +
              header +
              i * ELEMENT_STEP +
              ELEMENT_STEP / 2 -
              lineHeight(ELEMENT_SIZE) / 2 +
              firstBaseline(ELEMENT_SIZE),
            ELEMENT_SIZE,
            400,
          ),
        );
      if (p.note !== undefined) out.note = p.note;
      if (p.source !== undefined) out.source = p.source;
      const parent = parentOf.get(p.id);
      if (parent !== undefined) out.parent = parent;
      return out;
    });

  const depths = new Map<string, number>();
  const walk = (p: PackageNode, depth: number) => {
    depths.set(p.id, depth);
    p.children.forEach((c) => walk(byId.get(c)!, depth + 1));
  };
  roots.forEach((p) => walk(p, 0));
  const groups: SceneGroup[] = d.packages
    .filter(isContainer)
    .map((p): SceneGroup => {
      const box = boxOf(p.id);
      const { header } = sizes.get(p.id)!;
      const note = noteOf(p);
      const out: SceneGroup = {
        id: p.id,
        ...box,
        depth: depths.get(p.id)!,
        variant: "package",
        kind: "package",
        header,
        tab: packageTab(box, p.label),
        label: text(
          [p.label],
          box.x + GROUP_TITLE_X,
          box.y + (TAB_H - lineHeight(CARD_LABEL_SIZE)) / 2 + firstBaseline(CARD_LABEL_SIZE),
          CARD_LABEL_SIZE,
          600,
        ),
      };
      if (note.length > 0)
        out.note = text(
          note,
          box.x + GROUP_TITLE_X,
          box.y + TAB_H + BODY_GAP / 2 + firstBaseline(NOTE_SIZE),
          NOTE_SIZE,
          400,
        );
      return out;
    })
    .sort((a, b) => a.depth - b.depth);

  const edges: SceneEdge[] = d.dependencies.map((l, i): SceneEdge => {
    const id = `l${i}`;
    const routed = layout.edges.get(id);
    // The box top beside the tab is empty corner. A leaf end there drops onto the body top; a
    // container end (no port) slides, with its vertical run, onto the tab top.
    const clamp = (end: number, pid: string) => {
      const pts = routed!.points;
      const pt = pts[end]!;
      const b = boxOf(pid);
      const tab = packageTab(b, byId.get(pid)!.label);
      if (Math.abs(pt.y - b.y) >= 1 || pt.x <= tab.x + tab.w) return;
      if (!isContainer(byId.get(pid)!)) return void (pts[end] = { x: pt.x, y: b.y + TAB_H });
      const x = Math.round(tab.x + tab.w / 2);
      const next = pts[end === 0 ? 1 : end - 1]!;
      const old = pt.x;
      pt.x = x;
      if (next.x !== old) return;
      if (pts.length > 2) return void (next.x = x);
      // two points: a jog halfway keeps the other end where it was
      const my = Math.round((pt.y + next.y) / 2);
      pts.splice(
        1,
        0,
        ...(end === 0
          ? [
              { x, y: my },
              { x: old, y: my },
            ]
          : [
              { x: old, y: my },
              { x, y: my },
            ]),
      );
    };
    if (routed && routed.points.length > 1) {
      clamp(0, l.from);
      clamp(routed.points.length - 1, l.to);
    }
    const out: SceneEdge = {
      id,
      from: l.from,
      to: l.to,
      points: routed?.points ?? [],
      style: "sync",
      rel: { kind: "dependency" },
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
