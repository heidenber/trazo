// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import type { DocNode, DocumentSchema } from "../model/document-schema.js";
import type { Box, Point, Scene, SceneEdge, SceneNode, SceneRow, TextBlock } from "../scene.js";
import { firstBaseline, lineHeight, textWidth } from "../text/measure.js";
import { half } from "./card.js";
import { placeTree, type TreeItem } from "./tree.js";

const MARGIN = 24;
const HEADER = 32;
const ROW = 24;
const PAD = 12;
const GAP = 12;
const MIN_W = 160;
const TITLE_SIZE = 14;
const NAME_SIZE = 13;
const TYPE_SIZE = 12;
const MARKS_SIZE = 13;
/** placeTree puts this much between levels, with the bus of a level's links in the middle. */
const LEVEL_GAP = 48;
/** Distance between two tracks; the tree tracks of a strip or band start 24px in. */
const STEP = 9;
/** Ref tracks of a free strip (right) or band (down), from its near edge; the last two move out by the tree tracks' room. */
const REF_TRACKS = [6, 14.5, 33.5, 42];
/** Down only: room each side of a card for the tracks of its connectors (right) and of refs (left). */
const SIDE = 24;
const LANE_GAP = 12;
const LANE_FIRST = 16;

interface Sized {
  w: number;
  h: number;
  nameWidth: number;
}

function size(n: DocNode): Sized {
  const widest = (values: number[]) => Math.max(0, ...values);
  const nameWidth = widest(n.fields.map((f) => textWidth(f.name, NAME_SIZE, 400)));
  const typeWidth = widest(n.fields.map((f) => textWidth(f.type, TYPE_SIZE, 400)));
  const marks = n.fields.some((f) => f.required) ? GAP + textWidth("*", MARKS_SIZE, 600) : 0;
  const body = nameWidth + GAP + typeWidth + marks;
  const title = textWidth(n.name, TITLE_SIZE, 600);
  return {
    w: Math.max(MIN_W, Math.ceil(Math.max(body, title) + 2 * PAD)),
    h: HEADER + n.fields.length * ROW,
    nameWidth,
  };
}

const baseline = (top: number, height: number, sz: number) =>
  half(top + (height - lineHeight(sz)) / 2 + firstBaseline(sz));

function block(text: string, x: number, y: number, sz: number, weight: 400 | 600): TextBlock {
  return { lines: [text], x: half(x), y, size: sz, weight, anchor: "start" };
}

/** Hands out the tracks of each strip, band or card side once each (shortcut: reused after 4). */
function tracks(room: number) {
  const used = new Map<string, number>();
  return (key: string): number => {
    const k = used.get(key) ?? 0;
    used.set(key, k + 1);
    const i = k % REF_TRACKS.length;
    return REF_TRACKS[i]! + (i >= 2 ? room : 0);
  };
}

type Pts = Point[];
/** Number of places where two polylines of axis-aligned segments cross away from their ends. */
function crossings(a: Pts, b: Pts): number {
  let n = 0;
  for (let i = 1; i < a.length; i++)
    for (let j = 1; j < b.length; j++) {
      const [p, q, r, t] = [a[i - 1]!, a[i]!, b[j - 1]!, b[j]!];
      const pv = p.x === q.x;
      if (pv === (r.x === t.x)) continue;
      const [v0, v1, h0, h1] = pv ? [p, q, r, t] : [r, t, p, q];
      if (
        v0.x > Math.min(h0.x, h1.x) + 0.5 &&
        v0.x < Math.max(h0.x, h1.x) - 0.5 &&
        h0.y > Math.min(v0.y, v1.y) + 0.5 &&
        h0.y < Math.max(v0.y, v1.y) - 0.5
      )
        n++;
    }
  return n;
}

/**
 * Orders connectors from outermost (index 0) to innermost so that as few as possible cross: for each
 * pair it draws both ways with `draw(i, rank)` and keeps the way with fewer crossings, then sorts.
 */
