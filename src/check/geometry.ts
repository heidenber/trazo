// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import type { Box, Point, Scene, SceneEdge, TextBlock } from "../scene.js";
import { CHIP_PAD, CHIP_SIZE } from "../render/card.js";
import { textWidth } from "../text/measure.js";
import type { Issue } from "../validate/issues.js";

/** Rounding slack of the layout: boxes that touch within it do not overlap. */
const EPS = 0.5;
/** Horizontal room a node label keeps from the box sides. */
const TEXT_PAD = 8;

const REPORT = "this is a layout defect in trazo; please report it";

function warning(code: string, message: string, hint: string): Issue {
  return { severity: "warning", code: `geometry/${code}`, path: "layout", message, hint };
}

function overlap(a: Box, b: Box): boolean {
  return (
    Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > EPS &&
    Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > EPS
  );
}

function within(inner: Box, outer: Box): boolean {
  return (
    inner.x >= outer.x - EPS &&
    inner.y >= outer.y - EPS &&
    inner.x + inner.w <= outer.x + outer.w + EPS &&
    inner.y + inner.h <= outer.y + outer.h + EPS
  );
}

/** Liang-Barsky clip of the segment against the box shrunk by EPS on every side. */
export function segmentEntersBox(a: Point, b: Point, box: Box): boolean {
  const left = box.x + EPS;
  const right = box.x + box.w - EPS;
  const top = box.y + EPS;
  const bottom = box.y + box.h - EPS;
  if (left >= right || top >= bottom) return false;
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const sides: [number, number][] = [
    [-dx, a.x - left],
    [dx, right - a.x],
    [-dy, a.y - top],
    [dy, bottom - a.y],
  ];
  for (const [p, q] of sides) {
    if (p === 0) {
      if (q < 0) return false;
      continue;
    }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
}

const byIds = (a: string, b: string): [string, string] => (a <= b ? [a, b] : [b, a]);

export function checkGeometry(scene: Scene): Issue[] {
  const issues: Issue[] = [];
  const canvas: Box = { x: 0, y: 0, w: scene.width, h: scene.height };
  // Edges are named by node ids: internal ids such as "#m0" mean nothing to the author.
  const name = (e: SceneEdge) => `${e.from} -> ${e.to}`;

  const { nodes } = scene;
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      if (!overlap(nodes[i]!, nodes[j]!)) continue;
      const [a, b] = byIds(nodes[i]!.id, nodes[j]!.id);
      issues.push(
        warning(
          "node-overlap",
          `node "${a}" overlaps node "${b}"`,
          "split the diagram or group related nodes",
        ),
      );
    }
  }

  const labelled = scene.edges.filter((e) => e.label !== undefined);
  for (const e of labelled) {
    const box = e.label!.box;
    for (const n of nodes) {
      if (overlap(box, n))
        issues.push(
          warning(
            "label-overlap",
            `label of ${name(e)} overlaps node "${n.id}"`,
            "shorten the label",
          ),
        );
    }
  }
  for (let i = 0; i < labelled.length; i++) {
    for (let j = i + 1; j < labelled.length; j++) {
      if (!overlap(labelled[i]!.label!.box, labelled[j]!.label!.box)) continue;
      const [a, b] = byIds(name(labelled[i]!), name(labelled[j]!));
      issues.push(warning("label-overlap", `labels of ${a} and ${b} overlap`, "shorten the label"));
    }
  }

  for (const e of scene.edges) {
    for (const n of nodes) {
      if (n.id === e.from || n.id === e.to) continue;
      const hit = e.points.some((p, k) => k > 0 && segmentEntersBox(e.points[k - 1]!, p, n));
      if (hit)
        issues.push(
          warning(
            "edge-through-node",
            `edge ${name(e)} crosses node "${n.id}"`,
            "try another direction or group related nodes",
          ),
        );
    }
  }

  issues.push(...checkNodeGroups(scene, name));

  for (const n of nodes) {
    if (!within(n, canvas))
      issues.push(warning("outside-canvas", `node "${n.id}" is outside the canvas`, REPORT));
  }
  for (const g of scene.groups) {
    if (!within(g, canvas))
      issues.push(warning("outside-canvas", `group "${g.id}" is outside the canvas`, REPORT));
  }
  for (const e of labelled) {
    if (!within(e.label!.box, canvas))
      issues.push(warning("outside-canvas", `label of ${name(e)} is outside the canvas`, REPORT));
  }

  const groups = new Map(scene.groups.map((g) => [g.id, g]));
  for (const n of nodes) {
    const group = n.parent === undefined ? undefined : groups.get(n.parent);
    if (group && !within(n, group))
      issues.push(
        warning("outside-group", `node "${n.id}" is outside group "${group.id}"`, REPORT),
      );
  }

  for (const n of nodes) {
    // An outcome triangle is a mark; its label is drawn outside it.
    if (n.shape === "table" || n.shape.startsWith("triangle-")) continue;
    const widest = Math.max(
      0,
      ...n.label.lines.map((line) => textWidth(line, n.label.size, n.label.weight)),
    );
    if (widest > n.w - TEXT_PAD)
      issues.push(
        warning(
          "text-overflow",
          `label of node "${n.id}" is wider than its box`,
          "shorten the label",
        ),
      );
  }

  issues.push(...checkPorts(scene));

  return unique(issues).sort((a, b) => compare(a.code, b.code) || compare(a.message, b.message));
}

