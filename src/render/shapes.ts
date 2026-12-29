// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import type { Box, NodeShape, Point, SceneGroup } from "../scene.js";
import { CARD_RADIUS } from "./card.js";

const CORNER = 8;
export const TABLE_RADIUS = 10;
/** Corner radius of an orthogonal edge. */
const EDGE_RADIUS = 10;
/** The last leg keeps this much straight line for the arrowhead. */
const ARROW_LEG = 9;
/** Crow's foot symbols are 20 px long and sit at both ends. */
const END_LEG = 20;
const END_INSET = 3;
const SUBPROCESS_INSET = 8;
/** Gap between the two outlines of a Chen double shape; the layout sizes the outer box with it. */
export const DOUBLE_GAP = 5;
const ENTITY_RADIUS = 3;
const NOTE_FOLD = 10;

/** Corner radius of a state; the layout keeps line ends on the flat part of a side. */
export const STATE_RADIUS = 10;
const FINAL_DOT = 6.5;

/** Corner radius of a class box; the layout keeps line ends on the flat part of a side. */
export const CLASS_RADIUS = 6;

export const num = (n: number) => String(Math.round(n * 100) / 100);

export const rect = (b: Box, cls: string, rx = CORNER, extra = "") =>
  `<rect class="${cls}" x="${num(b.x)}" y="${num(b.y)}" width="${num(b.w)}" height="${num(b.h)}" rx="${num(rx)}"${extra}/>`;

/** Shapes drawn with the soft shadow; the filter is defined once when one of them is present. */
export const SHADOWED: readonly NodeShape[] = ["box", "subprocess", "diamond", "table"];
export const SHADOW_ID = "t-shadow";
const SHADOW = ` filter="url(#${SHADOW_ID})"`;

/**
 * Path of an edge: straight legs joined by small quadratic corners. Each corner is cut back by
 * at most half of its shorter leg, and the last corner leaves a straight run for the arrowhead
 * (both ends leave one for crow's foot symbols).
 */
export function pathData(points: Point[], radius = EDGE_RADIUS, ends = false): string {
  const [first, ...rest] = points;
  if (first === undefined) return "";
  const parts = [`M${num(first.x)} ${num(first.y)}`];
  rest.forEach((cur, k) => {
    const prev = points[k]!;
    const next = points[k + 2];
    if (next === undefined) return void parts.push(`L${num(cur.x)} ${num(cur.y)}`);
    const l1 = Math.hypot(cur.x - prev.x, cur.y - prev.y);
    const l2 = Math.hypot(next.x - cur.x, next.y - cur.y);
    const straight =
      Math.abs((cur.x - prev.x) * (next.y - cur.y) - (cur.y - prev.y) * (next.x - cur.x)) < 1e-6;
    const last = points[k + 3] === undefined;
    const r = Math.min(
      radius,
      l1 / 2,
      l2 / 2,
      last ? l2 - (ends ? END_LEG : ARROW_LEG) : Infinity,
      ends && k === 0 ? l1 - END_LEG : Infinity,
    );
    if (straight || r < 1) return void parts.push(`L${num(cur.x)} ${num(cur.y)}`);
    const a = { x: cur.x - ((cur.x - prev.x) / l1) * r, y: cur.y - ((cur.y - prev.y) / l1) * r };
    const b = { x: cur.x + ((next.x - cur.x) / l2) * r, y: cur.y + ((next.y - cur.y) / l2) * r };
    parts.push(`L${num(a.x)} ${num(a.y)}`, `Q${num(cur.x)} ${num(cur.y)} ${num(b.x)} ${num(b.y)}`);
  });
  return parts.join(" ");
}

const line = (x1: number, y1: number, x2: number, y2: number, cls: string) =>
  `<line class="${cls}" x1="${num(x1)}" y1="${num(y1)}" x2="${num(x2)}" y2="${num(y2)}"/>`;

const circle = (b: Box, cls: string, r = b.w / 2) =>
  `<circle class="${cls}" cx="${num(b.x + b.w / 2)}" cy="${num(b.y + b.h / 2)}" r="${num(r)}"/>`;

