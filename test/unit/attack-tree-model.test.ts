// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildAttackTree, attackTreeSchema } from "../../src/model/attack-tree.js";
import { fromZod } from "../../src/model/common.js";
import type { Issue } from "../../src/validate/issues.js";

// Contract (proposed):
// - cost and likelihood are free text (a string), shown as written, never computed or compared
//   (D7): "5k", "low", "€5k", "1 week" all fit; a number is a schema/type error.
// - the model keeps `refine` on every goal ("or" by default, also on leaves, where an explicit
//   value is ignored with a warning and normalized to "or").
// - limit 60 goals (same as org-chart and wbs).
function run(raw: unknown) {
  const parsed = attackTreeSchema.safeParse(raw, { reportInput: true });
  if (!parsed.success) return { issues: fromZod(parsed.error, attackTreeSchema) };
  return buildAttackTree(parsed.data) as { diagram?: any; issues: Issue[] };
}

const example = JSON.parse(
  readFileSync(new URL("../../examples/attack-tree.json", import.meta.url), "utf8"),
);

const g = (id: string, children?: unknown[], rest: Record<string, unknown> = {}) => ({
  id,
  label: id.toUpperCase(),
  ...rest,
  children,
});
const tree = (root: unknown, rest: Record<string, unknown> = {}) => ({
  type: "attack-tree",
  title: "T",
  root,
  ...rest,
});

function built(raw: unknown) {
  const { diagram } = run(raw);
  expect(diagram, "buildAttackTree returned no diagram").toBeDefined();
  return diagram;
}

function only(raw: unknown): Issue {
  const { diagram, issues } = run(raw);
  expect(issues).toHaveLength(1);
  expect(diagram).toBeUndefined();
  return issues[0]!;
}

describe("attack-tree: valid input", () => {
  it("accepts the example with no issues", () => {
    const { diagram, issues } = run(example);
    expect(diagram, "buildAttackTree returned no diagram").toBeDefined();
    expect(issues).toEqual([]);
    expect(diagram.type).toBe("attack-tree");
    expect(diagram.root.refine).toBe("or");
    expect(diagram.root.children.map((c: any) => [c.id, c.refine])).toEqual([
      ["password", "or"],
      ["session", "and"],
      ["support", "or"],
      ["database", "and"],
    ]);
  });

  it("applies defaults: light theme, down, refine or, empty children", () => {
    const { diagram, issues } = run(
      tree({ id: "a", label: "Goal", children: [{ id: "b", label: "Step" }] }),
    );
    expect(issues).toEqual([]);
    expect(diagram).toEqual({
      type: "attack-tree",
      title: "T",
      theme: "light",
      direction: "down",
      root: {
        id: "a",
        label: "Goal",
        refine: "or",
        children: [{ id: "b", label: "Step", refine: "or", children: [] }],
      },
    });
  });

  it("keeps description, direction, note, refine, cost and likelihood as written", () => {
    const { diagram, issues } = run(
      tree(
        g(
          "a",
          [g("b", undefined, { cost: "€5k", likelihood: "low", note: "Needs insider" }), g("c")],
          {
            refine: "and",
          },
        ),
        { description: "d", direction: "right" },
      ),
    );
    expect(issues).toEqual([]);
    expect(diagram.description).toBe("d");
    expect(diagram.direction).toBe("right");
    expect(diagram.root.refine).toBe("and");
    expect(diagram.root.children[0]).toEqual({
      id: "b",
      label: "B",
      refine: "or",
      cost: "€5k",
      likelihood: "low",
      note: "Needs insider",
      children: [],
    });
  });

  it("never computes anything from cost or likelihood", () => {
    const diagram = built(tree(g("a", [g("b", undefined, { cost: "100" }), g("c")])));
    expect(diagram.root.cost).toBeUndefined();
    expect(diagram.root.likelihood).toBeUndefined();
  });

  it("rejects a numeric cost or likelihood: they are text", () => {
    expect(only(tree(g("a", [g("b", undefined, { cost: 5 })])))).toMatchObject({
      severity: "error",
      code: "schema/type",
      path: "root.children[0].cost",
    });
    expect(only(tree(g("a", undefined, { likelihood: 0.2 })))).toMatchObject({
      code: "schema/type",
      path: "root.likelihood",
    });
  });
});

