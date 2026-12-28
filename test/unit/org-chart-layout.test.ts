// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkGeometry } from "../../src/check/geometry.js";
import { layoutOrgChart } from "../../src/layout/org-chart.js";
import { placeTree, type TreeItem } from "../../src/layout/tree.js";
import { buildOrgChart, orgChartSchema, type OrgPerson } from "../../src/model/org-chart.js";
import type { Scene, SceneEdge, SceneNode } from "../../src/scene.js";

const example = JSON.parse(
  readFileSync(new URL("../../examples/org-chart.json", import.meta.url), "utf8"),
);

async function sceneOf(raw: object): Promise<Scene> {
  const { diagram, issues } = buildOrgChart(orgChartSchema.parse(raw));
  expect(issues.filter((i) => i.severity === "error")).toEqual([]);
  expect(diagram, "buildOrgChart returned no diagram").toBeDefined();
  return layoutOrgChart(diagram!);
}

const node = (s: Scene, id: string): SceneNode => {
  const n = s.nodes.find((x) => x.id === id);
  expect(n, `node ${id}`).toBeDefined();
  return n!;
};
const isDotted = (e: SceneEdge) => (e as SceneEdge & { dotted?: boolean }).dotted === true;
const treeEdges = (s: Scene) => s.edges.filter((e) => !isDotted(e));
const dottedEdges = (s: Scene) => s.edges.filter(isDotted);

// Child ids of the example, to compare the scene with the engine.
const childrenOf = (p: OrgPerson | any): any[] => p.children ?? [];
const walk = (p: any, f: (p: any) => void) => {
  f(p);
  childrenOf(p).forEach((c) => walk(c, f));
};

const ids: string[] = [];
walk(example.root, (p) => ids.push(p.id));

for (const direction of ["down", "right"] as const) {
  describe(`org-chart layout, direction ${direction}`, () => {
    const raw = { ...example, direction };

    it("draws one card per person, in a scene of the org-chart type", async () => {
      const s = await sceneOf(raw);
      expect(s.type).toBe("org-chart");
      expect(s.title).toBe("Acme leadership");
      expect(s.nodes.map((n) => n.id).sort()).toEqual([...ids].sort());
      expect(s.width).toBeGreaterThan(0);
      expect(s.height).toBeGreaterThan(0);
    });

    it("puts the cards where placeTree puts them (same offsets from the root)", async () => {
      const s = await sceneOf(raw);
      const item = (p: any): TreeItem => ({
        id: p.id,
        w: node(s, p.id).w,
        h: node(s, p.id).h,
        children: childrenOf(p).map(item),
      });
      const placed = placeTree(item(example.root), direction);
      const root = node(s, "ceo");
      for (const id of ids) {
        const want = placed.boxes.get(id)!;
        expect(node(s, id).x - root.x, `${id} x`).toBeCloseTo(
          want.x - placed.boxes.get("ceo")!.x,
          1,
        );
        expect(node(s, id).y - root.y, `${id} y`).toBeCloseTo(
          want.y - placed.boxes.get("ceo")!.y,
          1,
        );
      }
    });

    it("draws one tree connector per reporting line, using the engine's route", async () => {
      const s = await sceneOf(raw);
      const links: [string, string][] = [];
      walk(example.root, (p) => childrenOf(p).forEach((c) => links.push([p.id, c.id])));
      expect(treeEdges(s).map((e) => [e.from, e.to])).toEqual(links);
      for (const e of treeEdges(s)) expect(e.points.length).toBeGreaterThanOrEqual(2);
    });

    it("goes down (or right) one level per generation", async () => {
      const s = await sceneOf(raw);
      const main = direction === "down" ? "y" : "x";
      expect(node(s, "ceo")[main]).toBeLessThan(node(s, "cto")[main]);
      expect(node(s, "cto")[main]).toBeLessThan(node(s, "eng")[main]);
      expect(node(s, "eng")[main]).toBeLessThan(node(s, "dev1")[main]);
    });

    it("draws the dotted line from its first to its second person, flagged dotted, with its label", async () => {
      const s = await sceneOf(raw);
      const dotted = dottedEdges(s);
      expect(dotted.map((e) => [e.from, e.to])).toEqual([["data", "cfo"]]);
      expect(dotted[0]!.label?.text.lines).toEqual(["budget"]);
      expect(dotted[0]!.points.length).toBeGreaterThanOrEqual(2);
      for (const e of treeEdges(s)) expect(isDotted(e)).toBe(false);
    });

    it("never moves the tree for a dotted line", async () => {
      const withLine = await sceneOf(raw);
      const without = await sceneOf({ ...raw, dotted: [] });
      expect(without.nodes.map((n) => [n.id, n.x, n.y, n.w, n.h])).toEqual(
        withLine.nodes.map((n) => [n.id, n.x, n.y, n.w, n.h]),
      );
    });

    it("keeps the geometry clean", async () => {
      const s = await sceneOf(raw);
      expect(s.nodes.length).toBeGreaterThan(0);
      expect(checkGeometry(s)).toEqual([]);
    });
  });
}

