// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkGeometry } from "../../src/check/geometry.js";
import { layoutFaultTree } from "../../src/layout/fault-tree.js";
import { addLegend } from "../../src/layout/legend.js";
import { placeTree, type TreeItem } from "../../src/layout/tree.js";
import { buildFaultTree, faultTreeSchema } from "../../src/model/fault-tree.js";
import type { Box, Scene, SceneNode } from "../../src/scene.js";
import { lineHeight, textWidth } from "../../src/text/measure.js";

// Scene contract (proposed):
// - an event is a `SceneNode` with `kind` "event" | "basic" | "undeveloped" and shape "box" |
//   "circle" (new NodeShape, w === h) | "diamond"; the label is inside the shape. A probability
//   is the subtitle "p = 1e-3" (as written); events without one have no subtitle. `note` stays
//   the tooltip.
// - the SceneNode box is the card only. Each gated event has one entry in the new `Scene.gates`
//   (pre-order): `{ parent, gate: "and" | "or" | "xor", box }`. The gate box sits right after the
//   card's face toward the children (down: below, centered on the card's x; right: to the right,
//   centered on the card's y), 0 to 8px from the face, between 16 and 60px each way.
// - the tree engine's box for a gated event is the card plus the gate area (card face to the
//   gate's far side along the tree's main axis), so spacing stays correct and the gate is never
//   crowded by a sibling or a child.
// - connectors are elbow edges, one per link in pre-order, style "sync", `noArrow`; the first
//   point of a gated parent's connectors is the middle of the gate's far side (down: bottom,
//   right: right side) and the last point lies on the child's near face.
// - legend (addLegend), in this order and only for what the diagram uses: glyphs "fault-and",
//   "fault-or", "fault-xor" ("AND gate: all inputs", "OR gate: any input", "XOR gate: exactly
//   one input"), then "fault-event", "fault-basic", "fault-undeveloped" ("Event", "Basic event",
//   "Undeveloped event"). No legend when the diagram draws no gate and only plain events (a lone root).
const example = JSON.parse(
  readFileSync(new URL("../../examples/fault-tree.json", import.meta.url), "utf8"),
);

type Gate = { parent: string; gate: "and" | "or" | "xor"; box: Box };
const gatesOf = (s: Scene): Gate[] => (s as Scene & { gates?: Gate[] }).gates ?? [];

async function sceneOf(raw: object): Promise<Scene> {
  const { diagram, issues } = buildFaultTree(faultTreeSchema.parse(raw));
  expect(issues.filter((i) => i.severity === "error")).toEqual([]);
  expect(diagram, "buildFaultTree returned no diagram").toBeDefined();
  return layoutFaultTree(diagram!);
}

const node = (s: Scene, id: string): SceneNode => {
  const n = s.nodes.find((x) => x.id === id);
  expect(n, `node ${id}`).toBeDefined();
  return n!;
};
const walk = (p: any, f: (p: any) => void) => {
  f(p);
  (p.children ?? []).forEach((c: any) => walk(c, f));
};
const ids: string[] = [];
const gated: string[] = [];
const kindOf = new Map<string, string>();
walk(example.root, (p) => {
  ids.push(p.id);
  kindOf.set(p.id, p.kind ?? "event");
  if ((p.children ?? []).length > 0) gated.push(p.id);
});

const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

