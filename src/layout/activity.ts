// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import type { ActivityDiagram, ActivityKind } from "../model/activity.js";
import type { Box, NodeShape, Scene, SceneEdge, SceneGroup, SceneNode } from "../scene.js";
import { firstBaseline } from "../text/measure.js";
import {
  CARD_LABEL_SIZE,
  edgeLabel,
  EDGE_LABEL_PAD,
  EDGE_LABEL_SIZE,
  half,
  sizeCard,
} from "./card.js";
import { layoutElk, LAYER_SPACING, NODE_SPACING } from "./elk.js";
import type { LayoutBox, LayoutEdge, LayoutPort } from "./elk.js";
import {
  BAND_PAD,
  assertStepsInLanes,
  buildBands,
  columnLabel,
  findBackEdges,
  headerHeight,
  headerWidth,
  planLanes,
  type LaneFlow,
} from "./lanes.js";
import { NOTE_SIZE, stackBaselines } from "./note.js";
import { loopUnder, straighten } from "./route.js";
import {
  COLUMN_GAP,
  LABEL_MARGIN,
  flip,
  flipBox,
  labelOnRoute,
  separateLabels,
  shift,
} from "./workflow.js";

const SHAPES: Record<ActivityKind, NodeShape> = {
  action: "state",
  initial: "initial",
  final: "final",
  "flow-final": "flow-final",
  decision: "diamond",
  merge: "diamond",
  fork: "bar",
  join: "bar",
  object: "object",
};
const DOT = 20;
const DIAMOND = 40;
const BAR_THICKNESS = 8;
const BAR_MIN = 64;
// Room per edge on a bar; never user input.
const BAR_PITCH = 32;

const isBar = (k: ActivityKind) => k === "fork" || k === "join";
const isDiamond = (k: ActivityKind) => k === "decision" || k === "merge";
const hasPorts = (k: ActivityKind) => isBar(k) || isDiamond(k);

type Size = { width: number; height: number; lines: string[]; note: string[] };

/**
 * Without partitions ELK lays the flow out top to bottom or left to right. With
 * partitions they are lanes as in a workflow: columns when down, rows when
 * right, laid out as rows in a transposed frame and flipped back.
 */
