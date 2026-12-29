// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkGeometry } from "../../src/check/geometry.js";
import { layoutDecisionTree } from "../../src/layout/decision-tree.js";
import { addLegend } from "../../src/layout/legend.js";
import { buildDecisionTree, decisionTreeSchema } from "../../src/model/decision-tree.js";
import type { Box, Scene, SceneNode, TextBlock } from "../../src/scene.js";
import { firstBaseline, lineHeight, textWidth } from "../../src/text/measure.js";

// Scene contract (proposed):
// - a node is a `SceneNode` with `kind` "decision" | "chance" | "outcome" and shape "box" |
//   "circle" (w === h) | "triangle-right" / "triangle-down" (new NodeShape, one per tree
//   direction; w === h, 20 to 40px; the triangle points along the direction, so its base is the
//   face the connector enters). A decision or chance holds its label inside the shape (wrap at
//   spaces only; the shape grows around a long word) and has no subtitle. An outcome's label is
//   OUTSIDE its (label-less) shape, after the tip: right: starts 4 to 16px past the triangle,
//   anchor "start", the block (label, then value as the subtitle, as written) centered on the
//   triangle's y; down: below the triangle, anchor "middle", centered on its x.
// - edges: one elbow edge per link in pre-order, style "sync", `noArrow`. The first point is the
//   middle of the parent shape's far face, the last the middle of the child shape's near face,
//   and the last segment runs along the tree's main axis.
// - an `edge` text is `SceneEdge.label` ({ box, text }) of the link into that node: the text is
//   one centered line (wrapped at spaces only if needed), the box is centered on the connector's
//   LAST segment, wholly between that segment's start (the bus) and the child's near face,
//   without touching a shape, an outcome text block, another label or another connector. Room
//   comes from the tree engine's box of each child, which is the edge-label band plus the shape
//   (plus the outcome text): no change to placeTree.
// - legend (addLegend), only for the kinds used: glyphs "decision-decision", "decision-chance",
//   "decision-outcome" ("Decision", "Chance", "Outcome"), in that order.
const example = JSON.parse(
  readFileSync(new URL("../../examples/decision-tree.json", import.meta.url), "utf8"),
);

async function sceneOf(raw: object): Promise<Scene> {
  const { diagram, issues } = buildDecisionTree(decisionTreeSchema.parse(raw));
  expect(issues.filter((i) => i.severity === "error")).toEqual([]);
  expect(diagram, "buildDecisionTree returned no diagram").toBeDefined();
  return layoutDecisionTree(diagram!);
}

const node = (s: Scene, id: string): SceneNode => {
  const n = s.nodes.find((x) => x.id === id);
  expect(n, `node ${id}`).toBeDefined();
  return n!;
};
const walk = (p: any, f: (p: any, parent?: any) => void, parent?: any) => {
  f(p, parent);
  (p.children ?? []).forEach((c: any) => walk(c, f, p));
};
const ids: string[] = [];
const kindOf = new Map<string, string>();
const links: [string, string][] = [];
walk(example.root, (p, parent) => {
  ids.push(p.id);
  kindOf.set(p.id, p.kind);
  if (parent) links.push([parent.id, p.id]);
});
const outcomes = ids.filter((id) => kindOf.get(id) === "outcome");

const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const textBox = (t: TextBlock): Box => {
  const w = Math.max(...t.lines.map((l) => textWidth(l, t.size, t.weight)));
  return {
    x: t.anchor === "middle" ? t.x - w / 2 : t.x,
    y: t.y - firstBaseline(t.size),
    w,
    h: t.lines.length * lineHeight(t.size),
  };
};
/** What an outcome writes outside its shape. */
const outside = (n: SceneNode): Box[] =>
  n.kind === "outcome" ? [textBox(n.label), ...(n.subtitle ? [textBox(n.subtitle)] : [])] : [];

