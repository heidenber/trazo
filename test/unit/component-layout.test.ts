// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkGeometry } from "../../src/check/geometry.js";
import { layoutDiagram } from "../../src/layout/index.js";
import { validateDiagram } from "../../src/model/index.js";
import type { Box, Point, Scene } from "../../src/scene.js";

const raw = JSON.parse(
  readFileSync(new URL("../../examples/component.json", import.meta.url), "utf8"),
);

async function scene(input: object = raw): Promise<Scene> {
  const { diagram, issues } = validateDiagram(input);
  expect(issues.filter((i) => i.severity === "error")).toEqual([]);
  return layoutDiagram(diagram!);
}

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const near = (a: number, b: number) => Math.abs(a - b) <= 1;
const first = (p: Point[]) => p[0]!;
const last = (p: Point[]) => p[p.length - 1]!;

describe("component layout", () => {
  it("mixes port edges and portless links on one box without overlaps or crossings (ELK spike)", async () => {
    const s = await scene();
    // orders has two ports edges in, two out and one portless link to ordersdb
    const orders = s.nodes.find((n) => n.id === "orders")!;
    const link = s.edges.find((e) => e.from === "orders" && e.to === "ordersdb")!;
    expect(link.points.length).toBeGreaterThanOrEqual(2);
    expect(s.edges.filter((e) => e.points.length < 2)).toEqual([]);
    expect(orders.ports).toHaveLength(3);
    expect(s.edges).toHaveLength(5);
    expect(checkGeometry(s)).toEqual([]);
  });

  it("keeps nodes apart and inside the canvas", async () => {
    const s = await scene();
    for (const [i, a] of s.nodes.entries()) {
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.x + a.w).toBeLessThanOrEqual(s.width);
      expect(a.y + a.h).toBeLessThanOrEqual(s.height);
      for (const b of s.nodes.slice(i + 1)) expect(overlaps(a, b)).toBe(false);
    }
  });

  it("starts assembly edges on the requirer east port and ends them on the provider west port", async () => {
    const s = await scene();
    const byId = new Map(s.nodes.map((n) => [n.id, n]));
    const assemblies = s.edges.filter((e) => e.id.startsWith("a"));
    expect(assemblies).toHaveLength(4);
    for (const e of assemblies) {
      const from = byId.get(e.from)!;
      const to = byId.get(e.to)!;
      const out = from.ports!.filter((p) => p.side === "east").map((p) => p.y);
      const into = to.ports!.filter((p) => p.side === "west").map((p) => p.y);
      expect(near(first(e.points).x, from.x + from.w)).toBe(true);
      expect(out.some((y) => near(y, first(e.points).y))).toBe(true);
      expect(near(last(e.points).x, to.x)).toBe(true);
      expect(into.some((y) => near(y, last(e.points).y))).toBe(true);
      expect(from.x + from.w).toBeLessThan(to.x);
    }
  });

  it("places ports on the right borders, inside the box and 22px apart", async () => {
    const s = await scene();
    const shop = s.nodes.find((n) => n.id === "shop")!;
    expect(shop.ports!.map((p) => [p.side, p.role])).toEqual([
      ["east", "required"],
      ["east", "required"],
    ]);
    for (const n of s.nodes) {
      for (const p of n.ports ?? []) {
        expect(near(p.x, p.side === "west" ? n.x : n.x + n.w)).toBe(true);
        expect(p.y).toBeGreaterThan(n.y);
        expect(p.y).toBeLessThan(n.y + n.h);
      }
      const ys = (n.ports ?? []).map((p) => p.y).sort((a, b) => a - b);
      ys.slice(1).forEach((y, i) => expect(y - ys[i]!).toBeGreaterThanOrEqual(22));
    }
    expect(s.nodes.find((n) => n.id === "ordersdb")!.ports).toBeUndefined();
  });

  it("describes the interfaces in the detail text", async () => {
    const s = await scene();
    expect(s.nodes.find((n) => n.id === "orders")!.detail).toBe(
      "Provides OrderAPI. Requires PaymentAPI, StockAPI.",
    );
  });

  it("is deterministic and geometry-clean", async () => {
    const a = await scene();
    expect(await scene()).toEqual(a);
    expect(checkGeometry(a)).toEqual([]);
  });
});
