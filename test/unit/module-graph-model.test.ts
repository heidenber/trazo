// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { describe, expect, it } from "vitest";
import { buildModuleGraph, moduleGraphSchema } from "../../src/model/module-graph.js";
import { fromZod } from "../../src/model/common.js";
import type { Issue } from "../../src/validate/issues.js";

function run(raw: unknown) {
  const parsed = moduleGraphSchema.safeParse(raw, { reportInput: true });
  if (!parsed.success) return { issues: fromZod(parsed.error, moduleGraphSchema) };
  return buildModuleGraph(parsed.data) as { diagram?: any; issues: Issue[] };
}

// The approved design example (odd/trazo/t5-module-graph-design.md section 3).
const base = {
  type: "module-graph",
  title: "Shop imports",
  direction: "down",
  modules: [
    { id: "web", label: "web/app", imports: ["orders", "util"], group: "ui" },
    { id: "orders", label: "domain/orders", imports: ["billing", "util"], group: "domain" },
    {
      id: "billing",
      label: "domain/billing",
      imports: ["orders", "util"],
      note: "Reads order totals",
      group: "domain",
    },
    { id: "util", label: "shared/util" },
  ],
  groups: [
    { id: "ui", label: "UI" },
    { id: "domain", label: "Domain" },
  ],
};

const m = (id: string, imports?: string[]) => ({ id, ...(imports ? { imports } : {}) });
const withModules = (modules: unknown[], rest: Record<string, unknown> = {}) => ({
  type: "module-graph",
  title: "T",
  modules,
  ...rest,
});

function only(raw: unknown): Issue {
  const { diagram, issues } = run(raw);
  expect(issues).toHaveLength(1);
  expect(diagram).toBeUndefined();
  return issues[0]!;
}

const cycleIssue = (path: string, chain: string): Issue => ({
  severity: "warning",
  code: "module-graph/import-cycle",
  path,
  message: `modules import each other: ${chain}`,
  hint: "break the loop or merge the modules",
});

describe("module-graph: valid input", () => {
  it("applies defaults", () => {
    const { diagram, issues } = run({
      type: "module-graph",
      title: "T",
      modules: [{ id: "a" }, { id: "b", label: "B", note: "n", source: "b/index.ts" }],
    });
    expect(issues).toEqual([]);
    expect(diagram).toEqual({
      type: "module-graph",
      title: "T",
      theme: "light",
      direction: "down",
      modules: [
        { id: "a", label: "a" },
        { id: "b", label: "B", note: "n", source: "b/index.ts" },
      ],
      groups: [],
      imports: [],
      cycles: [],
    });
  });

  it("normalizes the design example: groups, imports in declaration order, one cycle", () => {
    const { diagram, issues } = run({ ...base, description: "d", direction: "right" });
    expect(issues).toEqual([cycleIssue("modules[1]", "orders -> billing -> orders")]);
    expect(diagram.description).toBe("d");
    expect(diagram.direction).toBe("right");
    expect(diagram.groups).toEqual([
      { id: "ui", label: "UI" },
      { id: "domain", label: "Domain" },
    ]);
    expect(diagram.modules).toEqual([
      { id: "web", label: "web/app", group: "ui" },
      { id: "orders", label: "domain/orders", group: "domain" },
      { id: "billing", label: "domain/billing", group: "domain", note: "Reads order totals" },
      { id: "util", label: "shared/util" },
    ]);
    expect(diagram.imports).toEqual([
      { from: "web", to: "orders", cycle: false },
      { from: "web", to: "util", cycle: false },
      { from: "orders", to: "billing", cycle: true },
      { from: "orders", to: "util", cycle: false },
      { from: "billing", to: "orders", cycle: true },
      { from: "billing", to: "util", cycle: false },
    ]);
    expect(diagram.cycles).toEqual([["orders", "billing"]]);
  });

  it("defaults a group label to its id and allows a group without modules", () => {
    const { diagram, issues } = run(withModules([m("a")], { groups: [{ id: "g" }] }));
    expect(issues).toEqual([]);
    expect(diagram.groups).toEqual([{ id: "g", label: "g" }]);
  });
});

