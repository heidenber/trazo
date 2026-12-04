// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { describe, expect, it } from "vitest";
import { checkGeometry } from "../../src/check/geometry.js";
import { layoutDeployment } from "../../src/layout/deployment.js";
import { buildDeployment, deploymentSchema } from "../../src/model/deployment.js";
import type { Box, Scene } from "../../src/scene.js";

const input = {
  type: "deployment",
  title: "Order platform",
  nodes: [
    { id: "phone", label: "Customer phone", kind: "device", note: "iOS 18" },
    { id: "app", label: "App server", kind: "device", children: ["tomcat"] },
    {
      id: "tomcat",
      label: "Tomcat 10",
      kind: "executionEnvironment",
      artifacts: ["shop.war", "orders.jar"],
    },
    { id: "db", label: "DB server", kind: "device", children: ["pg"] },
    { id: "pg", label: "PostgreSQL 16", kind: "executionEnvironment", artifacts: ["orders.sql"] },
  ],
  links: ["phone -> app: HTTPS/443", "app -> db: TCP/5432", "tomcat -> pg: JDBC"],
};

async function scene(extra: object = {}): Promise<Scene> {
  const { diagram, issues } = buildDeployment(deploymentSchema.parse({ ...input, ...extra }));
  expect(issues.filter((i) => i.severity === "error")).toEqual([]);
  return layoutDeployment(diagram!);
}

const inside = (a: Box, b: Box) =>
  a.x >= b.x - 0.5 &&
  a.y >= b.y - 0.5 &&
  a.x + a.w <= b.x + b.w + 0.5 &&
  a.y + a.h <= b.y + b.h + 0.5;
const first = <T>(a: T[]) => a[0]!;
const last = <T>(a: T[]) => a[a.length - 1]!;

describe("deployment layout", () => {
  it("passes the geometry checks, down and right", async () => {
    expect(checkGeometry(await scene())).toEqual([]);
    expect(checkGeometry(await scene({ direction: "right" }))).toEqual([]);
  });

  it("draws containers as node groups, outer first, and keeps leaves below the header", async () => {
    const s = await scene();
    expect(s.groups.map((g) => [g.id, g.variant, g.kind, g.depth, g.icon])).toEqual(
      expect.arrayContaining([
        ["app", "node", "device", 0, "cpu"],
        ["db", "node", "device", 0, "cpu"],
      ]),
    );
    expect(s.groups.map((g) => g.id).sort()).toEqual(["app", "db"]);
    for (const n of s.nodes.filter((n) => n.parent)) {
      const g = s.groups.find((x) => x.id === n.parent)!;
      expect(g.header).toBeGreaterThan(0);
      expect(inside(n, g)).toBe(true);
      expect(n.y).toBeGreaterThanOrEqual(g.y + g.header!);
    }
    expect(s.nodes.find((n) => n.id === "phone")).toMatchObject({ icon: "cpu", kind: "device" });
    expect(s.nodes.find((n) => n.id === "tomcat")).toMatchObject({
      icon: "box",
      kind: "executionEnvironment",
      parent: "app",
    });
  });

  it("puts artifact rows inside their card, below the header, without overlap", async () => {
    const s = await scene();
    const tomcat = s.nodes.find((n) => n.id === "tomcat")!;
    expect(tomcat.artifacts!.map((a) => a.lines[0])).toEqual(["shop.war", "orders.jar"]);
    const [a, b] = tomcat.artifacts!;
    for (const t of [a!, b!]) {
      const ink = { x: t.x, y: t.y - t.size, w: 40, h: t.size * 1.25 };
      expect(inside(ink, tomcat)).toBe(true);
      expect(ink.y).toBeGreaterThanOrEqual(tomcat.y + tomcat.header!);
    }
    expect(b!.y - a!.y).toBeGreaterThanOrEqual(a!.size * 1.25);
    expect(s.nodes.find((n) => n.id === "phone")!.artifacts).toBeUndefined();
  });

  it("ends leaf links at the center of a side, never near a corner", async () => {
    for (const direction of ["down", "right"]) {
      const s = await scene({ direction });
      const e = s.edges.find((x) => x.from === "tomcat" && x.to === "pg")!;
      for (const [id, p] of [
        ["tomcat", first(e.points)],
        ["pg", last(e.points)],
      ] as const) {
        const n = s.nodes.find((x) => x.id === id)!;
        const onX = Math.abs(p.x - n.x) < 1 || Math.abs(p.x - (n.x + n.w)) < 1;
        const onY = Math.abs(p.y - n.y) < 1 || Math.abs(p.y - (n.y + n.h)) < 1;
        expect(onX || onY).toBe(true);
        const cornerX = Math.min(Math.abs(p.x - n.x), Math.abs(p.x - n.x - n.w));
        const cornerY = Math.min(Math.abs(p.y - n.y), Math.abs(p.y - n.y - n.h));
        if (onY && !onX) expect(cornerX).toBeGreaterThan(12);
        if (onX && !onY) expect(cornerY).toBeGreaterThan(12);
      }
    }
  });

  it("ends links to containers on the container border", async () => {
    const s = await scene();
    const phoneApp = s.edges.find((e) => e.from === "phone" && e.to === "app")!;
    const app = s.groups.find((g) => g.id === "app")!;
    const p = last(phoneApp.points);
    const onBorder =
      (Math.abs(p.x - app.x) < 1 ||
        Math.abs(p.x - app.x - app.w) < 1 ||
        Math.abs(p.y - app.y) < 1 ||
        Math.abs(p.y - app.y - app.h) < 1) &&
      inside({ x: p.x, y: p.y, w: 0, h: 0 }, app);
    expect(onBorder).toBe(true);
    expect(phoneApp.label?.text.lines).toEqual(["HTTPS/443"]);
  });

  it("is deterministic and flows along the chosen axis", async () => {
    expect(await scene()).toEqual(await scene());
    const down = await scene();
    const right = await scene({ direction: "right" });
    const pos = (s: Scene, id: string) => s.nodes.find((n) => n.id === id)!;
    expect(pos(down, "pg").y).toBeGreaterThan(pos(down, "phone").y);
    expect(pos(right, "pg").x).toBeGreaterThan(pos(right, "phone").x);
  });
});