for (const direction of ["right", "down"] as const) {
  describe(`decision-tree layout, direction ${direction}`, () => {
    const raw = { ...example, direction };
    const down = direction === "down";
    const main = down ? "y" : "x";
    const cross = down ? "x" : "y";
    const size = down ? "h" : "w";
    const crossSize = down ? "w" : "h";

    it("draws one node per node and one connector per link, in pre-order", async () => {
      const s = await sceneOf(raw);
      expect(s.type).toBe("decision-tree");
      expect(s.title).toBe("Launch the product now?");
      expect(s.nodes).toHaveLength(9);
      expect(s.nodes.map((n) => n.id).sort()).toEqual([...ids].sort());
      expect(links).toHaveLength(8);
      expect(s.edges.map((e) => [e.from, e.to])).toEqual(links);
      for (const e of s.edges) {
        expect(e.points.length).toBeGreaterThanOrEqual(2);
        expect(e.noArrow).toBe(true);
        expect(e.style).toBe("sync");
        e.points.slice(1).forEach((p, i) => {
          const q = e.points[i]!;
          expect(p.x === q.x || p.y === q.y, `${e.id} is axis-aligned`).toBe(true);
        });
      }
      expect(s.width).toBeGreaterThan(0);
      expect(s.height).toBeGreaterThan(0);
    });

    it("draws a decision as a card, a chance as a circle and an outcome as a triangle along the direction", async () => {
      const s = await sceneOf(raw);
      const shape = {
        decision: "box",
        chance: "circle",
        outcome: `triangle-${direction}`,
      } as const;
      expect(s.nodes.filter((n) => n.kind === "decision")).toHaveLength(2);
      expect(s.nodes.filter((n) => n.kind === "chance")).toHaveLength(1);
      expect(s.nodes.filter((n) => n.kind === "outcome")).toHaveLength(6);
      for (const id of ids) {
        const n = node(s, id);
        expect(n.kind, `${id} kind`).toBe(kindOf.get(id));
        expect(n.shape, `${id} shape`).toBe(shape[kindOf.get(id) as keyof typeof shape]);
        if (n.kind !== "decision") expect(n.w, `${id} is square`).toBe(n.h);
        if (n.kind === "outcome") {
          expect(n.w).toBeGreaterThanOrEqual(20);
          expect(n.w).toBeLessThanOrEqual(40);
        }
      }
    });

    it("starts each connector at the parent's far face and ends it on the child's near face", async () => {
      const s = await sceneOf(raw);
      expect(s.edges).toHaveLength(8);
      for (const e of s.edges) {
        const p = node(s, e.from);
        const c = node(s, e.to);
        const start = e.points[0]!;
        expect(start[main], `${e.id} start`).toBeCloseTo(p[main] + p[size], 1);
        expect(start[cross], `${e.id} start`).toBeCloseTo(p[cross] + p[crossSize] / 2, 1);
        const end = e.points.at(-1)!;
        expect(end[main], `${e.id} end`).toBeCloseTo(c[main], 1);
        expect(end[cross], `${e.id} end`).toBeCloseTo(c[cross] + c[crossSize] / 2, 1);
        expect(c[main] - (p[main] + p[size]), `${e.id} room`).toBeGreaterThanOrEqual(48);
      }
    });

    it("centers a parent over its children", async () => {
      const s = await sceneOf({
        type: "decision-tree",
        title: "T",
        direction,
        root: {
          id: "a",
          kind: "decision",
          label: "A",
          children: [
            { id: "b", kind: "outcome", label: "Yes", edge: "Go" },
            { id: "c", kind: "outcome", label: "Yes", edge: "Go" },
          ],
        },
      });
      const mid = (id: string) => node(s, id)[cross] + node(s, id)[crossSize] / 2;
      expect(s.nodes).toHaveLength(3);
      expect(mid("a")).toBeCloseTo((mid("b") + mid("c")) / 2, 1);
      expect(mid("b")).toBeLessThan(mid("c"));
    });

    it("puts each edge label on its connector's last segment, between the bus and the child", async () => {
      const s = await sceneOf(raw);
      expect(s.edges).toHaveLength(8);
      const edgeOf = new Map<string, string>();
      walk(example.root, (p) => p.edge && edgeOf.set(p.id, p.edge));
      expect(edgeOf.size).toBe(8);
      for (const e of s.edges) {
        const l = e.label;
        expect(l, `label of ${e.to}`).toBeDefined();
        expect(l!.text.lines.join(" ")).toBe(edgeOf.get(e.to));
        expect(l!.text.anchor).toBe("middle");
        const a = e.points.at(-2)!;
        const b = e.points.at(-1)!;
        expect(a[cross], `${e.id} last segment runs along the main axis`).toBeCloseTo(b[cross], 1);
        const box = l!.box;
        expect(box[cross] + box[crossSize] / 2, `${e.id} centered on the line`).toBeCloseTo(
          b[cross],
          1,
        );
        expect(box[main], `${e.id} after the bus`).toBeGreaterThanOrEqual(
          Math.min(a[main], b[main]),
        );
        expect(box[main] + box[size], `${e.id} before the child`).toBeLessThanOrEqual(
          Math.max(a[main], b[main]),
        );
        const t = textBox(l!.text);
        expect(t.w, `${e.id} text fits the box`).toBeLessThanOrEqual(box.w);
        expect(l!.text.x).toBeCloseTo(box.x + box.w / 2, 1);
        expect(t.y).toBeGreaterThanOrEqual(box.y - 0.5);
        expect(t.y + t.h).toBeLessThanOrEqual(box.y + box.h + 0.5);
      }
    });

    it("keeps every edge label clear of shapes, outcome text, other labels and other connectors", async () => {
      const s = await sceneOf(raw);
      const labels = s.edges.map((e) => ({ id: e.id, box: e.label!.box }));
      expect(labels).toHaveLength(8);
      for (const { id, box } of labels) {
        for (const n of s.nodes) {
          expect(overlap(box, n), `${id} on shape ${n.id}`).toBe(false);
          for (const t of outside(n))
            expect(overlap(box, t), `${id} on text of ${n.id}`).toBe(false);
        }
        for (const o of labels)
          if (o.id !== id) expect(overlap(box, o.box), `${id} on ${o.id}`).toBe(false);
        for (const e of s.edges) {
          if (e.id === id) continue;
          e.points.slice(1).forEach((p, i) => {
            const q = e.points[i]!;
            const seg = {
              x: Math.min(p.x, q.x),
              y: Math.min(p.y, q.y),
              w: Math.abs(p.x - q.x),
              h: Math.abs(p.y - q.y),
            };
            const hit =
              seg.x <= box.x + box.w &&
              box.x <= seg.x + seg.w &&
              seg.y <= box.y + box.h &&
              box.y <= seg.y + seg.h;
            expect(hit, `${id} crosses connector ${e.id}`).toBe(false);
          });
        }
      }
    });

    it("writes the outcome label after the shape and the value under it, as written", async () => {
      const s = await sceneOf(raw);
      const values = new Map<string, string>();
      const labels = new Map<string, string>();
      walk(example.root, (p) => {
        if (p.value) values.set(p.id, p.value);
        labels.set(p.id, p.label);
      });
      expect(outcomes).toHaveLength(6);
      expect(values.size).toBe(6);
      for (const id of outcomes) {
        const n = node(s, id);
        expect(n.label.lines.join(" "), `${id} label`).toBe(labels.get(id));
        expect(n.subtitle?.lines.join(" "), `${id} value`).toBe(values.get(id));
        expect(n.subtitle!.y).toBeGreaterThan(n.label.y);
        const [l, v] = outside(n) as [Box, Box];
        const block = { x: Math.min(l.x, v.x), y: l.y, w: Math.max(l.w, v.w), h: v.y + v.h - l.y };
        if (down) {
          expect(n.label.anchor).toBe("middle");
          expect(n.label.x).toBeCloseTo(n.x + n.w / 2, 1);
          expect(block.y - (n.y + n.h), `${id} below`).toBeGreaterThanOrEqual(2);
          expect(block.y - (n.y + n.h), `${id} below`).toBeLessThanOrEqual(16);
        } else {
          expect(n.label.anchor).toBe("start");
          expect(n.label.x - (n.x + n.w), `${id} after`).toBeGreaterThanOrEqual(4);
          expect(n.label.x - (n.x + n.w), `${id} after`).toBeLessThanOrEqual(16);
          expect(block.y + block.h / 2, `${id} centered on the shape`).toBeCloseTo(
            n.y + n.h / 2,
            0,
          );
        }
      }
    });

    it("gives a decision or a chance its label inside the shape and no value", async () => {
      const s = await sceneOf(raw);
      expect(s.nodes).toHaveLength(9);
      expect(ids.filter((i) => kindOf.get(i) !== "outcome")).toHaveLength(3);
      for (const id of ids.filter((i) => kindOf.get(i) !== "outcome")) {
        const n = node(s, id);
        expect(n.subtitle, `${id} subtitle`).toBeUndefined();
        const t = textBox(n.label);
        expect(t.x, id).toBeGreaterThanOrEqual(n.x);
        expect(t.x + t.w, id).toBeLessThanOrEqual(n.x + n.w);
        expect(t.y, id).toBeGreaterThanOrEqual(n.y);
        expect(t.y + t.h, id).toBeLessThanOrEqual(n.y + n.h);
        if (n.shape === ("circle" as never))
          expect(Math.hypot(t.w / 2, t.h / 2), `${id} inside the circle`).toBeLessThanOrEqual(
            n.w / 2,
          );
      }
    });

    it("keeps outcome text clear of every shape and of other text", async () => {
      const s = await sceneOf(raw);
      expect(outcomes).toHaveLength(6);
      expect(s.nodes).toHaveLength(9);
      for (const id of outcomes) {
        for (const t of outside(node(s, id))) {
          expect(t.x).toBeGreaterThanOrEqual(0);
          expect(t.y).toBeGreaterThanOrEqual(0);
          expect(t.x + t.w).toBeLessThanOrEqual(s.width);
          expect(t.y + t.h).toBeLessThanOrEqual(s.height);
          for (const n of s.nodes) {
            if (n.id !== id) expect(overlap(t, n), `${id} text on ${n.id}`).toBe(false);
            if (n.id !== id)
              for (const o of outside(n)) expect(overlap(t, o), `${id} on ${n.id}`).toBe(false);
          }
        }
      }
    });

    it("keeps the geometry clean", async () => {
      const s = await sceneOf(raw);
      expect(s.nodes).toHaveLength(9);
      expect(s.edges.filter((e) => e.label)).toHaveLength(8);
      expect(checkGeometry(s)).toEqual([]);
    });
  });
}