describe("module-graph: schema", () => {
  it("rejects an unknown field and lists the allowed ones", () => {
    expect(only({ ...base, color: "red" })).toEqual({
      severity: "error",
      code: "schema/unknown-field",
      path: "color",
      message: "unknown field",
      hint: "allowed: type, title, description, theme, direction, modules, groups",
    });
  });

  it("rejects an unknown field on a module and suggests the right one", () => {
    expect(only(withModules([{ id: "a", import: ["b"] }, m("b")]))).toEqual({
      severity: "error",
      code: "schema/unknown-field",
      path: "modules[0].import",
      message: "unknown field",
      hint: 'did you mean "imports"?',
    });
  });

  it("rejects an unknown direction", () => {
    expect(only({ ...base, direction: "up" })).toEqual({
      severity: "error",
      code: "schema/enum",
      path: "direction",
      message: 'unknown value "up"',
      hint: "use one of: down, right",
    });
  });

  it("rejects an empty module list", () => {
    expect(only({ ...base, modules: [] })).toEqual({
      severity: "error",
      code: "schema/empty",
      path: "modules",
      message: "must not be empty",
    });
  });

  it("rejects an empty imports list", () => {
    expect(only(withModules([{ id: "a", imports: [] }]))).toEqual({
      severity: "error",
      code: "schema/empty",
      path: "modules[0].imports",
      message: "must not be empty",
    });
  });
});

describe("module-graph: references", () => {
  it("rejects an unknown import target with a suggestion", () => {
    expect(only(withModules([m("a", ["orderz"]), m("orders")]))).toEqual({
      severity: "error",
      code: "ref/unknown-node",
      path: "modules[0].imports[0]",
      message: 'unknown module "orderz"',
      hint: 'did you mean "orders"?',
    });
  });

  it("rejects an unknown group", () => {
    expect(
      only(withModules([{ id: "a", group: "doman" }], { groups: [{ id: "domain" }] })),
    ).toEqual({
      severity: "error",
      code: "ref/unknown-node",
      path: "modules[0].group",
      message: 'unknown group "doman"',
      hint: 'did you mean "domain"?',
    });
  });

  it("rejects a group when no groups are declared", () => {
    const issue = only(withModules([{ id: "a", group: "ui" }]));
    expect(issue.code).toBe("ref/unknown-node");
    expect(issue.path).toBe("modules[0].group");
    expect(issue.message).toBe('unknown group "ui"');
  });

  it("does not accept a group id as an import target", () => {
    const issue = only(withModules([m("a", ["ui"])], { groups: [{ id: "ui" }] }));
    expect(issue.code).toBe("ref/unknown-node");
    expect(issue.path).toBe("modules[0].imports[0]");
    expect(issue.message).toBe('unknown module "ui"');
  });

  it("rejects a repeated module id", () => {
    expect(only(withModules([m("a"), m("b"), m("a")]))).toEqual({
      severity: "error",
      code: "ref/duplicate-id",
      path: "modules[2].id",
      message: 'duplicate id "a"',
      hint: "first used at modules[0].id",
    });
  });

  it("rejects a repeated group id", () => {
    expect(only(withModules([m("a")], { groups: [{ id: "g" }, { id: "g" }] }))).toEqual({
      severity: "error",
      code: "ref/duplicate-id",
      path: "groups[1].id",
      message: 'duplicate id "g"',
      hint: "first used at groups[0].id",
    });
  });

  it("rejects a group id equal to a module id", () => {
    expect(only(withModules([m("a")], { groups: [{ id: "a" }] }))).toEqual({
      severity: "error",
      code: "ref/duplicate-id",
      path: "groups[0].id",
      message: 'duplicate id "a"',
      hint: "first used at modules[0].id",
    });
  });
});

describe("module-graph: self-import", () => {
  it("is an error and produces no diagram", () => {
    expect(only(withModules([m("a", ["b", "a"]), m("b")]))).toEqual({
      severity: "error",
      code: "module-graph/self-import",
      path: "modules[0].imports[1]",
      message: 'module "a" imports itself',
      hint: "remove the reference to itself",
    });
  });

  it("is not reported as a cycle", () => {
    const { issues } = run(withModules([m("a", ["a"])]));
    expect(issues.map((i) => i.code)).toEqual(["module-graph/self-import"]);
  });
});

