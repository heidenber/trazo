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
// title as `<text class="t-text t-pkg-title" x y>` placed inside the tab; leaf element rows are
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
const titles = [...svg.matchAll(/<text class="t-text t-pkg-title"[^>]*>/g)].map((m) => m[0]);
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
});
