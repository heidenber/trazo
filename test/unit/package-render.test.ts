// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { layoutDiagram } from "../../src/layout/index.js";
import { layoutPackage } from "../../src/layout/package.js";
import { buildPackage, packageSchema } from "../../src/model/package.js";
import { renderSvg } from "../../src/render/svg.js";

// Class names pinned here: every package (container or leaf) draws a folder: a name tab
// `<rect class="t-pkg-tab" x y width height>` and a body `<rect class="t-pkg-body" ...>`, plus its
// title as `<text class="t-text t-pkg-title" x y>` (a leaf also carries t-node-label for the viewer) placed inside the tab; leaf element rows are
// `t-artifact` texts; dependencies reuse `t-rel-dependency` (dashed by the shared stylesheet, open
// arrowhead `#t-rel-dependency`); an edge label is `<g class="t-edge-label">` with a `t-label-bg`
// rect behind it.
const raw = JSON.parse(
  readFileSync(new URL("../../examples/package.json", import.meta.url), "utf8"),
);
const { diagram } = buildPackage(packageSchema.parse(raw));
const svg = renderSvg(await layoutPackage(diagram!));
// Labels may wrap into several <tspan> lines; compare the text without tags.
const plain = svg.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const attr = (tag: string, name: string) => Number(new RegExp(` ${name}="([^"]+)"`).exec(tag)![1]);
const tabs = [...svg.matchAll(/<rect class="t-pkg-tab"[^>]*>/g)].map((m) => m[0]);
const titles = [...svg.matchAll(/<text class="t-text t-pkg-title(?: t-node-label)?"[^>]*>/g)].map(
  (m) => m[0],
);
const edges = [...svg.matchAll(/<path class="t-edge t-rel t-rel-dependency"[^>]*>/g)].map(
  (m) => m[0],
);