/** Deployment nodes and packages are groups: edges keep out of unrelated ones and stay clear of the header band and its title. */
function checkNodeGroups(scene: Scene, name: (e: SceneEdge) => string): Issue[] {
  const issues: Issue[] = [];
  const boxes = new Map<string, Box>([...scene.groups, ...scene.nodes].map((b) => [b.id, b]));
  for (const g of scene.groups.filter((x) => x.variant === "node" || x.variant === "package")) {
    const noun = g.variant === "package" ? "package" : "node";
    const inside = (id: string) => id === g.id || (boxes.has(id) && within(boxes.get(id)!, g));
    const band: Box = { x: g.x, y: g.y, w: g.w, h: g.header ?? 0 };
    // The title, note and icon chip of the header: no line may cross them, whatever its endpoints.
    const ink = [g.label, g.note].flatMap((t) => (t ? inkOf(t) : []));
    ink.push(
      g.tab ?? {
        x: g.x + CHIP_PAD,
        y: g.y + ((g.header ?? 0) - CHIP_SIZE) / 2,
        w: CHIP_SIZE,
        h: CHIP_SIZE,
      },
    );
    for (const e of scene.edges) {
      const segs = e.points.slice(1).map((p, k) => [e.points[k]!, p] as const);
      if (segs.some(([a, b]) => ink.some((box) => segmentEntersBox(a, b, box))))
        issues.push(
          warning(
            "edge-through-node",
            `edge ${name(e)} crosses the title of ${noun} "${g.id}"`,
            "try another direction",
          ),
        );
      if (!inside(e.from) && !inside(e.to)) {
        if (segs.some(([a, b]) => segmentEntersBox(a, b, g)))
          issues.push(
            warning(
              "edge-through-node",
              `edge ${name(e)} crosses ${noun} "${g.id}"`,
              "try another direction or move the link to the node it belongs to",
            ),
          );
        continue;
      }
      // Into the node itself the line ends on the border; into a child it may cross the band only straight down or across.
      const bad = segs.some(
        ([a, b]) =>
          segmentEntersBox(a, b, band) && (e.from === g.id || e.to === g.id || a.y === b.y),
      );
      if (bad)
        issues.push(
          warning(
            "edge-through-node",
            `edge ${name(e)} crosses the header of ${noun} "${g.id}"`,
            "try another direction",
          ),
        );
    }
  }
  return issues;
}

/** Ink box of a text block: lines start at x and sit on their baselines. */
const inkOf = (t: TextBlock, weight = t.weight): Box[] =>
  t.lines.map((line, i) => ({
    x: t.x,
    y: t.y + i * t.size * 1.25 - t.size,
    w: textWidth(line, t.size, weight),
    h: t.size * 1.25,
  }));

