// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { make } from "../../src/index.js";
import { layoutDfd } from "../../src/layout/dfd.js";
import { layoutDiagram } from "../../src/layout/index.js";
import { buildDfd, dfdSchema } from "../../src/model/dfd.js";
import { DIAGRAM_TYPES, validateDiagram } from "../../src/model/index.js";
import { renderSvg } from "../../src/render/svg.js";

// Markup pinned here (Gane-Sarson):
// - process: `<rect class="t-node-box" rx>` with rx >= 8, a `<line class="t-node-rule">` closing the
//   number band across the full width at y = top + header, and its number in
//   `<text class="t-text t-dfd-number">` inside that band;
// - store: open-ended, `<path class="t-node-box t-dfd-store">` (no `z`, no right side, no rect) and a
//   vertical `<line class="t-node-rule">` at x = left + header closing the id cell, with `D1` in
//   `t-dfd-number`;
// - external: `<rect class="t-node-box" rx>` with rx <= 3 (square), no rule, no number;
// - boundary: `<g class="t-group t-boundary">` with the usual `t-group-box` rect and `t-group-title`,
//   dashed by the stylesheet through `.t-boundary`;
// - legend: through the family legend, one entry per kind: process=compute, store=data,
//   external=external (node classes `t-fam-*`);
// - the node title (not the number) carries `t-node-label` for the viewer.
const text = readFileSync(new URL("../../examples/dfd.json", import.meta.url), "utf8");
const raw = JSON.parse(text);
const { diagram } = buildDfd(dfdSchema.parse(raw));
const scene = await layoutDfd(diagram!);
const svg = renderSvg(scene);
const attr = (tag: string, name: string) => Number(new RegExp(` ${name}="([^"]+)"`).exec(tag)![1]);
const seg = (s: string, id: string) =>
  new RegExp(`<g class="[^"]*" data-id="${id}"[^>]*>(.*?)</g>`, "s").exec(s)![1]!;
const sceneNode = (id: string) => scene.nodes.find((n) => n.id === id)!;
const plain = (s: string) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

describe("dfd registration", () => {
  it("lists dfd as a diagram type", () => {
    expect(DIAGRAM_TYPES).toContain("dfd");
  });

  it("validates the example with no issues", () => {
    const r = validateDiagram(raw);
    expect(r.issues).toEqual([]);
    expect(r.diagram?.type).toBe("dfd");
  });

  it("lays out through layoutDiagram", async () => {
    const { diagram: d } = validateDiagram(raw);
    const s = await layoutDiagram(d!);
    expect(s.type).toBe("dfd");
    expect(s.nodes).toHaveLength(5);
    expect(s.groups).toHaveLength(1);
  });

  it("makes html from the example", async () => {
    const r = await make(raw);
    expect(r.ok).toBe(true);
    const html = (r as { html: string }).html;
    expect(html).toContain("t-dfd-number");
    expect(html).toContain("t-boundary");
  });
});

describe("dfd render: shapes", () => {
  it("draws a process as a rounded card with a rule closing the number band", () => {
    const n = sceneNode("take");
    const g = seg(svg, "take");
    const body = /<rect class="t-node-box"[^>]*>/.exec(g)![0];
    expect(attr(body, "rx")).toBeGreaterThanOrEqual(8);
    const rule = /<line class="t-node-rule"[^>]*>/.exec(g)![0];
    expect(attr(rule, "y1")).toBeCloseTo(n.y + n.header!, 1);
    expect(attr(rule, "y2")).toBeCloseTo(n.y + n.header!, 1);
    expect(attr(rule, "x1")).toBeCloseTo(n.x, 1);
    expect(attr(rule, "x2")).toBeCloseTo(n.x + n.w, 1);
  });

  it("writes the process number in its band and the store id in its cell", () => {
    const p = /<text class="t-text t-dfd-number"[^>]*>/.exec(seg(svg, "take"))!;
    expect(plain(seg(svg, "take"))).toContain("1");
    expect(attr(p[0], "y")).toBeLessThan(sceneNode("take").y + sceneNode("take").header!);
    const second = seg(svg, "bill");
    expect(second).toMatch(/<text class="t-text t-dfd-number"[^>]*><tspan[^>]*>2</);
    const s = /<text class="t-text t-dfd-number"[^>]*>/.exec(seg(svg, "orders"))!;
    expect(seg(svg, "orders")).toMatch(/t-dfd-number"[^>]*><tspan[^>]*>D1</);
    expect(attr(s[0], "x")).toBeLessThan(sceneNode("orders").x + sceneNode("orders").header!);
  });

  it("draws a store open-ended: a path with no closing side, plus a rule closing the id cell", () => {
    const n = sceneNode("orders");
    const g = seg(svg, "orders");
    const path = /<path class="t-node-box t-dfd-store"[^>]*>/.exec(g)![0];
    expect(/ d="[^"]*[zZ]/.test(path)).toBe(false);
    expect(g).not.toMatch(/<rect class="t-node-box"/);
    const rule = /<line class="t-node-rule"[^>]*>/.exec(g)![0];
    expect(attr(rule, "x1")).toBeCloseTo(n.x + n.header!, 1);
    expect(attr(rule, "x2")).toBeCloseTo(n.x + n.header!, 1);
  });

  it("draws an external as a square card with no rule and no number", () => {
    for (const id of ["customer", "bank"]) {
      const g = seg(svg, id);
      expect(attr(/<rect class="t-node-box"[^>]*>/.exec(g)![0], "rx")).toBeLessThanOrEqual(3);
      expect(g).not.toContain("t-node-rule");
      expect(g).not.toContain("t-dfd-number");
    }
  });

  it("renders the node labels as text", () => {
    for (const name of ["Customer", "Take order", "Bill order", "Orders", "Bank"])
      expect(plain(svg)).toContain(name);
  });
});