const ellipse = (b: Box, cls: string) =>
  `<ellipse class="${cls}" cx="${num(b.x + b.w / 2)}" cy="${num(b.y + b.h / 2)}" rx="${num(b.w / 2)}" ry="${num(b.h / 2)}"/>`;

const diamond = (b: Box, cls: string) => {
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const pts = [
    [cx, b.y],
    [b.x + b.w, cy],
    [cx, b.y + b.h],
    [b.x, cy],
  ];
  return `<polygon class="${cls}" points="${pts.map(([x, y]) => `${num(x!)},${num(y!)}`).join(" ")}"/>`;
};

const inset = (b: Box, d: number): Box => ({
  x: b.x + d,
  y: b.y + d,
  w: b.w - 2 * d,
  h: b.h - 2 * d,
});

/** The inner diamond of an identifying relationship: same slopes, its edges DOUBLE_GAP inside the outer ones. */
function innerDiamond(b: Box): Box {
  const a = b.w / 2;
  const h = b.h / 2;
  const k = 1 - (DOUBLE_GAP * Math.hypot(a, h)) / (a * h);
  return { x: b.x + a * (1 - k), y: b.y + h * (1 - k), w: b.w * k, h: b.h * k };
}

/** A stick figure centered at the top of its box; the name goes below it. */
function actorFigure(b: Box): string {
  const cx = b.x + b.w / 2;
  const x = (dx: number) => num(cx + dx);
  const y = (dy: number) => num(b.y + dy);
  const head = `<circle class="t-actor-head" cx="${x(0)}" cy="${y(8)}" r="7"/>`;
  const body = `<path class="t-actor-body" d="M${x(0)} ${y(15)}V${y(30)}M${x(-12)} ${y(21)}H${x(12)}M${x(-10)} ${y(44)}L${x(0)} ${y(30)}L${x(10)} ${y(44)}"/>`;
  return head + body;
}

/** Corner radius of a DFD process; an external entity is a near-square card. */
const PROCESS_RADIUS = 10;
const EXTERNAL_RADIUS = 2;