describe("decision-tree layout: legend", () => {
  const out = (id: string) => ({ id, kind: "outcome", label: id });
  const t = (root: object) => ({ type: "decision-tree", title: "T", root });
  const items = (s: Scene) => addLegend(s).legend?.map((i) => [i.glyph, i.label.lines[0]]);

  it("lists the three kinds the example uses, in order, below everything", async () => {
    const s = await sceneOf(example);
    const l = addLegend(s);
    expect(items(s)).toEqual([
      ["decision-decision", "Decision"],
      ["decision-chance", "Chance"],
      ["decision-outcome", "Outcome"],
    ]);
    const lowest = Math.max(
      ...s.nodes.flatMap((n) => [n.y + n.h, ...outside(n).map((b) => b.y + b.h)]),
    );
    for (const i of l.legend!) expect(i.swatch.y).toBeGreaterThan(lowest);
    expect(l.height).toBeGreaterThan(s.height);
  });

  it("lists only the kinds a small tree uses", async () => {
    const s = await sceneOf(
      t({ id: "a", kind: "decision", label: "A", children: [out("b"), out("c")] }),
    );
    expect(s.nodes).toHaveLength(3);
    expect(items(s)).toEqual([
      ["decision-decision", "Decision"],
      ["decision-outcome", "Outcome"],
    ]);
  });
});

