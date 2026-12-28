// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fromZod } from "../../src/model/common.js";
import { buildOrgChart, orgChartSchema } from "../../src/model/org-chart.js";
import type { Issue } from "../../src/validate/issues.js";

function run(raw: unknown) {
  const parsed = orgChartSchema.safeParse(raw, { reportInput: true });
  if (!parsed.success) return { issues: fromZod(parsed.error, orgChartSchema) };
  return buildOrgChart(parsed.data) as { diagram?: any; issues: Issue[] };
}

const example = JSON.parse(
  readFileSync(new URL("../../examples/org-chart.json", import.meta.url), "utf8"),
);

const p = (id: string, children?: unknown[]) => ({ id, name: id.toUpperCase(), children });
const chart = (root: unknown, rest: Record<string, unknown> = {}) => ({
  type: "org-chart",
  title: "T",
  root,
  ...rest,
});

function only(raw: unknown): Issue {
  const { diagram, issues } = run(raw);
  expect(issues).toHaveLength(1);
  expect(diagram).toBeUndefined();
  return issues[0]!;
}

describe("org-chart: valid input", () => {
  it("accepts the example with no issues", () => {
    const { diagram, issues } = run(example);
    expect(issues).toEqual([]);
    expect(diagram.type).toBe("org-chart");
  });

  it("applies defaults: light theme, down, empty children and dotted", () => {
    const { diagram, issues } = run(
      chart({ id: "a", name: "Ann", children: [{ id: "b", name: "Bo" }] }),
    );
    expect(issues).toEqual([]);
    expect(diagram).toEqual({
      type: "org-chart",
      title: "T",
      theme: "light",
      direction: "down",
      root: {
        id: "a",
        name: "Ann",
        children: [{ id: "b", name: "Bo", children: [] }],
      },
      dotted: [],
    });
  });

  it("keeps title, note, description, direction and dotted labels in input order", () => {
    const { diagram, issues } = run(
      chart(
        {
          id: "a",
          name: "Ann",
          title: "CEO",
          note: "Founder",
          children: [p("b"), p("c")],
        },
        {
          description: "d",
          direction: "right",
          dotted: [
            { from: "b", to: "c", label: "advises" },
            { from: "c", to: "b" },
          ],
        },
      ),
    );
    expect(issues).toEqual([]);
    expect(diagram.description).toBe("d");
    expect(diagram.direction).toBe("right");
    expect(diagram.root).toMatchObject({ title: "CEO", note: "Founder" });
    expect(diagram.root.children.map((c: any) => c.id)).toEqual(["b", "c"]);
    expect(diagram.dotted).toEqual([
      { from: "b", to: "c", label: "advises" },
      { from: "c", to: "b" },
    ]);
  });
});

describe("org-chart: schema", () => {
  it("rejects an unknown top-level field and lists the allowed ones", () => {
    expect(only({ ...example, color: "red" })).toEqual({
      severity: "error",
      code: "schema/unknown-field",
      path: "color",
      message: "unknown field",
      hint: "allowed: type, title, description, theme, direction, root, dotted",
    });
  });

  it("rejects an unknown field on a person and suggests the right one", () => {
    expect(
      only(chart({ id: "a", name: "A", children: [{ id: "b", name: "B", titel: "x" }] })),
    ).toEqual({
      severity: "error",
      code: "schema/unknown-field",
      path: "root.children[0].titel",
      message: "unknown field",
      hint: 'did you mean "title"?',
    });
  });

  it("rejects an unknown direction", () => {
    expect(only(chart(p("a"), { direction: "up" }))).toEqual({
      severity: "error",
      code: "schema/enum",
      path: "direction",
      message: 'unknown value "up"',
      hint: "use one of: down, right",
    });
  });

  it("requires a root", () => {
    const issue = only({ type: "org-chart", title: "T" });
    expect(issue).toMatchObject({ code: "schema/required", path: "root" });
  });

  it("requires a name on every person", () => {
    expect(only(chart({ id: "a", children: [] }))).toMatchObject({
      code: "schema/required",
      path: "root.name",
    });
  });
});