function outerFirst(n: number, draw: (i: number, outer: boolean) => Pts): number[] {
  const before = Array.from({ length: n }, () => new Set<number>());
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const iOuter = crossings(draw(i, true), draw(j, false));
      const jOuter = crossings(draw(i, false), draw(j, true));
      if (iOuter < jOuter) before[j]!.add(i);
      else if (jOuter < iOuter) before[i]!.add(j);
    }
  const done: number[] = [];
  while (done.length < n) {
    const left = [...Array(n).keys()].filter((i) => !done.includes(i));
    // A cycle (an unavoidable crossing) is broken at the first connector left.
    done.push(left.find((i) => [...before[i]!].every((o) => done.includes(o))) ?? left[0]!);
  }
  return done;
}

/**
 * Cards are placed by `placeTree`. A connector leaves the right face of the row that holds the child.
 * Refs leave and enter by free strips (right: between columns) or bands (down: between levels) and
 * run in a lane past the tree, so they cross no card and never move one.
 */
export async function layoutDocumentSchema(d: DocumentSchema): Promise<Scene> {
  const down = d.direction === "down";
  // Room for one track per child of the busiest card, whatever refs exist: it never depends on them.
  const widest = (n: DocNode): number => Math.max(n.children.length, ...n.children.map(widest));
  const room = STEP * (Math.max(1, widest(d.root)) - 1);
  const sized = new Map<string, Sized>();
  const nodes = new Map<string, DocNode>();
  const order: DocNode[] = [];
  const byRowDesc = (n: DocNode) =>
    [...n.children].sort(
      (a, b) =>
        n.fields.findIndex((f) => f.name === b.field) -
        n.fields.findIndex((f) => f.name === a.field),
    );
  const item = (n: DocNode): TreeItem => {
    const s = size(n);
    sized.set(n.id, s);
    nodes.set(n.id, n);
    // Down: side room for the connector tracks (right) and the ref tracks (left), kept whatever refs exist.
    return {
      id: n.id,
      w: down ? s.w + 2 * SIDE + room : s.w + room,
      h: down ? s.h + room : s.h,
      // Down: the last field's object goes leftmost, so the connectors from the rows never cross.
      children: (down ? byRowDesc(n) : n.children).map(item),
    };
  };
  const placed = placeTree(item(d.root), d.direction);
  const listed = (n: DocNode) => {
    order.push(n);
    n.children.forEach(listed);
  };
  listed(d.root);
  // Right: room left of the root and right of the last column for the ref tracks.
  const ox = down ? MARGIN : MARGIN + LEVEL_GAP + room;
  const oy = MARGIN;

  const cards = new Map<string, Box>();
  const depthOf = new Map<string, number>();
  const walk = (n: DocNode, depth: number) => {
    depthOf.set(n.id, depth);
    const b = placed.boxes.get(n.id)!;
    cards.set(n.id, {
      x: b.x + ox + (down ? SIDE : 0),
      y: b.y + oy,
      w: sized.get(n.id)!.w,
      h: sized.get(n.id)!.h,
    });
    n.children.forEach((c) => walk(c, depth + 1));
  };
  walk(d.root, 0);

  const levels = Math.max(...depthOf.values()) + 1;
  const colLeft: number[] = [];
  const colRight: number[] = [];
  const levelTop: number[] = [];
  const levelBottom: number[] = [];
  for (let l = 0; l < levels; l++) {
    const at = order.filter((n) => depthOf.get(n.id) === l).map((n) => cards.get(n.id)!);
    colLeft[l] = Math.min(...at.map((b) => b.x));
    colRight[l] = Math.max(...at.map((b) => b.x + b.w));
    levelTop[l] = Math.min(...at.map((b) => b.y));
    levelBottom[l] = Math.max(...at.map((b) => b.y + b.h));
  }

  const rowMid = (id: string, name: string): number => {
    const i = nodes.get(id)!.fields.findIndex((f) => f.name === name);
    return cards.get(id)!.y + HEADER + i * ROW + ROW / 2;
  };

  const sceneNodes: SceneNode[] = order.map((n) => {
    const box = cards.get(n.id)!;
    const s = sized.get(n.id)!;
    const typeX = box.x + PAD + s.nameWidth + GAP;
    const rows: SceneRow[] = n.fields.map((f, i) => {
      const y = box.y + HEADER + i * ROW;
      const row: SceneRow = {
        y,
        h: ROW,
        name: block(f.name, box.x + PAD, baseline(y, ROW, NAME_SIZE), NAME_SIZE, 400),
        type: block(f.type, typeX, baseline(y, ROW, TYPE_SIZE), TYPE_SIZE, 400),
        key: false,
      };
      if (f.required)
        row.marks = block(
          "*",
          box.x + box.w - PAD - textWidth("*", MARKS_SIZE, 600),
          baseline(y, ROW, MARKS_SIZE),
          MARKS_SIZE,
          600,
        );
      return row;
    });
    const out: SceneNode = {
      id: n.id,
      kind: "document",
      shape: "table",
      ...box,
      header: HEADER,
      label: block(n.name, box.x + PAD, baseline(box.y, HEADER, TITLE_SIZE), TITLE_SIZE, 600),
      rows,
    };
    if (n.note !== undefined) out.note = n.note;
    return out;
  });

  // Tree connectors, in pre-order of the child.
  const edges: SceneEdge[] = [];
  const dedupe = (pts: Point[]): Point[] =>
    pts.filter((p, i) => i === 0 || p.x !== pts[i - 1]!.x || p.y !== pts[i - 1]!.y);
  let nextId = 0;
  const walkLinks = (n: DocNode) => {
    const p = cards.get(n.id)!;
    const kids = n.children;
    const depth = depthOf.get(n.id)!;
    const rows = kids.map((c) => rowMid(n.id, c.field!));
    const cx = (c: DocNode) => cards.get(c.id)!.x + cards.get(c.id)!.w / 2;
    const mid = (c: DocNode) => cards.get(c.id)!.y + HEADER / 2;
    const start = (i: number): Point => ({ x: p.x + p.w, y: rows[i]! });
    // One track per connector, so each can be followed from its row: the order is the one that crosses least.
    const last = kids.length - 1;
    const built: Pts[] = [];
    if (down) {
      // x: the topmost row is outermost, so no first leg meets another connector's drop.
      const byRow = [...kids.keys()].sort((i, j) => rows[i]! - rows[j]!);
      const xOf = (i: number) => p.x + p.w + 6 + STEP * (last - byRow.indexOf(i));
      const draw = (i: number, y: number): Pts =>
        dedupe([
          start(i),
          { x: xOf(i), y: rows[i]! },
          { x: xOf(i), y },
          { x: cx(kids[i]!), y },
          { x: cx(kids[i]!), y: cards.get(kids[i]!.id)!.y },
        ]);
      const base = levelBottom[depth]! + LEVEL_GAP / 2;
      // bus: outermost gets the lowest bus
      const low = base + STEP * last;
      const orderY = outerFirst(kids.length, (i, outer) => draw(i, outer ? low : base));
      kids.forEach((_, i) => built.push(draw(i, low - STEP * orderY.indexOf(i))));
    } else {
      const base = colRight[depth]! + LEVEL_GAP / 2;
      const draw = (i: number, x: number): Pts =>
        dedupe([
          start(i),
          { x, y: rows[i]! },
          { x, y: mid(kids[i]!) },
          { x: cards.get(kids[i]!.id)!.x, y: mid(kids[i]!) },
        ]);
      const order = outerFirst(kids.length, (i, outer) =>
        draw(i, outer ? base + STEP * last : base),
      );
      kids.forEach((_, i) => built.push(draw(i, base + STEP * (last - order.indexOf(i)))));
    }
    kids.forEach((c, i) => {
      const points = built[i]!;
      edges.push({
        id: `e${nextId++}`,
        from: n.id,
        to: c.id,
        points,
        style: "sync",
        noArrow: true,
      });
      walkLinks(c);
    });
  };
  walkLinks(d.root);

  // Refs: one dashed line per ref field, in document order.
  const take = tracks(room);
  const lanes = { n: 0 };
  const endUsed = new Map<string, number>();
  const bottom = Math.max(...levelBottom);
  const right = Math.max(...[...cards.values()].map((b) => b.x + b.w));
  // Right: tracks of the strip right of column c (-1: left of the first column).
  const stripLeft = (c: number) => (c < 0 ? colLeft[0]! - LEVEL_GAP - room : colRight[c]!);
  let laneEnd = 0;
  for (const n of order) {
    for (const f of n.fields) {
      if (f.ref === undefined) continue;
      const a = cards.get(n.id)!;
      const t = cards.get(f.ref)!;
      const rowY = rowMid(n.id, f.name);
      const used = endUsed.get(f.ref) ?? 0;
      endUsed.set(f.ref, used + 1);
      const target = nodes.get(f.ref)!;
      // Where it meets the target's left face: an unused row, else near the bottom of the header.
      const endY =
        target.fields.length > 0
          ? t.y + HEADER + (used % target.fields.length) * ROW + ROW / 2
          : t.y + HEADER - 6;
      const end: Point = { x: t.x, y: endY };
      const lane = lanes.n++;
      let points: Point[];
      if (down) {
        const ls = depthOf.get(n.id)!;
        const lt = depthOf.get(f.ref)!;
        const xs = a.x - take(`side:${n.id}`);
        const xt = t.x - take(`side:${f.ref}`);
        const ys = levelBottom[ls]! + take(`band:${ls}`);
        const yt = levelBottom[lt]! + take(`band:${lt}`);
        const lx = right + 30 + LANE_GAP * lane;
        laneEnd = Math.max(laneEnd, lx);
        points = dedupe([
          { x: a.x, y: rowY },
          { x: xs, y: rowY },
          { x: xs, y: ys },
          { x: lx, y: ys },
          { x: lx, y: yt },
          { x: xt, y: yt },
          { x: xt, y: endY },
          end,
        ]);
      } else {
        const cs = depthOf.get(n.id)!;
        const ct = depthOf.get(f.ref)!;
        const xs = stripLeft(cs) + take(`strip:${cs}`);
        const xt = stripLeft(ct - 1) + take(`strip:${ct - 1}`);
        const ly = bottom + LANE_FIRST + LANE_GAP * lane;
        laneEnd = Math.max(laneEnd, ly);
        points = dedupe([
          { x: a.x + a.w, y: rowY },
          { x: xs, y: rowY },
          { x: xs, y: ly },
          { x: xt, y: ly },
          { x: xt, y: endY },
          end,
        ]);
      }
      edges.push({
        id: `e${nextId++}`,
        from: n.id,
        to: f.ref,
        points,
        style: "sync",
        dotted: true,
      });
    }
  }

  const treeRight = right + (down ? SIDE + room : LEVEL_GAP + room);
  const treeBottom = bottom + (down ? LEVEL_GAP + room : 0);
  const scene: Scene = {
    type: d.type,
    title: d.title,
    theme: d.theme,
    width: Math.max(treeRight, down ? laneEnd + LANE_GAP : 0) + MARGIN,
    height: Math.max(treeBottom, down ? 0 : laneEnd + LANE_FIRST) + MARGIN,
    groups: [],
    nodes: sceneNodes,
    edges,
  };
  if (d.description !== undefined) scene.description = d.description;
  return scene;
}