describe("decision-tree layout: small trees", () => {
  const out = (id: string, rest: object = {}) => ({ id, kind: "outcome", label: id, ...rest });
  const t = (root: object, direction: string) => ({
    type: "decision-tree",
    title: "T",
    direction,
    root,
  });

  it("draws no edge label for a branch without an edge, and no value for an outcome without one", async () => {
    for (const direction of ["right", "down"]) {
      const s = await sceneOf(
        t(
          {
            id: "a",
            kind: "decision",
            label: "A",
            children: [out("b"), out("c", { edge: "Skip" })],
          },
          direction,
        ),
      );
      expect(s.edges).toHaveLength(2);
      expect(s.edges.map((e) => e.label?.text.lines.join(" "))).toEqual([undefined, "Skip"]);
      expect(node(s, "b").subtitle).toBeUndefined();
      expect(checkGeometry(s)).toEqual([]);
    }
  });

  it("wraps long labels at spaces and grows the shapes and bands around long words", async () => {
    const long = "Misconfigurationally";
    const huge = "Antidisestablishmentarianism";
    expect(textWidth(huge, 14, 600)).toBeGreaterThan(150);
    expect(textWidth(long, 14, 600)).toBeGreaterThan(90);
    for (const direction of ["right", "down"]) {
      const s = await sceneOf(
        t(
          {
            id: "a",
            kind: "decision",
            label: `Top ${huge} choice that wraps onto several lines`,
            children: [
              {
                id: "b",
                kind: "chance",
                label: `Market ${long}`,
                edge: `A very long branch label with ${huge} in it`,
                children: [
                  out("x", {
                    edge: "p = 0.5",
                    label: `Result ${huge}`,
                    value: "+$1,000,000 over three years",
                  }),
                  out("y", { edge: "p = 0.5" }),
                ],
              },
              out("z", { edge: "Skip" }),
            ],
          },
          direction,
        ),
      );
      expect(s.nodes).toHaveLength(5);
      for (const [id, label] of [
        ["a", `Top ${huge} choice that wraps onto several lines`],
        ["b", `Market ${long}`],
        ["x", `Result ${huge}`],
      ] as const)
        expect(node(s, id).label.lines.join(" "), `${id} rejoins`).toBe(label);
      expect(node(s, "a").label.lines.length).toBeGreaterThan(1);
      for (const id of ["a", "b"]) {
        const n = node(s, id);
        for (const l of n.label.lines)
          expect(textWidth(l, n.label.size, n.label.weight)).toBeLessThanOrEqual(n.w - 8);
      }
      const e = s.edges.find((x) => x.to === "b")!;
      expect(e.label!.text.lines.join(" ")).toBe(`A very long branch label with ${huge} in it`);
      expect(checkGeometry(s)).toEqual([]);
    }
  });

  it("is deterministic", async () => {
    const s = await sceneOf(example);
    expect(s.nodes).toHaveLength(9);
    expect(s).toEqual(await sceneOf(example));
  });
});