describe("org-chart: tree rules", () => {
  it("rejects a duplicate id at its second use", () => {
    expect(only(chart(p("a", [p("b"), p("b")])))).toEqual({
      severity: "error",
      code: "ref/duplicate-id",
      path: "root.children[1]",
      message: 'duplicate id "b"',
      hint: "first used at root.children[0]",
    });
  });

  it("warns tree/deep once for a tree of 9 levels", () => {
    let node: unknown = p("n8");
    for (let i = 7; i >= 0; i--) node = p(`n${i}`, [node]);
    const { diagram, issues } = run(chart(node));
    expect(diagram).toBeDefined();
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "tree/deep",
        path: "root" + ".children[0]".repeat(8),
        message: "the tree is more than 8 levels deep",
        hint: "split it into smaller diagrams or merge levels",
      },
    ]);
  });

  // Limit 60 nodes, like architecture, deployment, module-graph and use-case.
  it("warns size/large at 61 people and not at 60", () => {
    const flat = (n: number) =>
      chart(
        p(
          "boss",
          Array.from({ length: n - 1 }, (_, i) => p(`p${i}`)),
        ),
      );
    expect(run(flat(60)).issues).toEqual([]);
    const { diagram, issues } = run(flat(61));
    expect(diagram).toBeDefined();
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "size/large",
        path: "root",
        message: "61 nodes",
        hint: "org charts read best under 60 people; consider one chart per department",
        data: { metric: "nodes", actual: 61, limit: 60 },
      },
    ]);
  });
});

describe("org-chart: dotted lines", () => {
  const tree = p("ceo", [p("cto", [p("dev")]), p("cfo")]);
  const withDotted = (dotted: unknown[]) => chart(tree, { dotted });

  it("rejects an unknown dotted start with a suggestion", () => {
    expect(only(withDotted([{ from: "cfoo", to: "dev" }]))).toEqual({
      severity: "error",
      code: "ref/unknown-node",
      path: "dotted[0].from",
      message: 'unknown person "cfoo"',
      hint: 'did you mean "cfo"?',
    });
  });

  it("rejects an unknown dotted end", () => {
    expect(only(withDotted([{ from: "dev", to: "nobody" }]))).toMatchObject({
      severity: "error",
      code: "ref/unknown-node",
      path: "dotted[0].to",
      message: 'unknown person "nobody"',
    });
  });

  it("rejects a dotted line from a person to themselves", () => {
    expect(only(withDotted([{ from: "dev", to: "dev" }]))).toEqual({
      severity: "error",
      code: "org-chart/dotted-self",
      path: "dotted[0]",
      message: 'dotted line from "dev" to itself',
      hint: "point it at a different person",
    });
  });

  it("warns, and still builds, when a dotted line repeats a reporting line (either direction)", () => {
    for (const [from, to] of [
      ["dev", "cto"],
      ["cto", "dev"],
    ]) {
      const { diagram, issues } = run(withDotted([{ from, to }]));
      expect(diagram.dotted).toEqual([{ from, to }]);
      expect(issues).toEqual([
        {
          severity: "warning",
          code: "org-chart/dotted-redundant",
          path: "dotted[0]",
          message: '"dev" already reports to "cto"',
          hint: "remove the dotted line, or point it at someone else",
        },
      ]);
    }
  });

  it("accepts a dotted line between people who are not parent and child", () => {
    const { diagram, issues } = run(withDotted([{ from: "dev", to: "cfo", label: "budget" }]));
    expect(issues).toEqual([]);
    expect(diagram.dotted).toEqual([{ from: "dev", to: "cfo", label: "budget" }]);
  });

  it("does not warn for a grandparent (only direct reporting lines are redundant)", () => {
    const { diagram, issues } = run(withDotted([{ from: "dev", to: "ceo" }]));
    expect(diagram).toBeDefined();
    expect(issues).toEqual([]);
  });
});
