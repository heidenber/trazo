// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import type { OrgChart, OrgPerson } from "../model/org-chart.js";
import type { Box, Point, Scene, SceneEdge, SceneNode, TextBlock } from "../scene.js";
import { firstBaseline } from "../text/measure.js";
import {
  CARD_LABEL_SIZE,
  CARD_MIN_W,
  EDGE_LABEL_PAD,
  EDGE_LABEL_SIZE,
  edgeLabel,
  half,
  sizeCard,
  widest,
} from "./card.js";
import { NOTE_SIZE, stackBaselines } from "./note.js";
import { placeTree, type TreeItem } from "./tree.js";

const MARGIN = 24;
const CARD_PAD_X = 12;
/** A dotted line's channel runs this far off the card face: 14px clear of the parent's bus (24 above the face). */
const CHANNEL = 10;
const LANE_GAP = 16;

/** A card without the icon column the shared sizing reserves: text centred at a normal padding. */
function sizePerson(p: OrgPerson) {
  const size = sizeCard(p.name, p.title);
  const text = Math.max(
    widest(size.lines, CARD_LABEL_SIZE, 600),
    widest(size.note, NOTE_SIZE, 400),
  );
  return { ...size, width: Math.max(CARD_MIN_W, Math.ceil(text + 2 * CARD_PAD_X)) };
}

/**
 * The tree is placed by `placeTree`; dotted lines attach to the face of each card that looks at its
 * parent, run in a channel just off it, then along to a lane past the far end of the tree and back, so
 * they never cross a card or a card's own child bus and never move anything. Lanes only grow the scene
 * to the right (down) or bottom (right).
 */
export async function layoutOrgChart(d: OrgChart): Promise<Scene> {
  const down = d.direction === "down";
  const sizes = new Map<string, ReturnType<typeof sizePerson>>();
  const order: string[] = [];
  const depth = new Map<string, number>();
  const item = (p: OrgPerson, level: number): TreeItem => {
    const s = sizePerson(p);
    sizes.set(p.id, s);
    order.push(p.id);
    depth.set(p.id, level);
    return {
      id: p.id,
      w: s.width,
      h: s.height,
      children: p.children.map((c) => item(c, level + 1)),
    };
  };
  const placed = placeTree(item(d.root, 0), d.direction);
  const people = new Map<string, OrgPerson>();
  const index = (p: OrgPerson) => {
    people.set(p.id, p);
    p.children.forEach(index);
  };
  index(d.root);

  const at = (b: Box): Box => ({ x: b.x + MARGIN, y: b.y + MARGIN, w: b.w, h: b.h });
  const nodes: SceneNode[] = order.map((id) => {
    const box = at(placed.boxes.get(id)!);
    const size = sizes.get(id)!;
    const p = people.get(id)!;
    const base = stackBaselines(box.y, box.h, size.lines.length, CARD_LABEL_SIZE, size.note);
    const x = half(box.x + box.w / 2);
    const label: TextBlock = {
      lines: size.lines,
      x,
      y: half(base.label),
      size: CARD_LABEL_SIZE,
      weight: 600,
      anchor: "middle",
    };
    const out: SceneNode = { id, kind: "person", shape: "box", ...box, label };
    if (size.note.length > 0)
      out.subtitle = {
        lines: size.note,
        x,
        y: half(base.note),
        size: NOTE_SIZE,
        weight: 400,
        anchor: "middle",
      };
    if (p.note !== undefined) out.note = p.note;
    return out;
  });
  const box = new Map(nodes.map((n) => [n.id, n as Box]));

  // Reporting lines in pre-order of the parent, children in input order.
  const rank = new Map(order.map((id, i) => [id, i]));
  const links = [...placed.links].sort((a, b) => rank.get(a.from)! - rank.get(b.from)!);
  const edges: SceneEdge[] = links.map((l, i) => ({
    id: `e${i}`,
    from: l.from,
    to: l.to,
    points: l.points.map((p) => ({ x: p.x + MARGIN, y: p.y + MARGIN })),
    style: "sync",
    noArrow: true,
  }));

  // Main axis m runs between levels, cross axis c along them.
  const pt = (c: number, m: number): Point => (down ? { x: c, y: m } : { x: m, y: c });
  const mStart = (b: Box) => (down ? b.y : b.x);
  const mEnd = (b: Box) => (down ? b.y + b.h : b.x + b.w);
  const cStart = (b: Box) => (down ? b.x : b.y);
  const cSize = (b: Box) => (down ? b.w : b.h);
  const used: number[] = [];
  /**
   * Where a dotted line meets a card: the face toward its parent (the tree's own stems and the card's
   * child bus are on the other side), at three quarters of the face, in a channel just off the face,
   * clear of the parent's bus. A second end on the same level takes a channel a little nearer the face.
   */
  const port = (id: string, other: string) => {
    const b = box.get(id)!;
    const l = depth.get(id)!;
    const n = used[l] ?? 0;
    used[l] = n + 1;
    // A leaf has nothing on its far face: use it when the near gap holds the other end's reports,
    // so the line does not run across those links.
    const far =
      people.get(id)!.children.length === 0 &&
      depth.get(other) === l - 1 &&
      people.get(other)!.children.length > 0;
    const off = Math.max(CHANNEL - 3 * n, 2);
    return {
      c: cStart(b) + cSize(b) * 0.75,
      face: far ? mEnd(b) : mStart(b),
      channel: far ? mEnd(b) + off : mStart(b) - off,
    };
  };

  let cursor = (down ? placed.width : placed.height) + MARGIN + LANE_GAP;
  let extent = cursor - LANE_GAP;
  d.dotted.forEach((dot, i) => {
    const a = port(dot.from, dot.to);
    const b = port(dot.to, dot.from);
    const mB = b.channel;
    const label = edgeLabel(dot.label);
    const halfLabel = label ? (down ? label.width : label.height) / 2 : 0;
    const lane = cursor + halfLabel;
    cursor = lane + halfLabel + LANE_GAP;
    extent = Math.max(extent, lane + halfLabel);
    const points = [
      pt(a.c, a.face),
      pt(a.c, a.channel),
      pt(lane, a.channel),
      pt(lane, mB),
      pt(b.c, mB),
      pt(b.c, b.face),
    ].filter((p, k, all) => k === 0 || p.x !== all[k - 1]!.x || p.y !== all[k - 1]!.y);
    const edge: SceneEdge = {
      id: `d${i}`,
      from: dot.from,
      to: dot.to,
      points,
      style: "sync",
      dotted: true,
      noArrow: true,
    };
    if (label) {
      const centre = pt(lane, (a.channel + mB) / 2);
      const boxL: Box = {
        x: half(centre.x - label.width / 2),
        y: half(centre.y - label.height / 2),
        w: label.width,
        h: label.height,
      };
      edge.label = {
        box: boxL,
        text: {
          lines: label.lines,
          x: half(boxL.x + boxL.w / 2),
          y: half(boxL.y + EDGE_LABEL_PAD + firstBaseline(EDGE_LABEL_SIZE)),
          size: EDGE_LABEL_SIZE,
          weight: 400,
          anchor: "middle",
        },
      };
    }
    edges.push(edge);
  });

  const cross = extent + MARGIN;
  const scene: Scene = {
    type: d.type,
    title: d.title,
    theme: d.theme,
    width: down ? cross : placed.width + 2 * MARGIN,
    height: down ? placed.height + 2 * MARGIN : cross,
    groups: [],
    nodes,
    edges,
  };
  if (d.description !== undefined) scene.description = d.description;
  return scene;
}