/** Distance two component boxes joined by an interface keep for the line between them. */
const MIN_PORT_GAP = 40;

/** Component cards: port labels keep to their rows, text never overlaps, port lines keep clear of boxes. */
function checkPorts(scene: Scene): Issue[] {
  const issues: Issue[] = [];
  const ported = scene.nodes.filter((n) => n.ports);
  for (const n of ported) {
    const header = n.header ?? n.h;
    const chip: Box = {
      x: n.x + CHIP_PAD,
      y: n.y + (header - CHIP_SIZE) / 2,
      w: CHIP_SIZE,
      h: CHIP_SIZE,
    };
    const own = [n.label, n.subtitle].flatMap((t) => (t ? inkOf(t) : []));
    const labels = n.ports!.map((p) => ({ p, ink: inkOf(p.label)[0]! }));
    for (const [i, { p, ink }] of labels.entries()) {
      const band: Box = { x: n.x, y: n.y + header, w: n.w, h: n.h - header };
      if (!within(ink, band))
        issues.push(
          warning(
            "port-label-band",
            `port "${p.label.lines[0]}" of node "${n.id}" leaves its rows`,
            REPORT,
          ),
        );
      if (overlap(ink, chip) || own.some((o) => overlap(ink, o)))
        issues.push(
          warning(
            "text-overlap",
            `port "${p.label.lines[0]}" of node "${n.id}" overlaps its title, note or icon`,
            REPORT,
          ),
        );
      for (const q of labels.slice(i + 1))
        if (overlap(ink, q.ink))
          issues.push(
            warning(
              "text-overlap",
              `ports "${p.label.lines[0]}" and "${q.p.label.lines[0]}" of node "${n.id}" overlap`,
              REPORT,
            ),
          );
    }
    if (own.some((o) => overlap(o, chip)))
      issues.push(warning("text-overlap", `title of node "${n.id}" overlaps its icon`, REPORT));
  }
  const byId = new Map(scene.nodes.map((n) => [n.id, n]));
  for (const e of scene.edges) {
    const [from, to] = [byId.get(e.from)!, byId.get(e.to)!];
    if (ported.length > 0 && from.ports && to.ports && to.x - (from.x + from.w) < MIN_PORT_GAP)
      issues.push(
        warning(
          "port-gap",
          `nodes "${e.from}" and "${e.to}" are closer than ${MIN_PORT_GAP}px`,
          REPORT,
        ),
      );
    for (const n of ported.length > 0 ? scene.nodes : []) {
      if (n.id === e.from || n.id === e.to) continue;
      const along = e.points.some((p, k) => {
        const a = e.points[k - 1];
        if (!a) return false;
        const h = a.y === p.y;
        const [lo, hi] = h
          ? [Math.min(a.x, p.x), Math.max(a.x, p.x)]
          : [Math.min(a.y, p.y), Math.max(a.y, p.y)];
        const [b0, b1, side0, side1] = h
          ? [n.x, n.x + n.w, n.y, n.y + n.h]
          : [n.y, n.y + n.h, n.x, n.x + n.w];
        const at = h ? a.y : a.x;
        const near = (s: number) => Math.abs(at - s) < 16;
        return (
          (h || a.x === p.x) &&
          (near(side0) || near(side1)) &&
          Math.min(hi, b1) - Math.max(lo, b0) > EPS
        );
      });
      if (along)
        issues.push(
          warning(
            "edge-along-node",
            `edge ${name2(e)} runs along node "${n.id}"`,
            "report it; trazo should route clear of boxes",
          ),
        );
    }
  }
  return issues;
}
const name2 = (e: SceneEdge) => `${e.from} -> ${e.to}`;

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function unique(issues: Issue[]): Issue[] {
  const seen = new Set<string>();
  return issues.filter((i) => {
    const key = `${i.code}\u0000${i.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