/** `header`: height of a process's number band or width of a store's id cell. */
export function shapeMarkup(shape: NodeShape, b: Box, header = 0): string {
  const cls = "t-node-box";
  const inner = `${cls} t-node-inner`;
  switch (shape) {
    case "entity":
      return rect(b, cls, ENTITY_RADIUS);
    case "weak-entity":
      return rect(b, cls, ENTITY_RADIUS) + rect(inset(b, DOUBLE_GAP), inner, ENTITY_RADIUS / 2);
    case "relationship":
      return diamond(b, cls);
    case "identifying":
      return diamond(b, cls) + diamond(innerDiamond(b), inner);
    case "state":
      return rect(b, cls, STATE_RADIUS);
    case "class":
      return rect(b, cls, CLASS_RADIUS);
    case "circle":
      return circle(b, cls);
    case "triangle-right":
    case "triangle-down": {
      const r = b.x + b.w;
      const d = b.y + b.h;
      const pts =
        shape === "triangle-right"
          ? [
              [b.x, b.y],
              [r, b.y + b.h / 2],
              [b.x, d],
            ]
          : [
              [b.x, b.y],
              [r, b.y],
              [b.x + b.w / 2, d],
            ];
      return `<polygon class="${cls}" points="${pts.map(([x, y]) => `${num(x!)},${num(y!)}`).join(" ")}"/>`;
    }
    case "initial":
      return circle(b, "t-state-initial");
    case "final":
      return circle(b, "t-state-ring") + circle(b, "t-state-dot", FINAL_DOT);
    case "attribute":
      return ellipse(b, cls);
    case "multivalued":
      return ellipse(b, cls) + ellipse(inset(b, DOUBLE_GAP), inner);
    case "usecase":
      return ellipse(b, `${cls} t-usecase`);
    case "actor":
      return actorFigure(b);
    case "process":
      return (
        rect(b, cls, PROCESS_RADIUS) +
        line(b.x, b.y + header, b.x + b.w, b.y + header, "t-node-rule")
      );
    case "store":
      // Open-ended: no right side. The path is not closed, so the fill still covers the box.
      return (
        `<path class="${cls} t-dfd-store" d="M${num(b.x + b.w)} ${num(b.y)}H${num(b.x)}V${num(b.y + b.h)}H${num(b.x + b.w)}"/>` +
        line(b.x + header, b.y, b.x + header, b.y + b.h, "t-node-rule")
      );
    case "external":
      return rect(b, cls, EXTERNAL_RADIUS);
    case "flow-final": {
      const r = (b.w / 2) * 0.5;
      const [cx, cy] = [b.x + b.w / 2, b.y + b.h / 2];
      const [x1, x2, y1, y2] = [cx - r, cx + r, cy - r, cy + r].map(num);
      return (
        circle(b, "t-state-ring") +
        `<path class="t-flow-final-x" d="M${x1} ${y1}L${x2} ${y2}M${x1} ${y2}L${x2} ${y1}"/>`
      );
    }
    case "bar":
      return rect(b, `${cls} t-bar`, 0);
    case "object":
      return rect(b, `${cls} t-object`, 0);
    case "box":
      return rect(b, cls, CARD_RADIUS, SHADOW);
    case "pill":
      return rect(b, cls, b.h / 2);
    case "end": {
      const inner: Box = {
        x: b.x + END_INSET,
        y: b.y + END_INSET,
        w: b.w - 2 * END_INSET,
        h: b.h - 2 * END_INSET,
      };
      return rect(b, cls, b.h / 2) + rect(inner, `${cls} t-node-inner`, inner.h / 2);
    }
    case "diamond": {
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      const pts = [
        `${num(cx)},${num(b.y)}`,
        `${num(b.x + b.w)},${num(cy)}`,
        `${num(cx)},${num(b.y + b.h)}`,
        `${num(b.x)},${num(cy)}`,
      ];
      return `<polygon class="${cls}" points="${pts.join(" ")}"${SHADOW}/>`;
    }
    case "table":
      return rect(b, "t-table", TABLE_RADIUS, SHADOW);
    case "note": {
      const r = b.x + b.w;
      const pts = [
        `${num(b.x)},${num(b.y)}`,
        `${num(r - NOTE_FOLD)},${num(b.y)}`,
        `${num(r)},${num(b.y + NOTE_FOLD)}`,
        `${num(r)},${num(b.y + b.h)}`,
        `${num(b.x)},${num(b.y + b.h)}`,
      ];
      return `<polygon class="${cls} t-note" points="${pts.join(" ")}"/><path class="t-note-fold" d="M${num(r - NOTE_FOLD)} ${num(b.y)}V${num(b.y + NOTE_FOLD)}H${num(r)}"/>`;
    }
    case "subprocess":
      return (
        rect(b, cls, CARD_RADIUS, SHADOW) +
        line(b.x + SUBPROCESS_INSET, b.y, b.x + SUBPROCESS_INSET, b.y + b.h, "t-node-rule") +
        line(
          b.x + b.w - SUBPROCESS_INSET,
          b.y,
          b.x + b.w - SUBPROCESS_INSET,
          b.y + b.h,
          "t-node-rule",
        )
      );
  }
}

export function laneMarkup(g: SceneGroup, odd: boolean, label: string): string {
  const cls = odd ? "t-lane t-lane-odd" : "t-lane";
  const band = `<rect class="t-lane-band" x="${num(g.x)}" y="${num(g.y)}" width="${num(g.w)}" height="${num(g.h)}"/>`;
  if (g.columns) {
    const right = g.x + g.w;
    const top = `<rect class="t-lane-header" x="${num(g.x)}" y="${num(g.y)}" width="${num(g.w)}" height="${num(g.header ?? 0)}"/>`;
    return `<g class="${cls}" data-id="${g.id}">${band}${top}${line(right, g.y, right, g.y + g.h, "t-lane-rule")}${label}</g>`;
  }
  const bottom = g.y + g.h;
  const header = `<rect class="t-lane-header" x="${num(g.x)}" y="${num(g.y)}" width="${num(g.header ?? 0)}" height="${num(g.h)}"/>`;
  return `<g class="${cls}" data-id="${g.id}">${band}${header}${line(g.x, bottom, g.x + g.w, bottom, "t-lane-rule")}${label}</g>`;
}