describe("dfd render: flows and boundary", () => {
  it("backs every flow label and leaves none for the unlabeled (preserve U2)", () => {
    expect(svg.match(/<g class="t-edge-label"/g)).toHaveLength(6);
    for (const word of ["order details", "new order", "order total", "payment request", "invoice"])
      expect(svg).toMatch(
        new RegExp(`<g class="t-edge-label"[^>]*><rect class="t-label-bg"[^]*?${word}`),
      );
  });

  it("draws the boundary dashed with its label", () => {
    const g = /<g class="t-group t-boundary" data-id="internal">(.*?)<\/g>/s.exec(svg)![1]!;
    expect(g).toContain('<rect class="t-group-box"');
    expect(g).toContain("t-group-title");
    expect(plain(g)).toBe("Shop backend");
    expect(svg).toMatch(/\.t-boundary[^{]*\{[^}]*stroke-dasharray/);
  });

  it("draws no boundary group without boundaries", async () => {
    const { boundaries, ...rest } = raw;
    void boundaries;
    const { diagram: d } = buildDfd(dfdSchema.parse(rest));
    const out = renderSvg(await layoutDfd(d!));
    expect(out).not.toContain('<g class="t-group');
    expect(out).not.toContain('<rect class="t-group-box"');
  });
});

describe("dfd render: legend", () => {
  it("lists the three node kinds once each through the family legend", async () => {
    const { diagram: d } = validateDiagram(raw);
    const s = await layoutDiagram(d!);
    const fams = (s.legend ?? []).flatMap((i) => ("family" in i && i.family ? [i.family] : []));
    expect(fams.sort()).toEqual(["compute", "data", "external"]);
    const out = renderSvg(s);
    expect(out).toContain('<g class="t-legend">');
    const names = [
      ...out.matchAll(/<text class="t-text t-legend-label"[^>]*><tspan[^>]*>([^<]*)</g),
    ].map((m) => m[1]);
    expect(names).toEqual(["Process", "Data store", "External entity"]);
    expect(out).toMatch(/t-fam-compute[^>]*data-kind="process"/);
    expect(out).toMatch(/t-fam-data[^>]*data-kind="store"/);
    expect(out).toMatch(/t-fam-external[^>]*data-kind="external"/);
  });

  it("adds no legend when every node has the same kind", async () => {
    const { diagram: d } = validateDiagram({
      type: "dfd",
      title: "t",
      nodes: [
        { id: "a", kind: "process" },
        { id: "b", kind: "process" },
      ],
      flows: ["a -> b: x"],
    });
    expect((await layoutDiagram(d!)).legend).toBeUndefined();
  });
});

describe("dfd nodes in the viewer", () => {
  it("gives each node a .t-node-label with its label; the number is not a label", async () => {
    const r = await make(raw);
    expect(r.ok).toBe(true);
    const html = (r as { html: string }).html;
    const label = (id: string) =>
      /<text class="[^"]*t-node-label[^"]*"[^>]*>(.*?)<\/text>/s.exec(seg(html, id));
    const names: Record<string, string> = {
      customer: "Customer",
      take: "Take order",
      bill: "Bill order",
      orders: "Orders",
      bank: "Bank",
    };
    for (const [id, name] of Object.entries(names)) expect(plain(label(id)![1]!)).toBe(name);
    const num = /<text class="[^"]*t-dfd-number[^"]*"[^>]*>/.exec(seg(html, "take"));
    expect(num).not.toBeNull();
    expect(num![0]).not.toContain("t-node-label");
    expect(/<g class="t-group t-boundary"[^>]*>(.*?)<\/g>/s.exec(html)![1]).not.toContain(
      "t-node-label",
    );
  });
});
