// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkGeometry } from "../../src/check/geometry.js";
import { layoutDocumentSchema } from "../../src/layout/document-schema.js";
import { addLegend } from "../../src/layout/legend.js";
import { buildDocumentSchema, documentSchemaSchema } from "../../src/model/document-schema.js";
import type { Box, Point, Scene, SceneEdge, SceneNode } from "../../src/scene.js";
import { textWidth } from "../../src/text/measure.js";

// Scene contract (proposed):
// - a node is a `SceneNode` with kind "document", shape "table" (as an ERD table), `header` > 0 and
//   `label` = the name, inside the header band (y from box.y to box.y + header). One `SceneRow` per
//   field, in order, each 20px or more high, stacked from box.y + header to the bottom of the card:
//   `name` (start anchor), `type` (start anchor, after the name, muted in render), `marks` = "*"
//   only on a required field (inside the card, right-aligned), `key` false. A node with no fields
//   has no rows and is `header` high. `note` is the node tooltip. No subtitle.
// - cards are placed by placeTree (card size as item size): 48px or more between levels along the
//   direction, 24px or more between siblings, children in input order along the cross axis.
// - a tree connector (SceneEdge, pre-order, style "sync", noArrow) leaves the parent from the
//   RIGHT face at the y of the row of the field that holds the child, in both directions:
//   right: elbows to the child's LEFT face and ends on the middle of its header, last segment
//   horizontal; down: runs right from the row, then down, and ends on the top face of the child
//   at its horizontal middle (the header's top edge), last segment vertical.
// - a `ref` field adds one extra edge after the tree edges: `dotted: true` (dashed), no `noArrow`
//   (the arrow points at the target), style "sync", from `ref` field's row (a point on the card
//   border at the row's middle y) to a point on the target card's border. It is routed in its own
//   channel: axis-aligned, crossing no card, and never within 8px parallel to another edge. It
//   never moves a card.
// - no legend. Geometry is clean in both directions.
const example = JSON.parse(
  readFileSync(new URL("../../examples/document-schema.json", import.meta.url), "utf8"),
);