describe("attack-tree: schema", () => {
  it("rejects an unknown top-level field and lists the allowed ones", () => {
    expect(only({ ...example, color: "red" })).toEqual({
      severity: "error",
      code: "schema/unknown-field",
      path: "color",
      message: "unknown field",
      hint: "allowed: type, title, description, theme, direction, root",
    });
  });

  it("rejects an unknown field on a goal and lists the allowed ones", () => {
    expect(only(tree({ id: "a", label: "A", probability: 0.3 }))).toEqual({
      severity: "error",
      code: "schema/unknown-field",
      path: "root.probability",
      message: "unknown field",
      hint: "allowed: id, label, refine, cost, likelihood, note, children",
    });
  });

  it("rejects an unknown direction", () => {
    expect(only(tree(g("a"), { direction: "up" }))).toEqual({
      severity: "error",
      code: "schema/enum",
      path: "direction",
      message: 'unknown value "up"',
      hint: "use one of: down, right",
    });
  });

  it("rejects an unknown refine value", () => {
    expect(only(tree(g("a", [g("b")], { refine: "xor" })))).toMatchObject({
      severity: "error",
      code: "schema/enum",
      path: "root.refine",
      message: 'unknown value "xor"',
    });
  });

  it("requires a root and a label on every goal", () => {
    expect(only({ type: "attack-tree", title: "T" })).toMatchObject({
      code: "schema/required",
      path: "root",
    });
    expect(only(tree({ id: "a", children: [] }))).toMatchObject({
      code: "schema/required",
      path: "root.label",
    });
  });

  it("rejects an empty cost", () => {
    expect(only(tree(g("a", undefined, { cost: "" })))).toMatchObject({
      code: "schema/empty",
      path: "root.cost",
    });
  });
});

describe("attack-tree: tree rules", () => {
  it("rejects a duplicate id at its second use", () => {
    expect(only(tree(g("a", [g("b"), g("b")])))).toEqual({
      severity: "error",
      code: "ref/duplicate-id",
      path: "root.children[1]",
      message: 'duplicate id "b"',
      hint: "first used at root.children[0]",
    });
  });

  it("warns tree/deep once for a tree of 9 levels and still builds", () => {
    let node: unknown = g("n8");
    for (let i = 7; i >= 0; i--) node = g(`n${i}`, [node]);
    const { diagram, issues } = run(tree(node));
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

  it("warns size/large at 61 goals and not at 60", () => {
    const flat = (n: number) =>
      tree(
        g(
          "all",
          Array.from({ length: n - 1 }, (_, i) => g(`p${i}`)),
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
        hint: "an attack tree reads best under 60 goals; consider one tree per sub-goal",
        data: { metric: "nodes", actual: 61, limit: 60 },
      },
    ]);
  });
});

describe("attack-tree: refine rules", () => {
  it("warns attack-tree/refine-on-leaf for a refine on a leaf, builds, and ignores it", () => {
    const { diagram, issues } = run(tree(g("a", [g("b", undefined, { refine: "and" }), g("c")])));
    expect(diagram, "buildAttackTree returned no diagram").toBeDefined();
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "attack-tree/refine-on-leaf",
        path: "root.children[0].refine",
        message: '"refine" on a goal with no children is ignored',
        hint: "remove it, or add the sub-goals it combines",
      },
    ]);
    expect(diagram.root.children[0].refine).toBe("or");
  });

  it("warns for an explicit refine or on a leaf as well, and for a lone root", () => {
    expect(run(tree(g("a", [g("b", undefined, { refine: "or" })]))).issues).toMatchObject([
      { code: "attack-tree/refine-on-leaf", path: "root.children[0].refine" },
    ]);
    expect(run(tree(g("a", undefined, { refine: "and" }))).issues).toMatchObject([
      { code: "attack-tree/refine-on-leaf", path: "root.refine" },
    ]);
  });

  // An AND needs two or more steps to combine; with one it is an OR with an arc nobody can draw.
  // A warning, not an error: the tree still reads, and the arc is simply not drawn.
  it("warns attack-tree/and-single-child for an and with one child, builds, keeps and", () => {
    const { diagram, issues } = run(tree(g("a", [g("b")], { refine: "and" })));
    expect(diagram, "buildAttackTree returned no diagram").toBeDefined();
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "attack-tree/and-single-child",
        path: "root.refine",
        message: '"and" on a goal with one child combines nothing',
        hint: 'add the other sub-goals that must all happen, or use "or"',
      },
    ]);
    expect(diagram.root.refine).toBe("and");
  });

  it("does not warn for an or with one child or an and with two", () => {
    for (const root of [
      g("a", [g("b")], { refine: "or" }),
      g("a", [g("b"), g("c")], { refine: "and" }),
    ]) {
      const { diagram, issues } = run(tree(root));
      expect(diagram, "buildAttackTree returned no diagram").toBeDefined();
      expect(issues).toEqual([]);
    }
  });
});