for (const direction of ["down", "right"] as const) {
  describe(`fault-tree layout, direction ${direction}`, () => {
    const raw = { ...example, direction };
    const down = direction === "down";
    const main = down ? "y" : "x";
    const cross = down ? "x" : "y";
    const size = down ? "h" : "w";
    const crossSize = down ? "w" : "h";

    it("draws one node per event in a scene of the fault-tree type", async () => {
      const s = await sceneOf(raw);
      expect(s.type).toBe("fault-tree");
      expect(s.title).toBe("Checkout unavailable");
      expect(s.nodes.map((n) => n.id).sort()).toEqual([...ids].sort());
      expect(s.nodes).toHaveLength(11);
      expect(s.width).toBeGreaterThan(0);
      expect(s.height).toBeGreaterThan(0);
    });

    it("puts the cards where placeTree puts them, each box including its gate area", async () => {
      const s = await sceneOf(raw);
      expect(gatesOf(s)).toHaveLength(4);
      const item = (p: any): TreeItem => {
        const n = node(s, p.id);
        const g = gatesOf(s).find((x) => x.parent === p.id);
        const extent = g ? g.box[main] + g.box[size] - n[main] : n[size];
        return {
          id: p.id,
          w: down ? n.w : extent,
          h: down ? extent : n.h,
          children: (p.children ?? []).map(item),
        };
      };
      const placed = placeTree(item(example.root), direction);
      const root = node(s, "checkout");
      const rootBox = placed.boxes.get("checkout")!;
      for (const id of ids) {
        const want = placed.boxes.get(id)!;
        expect(node(s, id).x - root.x, `${id} x`).toBeCloseTo(want.x - rootBox.x, 1);
        expect(node(s, id).y - root.y, `${id} y`).toBeCloseTo(want.y - rootBox.y, 1);
      }
    });

    it("draws one gate per event with children, in pre-order, with its kind", async () => {
      const s = await sceneOf(raw);
      expect(gated).toEqual(["checkout", "payment", "cart", "site"]);
      expect(gatesOf(s).map((g) => [g.parent, g.gate])).toEqual([
        ["checkout", "or"],
        ["payment", "and"],
        ["cart", "xor"],
        ["site", "or"],
      ]);
    });

    it("places each gate just past its card's face toward the children, centered", async () => {
      const s = await sceneOf(raw);
      expect(gatesOf(s)).toHaveLength(4);
      for (const g of gatesOf(s)) {
        const n = node(s, g.parent);
        const gap = g.box[main] - (n[main] + n[size]);
        expect(gap, `${g.parent} gap`).toBeGreaterThanOrEqual(0);
        expect(gap, `${g.parent} gap`).toBeLessThanOrEqual(8);
        expect(g.box[cross] + g.box[crossSize] / 2, `${g.parent} centered`).toBeCloseTo(
          n[cross] + n[crossSize] / 2,
          1,
        );
        for (const d of [g.box.w, g.box.h]) {
          expect(d).toBeGreaterThanOrEqual(16);
          expect(d).toBeLessThanOrEqual(60);
        }
        for (const other of s.nodes)
          expect(overlap(g.box, other), `${g.parent} on ${other.id}`).toBe(false);
        const faceKids = Math.min(
          ...(findEvent(g.parent).children as any[]).map((k) => node(s, k.id)[main]),
        );
        expect(g.box[main] + g.box[size], `${g.parent} before the children`).toBeLessThan(faceKids);
        expect(g.box.x).toBeGreaterThanOrEqual(0);
        expect(g.box.y).toBeGreaterThanOrEqual(0);
        expect(g.box.x + g.box.w).toBeLessThanOrEqual(s.width);
        expect(g.box.y + g.box.h).toBeLessThanOrEqual(s.height);
      }
    });

    it("draws one elbow connector per link, in pre-order, without arrowheads", async () => {
      const s = await sceneOf(raw);
      const links: [string, string][] = [];
      walk(example.root, (p) => (p.children ?? []).forEach((c: any) => links.push([p.id, c.id])));
      expect(links).toHaveLength(10);
      expect(s.edges.map((e) => [e.from, e.to])).toEqual(links);
      for (const e of s.edges) {
        expect(e.points.length).toBeGreaterThanOrEqual(2);
        expect(e.noArrow).toBe(true);
        expect(e.style).toBe("sync");
      }
    });

    it("starts every connector at the far side of its parent's gate and ends on the child's face", async () => {
      const s = await sceneOf(raw);
      expect(s.edges).toHaveLength(10);
      for (const e of s.edges) {
        const g = gatesOf(s).find((x) => x.parent === e.from)!;
        expect(g, `gate of ${e.from}`).toBeDefined();
        const start = e.points[0]!;
        expect(start[main], `${e.from}->${e.to} start`).toBeCloseTo(g.box[main] + g.box[size], 1);
        expect(start[cross], `${e.from}->${e.to} start`).toBeCloseTo(
          g.box[cross] + g.box[crossSize] / 2,
          1,
        );
        const end = e.points.at(-1)!;
        const c = node(s, e.to);
        expect(end[main], `${e.to} face`).toBeCloseTo(c[main], 1);
        expect(end[cross]).toBeGreaterThanOrEqual(c[cross] - 0.6);
        expect(end[cross]).toBeLessThanOrEqual(c[cross] + c[crossSize] + 0.6);
      }
    });

    it("draws events as cards, basic events as circles, undeveloped events as diamonds", async () => {
      const s = await sceneOf(raw);
      const shape = { event: "box", basic: "circle", undeveloped: "diamond" } as const;
      expect([...kindOf.values()].filter((k) => k === "basic")).toHaveLength(5);
      expect([...kindOf.values()].filter((k) => k === "undeveloped")).toHaveLength(2);
      for (const id of ids) {
        const n = node(s, id);
        expect(n.kind, `${id} kind`).toBe(kindOf.get(id));
        expect(n.shape, `${id} shape`).toBe(shape[kindOf.get(id) as keyof typeof shape]);
        if (n.shape === ("circle" as never)) expect(n.w, `${id} is round`).toBe(n.h);
      }
    });

    it("writes each probability as a subtitle, as written, only on the events that carry it", async () => {
      const s = await sceneOf(raw);
      const sub = (id: string) => node(s, id).subtitle?.lines.join(" ");
      expect(sub("gateway")).toBe("p = 1e-3");
      expect(sub("cache")).toBe("p = 2e-2");
      expect(sub("cartdb")).toBe("p = 1e-5");
      expect(sub("dns")).toBe("p = 5e-4");
      for (const id of ["checkout", "payment", "cart", "site", "fallback", "cert", "cdn"])
        expect(node(s, id).subtitle, id).toBeUndefined();
      const n = node(s, "gateway");
      expect(n.subtitle!.y).toBeGreaterThan(n.label.y);
      expect(n.subtitle!.y).toBeLessThan(n.y + n.h);
    });

    it("keeps the geometry clean", async () => {
      const s = await sceneOf(raw);
      expect(s.nodes).toHaveLength(11);
      expect(gatesOf(s)).toHaveLength(4);
      expect(checkGeometry(s)).toEqual([]);
    });
  });
}

