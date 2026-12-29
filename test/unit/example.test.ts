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

const deploymentText = readFileSync(
  new URL("../../examples/deployment.json", import.meta.url),
  "utf8",
);

describe("examples/deployment.json", () => {
  it("validates with no issues", () => {
    expect(validateDiagram(JSON.parse(deploymentText)).issues).toEqual([]);
  });

  it("renders the expected SVG with every container, chip and artifact", async () => {
    const { diagram } = validateDiagram(JSON.parse(deploymentText));
    const scene = await layoutDiagram(diagram!);
    const svg = renderSvg(scene);
    await expect(svg).toMatchFileSnapshot("../__snapshots__/deployment.svg");
    // Containers app and db, each with its title and a kind chip in the header band.
    expect(svg.match(/class="t-group t-dnode"/g)).toHaveLength(2);
    for (const id of ["app", "db"]) {
      const g = scene.groups.find((x) => x.id === id)!;
      const chip = new RegExp(`data-id="${id}"[^]*?class="t-chip" x="[0-9.]+" y="([0-9.]+)"`).exec(
        svg,
      )!;
      expect(Number(chip[1])).toBeCloseTo(g.y + (g.header! - 30) / 2, 1);
    }
    expect(svg.match(/t-icon-device"/g)).toHaveLength(3);
    expect(svg.match(/t-icon-executionEnvironment"/g)).toHaveLength(2);
    expect(svg.match(/class="t-text t-node-note t-artifact"/g)).toHaveLength(3);
    for (const name of ["shop.war", "orders.jar", "orders.sql"]) expect(svg).toContain(`>${name}<`);
  });

  it("makes byte-identical html twice and stays small", async () => {
    const first = await make(deploymentText);
    const second = await make(deploymentText);
    expect(first.ok).toBe(true);
    expect(first.html).toBe(second.html);
    expect(Buffer.byteLength(first.html!)).toBeLessThan(300 * 1024);
  });
});

const dfdText = readFileSync(new URL("../../examples/dfd.json", import.meta.url), "utf8");

describe("examples/dfd.json", () => {
  it("validates with no issues", () => {
    expect(validateDiagram(JSON.parse(dfdText)).issues).toEqual([]);
  });

  it("renders the expected SVG with every shape, number and the boundary", async () => {
    const { diagram } = validateDiagram(JSON.parse(dfdText));
    const svg = renderSvg(await layoutDiagram(diagram!));
    await expect(svg).toMatchFileSnapshot("../__snapshots__/dfd.svg");
    expect(svg.match(/class="t-text t-dfd-number"/g)).toHaveLength(3);
    expect(svg.match(/class="t-node-box t-dfd-store"/g)).toHaveLength(1);
    expect(svg.match(/class="t-group t-boundary"/g)).toHaveLength(1);
  });

  it("makes byte-identical html twice and stays small", async () => {
    const first = await make(dfdText);
    const second = await make(dfdText);
    expect(first.ok).toBe(true);
    expect(first.html).toBe(second.html);
    expect(Buffer.byteLength(first.html!)).toBeLessThan(300 * 1024);
  });
});

const useCaseText = readFileSync(new URL("../../examples/use-case.json", import.meta.url), "utf8");

describe("examples/use-case.json", () => {
  it("validates with no issues", () => {
    expect(validateDiagram(JSON.parse(useCaseText)).issues).toEqual([]);
  });

  it("renders the expected SVG with its actors, use cases and boundary", async () => {
    const { diagram } = validateDiagram(JSON.parse(useCaseText));
    const svg = renderSvg(await layoutDiagram(diagram!));
    await expect(svg).toMatchFileSnapshot("../__snapshots__/use-case.svg");
    expect(svg.match(/class="t-actor-head"/g)).toHaveLength(3);
    expect(svg.match(/<ellipse class="[^"]*t-usecase/g)).toHaveLength(5);
    expect(svg.match(/class="t-group"/g)).toHaveLength(1);
  });

  it("makes byte-identical html twice and stays small", async () => {
    const first = await make(useCaseText);
    const second = await make(useCaseText);
    expect(first.ok).toBe(true);
    expect(first.html).toBe(second.html);
    expect(Buffer.byteLength(first.html!)).toBeLessThan(300 * 1024);
  });
});

const packageText = readFileSync(new URL("../../examples/package.json", import.meta.url), "utf8");

describe("examples/package.json", () => {
  it("validates with no issues", () => {
    expect(validateDiagram(JSON.parse(packageText)).issues).toEqual([]);
  });

  it("renders the expected SVG with its folders", async () => {
    const { diagram } = validateDiagram(JSON.parse(packageText));
    const svg = renderSvg(await layoutDiagram(diagram!));
    await expect(svg).toMatchFileSnapshot("../__snapshots__/package.svg");
    expect(svg.match(/<rect class="t-pkg-tab"/g)).toHaveLength(5);
    expect(svg.match(/<rect class="t-pkg-body"/g)).toHaveLength(5);
  });

  it("makes byte-identical html twice and stays small", async () => {
    const first = await make(packageText);
    const second = await make(packageText);
    expect(first.ok).toBe(true);
    expect(first.html).toBe(second.html);
    expect(Buffer.byteLength(first.html!)).toBeLessThan(300 * 1024);
  });
});

const activityText = readFileSync(new URL("../../examples/activity.json", import.meta.url), "utf8");

describe("examples/activity.json", () => {
  it("validates with no issues", () => {
    expect(validateDiagram(JSON.parse(activityText)).issues).toEqual([]);
  });

  it("renders the expected SVG with every kind, the lanes and the legend", async () => {
    const { diagram } = validateDiagram(JSON.parse(activityText));
    const svg = renderSvg(await layoutDiagram(diagram!));
    await expect(svg).toMatchFileSnapshot("../__snapshots__/activity.svg");
    // The legend repeats one mark per kind; count the nodes only.
    const diagramOnly = svg.slice(0, svg.indexOf('<g class="t-legend">'));
    expect(diagramOnly.match(/class="t-node-box t-bar"/g)).toHaveLength(2);
    expect(diagramOnly.match(/class="t-node-box t-object"/g)).toHaveLength(1);
    expect(diagramOnly.match(/class="t-flow-final-x"/g)).toHaveLength(1);
    expect(svg.match(/<g class="t-lane/g)).toHaveLength(2);
    expect(svg).toContain('<g class="t-legend">');
  });

  it("makes byte-identical html twice and stays small", async () => {
    const first = await make(activityText);
    const second = await make(activityText);
    expect(first.ok).toBe(true);
    expect(first.html).toBe(second.html);
    expect(Buffer.byteLength(first.html!)).toBeLessThan(300 * 1024);
  });
});

const objectText = readFileSync(new URL("../../examples/object.json", import.meta.url), "utf8");

describe("examples/object.json", () => {
  it("validates with no issues", () => {
    expect(validateDiagram(JSON.parse(objectText)).issues).toEqual([]);
  });

  it("renders the expected SVG with underlined headers, slot rows and no legend", async () => {
    const { diagram } = validateDiagram(JSON.parse(objectText));
    const svg = renderSvg(await layoutDiagram(diagram!));
    await expect(svg).toMatchFileSnapshot("../__snapshots__/object.svg");
    expect(svg.match(/class="t-text t-class-member"/g)).toHaveLength(8);
    expect(svg).not.toContain('<g class="t-legend">');
  });

  it("makes byte-identical html twice and stays small", async () => {
    const first = await make(objectText);
    const second = await make(objectText);
    expect(first.ok).toBe(true);
    expect(first.html).toBe(second.html);
    expect(Buffer.byteLength(first.html!)).toBeLessThan(300 * 1024);
  });
});

const moduleGraphText = readFileSync(
  new URL("../../examples/module-graph.json", import.meta.url),
  "utf8",
);

describe("examples/module-graph.json", () => {
  it("validates with only the import-cycle warning", () => {
    const { issues } = validateDiagram(JSON.parse(moduleGraphText));
    expect(issues.map((i) => [i.code, i.severity])).toEqual([
      ["module-graph/import-cycle", "warning"],
    ]);
  });

  it("renders the expected SVG: 4 cards, 2 groups, 2 cycle cards, 2 cycle edges, a two-item legend", async () => {
    const { diagram } = validateDiagram(JSON.parse(moduleGraphText));
    const svg = renderSvg(await layoutDiagram(diagram!));
    await expect(svg).toMatchFileSnapshot("../__snapshots__/module-graph.svg");
    expect(svg.match(/<g class="t-node[^"]*" data-id=/g)).toHaveLength(4);
    expect(svg.match(/<g class="t-node[^"]*t-cycle[^"]*" data-id=/g)).toHaveLength(2);
    expect(svg.match(/<path class="t-edge[^"]*t-cycle/g)).toHaveLength(2);
    expect(svg).toContain('<g class="t-legend">');
  });

  it("makes byte-identical html twice and stays small", async () => {
    const first = await make(moduleGraphText);
    const second = await make(moduleGraphText);
    expect(first.ok).toBe(true);
    expect(first.html).toBe(second.html);
    expect(Buffer.byteLength(first.html!)).toBeLessThan(300 * 1024);
  });
});

const orgChartText = readFileSync(
  new URL("../../examples/org-chart.json", import.meta.url),
  "utf8",
);

describe("examples/org-chart.json", () => {
  it("has 6 to 10 people and one dotted line", () => {
    const raw = JSON.parse(orgChartText);
    let people = 0;
    const count = (p: { children?: unknown[] }): void => {
      people++;
      (p.children ?? []).forEach((c) => count(c as { children?: unknown[] }));
    };
    count(raw.root);
    expect(people).toBeGreaterThanOrEqual(6);
    expect(people).toBeLessThanOrEqual(10);
    expect(raw.dotted).toHaveLength(1);
  });

  it("validates with no issues", () => {
    expect(validateDiagram(JSON.parse(orgChartText)).issues).toEqual([]);
  });

  it("renders the expected SVG: 9 cards, 8 reporting lines, 1 dotted line, no legend", async () => {
    const { diagram } = validateDiagram(JSON.parse(orgChartText));
    expect(diagram, "org-chart is not registered").toBeDefined();
    const svg = renderSvg(await layoutDiagram(diagram!));
    expect(svg.match(/<g class="t-node[^"]*" data-id=/g)).toHaveLength(9);
    expect(svg.match(/<path class="t-edge[^"]*t-dotted/g)).toHaveLength(1);
    expect(svg.match(/<path class="t-edge/g)).toHaveLength(9);
    expect(svg).not.toContain('<g class="t-legend">');
    await expect(svg).toMatchFileSnapshot("../__snapshots__/org-chart.svg");
  });

  it("makes byte-identical html twice and stays small", async () => {
    const first = await make(orgChartText);
    const second = await make(orgChartText);
    expect(first.ok).toBe(true);
    expect(first.html).toBe(second.html);
    expect(Buffer.byteLength(first.html!)).toBeLessThan(300 * 1024);
  });
});

const wbsText = readFileSync(new URL("../../examples/wbs.json", import.meta.url), "utf8");

describe("examples/wbs.json", () => {
  it("has 8 to 14 elements over 3 levels", () => {
    const raw = JSON.parse(wbsText);
    let count = 0;
    const levels = (p: { children?: unknown[] }): number => {
      count++;
      return (
        1 + Math.max(0, ...(p.children ?? []).map((c) => levels(c as { children?: unknown[] })))
      );
    };
    expect(levels(raw.root)).toBe(3);
    expect(count).toBeGreaterThanOrEqual(8);
    expect(count).toBeLessThanOrEqual(14);
  });

  it("validates with no issues", () => {
    expect(validateDiagram(JSON.parse(wbsText)).issues).toEqual([]);
  });

  it("renders 11 cards, 10 connectors, 7 work-package bars, no legend", async () => {
    const { diagram } = validateDiagram(JSON.parse(wbsText));
    expect(diagram, "wbs is not registered").toBeDefined();
    const svg = renderSvg(await layoutDiagram(diagram!));
    expect(svg.match(/<g class="t-node[^"]*" data-id=/g)).toHaveLength(11);
    expect(svg.match(/<path class="t-edge/g)).toHaveLength(10);
    expect(svg.match(/class="t-wbs-bar"/g)).toHaveLength(7);
    expect(svg).not.toContain('<g class="t-legend">');
    await expect(svg).toMatchFileSnapshot("../__snapshots__/wbs.svg");
  });

  it("makes byte-identical html twice and stays small", async () => {
    const first = await make(wbsText);
    const second = await make(wbsText);
    expect(first.ok).toBe(true);
    expect(first.html).toBe(second.html);
    expect(Buffer.byteLength(first.html!)).toBeLessThan(300 * 1024);
  });
});

const attackText = readFileSync(
  new URL("../../examples/attack-tree.json", import.meta.url),
  "utf8",
);

describe("examples/attack-tree.json", () => {
  it("has 8 to 14 goals over 3 levels, an AND, and two leaves with cost and likelihood", () => {
    const raw = JSON.parse(attackText);
    let count = 0;
    let ands = 0;
    let measured = 0;
    const levels = (p: any): number => {
      count++;
      if (p.refine === "and") ands++;
      if (!p.children && p.cost && p.likelihood) measured++;
      return 1 + Math.max(0, ...(p.children ?? []).map(levels));
    };
    expect(levels(raw.root)).toBe(3);
    expect(count).toBeGreaterThanOrEqual(8);
    expect(count).toBeLessThanOrEqual(14);
    expect(ands).toBeGreaterThanOrEqual(1);
    expect(measured).toBeGreaterThanOrEqual(2);
  });

  it("validates with no issues", () => {
    expect(validateDiagram(JSON.parse(attackText)).issues).toEqual([]);
  });

  it("renders 13 cards, 12 connectors, 2 AND arcs, 7 subtitles and the legend", async () => {
    const { diagram } = validateDiagram(JSON.parse(attackText));
    expect(diagram, "attack-tree is not registered").toBeDefined();
    const svg = renderSvg(await layoutDiagram(diagram!));
    expect(svg.match(/<g class="t-node[^"]*" data-id=/g)).toHaveLength(13);
    expect(svg.match(/<path class="t-edge/g)).toHaveLength(12);
    expect(svg.match(/<path class="t-and-arc" data-id=/g)).toHaveLength(2);
    expect(svg.match(/class="[^"]*t-node-note/g)).toHaveLength(7);
    expect(svg).toContain('<g class="t-legend">');
    await expect(svg).toMatchFileSnapshot("../__snapshots__/attack-tree.svg");
  });

  it("makes byte-identical html twice and stays small", async () => {
    const first = await make(attackText);
    const second = await make(attackText);
    expect(first.ok).toBe(true);
    expect(first.html).toBe(second.html);
    expect(Buffer.byteLength(first.html!)).toBeLessThan(300 * 1024);
  });
});

const faultText = readFileSync(new URL("../../examples/fault-tree.json", import.meta.url), "utf8");

describe("examples/fault-tree.json", () => {
  it("has 8 to 14 events over 3 levels, all three gates, both leaf kinds and some probabilities", () => {
    const raw = JSON.parse(faultText);
    let count = 0;
    let basic = 0;
    let undeveloped = 0;
    let probs = 0;
    const gates = new Set<string>();
    const levels = (p: any): number => {
      count++;
      if (p.gate) gates.add(p.gate);
      if (p.kind === "basic") basic++;
      if (p.kind === "undeveloped") undeveloped++;
      if (p.kind === "basic" && p.probability) probs++;
      return 1 + Math.max(0, ...(p.children ?? []).map(levels));
    };
    expect(levels(raw.root)).toBe(3);
    expect(count).toBeGreaterThanOrEqual(8);
    expect(count).toBeLessThanOrEqual(14);
    expect([...gates].sort()).toEqual(["and", "or", "xor"]);
    expect(basic).toBeGreaterThanOrEqual(1);
    expect(undeveloped).toBeGreaterThanOrEqual(1);
    expect(probs).toBeGreaterThanOrEqual(2);
  });

  it("validates with no issues", () => {
    expect(validateDiagram(JSON.parse(faultText)).issues).toEqual([]);
  });

  it("renders 11 events, 10 connectors, 4 gates, 4 probabilities and the legend", async () => {
    const { diagram } = validateDiagram(JSON.parse(faultText));
    expect(diagram, "fault-tree is not registered").toBeDefined();
    const svg = renderSvg(await layoutDiagram(diagram!));
    expect(svg.match(/<g class="t-node[^"]*" data-id=/g)).toHaveLength(11);
    expect(svg.match(/<path class="t-edge/g)).toHaveLength(10);
    expect(svg.match(/<path class="t-gate t-gate-(and|or|xor)" data-id=/g)).toHaveLength(4);
    expect(svg.match(/class="[^"]*t-node-note/g)).toHaveLength(4);
    expect(svg).toContain('<g class="t-legend">');
    await expect(svg).toMatchFileSnapshot("../__snapshots__/fault-tree.svg");
  });

  it("makes byte-identical html twice and stays small", async () => {
    const first = await make(faultText);
    const second = await make(faultText);
    expect(first.ok).toBe(true);
    expect(first.html).toBe(second.html);
    expect(Buffer.byteLength(first.html!)).toBeLessThan(300 * 1024);
  });
});

const decisionText = readFileSync(
  new URL("../../examples/decision-tree.json", import.meta.url),
  "utf8",
);

describe("examples/decision-tree.json", () => {
  it("has 8 to 14 nodes over 3 levels, all three kinds, branch labels and outcome values", () => {
    const raw = JSON.parse(decisionText);
    let count = 0;
    let edges = 0;
    let values = 0;
    const kinds = new Set<string>();
    const levels = (p: any): number => {
      count++;
      kinds.add(p.kind);
      if (p.edge) edges++;
      if (p.kind === "outcome" && p.value) values++;
      return 1 + Math.max(0, ...(p.children ?? []).map(levels));
    };
    expect(raw.root.kind).toBe("decision");
    expect(levels(raw.root)).toBe(3);
    expect(count).toBeGreaterThanOrEqual(8);
    expect(count).toBeLessThanOrEqual(14);
    expect([...kinds].sort()).toEqual(["chance", "decision", "outcome"]);
    expect(edges).toBe(count - 1);
    expect(values).toBeGreaterThanOrEqual(3);
  });

  it("validates with no issues", () => {
    expect(validateDiagram(JSON.parse(decisionText)).issues).toEqual([]);
  });

  it("renders 9 nodes, 8 connectors, 8 branch labels, 6 values and the legend", async () => {
    const { diagram } = validateDiagram(JSON.parse(decisionText));
    expect(diagram, "decision-tree is not registered").toBeDefined();
    const svg = renderSvg(await layoutDiagram(diagram!));
    expect(svg.match(/<g class="t-node[^"]*" data-id=/g)).toHaveLength(9);
    expect(svg.match(/<path class="t-edge/g)).toHaveLength(8);
    expect(svg.match(/<g class="t-edge-label"/g)).toHaveLength(8);
    expect(svg.match(/class="[^"]*t-node-note/g)).toHaveLength(6);
    expect(svg).toContain('<g class="t-legend">');
    await expect(svg).toMatchFileSnapshot("../__snapshots__/decision-tree.svg");
  });

  it("makes byte-identical html twice and stays small", async () => {
    const first = await make(decisionText);
    const second = await make(decisionText);
    expect(first.ok).toBe(true);
    expect(first.html).toBe(second.html);
    expect(Buffer.byteLength(first.html!)).toBeLessThan(300 * 1024);
  });
});

const documentText = readFileSync(
  new URL("../../examples/document-schema.json", import.meta.url),
  "utf8",
);

describe("examples/document-schema.json", () => {
  it("has 5 to 8 objects over 3 levels, required and optional fields, an array and one ref", () => {
    const raw = JSON.parse(documentText);
    let count = 0;
    let required = 0;
    let optional = 0;
    let refs = 0;
    let arrays = 0;
    const levels = (p: any): number => {
      count++;
      for (const f of p.fields ?? []) {
        if (f.required) required++;
        else optional++;
        if (f.ref) refs++;
        if (f.type === "array") arrays++;
      }
      return 1 + Math.max(0, ...(p.children ?? []).map(levels));
    };
    expect(levels(raw.root)).toBe(3);
    expect(count).toBeGreaterThanOrEqual(5);
    expect(count).toBeLessThanOrEqual(8);
    expect(required).toBeGreaterThan(0);
    expect(optional).toBeGreaterThan(0);
    expect(arrays).toBeGreaterThanOrEqual(1);
    expect(refs).toBe(1);
  });

  it("validates with no issues", () => {
    expect(validateDiagram(JSON.parse(documentText)).issues).toEqual([]);
  });

  it("renders 6 cards, 23 rows, 5 connectors and 1 dashed ref, with no legend", async () => {
    const { diagram } = validateDiagram(JSON.parse(documentText));
    expect(diagram, "document-schema is not registered").toBeDefined();
    const svg = renderSvg(await layoutDiagram(diagram!));
    expect(svg.match(/<g class="t-node[^"]*" data-id=/g)).toHaveLength(6);
    expect(svg.match(/<line class="t-row"/g)).toHaveLength(23);
    expect(svg.match(/<path class="t-edge[^"]*"/g)).toHaveLength(6);
    expect(svg.match(/<path class="t-edge[^"]*t-dotted/g)).toHaveLength(1);
    expect(svg).not.toContain('<g class="t-legend">');
    await expect(svg).toMatchFileSnapshot("../__snapshots__/document-schema.svg");
  });

  it("makes byte-identical html twice and stays small", async () => {
    const first = await make(documentText);
    const second = await make(documentText);
    expect(first.ok).toBe(true);
    expect(first.html).toBe(second.html);
    expect(Buffer.byteLength(first.html!)).toBeLessThan(300 * 1024);
  });
});

const mindMapText = readFileSync(new URL("../../examples/mind-map.json", import.meta.url), "utf8");

describe("examples/mind-map.json", () => {
  it("has 5 to 6 first-level branches, 2 to 3 levels below the root and 16 to 24 topics", () => {
    const raw = JSON.parse(mindMapText);
    let count = 0;
    const levels = (p: any): number => {
      count++;
      return 1 + Math.max(0, ...(p.children ?? []).map(levels));
    };
    const below = levels(raw.root) - 1;
    expect(raw.root.children.length).toBeGreaterThanOrEqual(5);
    expect(raw.root.children.length).toBeLessThanOrEqual(6);
    expect(below).toBeGreaterThanOrEqual(2);
    expect(below).toBeLessThanOrEqual(3);
    expect(count).toBeGreaterThanOrEqual(16);
    expect(count).toBeLessThanOrEqual(24);
  });

  it("validates with no issues", () => {
    expect(validateDiagram(JSON.parse(mindMapText)).issues).toEqual([]);
  });

  it("renders 23 topics and 22 curved branches, with no legend", async () => {
    const { diagram } = validateDiagram(JSON.parse(mindMapText));
    expect(diagram, "mind-map is not registered").toBeDefined();
    const svg = renderSvg(await layoutDiagram(diagram!));
    expect(svg.match(/<g class="t-node[^"]*" data-id=/g)).toHaveLength(23);
    expect(svg.match(/<path class="t-edge[^"]*"/g)).toHaveLength(22);
    expect(svg).not.toContain('<g class="t-legend">');
    await expect(svg).toMatchFileSnapshot("../__snapshots__/mind-map.svg");
  });

  it("makes byte-identical html twice and stays small", async () => {
    const first = await make(mindMapText);
    const second = await make(mindMapText);
    expect(first.ok).toBe(true);
    expect(first.html).toBe(second.html);
    expect(Buffer.byteLength(first.html!)).toBeLessThan(300 * 1024);
  });
});
