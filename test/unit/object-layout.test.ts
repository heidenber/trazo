// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { describe, expect, it } from "vitest";
import { checkGeometry } from "../../src/check/geometry.js";
import { layoutObject } from "../../src/layout/object.js";
import { buildObject, objectSchema } from "../../src/model/object.js";
import type { Box, Scene, SceneEdge, SceneNode } from "../../src/scene.js";

const input = {
  type: "object",
  title: "Order in progress",
  objects: [
    { id: "ana", class: "Customer", slots: ["name = Ana Pérez", "points = 120"] },
    { id: "order1", class: "Order", slots: ["status = PLACED", "total = 59.90"] },
    { id: "line1", class: "OrderLine", slots: ["quantity = 2", "unitPrice = 19.95"] },
    { id: "line2", class: "OrderLine", slots: ["quantity = 1", "unitPrice = 19.99"] },
    { id: "empty", class: "Marker" },
  ],
  links: [
    "ana buyer -- orders order1 : places",
    "order1 -- line1",
    "order1 -- line2",
    "line2 -- empty : tagged",
  ],
};

async function scene(raw: object = input): Promise<Scene> {
  const { diagram, issues } = buildObject(objectSchema.parse(raw));
  expect(issues.filter((i) => i.severity === "error")).toEqual([]);
  return layoutObject(diagram!);
}

const EPS = 0.5;
const node = (s: Scene, id: string): SceneNode => s.nodes.find((n) => n.id === id)!;
const edge = (s: Scene, from: string, to: string): SceneEdge =>
  s.edges.find((e) => e.from === from && e.to === to)!;
const overlap = (a: Box, b: Box) =>
  Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > EPS &&
  Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > EPS;
/** Distance of a point from the border of a box (0 on it, also from inside). */
function borderGap(n: Box, p: { x: number; y: number }): number {
  const dx = Math.max(n.x - p.x, 0, p.x - (n.x + n.w));
  const dy = Math.max(n.y - p.y, 0, p.y - (n.y + n.h));
  if (dx || dy) return Math.hypot(dx, dy);
  return Math.min(p.x - n.x, n.x + n.w - p.x, p.y - n.y, n.y + n.h - p.y);
}
/** A point strictly inside a box, away from its border. */
const strictlyInside = (b: Box, p: { x: number; y: number }) =>
  p.x > b.x + 1 && p.x < b.x + b.w - 1 && p.y > b.y + 1 && p.y < b.y + b.h - 1;

