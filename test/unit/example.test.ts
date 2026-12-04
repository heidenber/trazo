// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { layoutDiagram } from "../../src/layout/index.js";
import { make } from "../../src/index.js";
import { validateDiagram } from "../../src/model/index.js";
import { renderSvg } from "../../src/render/svg.js";

const text = readFileSync(new URL("../../examples/architecture.json", import.meta.url), "utf8");

describe("examples/architecture.json", () => {
  it("validates with no issues", () => {
    const { issues } = validateDiagram(JSON.parse(text));
    expect(issues).toEqual([]);
  });

  it("renders the expected SVG", async () => {
    const { diagram } = validateDiagram(JSON.parse(text));
    const svg = renderSvg(await layoutDiagram(diagram!));
    await expect(svg).toMatchFileSnapshot("../__snapshots__/architecture.svg");
  });

  it("makes byte-identical html twice and stays small", async () => {
    const first = await make(text);
    const second = await make(text);
    expect(first.ok).toBe(true);
    expect(first.html).toBe(second.html);
    expect(Buffer.byteLength(first.html!)).toBeLessThan(300 * 1024);
  });
});

const workflowText = readFileSync(new URL("../../examples/workflow.json", import.meta.url), "utf8");

describe("examples/workflow.json", () => {
  it("validates with no issues", () => {
    const { issues } = validateDiagram(JSON.parse(workflowText));
    expect(issues).toEqual([]);
  });

  it("renders the expected SVG", async () => {
    const { diagram } = validateDiagram(JSON.parse(workflowText));
    const svg = renderSvg(await layoutDiagram(diagram!));
    await expect(svg).toMatchFileSnapshot("../__snapshots__/workflow.svg");
  });

  it("makes byte-identical html twice and stays small", async () => {
    const first = await make(workflowText);
    const second = await make(workflowText);
    expect(first.ok).toBe(true);
    expect(first.html).toBe(second.html);
    expect(Buffer.byteLength(first.html!)).toBeLessThan(300 * 1024);
  });
});

const erdText = readFileSync(new URL("../../examples/erd.json", import.meta.url), "utf8");

describe("examples/erd.json", () => {
  it("validates with no issues", () => {
    const { issues } = validateDiagram(JSON.parse(erdText));
    expect(issues).toEqual([]);
  });

  it("renders the expected SVG", async () => {
    const { diagram } = validateDiagram(JSON.parse(erdText));
    const svg = renderSvg(await layoutDiagram(diagram!));
    await expect(svg).toMatchFileSnapshot("../__snapshots__/erd.svg");
  });

  it("makes byte-identical html twice and stays small", async () => {
    const first = await make(erdText);
    const second = await make(erdText);
    expect(first.ok).toBe(true);
    expect(first.html).toBe(second.html);
    expect(Buffer.byteLength(first.html!)).toBeLessThan(300 * 1024);
  });
});

const sequenceText = readFileSync(new URL("../../examples/sequence.json", import.meta.url), "utf8");

describe("examples/sequence.json", () => {
  it("validates with no issues", () => {
    const { issues } = validateDiagram(JSON.parse(sequenceText));
    expect(issues).toEqual([]);
  });

  it("renders the expected SVG", async () => {
    const { diagram } = validateDiagram(JSON.parse(sequenceText));
    const svg = renderSvg(await layoutDiagram(diagram!));
    await expect(svg).toMatchFileSnapshot("../__snapshots__/sequence.svg");
  });

  it("makes byte-identical html twice and stays small", async () => {
    const first = await make(sequenceText);
    const second = await make(sequenceText);
    expect(first.ok).toBe(true);
    expect(first.html).toBe(second.html);
    expect(Buffer.byteLength(first.html!)).toBeLessThan(300 * 1024);
  });
});

const chenText = readFileSync(new URL("../../examples/chen.json", import.meta.url), "utf8");

describe("examples/chen.json", () => {
  it("validates with no issues", () => {
    const { issues } = validateDiagram(JSON.parse(chenText));
    expect(issues).toEqual([]);
  });

  it("renders the expected SVG", async () => {
    const { diagram } = validateDiagram(JSON.parse(chenText));
    const svg = renderSvg(await layoutDiagram(diagram!));
    await expect(svg).toMatchFileSnapshot("../__snapshots__/chen.svg");
  });

  it("makes byte-identical html twice and stays small", async () => {
    const first = await make(chenText);
    const second = await make(chenText);
    expect(first.ok).toBe(true);
    expect(first.html).toBe(second.html);
    expect(Buffer.byteLength(first.html!)).toBeLessThan(300 * 1024);
  });
});

const stateText = readFileSync(new URL("../../examples/state.json", import.meta.url), "utf8");

describe("examples/state.json", () => {
  it("validates with no issues", () => {
    const { issues } = validateDiagram(JSON.parse(stateText));
    expect(issues).toEqual([]);
  });

  it("renders the expected SVG", async () => {
    const { diagram } = validateDiagram(JSON.parse(stateText));
    const svg = renderSvg(await layoutDiagram(diagram!));
    await expect(svg).toMatchFileSnapshot("../__snapshots__/state.svg");
  });

  it("makes byte-identical html twice and stays small", async () => {
    const first = await make(stateText);
    const second = await make(stateText);
    expect(first.ok).toBe(true);
    expect(first.html).toBe(second.html);
    expect(Buffer.byteLength(first.html!)).toBeLessThan(300 * 1024);
  });
});

const classText = readFileSync(new URL("../../examples/class.json", import.meta.url), "utf8");

describe("examples/class.json", () => {
  it("validates with no issues", () => {
    const { issues } = validateDiagram(
      JSON.parse(readFileSync(new URL("../../examples/class.json", import.meta.url), "utf8")),
    );
    expect(issues).toEqual([]);
  });

  it("renders the expected SVG", async () => {
    const { diagram } = validateDiagram(JSON.parse(classText));
    const svg = renderSvg(await layoutDiagram(diagram!));
    await expect(svg).toMatchFileSnapshot("../__snapshots__/class.svg");
  });

  it("makes byte-identical html twice and stays small", async () => {
    const first = await make(classText);
    const second = await make(classText);
    expect(first.ok).toBe(true);
    expect(first.html).toBe(second.html);
    expect(Buffer.byteLength(first.html!)).toBeLessThan(300 * 1024);
  });
});

const componentText = readFileSync(
  new URL("../../examples/component.json", import.meta.url),
  "utf8",
);

describe("examples/component.json", () => {
  it("validates with no issues", () => {
    expect(validateDiagram(JSON.parse(componentText)).issues).toEqual([]);
  });

  it("renders the expected SVG with one port marker per interface", async () => {
    const { diagram } = validateDiagram(JSON.parse(componentText));
    const svg = renderSvg(await layoutDiagram(diagram!));
    await expect(svg).toMatchFileSnapshot("../__snapshots__/component.svg");
    expect(svg.match(/t-port-provided"/g)).toHaveLength(4);
    expect(svg.match(/t-port-required"/g)).toHaveLength(4);
  });

  it("makes byte-identical html twice and stays small", async () => {
    const first = await make(componentText);
    const second = await make(componentText);
    expect(first.ok).toBe(true);
    expect(first.html).toBe(second.html);
    expect(Buffer.byteLength(first.html!)).toBeLessThan(300 * 1024);
  });
});