export async function layoutActivity(d: ActivityDiagram): Promise<Scene> {
  const down = d.direction === "down";
  const lanes = d.partitions.length > 0;
  const columns = lanes && down;
  // Direction of the flow in the frame ELK sees.
  const flowDown = !lanes && down;
  const kindOf = new Map(d.nodes.map((n) => [n.id, n.kind]));
  const laneOf = new Map(d.partitions.flatMap((p) => p.nodes.map((id) => [id, p.id] as const)));
  // The lane helpers read steps, edges and lanes; the initial node is the entry, like a workflow start.
  const flowOf: LaneFlow = {
    steps: d.nodes.map((n) => ({ id: n.id, kind: n.kind === "initial" ? "start" : n.kind })),
    edges: d.flows,
    lanes: d.partitions.map((p) => ({
      id: p.id,
      label: p.label,
      steps: p.nodes,
      ...(p.note !== undefined ? { note: p.note } : {}),
    })),
  };
  // A back edge inside one lane is drawn as a loop under its steps instead of through ELK.
  const loops = new Set(
    lanes
      ? [...findBackEdges(flowOf)].filter(
          (i) => laneOf.get(d.flows[i]!.from) === laneOf.get(d.flows[i]!.to),
        )
      : [],
  );

  // Edge ends on a bar or diamond get their own port.
  const ends = new Map<string, { ins: number[]; outs: number[] }>();
  d.flows.forEach((f, i) => {
    if (loops.has(i)) return;
    if (hasPorts(kindOf.get(f.from)!)) {
      const e = ends.get(f.from) ?? { ins: [], outs: [] };
      ends.set(f.from, { ...e, outs: [...e.outs, i] });
    }
    if (hasPorts(kindOf.get(f.to)!)) {
      const e = ends.get(f.to) ?? { ins: [], outs: [] };
      ends.set(f.to, { ...e, ins: [...e.ins, i] });
    }
  });

  const real = new Map<string, Size>(
    d.nodes.map((n) => {
      const kind = n.kind;
      const none = { lines: [] as string[], note: [] as string[] };
      if (kind === "initial" || kind === "final" || kind === "flow-final")
        return [n.id, { width: DOT, height: DOT, ...none }];
      if (isDiamond(kind)) return [n.id, { width: DIAMOND, height: DIAMOND, ...none }];
      if (isBar(kind)) {
        const e = ends.get(n.id);
        const len = Math.max(
          BAR_MIN,
          (Math.max(e?.ins.length ?? 0, e?.outs.length ?? 0) + 1) * BAR_PITCH,
        );
        return [
          n.id,
          { width: down ? len : BAR_THICKNESS, height: down ? BAR_THICKNESS : len, ...none },
        ];
      }
      // An object shows its [state] under the name; the note stays in the tooltip then.
      return [n.id, sizeCard(n.label ?? "", n.state !== undefined ? `[${n.state}]` : n.note)];
    }),
  );
  const sizes = new Map(
    [...real].map(([id, s]) => [id, columns ? { ...s, width: s.height, height: s.width } : s]),
  );

  const portsOf = (id: string, w: number, h: number): LayoutPort[] => {
    const e = ends.get(id);
    if (!e) return [];
    if (isDiamond(kindOf.get(id)!)) {
      // Edges meet the vertices: the one side takes the vertex facing the flow, the many spread over the other three.
      const tips = flowDown
        ? ([
            ["NORTH", w / 2, 0],
            ["SOUTH", w / 2, h],
            ["EAST", w, h / 2],
            ["WEST", 0, h / 2],
          ] as const)
        : ([
            ["WEST", 0, h / 2],
            ["EAST", w, h / 2],
            ["SOUTH", w / 2, h],
            ["NORTH", w / 2, 0],
          ] as const);
      const merge = kindOf.get(id) === "merge";
      const tip = (flow: number, tag: string, order: number[], k: number): LayoutPort => {
        const [side, x, y] = tips[order[k % order.length]!]!;
        return { id: `${id}:${tag}${flow}`, side, x, y };
      };
      return [
        ...e.ins.map((f, k) => tip(f, "i", merge ? [0, 2, 3] : [0], k)),
        ...e.outs.map((f, k) => tip(f, "o", merge ? [1] : [1, 2, 3], k)),
      ];
    }
    const at = (k: number, n: number) => ((k + 1) * (flowDown ? w : h)) / (n + 1);
    const make = (list: number[], tag: string, out: boolean): LayoutPort[] =>
      list.map((flow, k) =>
        flowDown
          ? {
              id: `${id}:${tag}${flow}`,
              side: out ? "SOUTH" : "NORTH",
              x: at(k, list.length),
              y: out ? h : 0,
            }
          : {
              id: `${id}:${tag}${flow}`,
              side: out ? "EAST" : "WEST",
              x: out ? w : 0,
              y: at(k, list.length),
            },
      );
    return [...make(e.ins, "i", false), ...make(e.outs, "o", true)];
  };

  const plan = lanes ? planLanes(flowOf, sizes, COLUMN_GAP, NODE_SPACING) : undefined;
  const leafById = new Map(
    d.nodes.map((n): [string, LayoutBox] => {
      const s = sizes.get(n.id)!;
      const ports = portsOf(n.id, s.width, s.height);
      const box: LayoutBox = { id: n.id, width: s.width, height: s.height };
      if (ports.length > 0) box.ports = ports;
      const at = plan?.positions.get(n.id);
      if (at) Object.assign(box, at);
      return [n.id, box];
    }),
  );

  const labels = d.flows.map((f) =>
    f.label === undefined
      ? undefined
      : edgeLabel(kindOf.get(f.from) === "decision" ? `[${f.label}]` : f.label),
  );
  const layoutEdges: LayoutEdge[] = d.flows.flatMap((f, i) => {
    if (loops.has(i)) return [];
    const edge: LayoutEdge = { id: `e${i}`, from: f.from, to: f.to };
    if (hasPorts(kindOf.get(f.from)!)) edge.fromPort = `${f.from}:o${i}`;
    if (hasPorts(kindOf.get(f.to)!)) edge.toPort = `${f.to}:i${i}`;
    const label = labels[i];
    // With lanes labels are placed after routing; ELK would drag the edge to make room for one.
    return [
      label && !lanes ? { ...edge, label: { width: label.width, height: label.height } } : edge,
    ];
  });

  const boxes = d.nodes.map((n) => leafById.get(n.id)!);

  // Room between two ranks for the widest label (in the frame).
  const labelRoom = Math.max(0, ...labels.map((l) => (l ? (columns ? l.height : l.width) : 0)));
  const layout = await layoutElk(
    boxes,
    layoutEdges,
    flowDown ? "DOWN" : "RIGHT",
    lanes
      ? { interactive: true, layerSpacing: Math.max(LAYER_SPACING, labelRoom + 2 * LABEL_MARGIN) }
      : {},
  );

  let width = layout.width;
  let height = layout.height;
  let header = 0;
  if (lanes) {
    header = columns
      ? headerHeight(d.partitions.some((p) => p.note !== undefined))
      : headerWidth(flowOf);
    shift(layout, header);
    width = half(layout.width + header);
  }
  // Fixed attachment points (bars, diamonds) must keep their ports; the rest may be straightened.
  const frame = new Map(
    d.nodes.map((n) => [
      n.id,
      { ...layout.boxes.get(n.id)!, shape: hasPorts(n.kind) ? "diamond" : "box" },
    ]),
  );
  const routes = d.flows.map((f, i) => {
    const from = frame.get(f.from)!;
    const to = frame.get(f.to)!;
    let points = layout.edges.get(`e${i}`)?.points ?? [];
    if (loops.has(i)) {
      const laneSteps = d.nodes
        .filter((n) => laneOf.get(n.id) === laneOf.get(f.from))
        .map((n) => frame.get(n.id)!);
      // Boxes, not diamonds: the loop leaves and enters at the bottom vertex.
      points = loopUnder({ ...from, shape: "box" }, { ...to, shape: "box" }, laneSteps);
    } else if (lanes) {
      points = straighten(
        points,
        from,
        to,
        [...frame.values()].filter((n) => n !== from && n !== to),
      );
    }
    for (const p of points) {
      p.x = half(p.x);
      p.y = half(p.y);
      if (columns) flip(p);
    }
    return points;
  });
  const stepBoxes = [...frame.values()].map((b) => {
    const box: Box = { x: b.x, y: b.y, w: b.w, h: b.h };
    if (columns) flipBox(box);
    return box;
  });
  const labelBoxes = separateLabels(
    routes,
    d.flows.map((_, i) => {
      const l = labels[i];
      if (!l) return undefined;
      return lanes ? labelOnRoute(routes[i]!, l.lines) : layout.edges.get(`e${i}`)?.label;
    }),
    stepBoxes,
  );

  let groups: SceneGroup[] = [];
  if (lanes) {
    // How far each lane's loops and their labels reach past its steps, in the frame.
    const reach = new Map<string, number>();
    for (const i of loops) {
      const label = labelBoxes[i];
      const far = columns
        ? Math.max(...routes[i]!.map((p) => p.x), label ? label.x + label.w : -Infinity)
        : Math.max(...routes[i]!.map((p) => p.y), label ? label.y + label.h : -Infinity);
      const lane = laneOf.get(d.flows[i]!.from)!;
      reach.set(lane, Math.max(reach.get(lane) ?? -Infinity, far));
    }
    height = half(Math.max(height, ...[...reach.values()].map((v) => v + BAND_PAD)));
    groups = buildBands(flowOf, layout.boxes, width, height, header, reach);
    assertStepsInLanes(flowOf.lanes, groups, layout.boxes);
  }
  if (columns) {
    for (const box of layout.boxes.values()) flipBox(box);
    for (const g of groups) {
      flipBox(g);
      g.columns = true;
      g.label = columnLabel(g, header, d.partitions.find((p) => p.id === g.id)?.note);
    }
    [width, height] = [height, width];
  }

  const nodes: SceneNode[] = d.nodes.map((n) => {
    const box = layout.boxes.get(n.id)!;
    const size = real.get(n.id)!;
    const cx = half(box.x + box.w / 2);
    const out: SceneNode = {
      id: n.id,
      kind: n.kind,
      shape: SHAPES[n.kind],
      ...box,
      label: {
        lines: size.lines,
        x: cx,
        y: half(box.y + box.h / 2),
        size: CARD_LABEL_SIZE,
        weight: 600,
        anchor: "middle",
      },
    };
    if (size.lines.length > 0) {
      const at = stackBaselines(box.y, box.h, size.lines.length, CARD_LABEL_SIZE, size.note);
      out.label.y = half(at.label);
      if (size.note.length > 0)
        out.subtitle = {
          lines: size.note,
          x: cx,
          y: half(at.note),
          size: NOTE_SIZE,
          weight: 400,
          anchor: "middle",
        };
    }
    // shortcut: a label on a control node (decision, fork, ...) is not drawn; place it beside the node when asked for.
    if (n.note !== undefined) out.note = n.note;
    if (n.source !== undefined) out.source = n.source;
    const parent = laneOf.get(n.id);
    if (parent !== undefined) out.parent = parent;
    return out;
  });

  const edges: SceneEdge[] = d.flows.map((f, i) => {
    const out: SceneEdge = {
      id: `e${i}`,
      from: f.from,
      to: f.to,
      points: routes[i]!,
      style: "sync",
    };
    const lines = labels[i]?.lines;
    const box = labelBoxes[i];
    if (lines && box) {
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
    width,
    height,
    groups,
    nodes,
    edges,
  };
  if (d.description !== undefined) scene.description = d.description;
  return scene;
}
