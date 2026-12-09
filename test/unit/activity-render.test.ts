// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { make } from "../../src/index.js";
import { layoutActivity } from "../../src/layout/activity.js";
import { layoutDiagram } from "../../src/layout/index.js";
import { activitySchema, buildActivity } from "../../src/model/activity.js";
import { DIAGRAM_TYPES, validateDiagram } from "../../src/model/index.js";
import { renderSvg } from "../../src/render/svg.js";

// Markup pinned here (UML activity):
// - action: `<rect class="t-node-box" rx>` with rx >= 8 (rounded), title in `t-node-label`;
// - initial: `<circle class="t-state-initial">`; final: `t-state-ring` + `t-state-dot` (both exist
//   already for state diagrams); decision and merge: `<polygon class="t-node-box">`, no text;
// - flow-final: `<circle class="t-state-ring">` plus `<path class="t-flow-final-x">` (an X inside the
//   ring, as `M x y L x y M x y L x y`), no dot;
// - fork and join: `<rect class="t-node-box t-bar">` with the node's box, filled solid by the
//   stylesheet (`.t-bar { ... fill ... }`), no text;
// - object: square `<rect class="t-node-box t-object">` (no rx, or 0), name in `t-node-label`,
//   `[state]` in a `t-node-note` text;
// - partitions: lanes as in a workflow: `<g class="t-lane" data-id>` (the second one `t-lane-odd`)
//   with `t-lane-header` and a `t-lane-title`; none without partitions;
// - guards and labels: `<g class="t-edge-label">` with a `t-label-bg` rect, guard text `[text]`;
// - legend through the family legend, in this order and only for kinds present: Action,
//   Decision / merge, Fork / join, Object, Final, Flow final (initial is omitted); none for one kind.
const raw = JSON.parse(
  readFileSync(new URL("../../examples/activity.json", import.meta.url), "utf8"),
);
const build = (r: object) => buildActivity(activitySchema.parse(r)).diagram!;
const scene = await layoutActivity(build(raw));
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
const legendNames = (s: string) =>
  [...s.matchAll(/<text class="t-text t-legend-label"[^>]*><tspan[^>]*>([^<]*)</g)].map(
    (m) => m[1],
  );

describe("activity registration", () => {
  it("lists activity as a diagram type", () => {
    expect(DIAGRAM_TYPES).toContain("activity");
  });

  it("validates the example with no issues", () => {
    const r = validateDiagram(raw);
    expect(r.issues).toEqual([]);
    expect(r.diagram?.type).toBe("activity");
  });

  it("lays out through layoutDiagram", async () => {
    const { diagram: d } = validateDiagram(raw);
    const s = await layoutDiagram(d!);
    expect(s.type).toBe("activity");
    expect(s.nodes).toHaveLength(16);
    expect(s.groups).toHaveLength(2);
  });

  it("makes html from the example", async () => {
    const r = await make(raw);
    expect(r.ok).toBe(true);
    const html = (r as { html: string }).html;
    expect(html).toContain("t-bar");
    expect(html).toContain("t-lane");
  });
});

