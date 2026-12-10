// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { layoutDiagram } from "../../src/layout/index.js";
import { layoutUseCase } from "../../src/layout/use-case.js";
import { buildUseCase, useCaseSchema } from "../../src/model/use-case.js";
import { renderSvg } from "../../src/render/svg.js";

// Class names pinned here: actors draw `t-actor-head` (circle) + `t-actor-body` (path) and their
// name as a text; use cases draw `t-usecase` (ellipse); relations reuse the class markers
// `t-rel-association`, `t-rel-dependency` (dashed, open head) and `t-rel-generalization`
// (hollow triangle); an edge label is `<g class="t-edge-label">` with a `t-label-bg` rect behind it.
const raw = JSON.parse(
  readFileSync(new URL("../../examples/use-case.json", import.meta.url), "utf8"),
);
const { diagram } = buildUseCase(useCaseSchema.parse(raw));
const svg = renderSvg(await layoutUseCase(diagram!));
// Labels may wrap into several <tspan> lines; compare the text without tags.
const plain = svg.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const edges = (kind: string) =>
  [...svg.matchAll(/<path class="t-edge t-rel t-rel-([a-z]+)"[^>]*>/g)]
    .filter((m) => m[1] === kind)
    .map((m) => m[0]);

describe("use-case render", () => {
  it("draws each actor as a stick figure with its name", () => {
    expect(svg.match(/<circle class="t-actor-head"/g)).toHaveLength(3);
    expect(svg.match(/<path class="t-actor-body"/g)).toHaveLength(3);
    for (const name of ["Customer", "Member", "Payment provider"]) expect(plain).toContain(name);
  });

  it("draws each use case as an ellipse with its label", () => {
    expect(svg.match(/<ellipse class="[^"]*t-usecase[^"]*"/g)).toHaveLength(5);
    for (const l of ["Browse catalog", "Check out", "Pay", "Apply coupon", "View order history"])
      expect(plain).toContain(l);
  });

  it("draws the system boundary as a group titled Shop", () => {
    expect(svg).toMatch(
      /<g class="t-group" data-id="[^"]*">[^]*?class="t-text t-group-title"[^]*?>Shop</,
    );
    expect(svg.match(/class="t-group"/g)).toHaveLength(1);
  });

  it("draws association lines with no arrowhead", () => {
    const lines = edges("association");
    expect(lines).toHaveLength(4);
    for (const l of lines) expect(l).not.toContain("marker-end");
  });

  it("draws include and extend as open-arrow dependencies with a backed label", () => {
    const lines = edges("dependency");
    expect(lines).toHaveLength(2);
    for (const l of lines) expect(l).toContain('marker-end="url(#t-rel-dependency)"');
    expect(svg).toContain('<path class="t-relm t-relm-dependency"');
    for (const word of ["include", "extend"])
      expect(svg).toMatch(
        new RegExp(`<g class="t-edge-label"[^>]*><rect class="t-label-bg"[^]*?«${word}»`),
      );
  });

  it("ends a generalization in a hollow triangle", () => {
    const lines = edges("generalization");
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('marker-end="url(#t-rel-generalization)"');
    expect(svg).toContain('<path class="t-relm t-relm-generalization"');
  });

  it("adds no legend: the «include» / «extend» labels explain the lines (D10)", async () => {
    expect((await layoutDiagram(diagram!)).legend).toBeUndefined();
  });
});
