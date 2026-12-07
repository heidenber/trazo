// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { segmentEntersBox } from "../check/geometry.js";
import type { UseCaseDiagram } from "../model/use-case.js";
import type { Box, Point, Scene, SceneEdge, SceneGroup, SceneNode, TextBlock } from "../scene.js";
import { firstBaseline, lineHeight, wrapText } from "../text/measure.js";
import {
  CARD_LABEL_SIZE,
  edgeLabel,
  EDGE_LABEL_PAD,
  EDGE_LABEL_SIZE,
  GROUP_TITLE_SIZE,
  GROUP_TITLE_TOP,
  GROUP_TITLE_X,
  half,
  widest,
} from "./card.js";
import { layoutElk, ROOT_PADDING, type LayoutBox, type LayoutEdge } from "./elk.js";

const ACTOR_SIZE = 12;
const FIGURE_H = 44;
const FIGURE_W = 28;
const ACTOR_WRAP = 100;
const ACTOR_GAP = 8;
// A generalization needs room for its triangle between the two actors.
const ACTOR_PARENT_GAP = 40;
// Room between an actor column and the boundary for the association lines.
const COLUMN_MARGIN = 72;
const CASE_WRAP = 110;
const CLEAR_STEP = 12;
const CLEAR_TRIES = 5;
const SYSTEM = "#system";

const textAt = (
  lines: string[],
  x: number,
  top: number,
  size: number,
  weight: 400 | 600,
): TextBlock => ({
  lines,
  x: half(x),
  y: half(top + firstBaseline(size)),
  size,
  weight,
  anchor: "middle",
});

/** Where the ray from the center of `b` toward `p` leaves it: an ellipse or a rectangle. */
function exit(b: Box, ellipse: boolean, p: Point): Point {
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const dx = p.x - cx;
  const dy = p.y - cy;
  const k = ellipse
    ? Math.hypot(dx / (b.w / 2), dy / (b.h / 2))
    : Math.max(Math.abs(dx) / (b.w / 2), Math.abs(dy) / (b.h / 2));
  return { x: half(cx + dx / k), y: half(cy + dy / k) };
}

/** The stick figure inside an actor box, which is widened by its name below. */
const figureOf = (b: Box): Box => ({
  x: b.x + b.w / 2 - FIGURE_W / 2,
  y: b.y,
  w: FIGURE_W,
  h: FIGURE_H,
});