describe("module-graph: import cycles", () => {
  it("reports a 2-cycle once, marks both edges, and still returns the diagram", () => {
    const { diagram, issues } = run(withModules([m("a", ["b"]), m("b", ["a"])]));
    expect(issues).toEqual([cycleIssue("modules[0]", "a -> b -> a")]);
    expect(diagram.imports).toEqual([
      { from: "a", to: "b", cycle: true },
      { from: "b", to: "a", cycle: true },
    ]);
    expect(diagram.cycles).toEqual([["a", "b"]]);
  });

  it("reports a longer cycle in import order from its first declared module", () => {
    const { diagram, issues } = run(withModules([m("a", ["b"]), m("b", ["c"]), m("c", ["a"])]));
    expect(issues).toEqual([cycleIssue("modules[0]", "a -> b -> c -> a")]);
    expect(diagram.cycles).toEqual([["a", "b", "c"]]);
    expect(diagram.imports.every((i: { cycle: boolean }) => i.cycle)).toBe(true);
  });

  it("starts at the first declared module of the loop, not of the graph", () => {
    const { diagram, issues } = run(withModules([m("entry", ["b"]), m("b", ["c"]), m("c", ["b"])]));
    expect(issues).toEqual([cycleIssue("modules[1]", "b -> c -> b")]);
    expect(diagram.cycles).toEqual([["b", "c"]]);
    expect(diagram.imports).toEqual([
      { from: "entry", to: "b", cycle: false },
      { from: "b", to: "c", cycle: true },
      { from: "c", to: "b", cycle: true },
    ]);
  });

  it("reports two separate cycles as two issues, ordered by first declared module", () => {
    const { diagram, issues } = run(
      withModules([m("a", ["b"]), m("b", ["a", "c"]), m("c", ["d"]), m("d", ["c"])]),
    );
    expect(issues).toEqual([
      cycleIssue("modules[0]", "a -> b -> a"),
      cycleIssue("modules[2]", "c -> d -> c"),
    ]);
    expect(diagram.cycles).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
    // b -> c links the two components, so it is not a cycle edge.
    expect(diagram.imports).toEqual([
      { from: "a", to: "b", cycle: true },
      { from: "b", to: "a", cycle: true },
      { from: "b", to: "c", cycle: false },
      { from: "c", to: "d", cycle: true },
      { from: "d", to: "c", cycle: true },
    ]);
  });

  it("gives no cycle for an acyclic diamond", () => {
    const { diagram, issues } = run(
      withModules([m("a", ["b", "c"]), m("b", ["d"]), m("c", ["d"]), m("d")]),
    );
    expect(issues).toEqual([]);
    expect(diagram.cycles).toEqual([]);
    expect(diagram.imports).toHaveLength(4);
    expect(diagram.imports.some((i: { cycle: boolean }) => i.cycle)).toBe(false);
  });

  it("detects a cycle that crosses a group boundary", () => {
    const { issues } = run(
      withModules(
        [
          { id: "a", imports: ["b"], group: "ui" },
          { id: "b", imports: ["a"], group: "domain" },
        ],
        { groups: [{ id: "ui" }, { id: "domain" }] },
      ),
    );
    expect(issues).toEqual([cycleIssue("modules[0]", "a -> b -> a")]);
  });
});

describe("module-graph: warnings", () => {
  it("warns on a repeated import and keeps one edge", () => {
    const { diagram, issues } = run(withModules([m("a", ["b", "c", "b"]), m("b"), m("c")]));
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "edge/duplicate",
        path: "modules[0].imports[2]",
        message: "same as modules[0].imports[0]",
      },
    ]);
    expect(diagram.imports).toEqual([
      { from: "a", to: "b", cycle: false },
      { from: "a", to: "c", cycle: false },
    ]);
  });

  it("warns when there are more than 60 modules and still returns the diagram", () => {
    const modules = Array.from({ length: 61 }, (_, i) => ({ id: `m${i}` }));
    const { diagram, issues } = run({ type: "module-graph", title: "T", modules });
    expect(diagram.modules).toHaveLength(61);
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "size/large",
        path: "modules",
        message: "61 modules",
        hint: "diagrams read best under 60 modules; consider splitting by subsystem",
        data: { metric: "modules", actual: 61, limit: 60 },
      },
    ]);
  });

  it("does not warn at exactly 60 modules", () => {
    const modules = Array.from({ length: 60 }, (_, i) => ({ id: `m${i}` }));
    expect(run({ type: "module-graph", title: "T", modules }).issues).toEqual([]);
  });
});
