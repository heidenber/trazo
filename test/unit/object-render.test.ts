// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { make } from "../../src/index.js";
import { layoutDiagram } from "../../src/layout/index.js";
import { layoutObject } from "../../src/layout/object.js";
import { buildObject, objectSchema } from "../../src/model/object.js";
import { DIAGRAM_TYPES, validateDiagram } from "../../src/model/index.js";
import { renderSvg } from "../../src/render/svg.js";

// Markup pinned here (object = class box with other texts, so the class classes are reused):
// - header `id : Class` is a `t-node-label` text, underlined by the shared line-based mark
//   (`<line class="t-chen-underline t-u-key">` from chen.ts underline());
// - slot rows are `t-class-member` texts ("attr = value"); links are plain `t-edge` paths with no
//   marker-start/marker-end; role names and the label are `t-class-text` texts; no legend (D5);
// - the viewer card is the scene node `detail` (never in the SVG).
const raw = JSON.parse(
  readFileSync(new URL("../../examples/object.json", import.meta.url), "utf8"),
);
// Built directly (not through validateDiagram) so the render tests run before registration.
const { diagram } = buildObject(objectSchema.parse(raw));
const scene = await layoutObject(diagram!);
const svg = renderSvg(scene);
const plain = (s: string) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const seg = (s: string, id: string) =>
  new RegExp(`<g class="[^"]*" data-id="${id}"[^>]*>(.*?)</g>`, "s").exec(s)![1]!;

describe("object registration", () => {
  it("lists object as a diagram type", () => {
    expect(DIAGRAM_TYPES).toContain("object");
  });

  it("validates the example with no issues", () => {
    const r = validateDiagram(raw);
    expect(r.issues).toEqual([]);
    expect(r.diagram?.type).toBe("object");
  });

  it("lays out through layoutDiagram", async () => {
    const { diagram: d } = validateDiagram(raw);
    const s = await layoutDiagram(d!);
    expect(s.type).toBe("object");
    expect(s.nodes).toHaveLength(4);
    expect(s.edges).toHaveLength(3);
  });

  it("has no legend (D5) after layoutDiagram adds the generic one", async () => {
    const { diagram: d } = validateDiagram(raw);
    const s = await layoutDiagram(d!);
    expect(s.legend ?? []).toEqual([]);
    expect(renderSvg(s)).not.toContain('<g class="t-legend">');
  });

  it("makes html from the example, with a .t-node-label per object for the viewer", async () => {
    const r = await make(raw);
    expect(r.ok).toBe(true);
    const html = (r as { html: string }).html;
    expect(html).toContain("t-class-member");
    for (const id of ["ana", "order1", "line1", "line2"])
      expect(/<text class="[^"]*t-node-label[^"]*"[^>]*>/.test(seg(html, id)), id).toBe(true);
  });
});

describe("object render", () => {
  it("draws the header 'id : Class' as the node label, underlined", () => {
    for (const [id, head] of [
      ["ana", "ana : Customer"],
      ["order1", "order1 : Order"],
      ["line1", "line1 : OrderLine"],
      ["line2", "line2 : OrderLine"],
    ] as const) {
      const g = seg(svg, id);
      const label = /<text class="[^"]*t-node-label[^"]*"[^>]*>(.*?)<\/text>/s.exec(g);
      expect(label, id).not.toBeNull();
      expect(plain(label![1]!)).toBe(head);
      expect(g, id).toContain('<line class="t-chen-underline t-u-key"');
    }
  });

  it("draws one row per slot as 'attr = value'", () => {
    const g = seg(svg, "order1");
    const rows = [...g.matchAll(/<text class="t-text t-class-member"[^>]*>(.*?)<\/text>/gs)].map(
      (m) => plain(m[1]!),
    );
    expect(rows).toEqual(["status = PLACED", "total = 59.90"]);
  });

  it("draws links as plain lines with no arrow markers", () => {
    const edges = [...svg.matchAll(/<path class="t-edge[^"]*"[^>]*>/g)].map((m) => m[0]);
    expect(edges).toHaveLength(3);
    for (const e of edges) {
      expect(e).not.toContain("marker-start");
      expect(e).not.toContain("marker-end");
    }
  });

  it("writes the role names and the label of a link", () => {
    const text = plain(svg);
    for (const t of ["buyer", "orders", "places"]) expect(text).toContain(t);
  });

  it("puts each role text near its own end of the link", () => {
    const edge = scene.edges.find((e) => e.from === "ana" && e.to === "order1")!;
    const [a, b] = [edge.points[0]!, edge.points[edge.points.length - 1]!];
    const role = (t: string) =>
      [
        ...svg.matchAll(
          /<text class="t-text t-class-text[^"]*" x="([^"]+)" y="([^"]+)"[^>]*>(.*?)<\/text>/gs,
        ),
      ]
        .map((m) => ({ x: Number(m[1]), y: Number(m[2]), t: plain(m[3]!) }))
        .find((m) => m.t === t)!;
    const d = (p: { x: number; y: number }, q: { x: number; y: number }) =>
      Math.hypot(p.x - q.x, p.y - q.y);
    expect(d(role("buyer"), a)).toBeLessThan(d(role("buyer"), b));
    expect(d(role("orders"), b)).toBeLessThan(d(role("orders"), a));
  });

  it("gives every object a .t-node-label in the svg", () => {
    for (const id of ["ana", "order1", "line1", "line2"])
      expect(seg(svg, id), id).toMatch(/<text class="[^"]*t-node-label/);
  });
});

describe("object card text", () => {
  // The card is viewer-only text on the scene node (`detail`); the SVG never carries it.
  const card = (id: string) => scene.nodes.find((n) => n.id === id)!.detail;

  it("describes the class, the slots and the links of an object", () => {
    expect(card("ana")).toBe(
      "Object of class Customer.\nSlots: name = Ana Pérez; points = 120.\nLinked to order1 (as orders).",
    );
    expect(card("order1")).toBe(
      "Object of class Order.\nSlots: status = PLACED; total = 59.90.\nLinked to line1.\nLinked to line2.\nLinked from ana (as buyer).",
    );
  });
});

describe("object html", () => {
  it("strokes the header underline and the header/slots rule", async () => {
    const html = ((await make(raw)) as { html: string }).html;
    expect(html).toMatch(/\.t-chen-underline \{[^}]*stroke: var\(--t-text,/);
    expect(html).toMatch(/\.t-class-rule \{[^}]*stroke: var\(--t-f-stroke,/);
  });

  it("has no Flow toggle and no animation layer, like class", async () => {
    const r = (await make(raw)) as { html: string };
    expect(r.html).not.toContain('id="flow"');
  });
});