describe("object layout", () => {
  it("draws one box per object with the header 'id : Class', underlined", async () => {
    const s = await scene();
    expect(s.type).toBe("object");
    expect(s.nodes).toHaveLength(5);
    for (const o of input.objects) {
      const n = node(s, o.id);
      expect(n.shape).toBe("class");
      expect(n.label.lines).toEqual([`${o.id} : ${o.class}`]);
      expect(n.mark).toBe("key");
      expect(n.class!.stereotype).toBeUndefined();
    }
  });

  it("draws one row per slot as 'attr = value', in order, with a rule under the header", async () => {
    const s = await scene();
    expect(s.nodes).toHaveLength(5);
    expect(node(s, "ana").class!.members.map((m) => m.text.lines.join(" "))).toEqual([
      "name = Ana Pérez",
      "points = 120",
    ]);
    expect(node(s, "order1").class!.members.map((m) => m.text.lines.join(" "))).toEqual([
      "status = PLACED",
      "total = 59.90",
    ]);
    for (const id of ["ana", "order1", "line1", "line2"]) {
      const n = node(s, id);
      expect(n.class!.rules).toHaveLength(1);
      expect(n.class!.members.every((m) => m.vis === undefined)).toBe(true);
      const ys = n.class!.members.map((m) => m.text.y);
      expect(ys).toEqual([...ys].sort((a, b) => a - b));
      for (const y of ys) expect(y).toBeGreaterThan(n.class!.rules[0]!);
    }
  });

  it("keeps an empty slot compartment under the header when an object has no slots", async () => {
    const s = await scene();
    expect(s.nodes).toHaveLength(5);
    const e = node(s, "empty");
    expect(e.class!.members).toEqual([]);
    expect(e.class!.rules).toHaveLength(1);
    expect(e.class!.rules[0]).toBeLessThan(e.y + e.h - 4);
    expect(e.h).toBeGreaterThan(node(s, "ana").class!.rules[0]! - node(s, "ana").y);
  });

  it("draws links as plain lines with no markers", async () => {
    const s = await scene();
    expect(s.edges).toHaveLength(4);
    for (const e of s.edges) {
      expect(e.rel?.kind).toBe("association");
      expect(e.ends).toBeUndefined();
      expect(e.points.length).toBeGreaterThanOrEqual(2);
    }
    expect(edge(s, "ana", "order1")).toBeDefined();
    expect(edge(s, "line2", "empty")).toBeDefined();
  });

  it("places the roles at their own ends, like class multiplicities", async () => {
    const s = await scene();
    expect(s.edges).toHaveLength(4);
    const e = edge(s, "ana", "order1");
    expect(e.rel!.fromMult!.text.lines.join(" ")).toBe("buyer");
    expect(e.rel!.toMult!.text.lines.join(" ")).toBe("orders");
    const [a, b] = [e.points[0]!, e.points.at(-1)!];
    const near = (box: Box, p: { x: number; y: number }) =>
      Math.hypot(box.x + box.w / 2 - p.x, box.y + box.h / 2 - p.y);
    expect(near(e.rel!.fromMult!.box, a)).toBeLessThan(near(e.rel!.fromMult!.box, b));
    expect(near(e.rel!.toMult!.box, b)).toBeLessThan(near(e.rel!.toMult!.box, a));
    expect(near(e.rel!.fromMult!.box, a)).toBeLessThan(60);
    expect(near(e.rel!.toMult!.box, b)).toBeLessThan(60);
    const plain = edge(s, "order1", "line1");
    expect(plain.rel!.fromMult).toBeUndefined();
    expect(plain.rel!.toMult).toBeUndefined();
  });

  it("draws the link label on the line it names and only there", async () => {
    const s = await scene();
    expect(s.edges).toHaveLength(4);
    expect(edge(s, "ana", "order1").label!.text.lines.join(" ")).toBe("places");
    expect(edge(s, "line2", "empty").label!.text.lines.join(" ")).toBe("tagged");
    expect(s.edges.filter((e) => e.label)).toHaveLength(2);
  });

  it("is deterministic", async () => {
    const first = await scene();
    expect(first.nodes).toHaveLength(5);
    expect(first.edges).toHaveLength(4);
    expect(await scene()).toEqual(first);
    expect(JSON.stringify(await scene())).toBe(JSON.stringify(first));
  });

  it("never overlaps boxes and keeps everything inside the canvas", async () => {
    const s = await scene();
    expect(s.nodes).toHaveLength(5);
    expect(s.width).toBeGreaterThan(0);
    expect(s.height).toBeGreaterThan(0);
    s.nodes.forEach((a, i) => {
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.y).toBeGreaterThanOrEqual(0);
      expect(a.x + a.w).toBeLessThanOrEqual(s.width + EPS);
      expect(a.y + a.h).toBeLessThanOrEqual(s.height + EPS);
      for (const b of s.nodes.slice(i + 1)) expect(overlap(a, b)).toBe(false);
    });
  });

  it("makes every box wide enough for its header and its slots", async () => {
    const s = await scene();
    expect(s.nodes).toHaveLength(5);
    for (const n of s.nodes) {
      for (const t of [n.label, ...n.class!.members.map((m) => m.text)]) {
        expect(t.lines.length).toBeGreaterThan(0);
        const x = t.x;
        expect(x).toBeGreaterThanOrEqual(n.x - EPS);
        expect(x).toBeLessThanOrEqual(n.x + n.w + EPS);
      }
    }
  });

  it("starts and ends every link on the outline of its objects", async () => {
    const s = await scene();
    expect(s.edges).toHaveLength(4);
    for (const e of s.edges) {
      expect(borderGap(node(s, e.from), e.points[0]!)).toBeLessThanOrEqual(1.5);
      expect(borderGap(node(s, e.to), e.points.at(-1)!)).toBeLessThanOrEqual(1.5);
    }
  });

  it("keeps roles and labels off every box and off each other", async () => {
    const s = await scene();
    expect(s.edges).toHaveLength(4);
    const texts = s.edges.flatMap((e) =>
      [e.label?.box, e.rel?.fromMult?.box, e.rel?.toMult?.box].filter((b): b is Box => !!b),
    );
    expect(texts).toHaveLength(4);
    texts.forEach((t, i) => {
      for (const n of s.nodes) expect(overlap(t, n)).toBe(false);
      for (const o of texts.slice(i + 1)) expect(overlap(t, o)).toBe(false);
    });
  });

  it("keeps lines out of boxes they do not join and passes the geometry check", async () => {
    const s = await scene();
    expect(s.nodes).toHaveLength(5);
    expect(s.edges).toHaveLength(4);
    for (const e of s.edges)
      for (const n of s.nodes)
        if (n.id !== e.from && n.id !== e.to)
          for (const p of e.points) expect(strictlyInside(n, p)).toBe(false);
    expect(checkGeometry(s)).toEqual([]);
  });
});