describe("package render", () => {
  it("draws every package, container or leaf, as a folder: a tab and a body", () => {
    // shop (container) + web, orders, billing, util (leaves)
    expect(svg.match(/<rect class="t-pkg-tab"/g)).toHaveLength(5);
    expect(svg.match(/<rect class="t-pkg-body"/g)).toHaveLength(5);
  });

  it("puts each package title inside its tab", () => {
    expect(titles).toHaveLength(5);
    for (const name of ["shop", "web", "orders", "billing", "shared.util"])
      expect(plain).toContain(name);
    for (const t of titles) {
      const x = attr(t, "x");
      const y = attr(t, "y");
      const inTab = tabs.some((r) => {
        const rx = attr(r, "x");
        const ry = attr(r, "y");
        return x >= rx && x <= rx + attr(r, "width") && y >= ry && y <= ry + attr(r, "height");
      });
      expect(inTab, t).toBe(true);
    }
  });

  it("lists each leaf's elements as text rows", () => {
    expect(svg.match(/class="t-text t-node-note t-artifact"/g)).toHaveLength(5);
    for (const e of ["CartPage", "CheckoutPage", "Order", "OrderLine", "Invoice"])
      expect(plain).toContain(e);
    expect(plain).toContain("No domain types");
  });

  it("draws every dependency dashed with an open arrowhead", () => {
    expect(edges).toHaveLength(3);
    for (const e of edges) expect(e).toContain('marker-end="url(#t-rel-dependency)"');
    expect(svg).toContain('<path class="t-relm t-relm-dependency"');
    expect(svg).toMatch(/\.t-rel-dependency[^{]*\{[^}]*stroke-dasharray/);
  });

  it("leaves a plain dependency unlabelled and backs «import» / «access» labels", () => {
    expect(svg.match(/<g class="t-edge-label"/g)).toHaveLength(2);
    for (const word of ["import", "access"])
      expect(svg).toMatch(
        new RegExp(`<g class="t-edge-label"[^>]*><rect class="t-label-bg"[^]*?«${word}»`),
      );
    expect(svg).not.toContain("«dependsOn»");
    expect(plain).not.toContain("«merge»");
  });

  it("adds no legend: the labels explain the lines (D8)", async () => {
    expect((await layoutDiagram(diagram!)).legend).toBeUndefined();
  });

  describe("folder shape: the tab protrudes above the body", () => {
    const ids = ["shop", "web", "orders", "billing", "util"];
    const folder = (id: string) => {
      const m = new RegExp(`<g class="[^"]*" data-id="${id}"[^>]*>(.*?)</g>`, "s").exec(svg)!;
      const body = /<rect class="t-pkg-body"[^>]*>/.exec(m[1]!)![0];
      const tab = /<rect class="t-pkg-tab"[^>]*>/.exec(m[1]!)![0];
      const r = (t: string) => ({
        x: attr(t, "x"),
        y: attr(t, "y"),
        w: attr(t, "width"),
        h: attr(t, "height"),
      });
      const f = { body: r(body), tab: r(tab) };
      expect(f.tab.y, `${id} tab above body`).toBeLessThan(f.body.y - 10);
      return f;
    };

    it("sits the tab on top of the body, left-aligned and narrower", () => {
      for (const id of ids) {
        const { body, tab } = folder(id);
        expect(Math.abs(tab.y + tab.h - body.y), `${id} tab bottom == body top`).toBeLessThan(0.5);
        expect(Math.abs(tab.x - body.x), `${id} tab left == body left`).toBeLessThan(0.5);
        expect(tab.w, `${id} tab narrower`).toBeLessThan(body.w);
      }
    });

    it("makes the scene box span the tab top to the body bottom", async () => {
      const s = await layoutPackage(diagram!);
      for (const id of ids) {
        const { body, tab } = folder(id);
        const b = s.nodes.find((n) => n.id === id) ?? s.groups.find((g) => g.id === id)!;
        expect(Math.abs(b.y - tab.y), `${id} top`).toBeLessThan(0.5);
        expect(Math.abs(b.y + b.h - (body.y + body.h)), `${id} bottom`).toBeLessThan(0.5);
        expect(Math.abs(b.x - body.x), `${id} left`).toBeLessThan(0.5);
      }
    });

    it("keeps each title inside its own tab", () => {
      for (const id of ids) {
        const m = new RegExp(`<g class="[^"]*" data-id="${id}"[^>]*>(.*?)</g>`, "s").exec(svg)!;
        const t = /<text class="t-text t-pkg-title(?: t-node-label)?"[^>]*>/.exec(m[1]!)![0];
        const { tab } = folder(id);
        expect(attr(t, "y")).toBeGreaterThanOrEqual(tab.y);
        expect(attr(t, "y")).toBeLessThanOrEqual(tab.y + tab.h);
      }
    });

    it("ends edges on the body or the tab, never in the empty corner beside the tab", async () => {
      const s = await layoutPackage(diagram!);
      expect(s.edges).toHaveLength(3);
      let fromAbove = 0;
      for (const e of s.edges) {
        for (const [p, id] of [
          [e.points[0]!, e.from],
          [e.points[e.points.length - 1]!, e.to],
        ] as const) {
          const { body, tab } = folder(id);
          if (p.y <= body.y + 2 && id === e.to) fromAbove++;
          if (p.y >= body.y - 2) continue; // on or below the body top edge
          const onTab = p.x >= tab.x - 2 && p.x <= tab.x + tab.w + 2 && Math.abs(p.y - tab.y) <= 2;
          expect(onTab, `${e.id} end at (${p.x}, ${p.y}) on ${id}`).toBe(true);
        }
      }
      // edges that arrive from above must exist, so the check is not vacuous
      expect(fromAbove).toBe(3);
    });

    it("shows at least 24px of line before every arrowhead", async () => {
      const s = await layoutPackage(diagram!);
      expect(s.edges).toHaveLength(3);
      for (const e of s.edges) {
        let len = 0;
        for (let i = 1; i < e.points.length; i++)
          len += Math.hypot(
            e.points[i]!.x - e.points[i - 1]!.x,
            e.points[i]!.y - e.points[i - 1]!.y,
          );
        expect(len, `${e.from} -> ${e.to}`).toBeGreaterThanOrEqual(24 + 12); // scene points include the ~12px arrowhead
      }
    });
  });
});

describe("package render: empty leaf", () => {
  it("gives a leaf with no elements and no note a body at least as tall as its tab", async () => {
    const { diagram: d } = buildPackage(
      packageSchema.parse({
        type: "package",
        title: "T",
        packages: [
          { id: "ext", dependsOn: ["core"] },
          { id: "core", elements: ["Base"] },
        ],
      }),
    );
    const out = renderSvg(await layoutPackage(d!));
    const body =
      /<g [^>]*data-id="ext"[^]*?<rect class="t-pkg-body" x="[0-9.]+" y="[0-9.]+" width="[0-9.]+" height="([0-9.]+)"/.exec(
        out,
      )!;
    const tab =
      /<g [^>]*data-id="ext"[^]*?<rect class="t-pkg-tab" x="[0-9.]+" y="[0-9.]+" width="[0-9.]+" height="([0-9.]+)"/.exec(
        out,
      )!;
    expect(Number(body[1])).toBeGreaterThanOrEqual(Number(tab[1]));
  });
});