async function sceneOf(raw: object): Promise<Scene> {
  const { diagram, issues } = buildDocumentSchema(documentSchemaSchema.parse(raw));
  expect(issues.filter((i) => i.severity === "error")).toEqual([]);
  expect(diagram, "buildDocumentSchema returned no diagram").toBeDefined();
  return layoutDocumentSchema(diagram!);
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
const byId = new Map<string, any>();
const links: [string, string][] = [];
walk(example.root, (p, parent) => {
  byId.set(p.id, p);
  if (parent) links.push([parent.id, p.id]);
});
const ids = [...byId.keys()];

const dotted = (e: SceneEdge) => e.dotted === true;
const treeEdges = (s: Scene) => s.edges.filter((e) => !dotted(e));
const refEdges = (s: Scene) => s.edges.filter(dotted);

/** Absolute middle y of the row that holds `field` in `id`. */
const rowMid = (s: Scene, id: string, field: string) => {
  const n = node(s, id);
  const i = byId.get(id).fields.findIndex((x: any) => x.name === field);
  expect(i, `${id}.${field} is a field`).toBeGreaterThanOrEqual(0);
  const row = n.rows![i]!;
  return row.y + row.h / 2;
};

for (const direction of ["right", "down"] as const) {
  describe(`document-schema layout, direction ${direction}`, () => {
    const raw = { ...example, direction };
    const down = direction === "down";
    const main = down ? "y" : "x";
    const cross = down ? "x" : "y";
    const size = down ? "h" : "w";
    const crossSize = down ? "w" : "h";

    it("draws one card per node, one tree connector per link in pre-order, then the ref link", async () => {
      const s = await sceneOf(raw);
      expect(s.type).toBe("document-schema");
      expect(s.title).toBe("Order document");
      expect(s.nodes).toHaveLength(6);
      expect(s.nodes.map((n) => n.id).sort()).toEqual([...ids].sort());
      expect(links).toHaveLength(5);
      expect(s.edges).toHaveLength(6);
      expect(treeEdges(s).map((e) => [e.from, e.to])).toEqual(links);
      expect(s.edges.slice(0, 5).every((e) => !dotted(e))).toBe(true);
      for (const e of treeEdges(s)) {
        expect(e.noArrow).toBe(true);
        expect(e.style).toBe("sync");
        expect(e.points.length).toBeGreaterThanOrEqual(2);
        e.points.slice(1).forEach((p, i) => {
          const q = e.points[i]!;
          expect(p.x === q.x || p.y === q.y, `${e.id} is axis-aligned`).toBe(true);
        });
      }
      expect(refEdges(s).map((e) => [e.from, e.to])).toEqual([["order", "address"]]);
      expect(s.width).toBeGreaterThan(0);
      expect(s.height).toBeGreaterThan(0);
    });

    it("draws each node as a table card with its name in the header and one row per field", async () => {
      const s = await sceneOf(raw);
      expect(s.nodes).toHaveLength(6);
      for (const id of ids) {
        const n = node(s, id);
        const p = byId.get(id);
        expect(n.kind).toBe("document");
        expect(n.shape).toBe("table");
        expect(n.header, `${id} header`).toBeGreaterThan(0);
        expect(n.label.lines.join(" ")).toBe(p.name);
        expect(n.label.y).toBeGreaterThan(n.y);
        expect(n.label.y).toBeLessThanOrEqual(n.y + n.header!);
        expect(n.subtitle).toBeUndefined();
        expect(n.rows, `${id} rows`).toHaveLength(p.fields.length);
        n.rows!.forEach((row, i) => {
          expect(row.h, `${id} row ${i}`).toBeGreaterThanOrEqual(20);
          expect(row.y, `${id} row ${i}`).toBeCloseTo(n.y + n.header! + i * row.h, 1);
          expect(row.key).toBe(false);
        });
        expect(n.y + n.header! + p.fields.length * n.rows![0]!.h).toBeCloseTo(n.y + n.h, 1);
      }
      expect(node(s, "order").rows).toHaveLength(8);
      expect(node(s, "gift").rows).toHaveLength(2);
    });

    it("writes the name, the type and a * on required fields only, inside the card", async () => {
      const s = await sceneOf(raw);
      let marked = 0;
      let unmarked = 0;
      for (const id of ids) {
        const n = node(s, id);
        byId.get(id).fields.forEach((fl: any, i: number) => {
          const row = n.rows![i]!;
          expect(row.name.lines).toEqual([fl.name]);
          expect(row.type.lines).toEqual([fl.type]);
          expect(row.name.anchor).toBe("start");
          expect(row.type.anchor).toBe("start");
          expect(row.name.x).toBeGreaterThanOrEqual(n.x);
          const nameEnd = row.name.x + textWidth(fl.name, row.name.size, row.name.weight);
          expect(row.type.x, `${id}.${fl.name} type after name`).toBeGreaterThan(nameEnd);
          const typeEnd = row.type.x + textWidth(fl.type, row.type.size, row.type.weight);
          expect(typeEnd, `${id}.${fl.name} type inside`).toBeLessThanOrEqual(n.x + n.w);
          if (fl.required === true) {
            marked++;
            expect(row.marks?.lines).toEqual(["*"]);
            const m = row.marks!;
            expect(m.x).toBeGreaterThan(typeEnd);
            expect(m.x + textWidth("*", m.size, m.weight)).toBeLessThanOrEqual(n.x + n.w);
          } else {
            unmarked++;
            expect(row.marks, `${id}.${fl.name} has no mark`).toBeUndefined();
          }
        });
      }
      expect(marked).toBe(15);
      expect(unmarked).toBe(8);
    });

    it("grows a card around a long field name or type and never wraps inside a word", async () => {
      const long = "averyveryverylongfieldnamethatnevercouldfit";
      const s = await sceneOf({
        type: "document-schema",
        title: "T",
        direction,
        root: {
          id: "a",
          name: "An exceedingly long document name for a header",
          fields: [
            { name: long, type: "map<string, array<averylongelementtypename>>", required: true },
          ],
        },
      });
      const n = node(s, "a");
      expect(n.rows).toHaveLength(1);
      expect(n.rows![0]!.name.lines).toEqual([long]);
      const t = n.rows![0]!.type;
      const end = t.x + textWidth(t.lines[0]!, t.size, t.weight);
      expect(end).toBeLessThanOrEqual(n.x + n.w);
      expect(n.label.lines.join(" ")).toBe("An exceedingly long document name for a header");
      expect(checkGeometry(s)).toEqual([]);
    });

    it("keeps a node with no fields as a header-only card", async () => {
      const s = await sceneOf({
        type: "document-schema",
        title: "T",
        direction,
        root: { id: "a", name: "Empty" },
      });
      const n = node(s, "a");
      expect(s.nodes).toHaveLength(1);
      expect(n.rows ?? []).toEqual([]);
      expect(n.h).toBeCloseTo(n.header!, 1);
      expect(s.edges).toEqual([]);
    });

    it("keeps the tree levels 48px apart, siblings 24px apart and children in input order (down: last field first)", async () => {
      const s = await sceneOf(raw);
      expect(links).toHaveLength(5);
      for (const [p, c] of links)
        expect(
          node(s, c)[main] - (node(s, p)[main] + node(s, p)[size]),
          `${p}->${c}`,
        ).toBeGreaterThanOrEqual(48);
      // Down places the nested objects right to left (last field first), so connectors never cross.
      const ids = down ? ["payment", "item", "customer"] : ["customer", "item", "payment"];
      const order = ids.map((id) => node(s, id));
      order.slice(1).forEach((b, i) => {
        const a = order[i]!;
        expect(
          b[cross] - (a[cross] + a[crossSize]),
          `${a.id} before ${b.id}`,
        ).toBeGreaterThanOrEqual(24);
      });
    });

    it("starts each tree connector at the row that holds the child, on the parent's right face", async () => {
      const s = await sceneOf(raw);
      expect(treeEdges(s)).toHaveLength(5);
      for (const e of treeEdges(s)) {
        const p = node(s, e.from);
        const first = e.points[0]!;
        expect(first.x, `${e.id} leaves the right face`).toBeCloseTo(p.x + p.w, 1);
        expect(first.y, `${e.id} leaves the holding row`).toBeCloseTo(
          rowMid(s, e.from, byId.get(e.to).field),
          1,
        );
        expect(e.points[1]!.x, `${e.id} first segment runs right`).toBeGreaterThan(first.x);
        expect(e.points[1]!.y).toBeCloseTo(first.y, 1);
      }
      // order has three holding rows: customer, items and payment at different heights.
      const ys = treeEdges(s)
        .filter((e) => e.from === "order")
        .map((e) => e.points[0]!.y);
      expect(new Set(ys).size).toBe(3);
    });

    it("ends each tree connector on the child's header", async () => {
      const s = await sceneOf(raw);
      expect(treeEdges(s)).toHaveLength(5);
      for (const e of treeEdges(s)) {
        const c = node(s, e.to);
        const a = e.points.at(-2)!;
        const end = e.points.at(-1)!;
        if (down) {
          expect(end.y, `${e.id} end`).toBeCloseTo(c.y, 1);
          expect(end.x, `${e.id} end`).toBeCloseTo(c.x + c.w / 2, 1);
          expect(a.x, `${e.id} last segment is vertical`).toBeCloseTo(end.x, 1);
        } else {
          expect(end.x, `${e.id} end`).toBeCloseTo(c.x, 1);
          expect(end.y, `${e.id} end`).toBeCloseTo(c.y + c.header! / 2, 1);
          expect(a.y, `${e.id} last segment is horizontal`).toBeCloseTo(end.y, 1);
        }
      }
    });

    it("never moves a card for a ref", async () => {
      const withRef = await sceneOf(raw);
      const stripped = structuredClone(raw);
      for (const fl of stripped.root.fields) delete fl.ref;
      const without = await sceneOf(stripped);
      expect(refEdges(without)).toHaveLength(0);
      expect(refEdges(withRef)).toHaveLength(1);
      expect(without.nodes.map((n) => [n.id, n.x, n.y, n.w, n.h])).toEqual(
        withRef.nodes.map((n) => [n.id, n.x, n.y, n.w, n.h]),
      );
      expect(without.edges.map((e) => e.points)).toEqual(treeEdges(withRef).map((e) => e.points));
    });

    it("draws no legend and keeps the scene as it is", async () => {
      const s = await sceneOf(raw);
      expect(s.nodes).toHaveLength(6);
      expect(addLegend(s).legend).toBeUndefined();
      expect(addLegend(s).height).toBe(s.height);
    });

    it("keeps the geometry clean", async () => {
      const s = await sceneOf(raw);
      expect(s.nodes.length).toBeGreaterThan(0);
      expect(checkGeometry(s)).toEqual([]);
    });
  });
}

// Ref links must read as their own lines: leave from their field's row, reach the target, cross no
// card, and keep a clear channel from every other edge.
describe("document-schema layout: ref links", () => {
  const CLEAR = 8;
  type Seg = { a: Point; b: Point };
  const segs = (points: Point[]): Seg[] => points.slice(1).map((b, i) => ({ a: points[i]!, b }));
  const lo = (s: Seg, k: "x" | "y") => Math.min(s.a[k], s.b[k]);
  const hi = (s: Seg, k: "x" | "y") => Math.max(s.a[k], s.b[k]);
  const vertical = (s: Seg) => s.a.x === s.b.x;
  const parallelGap = (s: Seg, t: Seg): number | undefined => {
    if (vertical(s) !== vertical(t)) return undefined;
    const [across, along] = vertical(s) ? (["x", "y"] as const) : (["y", "x"] as const);
    const overlap = Math.min(hi(s, along), hi(t, along)) - Math.max(lo(s, along), lo(t, along));
    return overlap > 0.5 ? Math.abs(s.a[across] - t.a[across]) : undefined;
  };
  /** A segment crosses a card when it enters the card shrunk by 1px. */
  const enters = (s: Seg, b: Box) =>
    hi(s, "x") > b.x + 1 &&
    lo(s, "x") < b.x + b.w - 1 &&
    hi(s, "y") > b.y + 1 &&
    lo(s, "y") < b.y + b.h - 1;
  const onBorder = (p: Point, b: Box) =>
    (Math.abs(p.x - b.x) <= 0.5 || Math.abs(p.x - b.x - b.w) <= 0.5
      ? p.y >= b.y - 0.5 && p.y <= b.y + b.h + 0.5
      : false) ||
    (Math.abs(p.y - b.y) <= 0.5 || Math.abs(p.y - b.y - b.h) <= 0.5
      ? p.x >= b.x - 0.5 && p.x <= b.x + b.w + 0.5
      : false);

  const withRefs = (refs: [string, string, string][]) => {
    const raw = structuredClone(example);
    for (const fl of raw.root.fields) delete fl.ref;
    const put = (n: any) => {
      for (const [id, field, ref] of refs) {
        if (n.id !== id) continue;
        const fl = n.fields.find((x: any) => x.name === field);
        fl.ref = ref;
      }
      (n.children ?? []).forEach(put);
    };
    put(raw.root);
    return raw;
  };

  const cases: [string, [string, string, string][]][] = [
    ["the example: root to a grandchild", [["order", "shippingTo", "address"]]],
    ["a leaf back up to the root", [["address", "postalCode", "order"]]],
    ["a leaf to a sibling subtree", [["payment", "last4", "customer"]]],
    ["a leaf to a leaf in another branch", [["gift", "color", "address"]]],
    ["a node to its own child", [["customer", "name", "address"]]],
    [
      "three refs, two from the same card to the same target",
      [
        ["order", "shippingTo", "address"],
        ["order", "couponCode", "address"],
        ["payment", "last4", "address"],
      ],
    ],
  ];

  for (const direction of ["right", "down"] as const) {
    for (const [name, refs] of cases) {
      describe(`direction ${direction}, ${name}`, () => {
        const build = () => sceneOf({ ...withRefs(refs), direction });

        it("draws one dashed link per ref, with an arrowhead, after the tree connectors", async () => {
          const s = await build();
          expect(s.edges).toHaveLength(5 + refs.length);
          expect(s.edges.slice(0, 5).every((e) => !dotted(e))).toBe(true);
          expect(refEdges(s).map((e) => [e.from, e.to])).toEqual(
            refs.map(([from, field, to]) => [from, to]),
          );
          for (const e of refEdges(s)) {
            expect(e.noArrow).toBeUndefined();
            expect(e.style).toBe("sync");
            e.points.slice(1).forEach((p, i) => {
              const q = e.points[i]!;
              expect(p.x === q.x || p.y === q.y, `${e.id} is axis-aligned`).toBe(true);
            });
          }
        });

        it("leaves from the row of its field and ends on the target card's border", async () => {
          const s = await build();
          expect(refEdges(s)).toHaveLength(refs.length);
          refEdges(s).forEach((e, i) => {
            const [from, field, to] = refs[i]!;
            const start = e.points[0]!;
            expect(start.y, `${e.id} start`).toBeCloseTo(rowMid(s, from, field), 1);
            expect(onBorder(start, node(s, from)), `${e.id} starts on ${from}`).toBe(true);
            expect(onBorder(e.points.at(-1)!, node(s, to)), `${e.id} ends on ${to}`).toBe(true);
          });
        });

        it("crosses no card, tree connectors included", async () => {
          const s = await build();
          expect(refEdges(s).length).toBeGreaterThan(0);
          const hit: string[] = [];
          for (const e of s.edges)
            for (const sg of segs(e.points))
              for (const n of s.nodes)
                if (enters(sg, n)) hit.push(`${e.from}->${e.to} through ${n.id}`);
          expect(hit).toEqual([]);
        });

        it("keeps every ref segment more than 8px from any parallel, overlapping segment of another edge", async () => {
          const s = await build();
          expect(refEdges(s).length).toBeGreaterThan(0);
          const close: string[] = [];
          for (const d of refEdges(s))
            for (const t of s.edges.filter((x) => x !== d))
              for (const ds of segs(d.points))
                for (const ts of segs(t.points)) {
                  const g = parallelGap(ds, ts);
                  if (g !== undefined && g <= CLEAR)
                    close.push(`${d.from}->${d.to} ${g}px from ${t.from}->${t.to}`);
                }
          expect(close).toEqual([]);
        });

        it("does not move the cards and keeps the geometry clean", async () => {
          const s = await build();
          const bare = await sceneOf({ ...withRefs([]), direction });
          expect(refEdges(s).length).toBeGreaterThan(0);
          expect(s.nodes.map((n) => [n.id, n.x, n.y, n.w, n.h])).toEqual(
            bare.nodes.map((n) => [n.id, n.x, n.y, n.w, n.h]),
          );
          expect(checkGeometry(s)).toEqual([]);
        });
      });
    }
  }
});

// Each tree connector starts at its own row, so it must be traceable on its own: no shared bus.
describe("document-schema layout: tree connectors stay apart", () => {
  const CLEAR = 8;
  type Seg = { a: Point; b: Point };
  const segs = (points: Point[]): Seg[] => points.slice(1).map((b, i) => ({ a: points[i]!, b }));
  const lo = (s: Seg, k: "x" | "y") => Math.min(s.a[k], s.b[k]);
  const hi = (s: Seg, k: "x" | "y") => Math.max(s.a[k], s.b[k]);
  const vertical = (s: Seg) => s.a.x === s.b.x;
  /** Perpendicular distance when parallel and their spans overlap along the line; else undefined. */
  const parallelGap = (s: Seg, t: Seg): number | undefined => {
    if (vertical(s) !== vertical(t)) return undefined;
    const [across, along] = vertical(s) ? (["x", "y"] as const) : (["y", "x"] as const);
    const overlap = Math.min(hi(s, along), hi(t, along)) - Math.max(lo(s, along), lo(t, along));
    return overlap > 0.5 ? Math.abs(s.a[across] - t.a[across]) : undefined;
  };
  /** A vertical and a horizontal segment cross when they meet away from both of their ends. */
  const crosses = (s: Seg, t: Seg): boolean => {
    if (vertical(s) === vertical(t)) return false;
    const [v, h] = vertical(s) ? [s, t] : [t, s];
    return (
      v.a.x > lo(h, "x") + 0.5 &&
      v.a.x < hi(h, "x") - 0.5 &&
      h.a.y > lo(v, "y") + 0.5 &&
      h.a.y < hi(v, "y") - 0.5
    );
  };

  const leaf = (id: string, count: number) => ({
    id,
    name: id.toUpperCase(),
    field: `f${id}`,
    fields: Array.from({ length: count }, (_, i) => ({ name: `k${i}`, type: "string" })),
  });
  // Four object fields on one card; the children differ in height so their headers sit at uneven y.
  const four = {
    type: "document-schema",
    title: "Four objects",
    root: {
      id: "doc",
      name: "Doc",
      fields: [
        { name: "title", type: "string", required: true },
        { name: "fa", type: "object" },
        { name: "fb", type: "array" },
        { name: "fc", type: "object" },
        { name: "fd", type: "object" },
      ],
      children: [leaf("a", 1), leaf("b", 4), leaf("c", 2), leaf("d", 3)],
    },
  };
  const holder = (raw: any, id: string) => {
    let found: any;
    walk(raw.root, (p) => p.id === id && (found = p));
    return found;
  };
  const cases: [string, object][] = [
    ["the example", example],
    ["a node with 4 object fields", four],
  ];

  for (const direction of ["right", "down"] as const) {
    for (const [name, base] of cases) {
      describe(`direction ${direction}, ${name}`, () => {
        const raw = { ...base, direction } as any;
        const edgesOf = async () => {
          const s = await sceneOf(raw);
          const tree = treeEdges(s);
          let count = 0;
          walk(raw.root, () => count++);
          expect(tree).toHaveLength(count - 1);
          return { s, tree };
        };

        it("keeps parallel, overlapping segments of different connectors 8px or more apart", async () => {
          const { tree } = await edgesOf();
          expect(tree.length).toBeGreaterThanOrEqual(3);
          const close: string[] = [];
          tree.forEach((e, i) =>
            tree.slice(i + 1).forEach((f) =>
              segs(e.points).forEach((a) =>
                segs(f.points).forEach((b) => {
                  const g = parallelGap(a, b);
                  if (g !== undefined && g < CLEAR)
                    close.push(`${e.from}->${e.to} and ${f.from}->${f.to} are ${g}px apart`);
                }),
              ),
            ),
          );
          expect(close).toEqual([]);
        });

        it("never crosses one tree connector with another", async () => {
          const { tree } = await edgesOf();
          expect(tree.length).toBeGreaterThanOrEqual(3);
          const hit: string[] = [];
          tree.forEach((e, i) =>
            tree.slice(i + 1).forEach((f) => {
              if (segs(e.points).some((a) => segs(f.points).some((b) => crosses(a, b))))
                hit.push(`${e.from}->${e.to} crosses ${f.from}->${f.to}`);
            }),
          );
          expect(hit).toEqual([]);
        });

        it("still starts at the holding row's right face and ends on the child's header", async () => {
          const { s, tree } = await edgesOf();
          for (const e of tree) {
            const p = node(s, e.from);
            const c = node(s, e.to);
            const field = holder(raw, e.to).field;
            const i = holder(raw, e.from).fields.findIndex((x: any) => x.name === field);
            const row = p.rows![i]!;
            const first = e.points[0]!;
            expect(first.x, `${e.id} start`).toBeCloseTo(p.x + p.w, 1);
            expect(first.y, `${e.id} start`).toBeCloseTo(row.y + row.h / 2, 1);
            expect(e.points[1]!.x, `${e.id} runs right first`).toBeGreaterThan(first.x);
            expect(e.points[1]!.y).toBeCloseTo(first.y, 1);
            const end = e.points.at(-1)!;
            if (direction === "down") {
              expect(end.x, `${e.id} end`).toBeCloseTo(c.x + c.w / 2, 1);
              expect(end.y, `${e.id} end`).toBeCloseTo(c.y, 1);
            } else {
              expect(end.x, `${e.id} end`).toBeCloseTo(c.x, 1);
              expect(end.y, `${e.id} end`).toBeCloseTo(c.y + c.header! / 2, 1);
            }
          }
          expect(checkGeometry(s)).toEqual([]);
        });
      });
    }
  }
});