describe("org-chart layout: cards", () => {
  it("holds the name (label) and the title (muted subtitle) in the card", async () => {
    const s = await sceneOf(example);
    const n = node(s, "cto");
    expect(n.shape).toBe("box");
    expect(n.label.lines).toEqual(["Luis Gómez"]);
    expect(n.subtitle?.lines.join(" ")).toBe("Chief Technology Officer");
    for (const t of [n.label, n.subtitle!]) {
      expect(t.y).toBeGreaterThan(n.y);
      expect(t.y).toBeLessThan(n.y + n.h);
    }
    expect(n.subtitle!.y).toBeGreaterThan(n.label.y);
  });

  it("has no subtitle without a title and keeps the note for the viewer", async () => {
    const s = await sceneOf({
      type: "org-chart",
      title: "T",
      root: { id: "a", name: "Ann", note: "Founder", children: [{ id: "b", name: "Bo" }] },
    });
    expect(node(s, "b").subtitle).toBeUndefined();
    expect(node(s, "a").note).toBe("Founder");
  });

  it("makes a card as wide as the longest of name and title needs", async () => {
    const long = "Vice President of Customer Success and Partnerships";
    const s = await sceneOf({
      type: "org-chart",
      title: "T",
      root: { id: "a", name: "Ann", children: [{ id: "b", name: "Bo", title: long }] },
    });
    expect(geometryOf(s)).toEqual([]);
  });
});

const geometryOf = (s: Scene) => {
  expect(s.nodes.length).toBeGreaterThan(0);
  return checkGeometry(s);
};

describe("org-chart layout: a lone root", () => {
  it("draws one card and no edge", async () => {
    const s = await sceneOf({ type: "org-chart", title: "T", root: { id: "a", name: "Ann" } });
    expect(s.nodes).toHaveLength(1);
    expect(s.edges).toEqual([]);
  });
});

// Dotted lines must not read as reporting lines: no parallel run close to a tree link, no attachment on
// the card's own tree stems, and a clear gap from the bus of the card's own reports.
describe("org-chart layout: dotted lines stay apart from the tree links", () => {
  const CLEAR = 12;
  type Seg = { a: { x: number; y: number }; b: { x: number; y: number } };
  const segs = (points: { x: number; y: number }[]): Seg[] =>
    points.slice(1).map((b, i) => ({ a: points[i]!, b }));
  const lo = (s: Seg, k: "x" | "y") => Math.min(s.a[k], s.b[k]);
  const hi = (s: Seg, k: "x" | "y") => Math.max(s.a[k], s.b[k]);
  /** Axis-aligned segments only: the distance between their bounding boxes (0 when they touch or cross). */
  const gap = (s: Seg, t: Seg) =>
    Math.hypot(
      Math.max(lo(s, "x") - hi(t, "x"), lo(t, "x") - hi(s, "x"), 0),
      Math.max(lo(s, "y") - hi(t, "y"), lo(t, "y") - hi(s, "y"), 0),
    );
  const orientation = (s: Seg) => (s.a.x === s.b.x ? "v" : "h");
  /** Perpendicular distance when parallel and their spans overlap along the line; otherwise undefined. */
  const parallelGap = (s: Seg, t: Seg): number | undefined => {
    if (orientation(s) !== orientation(t)) return undefined;
    const v = orientation(s) === "v";
    const [across, along] = v ? (["x", "y"] as const) : (["y", "x"] as const);
    const overlap = Math.min(hi(s, along), hi(t, along)) - Math.max(lo(s, along), lo(t, along));
    return overlap > 0.5 ? Math.abs(s.a[across] - t.a[across]) : undefined;
  };

  const cases: [string, object[]][] = [
    ["the example (end has children)", example.dotted],
    ["reversed: the start has children", [{ from: "cfo", to: "data", label: "budget" }]],
    ["both ends have children", [{ from: "cto", to: "cfo" }]],
    ["into the root", [{ from: "dev1", to: "ceo" }]],
    ["from a leaf of the last level to a manager", [{ from: "dev2", to: "cfo" }]],
  ];

  for (const direction of ["down", "right"] as const) {
    for (const [name, dotted] of cases) {
      describe(`direction ${direction}, ${name}`, () => {
        const build = () => sceneOf({ ...example, direction, dotted });

        it("has no dotted segment parallel to, overlapping and within 12px of a tree link segment", async () => {
          const s = await build();
          expect(dottedEdges(s).length).toBeGreaterThan(0);
          const close: string[] = [];
          for (const d of dottedEdges(s))
            for (const t of treeEdges(s))
              for (const ds of segs(d.points))
                for (const ts of segs(t.points)) {
                  const g = parallelGap(ds, ts);
                  if (g !== undefined && g <= CLEAR)
                    close.push(`${d.from}->${d.to} ${g}px from ${t.from}->${t.to}`);
                }
          expect(close).toEqual([]);
        });

        it("ends on the card border away from the centre stems the tree links use", async () => {
          const s = await build();
          for (const d of dottedEdges(s))
            for (const [id, p] of [
              [d.from, d.points[0]!],
              [d.to, d.points.at(-1)!],
            ] as const) {
              const n = node(s, id);
              const onBorder =
                Math.min(
                  Math.abs(p.x - n.x),
                  Math.abs(p.x - n.x - n.w),
                  Math.abs(p.y - n.y),
                  Math.abs(p.y - n.y - n.h),
                ) <= 0.5;
              expect(onBorder, `${id} end is on the border`).toBe(true);
              for (const t of treeEdges(s)) {
                const stems =
                  t.from === id ? [t.points[0]!] : t.to === id ? [t.points.at(-1)!] : [];
                for (const stem of stems)
                  expect(
                    Math.hypot(p.x - stem.x, p.y - stem.y),
                    `${id} end vs tree stem`,
                  ).toBeGreaterThan(CLEAR);
              }
            }
        });

        it("keeps a clear gap from the links to the reports of its own end cards, and never crosses them", async () => {
          const s = await build();
          for (const d of dottedEdges(s))
            for (const id of [d.from, d.to])
              for (const t of treeEdges(s).filter((e) => e.from === id))
                for (const ds of segs(d.points))
                  for (const ts of segs(t.points))
                    expect(
                      gap(ds, ts),
                      `${d.from}->${d.to} near ${t.from}->${t.to}`,
                    ).toBeGreaterThan(CLEAR);
        });
      });
    }
  }
});