function findEvent(id: string): any {
  let out: any;
  walk(example.root, (p) => {
    if (p.id === id) out = p;
  });
  return out;
}

describe("fault-tree layout: legend", () => {
  const leaf = (id: string, kind?: string) => ({ id, label: id, ...(kind ? { kind } : {}) });
  const t = (root: object) => ({ type: "fault-tree", title: "T", root });
  const items = (s: Scene) => addLegend(s).legend?.map((i) => [i.glyph, i.label.lines[0]]);

  it("lists every gate and event kind the example uses, gates first", async () => {
    const s = await sceneOf(example);
    const l = addLegend(s);
    expect(items(s)).toEqual([
      ["fault-and", "AND gate: all inputs"],
      ["fault-or", "OR gate: any input"],
      ["fault-xor", "XOR gate: exactly one input"],
      ["fault-event", "Event"],
      ["fault-basic", "Basic event"],
      ["fault-undeveloped", "Undeveloped event"],
    ]);
    const lowest = Math.max(
      ...s.nodes.map((n) => n.y + n.h),
      ...gatesOf(s).map((g) => g.box.y + g.box.h),
    );
    for (const i of l.legend!) expect(i.swatch.y).toBeGreaterThan(lowest);
    expect(l.height).toBeGreaterThan(s.height);
  });

  it("lists only what a small tree uses", async () => {
    const or = await sceneOf(
      t({ id: "a", label: "A", gate: "or", children: [leaf("b", "basic"), leaf("c", "basic")] }),
    );
    expect(or.nodes).toHaveLength(3);
    expect(items(or)).toEqual([
      ["fault-or", "OR gate: any input"],
      ["fault-event", "Event"],
      ["fault-basic", "Basic event"],
    ]);
    const xor = await sceneOf(
      t({
        id: "a",
        label: "A",
        gate: "xor",
        children: [leaf("b", "undeveloped"), leaf("c", "undeveloped")],
      }),
    );
    expect(xor.nodes).toHaveLength(3);
    expect(items(xor)).toEqual([
      ["fault-xor", "XOR gate: exactly one input"],
      ["fault-event", "Event"],
      ["fault-undeveloped", "Undeveloped event"],
    ]);
  });

  it("adds no legend for a lone root", async () => {
    const s = await sceneOf(t({ id: "a", label: "Solo" }));
    expect(s.nodes).toHaveLength(1);
    expect(addLegend(s).legend).toBeUndefined();
    expect(addLegend(s).height).toBe(s.height);
  });
});