describe("activity render: shapes", () => {
  it("draws an action as a rounded card with its title", () => {
    const g = seg(svg, "place");
    expect(attr(/<rect class="t-node-box"[^>]*>/.exec(g)![0], "rx")).toBeGreaterThanOrEqual(8);
    expect(plain(g)).toBe("Place order");
  });

  it("draws initial as a filled dot and final as a ring with a dot (preserve state shapes)", () => {
    expect(seg(svg, "start")).toContain('<circle class="t-state-initial"');
    const final = seg(svg, "done");
    expect(final).toContain('<circle class="t-state-ring"');
    expect(final).toContain('<circle class="t-state-dot"');
  });

  it("draws a flow-final as a ring with an X and no dot", () => {
    const n = sceneNode("rejected");
    const g = seg(svg, "rejected");
    expect(g).toContain('<circle class="t-state-ring"');
    expect(g).not.toContain("t-state-dot");
    const x = /<path class="t-flow-final-x" d="([^"]+)"/.exec(g);
    expect(x).not.toBeNull();
    const nums = x![1]!.match(/-?\d+(\.\d+)?/g)!.map(Number);
    expect(nums).toHaveLength(8);
    nums.forEach((v, i) => {
      const [lo, size] = i % 2 === 0 ? [n.x, n.w] : [n.y, n.h];
      expect(v).toBeGreaterThanOrEqual(lo - 0.5);
      expect(v).toBeLessThanOrEqual(lo + size + 0.5);
    });
  });

  it("draws decision and merge as unlabeled diamonds (preserve)", () => {
    for (const id of ["ok", "speed", "merge"]) {
      const g = seg(svg, id);
      expect(g).toContain('<polygon class="t-node-box"');
      expect(plain(g)).toBe("");
      expect(g).not.toContain("t-node-label");
    }
  });

  it("draws fork and join as solid bars with the size of their box and no text", () => {
    for (const id of ["split", "sync"]) {
      const n = sceneNode(id);
      const g = seg(svg, id);
      const bar = /<rect class="t-node-box t-bar"[^>]*>/.exec(g)![0];
      expect(attr(bar, "width")).toBeCloseTo(n.w, 1);
      expect(attr(bar, "height")).toBeCloseTo(n.h, 1);
      expect(plain(g)).toBe("");
    }
    expect(svg).toMatch(/\.t-bar[^{]*\{[^}]*fill/);
  });

  it("draws an object as a square rectangle with its name and [state] below", () => {
    const g = seg(svg, "order");
    const body = /<rect class="t-node-box t-object"[^>]*>/.exec(g)![0];
    expect(/ rx="([^"]+)"/.exec(body)?.[1] ?? "0").toBe("0");
    expect(g).toMatch(/<text class="[^"]*t-node-label[^"]*"[^>]*>.*Order.*<\/text>/s);
    expect(g).toMatch(/<text class="[^"]*t-node-note[^"]*"[^>]*><tspan[^>]*>\[paid\]</);
  });

  it("shows no [state] line for an object without a state", async () => {
    const d = build({
      ...raw,
      nodes: raw.nodes.map((n: { id: string }) =>
        n.id === "order" ? { id: "order", label: "Order", kind: "object" } : n,
      ),
    });
    const g = seg(renderSvg(await layoutActivity(d)), "order");
    expect(g).toContain("t-object");
    expect(plain(g)).toBe("Order");
  });
});

describe("activity render: flows and partitions", () => {
  it("backs a guard as [text] and a plain label as written; unlabeled flows get none", () => {
    expect(svg.match(/<g class="t-edge-label"/g)).toHaveLength(5);
    for (const word of [
      "submit",
      "\\[in stock\\]",
      "\\[out of stock\\]",
      "\\[standard\\]",
      "\\[express\\]",
    ])
      expect(svg).toMatch(
        new RegExp(`<g class="t-edge-label"[^>]*><rect class="t-label-bg"[^]*?${word}`),
      );
  });

  it("draws partitions as lanes with header and title, the second one odd", () => {
    expect(svg.match(/<g class="t-lane(?: t-lane-odd)?" data-id=/g)).toHaveLength(2);
    expect(svg).toContain('<g class="t-lane" data-id="customer">');
    expect(svg).toContain('<g class="t-lane t-lane-odd" data-id="shop">');
    expect(plain(seg(svg, "customer"))).toBe("Customer");
    expect(plain(seg(svg, "shop"))).toBe("Shop");
    expect(seg(svg, "customer")).toContain('<rect class="t-lane-header"');
    expect(seg(svg, "customer")).toContain("t-lane-title");
  });

  it("puts the header on top for columns (down) and on the left for rows (right)", async () => {
    const header = (s: string) => /<rect class="t-lane-header"[^>]*>/.exec(seg(s, "customer"))![0];
    const g = scene.groups.find((x) => x.id === "customer")!;
    expect(attr(header(svg), "width")).toBeCloseTo(g.w, 1);
    expect(attr(header(svg), "height")).toBeLessThan(g.h);
    const right = await layoutActivity(build({ ...raw, direction: "right" }));
    const r = right.groups.find((x) => x.id === "customer")!;
    const h = header(renderSvg(right));
    expect(attr(h, "height")).toBeCloseTo(r.h, 1);
    expect(attr(h, "width")).toBeLessThan(r.w);
  });

  it("draws no lane without partitions", async () => {
    const { partitions, ...rest } = raw;
    void partitions;
    const out = renderSvg(await layoutActivity(build(rest)));
    expect(out).not.toContain('<g class="t-lane');
    expect(out).toContain("t-bar");
  });
});