export async function layoutUseCase(d: UseCaseDiagram): Promise<Scene> {
  // ---- sizes
  const caseSize = new Map(
    d.useCases.map((u) => {
      const lines = wrapText(u.label, CASE_WRAP, CARD_LABEL_SIZE, 600);
      const w = Math.max(130, Math.ceil(widest(lines, CARD_LABEL_SIZE, 600) * 1.5));
      const h = Math.max(56, Math.ceil(lines.length * lineHeight(CARD_LABEL_SIZE) * 1.5 + 16));
      return [u.id, { lines, w, h }] as const;
    }),
  );
  const actorSize = new Map(
    d.actors.map((a) => {
      const lines = wrapText(a.label, ACTOR_WRAP, ACTOR_SIZE, 600);
      const w = Math.max(FIGURE_W, Math.ceil(widest(lines, ACTOR_SIZE, 600)) + 8);
      const h = FIGURE_H + 4 + Math.ceil(lines.length * lineHeight(ACTOR_SIZE));
      return [a.id, { lines, w, h }] as const;
    }),
  );

  // ---- the use cases, inside the boundary, by ELK; its routes are not used (lines are straight)
  type Link = { from: string; to: string; kind: "association" | "dependency" | "generalization" };
  const links: (Link & { label?: string })[] = [
    ...d.actors.flatMap((a) =>
      a.uses.map((u): Link => ({ from: a.id, to: u, kind: "association" })),
    ),
    ...d.actors.flatMap((a) =>
      a.parent === undefined ? [] : [{ from: a.id, to: a.parent, kind: "generalization" } as Link],
    ),
    ...d.useCases.flatMap((u) => [
      ...u.includes.map(
        (t) => ({ from: u.id, to: t, kind: "dependency", label: "«include»" }) as const,
      ),
      ...u.extends.map(
        (t) => ({ from: u.id, to: t, kind: "dependency", label: "«extend»" }) as const,
      ),
      ...(u.parent === undefined
        ? []
        : [{ from: u.id, to: u.parent, kind: "generalization" } as Link]),
    ]),
  ];
  const labels = links.map((l) => edgeLabel(l.label));
  const isCase = (id: string) => caseSize.has(id);
  const elkEdges: LayoutEdge[] = [];
  links.forEach((l, i) => {
    if (!isCase(l.from) || !isCase(l.to)) return;
    // Parents first, so a hierarchy opens at the left.
    const [from, to] = l.kind === "generalization" ? [l.to, l.from] : [l.from, l.to];
    const label = labels[i];
    elkEdges.push({ id: `e${i}`, from, to, ...(label ? { label } : {}) });
  });
  const leaves: LayoutBox[] = d.useCases.map((u) => ({
    id: u.id,
    width: caseSize.get(u.id)!.w,
    height: caseSize.get(u.id)!.h,
  }));
  const minWidth =
    d.system === undefined
      ? 0
      : Math.ceil(widest([d.system], GROUP_TITLE_SIZE, 600) + 2 * GROUP_TITLE_X);
  const roots: LayoutBox[] =
    d.system === undefined
      ? leaves
      : [{ id: SYSTEM, width: minWidth, height: 0, minWidth, children: leaves }];
  const labelRoom = Math.max(0, ...labels.map((l) => l?.width ?? 0));
  const layout = await layoutElk(roots, elkEdges, "RIGHT", {
    layerSpacing: Math.max(60, labelRoom + 48),
  });

  // ---- the actors, in columns beside the boundary
  const cols = {
    left: d.actors.filter((a) => a.side === "left"),
    right: d.actors.filter((a) => a.side === "right"),
  };
  const colWidth = (as: typeof d.actors) =>
    as.length === 0 ? 0 : Math.max(...as.map((a) => actorSize.get(a.id)!.w));
  const leftW = colWidth(cols.left);
  const rightW = colWidth(cols.right);
  const dx = leftW === 0 ? 0 : leftW + COLUMN_MARGIN;
  const centerY = layout.height / 2;
  const caseBox = (u: string): Box => {
    const b = layout.boxes.get(u)!;
    return { ...b, x: b.x + dx };
  };

  const clear = (box: Box, uses: string[]) =>
    uses.every((u) => {
      const t = caseBox(u);
      const c = (b: Box): Point => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
      const seg: [Point, Point] = [exit(figureOf(box), false, c(t)), exit(t, true, c(box))];
      return d.useCases.every((o) => o.id === u || !segmentEntersBox(...seg, caseBox(o.id)));
    });
  const actorParent = new Map(d.actors.map((a) => [a.id, a.parent]));
  const actorBoxes = new Map<string, Box>();
  const columnX = (side: "left" | "right") =>
    side === "left" ? ROOT_PADDING : dx + layout.width + COLUMN_MARGIN - ROOT_PADDING;
  for (const side of ["left", "right"] as const) {
    const wanted = cols[side]
      .map((a, i) => ({
        a,
        i,
        cy:
          a.uses.length === 0
            ? centerY
            : a.uses.reduce((t, u) => t + caseBox(u).y + caseBox(u).h / 2, 0) / a.uses.length,
      }))
      .sort((p, q) => p.cy - q.cy || p.i - q.i);
    let bottom = -Infinity;
    let prev: string | undefined;
    for (const { a, cy } of wanted) {
      const s = actorSize.get(a.id)!;
      const related = prev !== undefined && (a.parent === prev || actorParent.get(prev) === a.id);
      const y0 = Math.max(cy - s.h / 2, bottom + (related ? ACTOR_PARENT_GAP : ACTOR_GAP));
      const x = columnX(side) + (colWidth(cols[side]) - s.w) / 2;
      // Slide down until no line to a use case runs through another one.
      // shortcut: slides at most CLEAR_TRIES steps so actors stay near their use cases; past that the first spot stays and the geometry check warns.
      let y = y0;
      for (let k = 0; k <= CLEAR_TRIES; k++) {
        if (clear({ x, y: y0 + k * CLEAR_STEP, w: s.w, h: s.h }, a.uses)) {
          y = y0 + k * CLEAR_STEP;
          break;
        }
      }
      actorBoxes.set(a.id, { x, y, w: s.w, h: s.h });
      bottom = y + s.h;
      prev = a.id;
    }
  }
  // Actors pushed above the canvas move the whole drawing down instead.
  const top = Math.min(ROOT_PADDING, ...[...actorBoxes.values()].map((b) => b.y));
  const dy = ROOT_PADDING - top;
  for (const b of actorBoxes.values()) b.y = half(b.y + dy);
  const height = Math.max(
    layout.height + dy,
    ...[...actorBoxes.values()].map((b) => b.y + b.h + ROOT_PADDING),
  );
  const width = dx + layout.width + (rightW === 0 ? 0 : rightW + COLUMN_MARGIN);
  const placed = (id: string): Box => {
    if (actorBoxes.has(id)) return actorBoxes.get(id)!;
    const b = caseBox(id);
    return { ...b, y: b.y + dy };
  };

  // ---- scene
  const nodes: SceneNode[] = [
    ...d.useCases.map((u): SceneNode => {
      const s = caseSize.get(u.id)!;
      const b = placed(u.id);
      const block = s.lines.length * lineHeight(CARD_LABEL_SIZE);
      const n: SceneNode = {
        id: u.id,
        kind: "usecase",
        shape: "usecase",
        ...b,
        label: textAt(s.lines, b.x + b.w / 2, b.y + (b.h - block) / 2, CARD_LABEL_SIZE, 600),
      };
      if (u.note !== undefined) n.note = u.note;
      if (u.source !== undefined) n.source = u.source;
      if (d.system !== undefined) n.parent = "system";
      return n;
    }),
    ...d.actors.map((a): SceneNode => {
      const s = actorSize.get(a.id)!;
      const b = placed(a.id);
      const n: SceneNode = {
        id: a.id,
        kind: "actor",
        shape: "actor",
        ...b,
        label: textAt(s.lines, b.x + b.w / 2, b.y + FIGURE_H + 4, ACTOR_SIZE, 600),
      };
      if (a.note !== undefined) n.note = a.note;
      if (a.source !== undefined) n.source = a.source;
      return n;
    }),
  ];

  const groups: SceneGroup[] = [];
  if (d.system !== undefined) {
    const b = caseBox(SYSTEM);
    groups.push({
      id: "system",
      x: b.x,
      y: half(b.y + dy),
      w: b.w,
      h: b.h,
      depth: 0,
      variant: "group",
      label: { ...textAt([d.system], 0, 0, GROUP_TITLE_SIZE, 600), anchor: "start" },
    });
    const g = groups[0]!;
    g.label.x = half(g.x + GROUP_TITLE_X);
    g.label.y = half(g.y + GROUP_TITLE_TOP + firstBaseline(GROUP_TITLE_SIZE));
  }

  const edges: SceneEdge[] = links.map((l, i): SceneEdge => {
    const [a, b] = [placed(l.from), placed(l.to)];
    const centre = (x: Box): Point => ({ x: x.x + x.w / 2, y: x.y + x.h / 2 });
    // An association leaves the stick figure itself, not the wider box around its name.
    const p = exit(l.kind === "association" ? figureOf(a) : a, isCase(l.from), centre(b));
    const q = exit(b, isCase(l.to), centre(a));
    const e: SceneEdge = {
      id: `e${i}`,
      from: l.from,
      to: l.to,
      points: [p, q],
      style: "sync",
      rel: { kind: l.kind },
    };
    const label = labels[i];
    if (label) {
      const box: Box = {
        x: half((p.x + q.x) / 2 - label.width / 2),
        y: half((p.y + q.y) / 2 - label.height / 2),
        w: label.width,
        h: label.height,
      };
      e.label = {
        box,
        text: textAt(label.lines, box.x + box.w / 2, box.y + EDGE_LABEL_PAD, EDGE_LABEL_SIZE, 400),
      };
    }
    return e;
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