describe("fault-tree layout: small trees", () => {
  const leaf = (id: string, kind?: string) => ({ id, label: id, ...(kind ? { kind } : {}) });
  const t = (root: object) => ({ type: "fault-tree", title: "T", root });

  it("makes a lone root one card with no gate, subtitle or connector", async () => {
    const s = await sceneOf(t({ id: "a", label: "Solo" }));
    expect(s.nodes).toHaveLength(1);
    expect(s.nodes[0]!.shape).toBe("box");
    expect(s.edges).toEqual([]);
    expect((s as any).gates).toBeUndefined();
    expect(s.nodes[0]!.subtitle).toBeUndefined();
  });

  it("draws a gate for a single child too", async () => {
    const s = await sceneOf(t({ id: "a", label: "A", gate: "and", children: [leaf("b")] }));
    expect(s.nodes).toHaveLength(2);
    expect(gatesOf(s).map((g) => [g.parent, g.gate])).toEqual([["a", "and"]]);
    expect(checkGeometry(s)).toEqual([]);
  });

  it("draws gates on inner events at any depth", async () => {
    const s = await sceneOf(
      t({
        id: "a",
        label: "A",
        gate: "or",
        children: [
          { id: "b", label: "B", gate: "and", children: [leaf("c", "basic"), leaf("d", "basic")] },
          leaf("e", "basic"),
        ],
      }),
    );
    expect(s.nodes).toHaveLength(5);
    expect(gatesOf(s).map((g) => g.parent)).toEqual(["a", "b"]);
    expect(checkGeometry(s)).toEqual([]);
  });

  it("wraps a long label, with a probability, and stays clean in both directions", async () => {
    for (const direction of ["down", "right"]) {
      const s = await sceneOf({
        ...t({
          id: "a",
          label: "A very long top event name that has to wrap onto several lines",
          gate: "or",
          children: [
            {
              id: "b",
              label: "A long basic event that wraps as well, inside its circle",
              kind: "basic",
              probability: "1e-3",
            },
            leaf("c", "undeveloped"),
          ],
        }),
        direction,
      });
      expect(s.nodes).toHaveLength(3);
      expect(node(s, "a").label.lines.length).toBeGreaterThan(1);
      expect(checkGeometry(s)).toEqual([]);
    }
  });

  it("is deterministic", async () => {
    const s = await sceneOf(example);
    expect(s.nodes).toHaveLength(11);
    expect(s).toEqual(await sceneOf(example));
  });
});

// Labels wrap at spaces only: a word wider than the shape makes the shape bigger, never splits.
describe("fault-tree layout: label wrapping", () => {
  const labelOf = new Map<string, string>();
  walk(example.root, (p) => labelOf.set(p.id, p.label));

  /** Fails when a line is cut mid-word, or sticks out of the text area of the node's shape. */
  function expectWhole(s: Scene, id: string, label: string) {
    const n = node(s, id);
    expect(n.label.lines.join(" "), `${id}: the lines rejoin to the label`).toBe(label);
    const sub = n.subtitle?.lines ?? [];
    const widest = Math.max(
      ...[...n.label.lines.map((l) => textWidth(l, n.label.size, n.label.weight))],
      ...sub.map((l) => textWidth(l, n.subtitle!.size, n.subtitle!.weight)),
    );
    const block =
      n.label.lines.length * lineHeight(n.label.size) +
      (n.subtitle ? sub.length * lineHeight(n.subtitle.size) : 0);
    expect(widest, `${id}: text fits the width`).toBeLessThanOrEqual(n.w - 8);
    if (n.shape === ("circle" as never))
      expect(
        Math.hypot(widest / 2, block / 2),
        `${id}: text inside the circle`,
      ).toBeLessThanOrEqual(n.w / 2);
    if (n.shape === "diamond")
      expect(widest / n.w + block / n.h, `${id}: text inside the diamond`).toBeLessThanOrEqual(1);
  }

  it("never splits a word in the example, and every line fits its shape", async () => {
    const s = await sceneOf(example);
    expect(s.nodes).toHaveLength(11);
    for (const [id, label] of labelOf) expectWhole(s, id, label);
  });

  it("grows a basic event, an undeveloped event and a card around a word wider than the wrap", async () => {
    const long = "Misconfigurationally";
    const huge = "Antidisestablishmentarianism";
    expect(textWidth(long, 14, 600)).toBeGreaterThan(90);
    expect(textWidth(huge, 14, 600)).toBeGreaterThan(150);
    for (const direction of ["down", "right"]) {
      const s = await sceneOf({
        type: "fault-tree",
        title: "T",
        direction,
        root: {
          id: "top",
          label: `Top ${huge} event`,
          gate: "or",
          children: [
            { id: "b", label: `DNS ${long}`, kind: "basic", probability: "1e-3" },
            { id: "u", label: long, kind: "undeveloped" },
            { id: "c", label: huge, kind: "basic" },
          ],
        },
      });
      expect(s.nodes).toHaveLength(4);
      expectWhole(s, "top", `Top ${huge} event`);
      expectWhole(s, "b", `DNS ${long}`);
      expectWhole(s, "u", long);
      expectWhole(s, "c", huge);
      expect(checkGeometry(s)).toEqual([]);
    }
  });
});