describe("activity render: legend", () => {
  it("lists the kinds present in order, without initial", async () => {
    const { diagram: d } = validateDiagram(raw);
    const out = renderSvg(await layoutDiagram(d!));
    expect(out).toContain('<g class="t-legend">');
    expect(legendNames(out)).toEqual([
      "Action",
      "Decision / merge",
      "Fork / join",
      "Object",
      "Final",
      "Flow final",
    ]);
  });

  it("draws in each swatch the mark the reader sees on the diagram", async () => {
    const { diagram: d } = validateDiagram(raw);
    const out = renderSvg(await layoutDiagram(d!));
    const item = (name: string) =>
      out
        .split('<g class="t-legend-item')
        .slice(1)
        .find((i) => plain(i).endsWith(name))!;
    const attrOf = (m: string, n: string) => Number(new RegExp(` ${n}="([^"]+)"`).exec(m)![1]);
    // Tinted card, diamond and square box keep a family-colored swatch.
    for (const [name, mark] of [
      ["Action", '<rect class="t-node-box"'],
      ["Decision / merge", '<polygon class="t-node-box"'],
      ["Object", '<rect class="t-node-box t-object"'],
    ] as const) {
      const i = item(name);
      expect(i).toContain(mark);
      expect(i).toContain("t-tint");
      expect(i).not.toContain("t-legend-swatch");
    }
    expect(
      attrOf(/<rect class="t-node-box"[^>]*>/.exec(item("Action"))![0], "rx"),
    ).toBeGreaterThanOrEqual(8);
    // Fork / join: a small solid bar, not a card.
    const bar = /<rect class="t-node-box t-bar"[^>]*>/.exec(item("Fork / join"))?.[0];
    expect(bar).toBeDefined();
    expect(attrOf(bar!, "width")).toBeGreaterThan(attrOf(bar!, "height") * 2);
    expect(attrOf(bar!, "height")).toBeLessThanOrEqual(8);
    expect(item("Fork / join")).not.toContain("t-legend-swatch");
    // Final: ring + dot. Flow final: ring + X, no dot.
    expect(item("Final")).toContain('<circle class="t-state-ring"');
    expect(item("Final")).toContain('<circle class="t-state-dot"');
    expect(item("Final")).not.toContain("t-legend-swatch");
    expect(item("Flow final")).toContain('<circle class="t-state-ring"');
    expect(item("Flow final")).toContain('<path class="t-flow-final-x"');
    expect(item("Flow final")).not.toContain("t-state-dot");
    expect(item("Flow final")).not.toContain("t-legend-swatch");
    // Initial stays out of the legend.
    expect(out.slice(out.indexOf('<g class="t-legend">'))).not.toContain("t-state-initial");
  });

  it("lists only the kinds present", async () => {
    const { diagram: d } = validateDiagram({
      type: "activity",
      title: "t",
      nodes: [
        { id: "s", kind: "initial" },
        { id: "a", label: "A", kind: "action" },
        { id: "e", kind: "final" },
      ],
      flows: ["s -> a", "a -> e"],
    });
    expect(legendNames(renderSvg(await layoutDiagram(d!)))).toEqual(["Action", "Final"]);
  });

  it("adds no legend when every node is an action", async () => {
    const { diagram: d } = validateDiagram({
      type: "activity",
      title: "t",
      nodes: [
        { id: "a", label: "A", kind: "action" },
        { id: "b", label: "B", kind: "action" },
      ],
      flows: ["a -> b"],
    });
    expect((await layoutDiagram(d!)).legend).toBeUndefined();
  });
});

describe("activity nodes in the viewer", () => {
  it("gives actions and objects a .t-node-label and nothing else", async () => {
    const r = await make(raw);
    expect(r.ok).toBe(true);
    const html = (r as { html: string }).html;
    const label = (id: string) =>
      /<text class="[^"]*t-node-label[^"]*"[^>]*>(.*?)<\/text>/s.exec(seg(html, id));
    expect(plain(label("place")![1]!)).toBe("Place order");
    expect(plain(label("order")![1]!)).toBe("Order");
    for (const id of ["start", "ok", "split", "sync", "merge", "done", "rejected"])
      expect(label(id)).toBeNull();
  });
});
