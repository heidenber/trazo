// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fromZod } from "../../src/model/common.js";
import { buildDecisionTree, decisionTreeSchema } from "../../src/model/decision-tree.js";
import type { Issue } from "../../src/validate/issues.js";

// Contract (proposed):
// - `kind` is required: "decision" | "chance" | "outcome". `edge` labels the branch INTO a node,
//   `value` is shown under an outcome, `note` is the tooltip; all three are free text kept as
//   written. Nothing is computed (D7): no expected value, no probability checks.
// - the root must be a decision; an outcome has no children; a decision or chance needs children;
//   the root has no `edge`; only an outcome carries a `value`. All five are errors; a decision or
//   chance with exactly one child is a warning. Limit 60 nodes, depth warning from walkTree.
// - errors: decision-tree/root-not-decision, decision-tree/outcome-with-children,
//   decision-tree/no-branches, decision-tree/edge-on-root, decision-tree/value-on-non-outcome;
//   warning: decision-tree/single-branch.
function run(raw: unknown) {
  const parsed = decisionTreeSchema.safeParse(raw, { reportInput: true });
  if (!parsed.success) return { issues: fromZod(parsed.error, decisionTreeSchema) };
  return buildDecisionTree(parsed.data) as { diagram?: any; issues: Issue[] };
}

const example = JSON.parse(
  readFileSync(new URL("../../examples/decision-tree.json", import.meta.url), "utf8"),
);

const n = (id: string, kind: string, children?: unknown[], rest: Record<string, unknown> = {}) => ({
  id,
  label: id.toUpperCase(),
  kind,
  ...rest,
  children,
});
const out = (id: string, rest: Record<string, unknown> = {}) => n(id, "outcome", undefined, rest);
const tree = (root: unknown, rest: Record<string, unknown> = {}) => ({
  type: "decision-tree",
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

describe("decision-tree: valid input", () => {
  it("accepts the example with no issues", () => {
    const { diagram, issues } = run(example);
    expect(diagram, "buildDecisionTree returned no diagram").toBeDefined();
    expect(issues).toEqual([]);
    expect(diagram.type).toBe("decision-tree");
    expect(diagram.root.kind).toBe("decision");
    expect(diagram.root.children.map((c: any) => [c.id, c.kind, c.edge])).toEqual([
      ["now", "chance", "Launch now"],
      ["wait", "decision", "Wait a quarter"],
      ["cancel", "outcome", "Cancel"],
    ]);
  });

  it("applies defaults: light theme, direction right, empty children", () => {
    const { diagram, issues } = run(tree(n("a", "decision", [out("b"), out("c")])));
    expect(issues).toEqual([]);
    expect(diagram).toEqual({
      type: "decision-tree",
      title: "T",
      theme: "light",
      direction: "right",
      root: {
        id: "a",
        label: "A",
        kind: "decision",
        children: [
          { id: "b", label: "B", kind: "outcome", children: [] },
          { id: "c", label: "C", kind: "outcome", children: [] },
        ],
      },
    });
  });

  it("keeps description, direction, edge, value and note as written, and computes nothing", () => {
    const { diagram, issues } = run(
      tree(
        n("a", "decision", [
          n("b", "chance", [
            out("x", { edge: "p = 0.3", value: "+$10k", note: "Best case" }),
            out("y", { edge: "p = 0.9", value: "-5" }),
          ]),
          out("z"),
        ]),
        { description: "d", direction: "down" },
      ),
    );
    expect(diagram, "buildDecisionTree returned no diagram").toBeDefined();
    expect(issues).toEqual([]);
    expect(diagram.description).toBe("d");
    expect(diagram.direction).toBe("down");
    expect(diagram.root.children[0].children).toEqual([
      {
        id: "x",
        label: "X",
        kind: "outcome",
        edge: "p = 0.3",
        value: "+$10k",
        note: "Best case",
        children: [],
      },
      { id: "y", label: "Y", kind: "outcome", edge: "p = 0.9", value: "-5", children: [] },
    ]);
    expect(diagram.root.children[0]).not.toHaveProperty("value");
    expect(diagram.root).not.toHaveProperty("value");
  });

  it("accepts a decision under a chance and a chance under a decision, at any depth", () => {
    const { diagram, issues } = run(
      tree(
        n("a", "decision", [
          n("b", "chance", [n("c", "decision", [out("d"), out("e")]), out("f")]),
          out("g"),
        ]),
      ),
    );
    expect(diagram, "buildDecisionTree returned no diagram").toBeDefined();
    expect(issues).toEqual([]);
  });
});

describe("decision-tree: node rules", () => {
  it("requires the root to be a decision", () => {
    for (const root of [n("a", "chance", [out("b"), out("c")]), out("a")]) {
      expect(only(tree(root))).toEqual({
        severity: "error",
        code: "decision-tree/root-not-decision",
        path: "root.kind",
        message: 'the root of a decision tree must be a "decision"',
        hint: "make the root a decision; chance nodes and outcomes come after a choice",
      });
    }
  });

  it("rejects children on an outcome, at its children path", () => {
    expect(only(tree(n("a", "decision", [n("b", "outcome", [out("c")]), out("d")])))).toEqual({
      severity: "error",
      code: "decision-tree/outcome-with-children",
      path: "root.children[0].children",
      message: 'an "outcome" cannot have children',
      hint: 'remove the children, or make it a "decision" or "chance"',
    });
  });

  it("rejects a decision or chance with no children, the root included", () => {
    for (const [root, path, kind] of [
      [n("a", "decision"), "root.children", "decision"],
      [n("a", "decision", [n("b", "chance"), out("c")]), "root.children[0].children", "chance"],
      [n("a", "decision", [n("b", "decision"), out("c")]), "root.children[0].children", "decision"],
    ] as const)
      expect(only(tree(root))).toEqual({
        severity: "error",
        code: "decision-tree/no-branches",
        path,
        message: `a "${kind}" needs branches`,
        hint: 'add the children, or make it an "outcome"',
      });
  });

  it("rejects an edge on the root", () => {
    expect(only(tree(n("a", "decision", [out("b"), out("c")], { edge: "Start" })))).toEqual({
      severity: "error",
      code: "decision-tree/edge-on-root",
      path: "root.edge",
      message: '"edge" on the root',
      hint: "remove it: edge labels the branch into a node, and the root has none",
    });
  });

  it("rejects a value on a decision or a chance", () => {
    for (const kind of ["decision", "chance"]) {
      expect(
        only(
          tree(n("a", "decision", [n("b", kind, [out("x"), out("y")], { value: "10" }), out("c")])),
        ),
      ).toEqual({
        severity: "error",
        code: "decision-tree/value-on-non-outcome",
        path: "root.children[0].value",
        message: `"value" on a "${kind}"`,
        hint: "move it to an outcome, or remove it",
      });
    }
  });

  it("warns, and still builds, on a decision or chance with a single branch", () => {
    for (const [kind, path] of [
      ["decision", "root.children"],
      ["chance", "root.children[0].children"],
    ] as const) {
      const root =
        kind === "decision"
          ? n("a", "decision", [out("b")])
          : n("a", "decision", [n("b", "chance", [out("x")]), out("c")]);
      const { diagram, issues } = run(tree(root));
      expect(diagram, "buildDecisionTree returned no diagram").toBeDefined();
      expect(issues).toEqual([
        {
          severity: "warning",
          code: "decision-tree/single-branch",
          path,
          message: `a "${kind}" with a single branch`,
          hint: "add the other branches, or drop the node",
        },
      ]);
    }
  });

  it("reports every broken node, in pre-order", () => {
    const { diagram, issues } = run(
      tree(
        n(
          "a",
          "decision",
          [
            n("b", "outcome", [out("x")], { value: "1" }),
            n("c", "chance"),
            out("d", { edge: "E" }),
          ],
          {
            edge: "Start",
          },
        ),
      ),
    );
    expect(diagram).toBeUndefined();
    expect(issues.map((i) => [i.code, i.path])).toEqual([
      ["decision-tree/edge-on-root", "root.edge"],
      ["decision-tree/outcome-with-children", "root.children[0].children"],
      ["decision-tree/no-branches", "root.children[1].children"],
    ]);
  });
});

describe("decision-tree: tree rules", () => {
  it("rejects a duplicate id at its second use", () => {
    expect(only(tree(n("a", "decision", [out("b"), out("b")])))).toEqual({
      severity: "error",
      code: "ref/duplicate-id",
      path: "root.children[1]",
      message: 'duplicate id "b"',
      hint: "first used at root.children[0]",
    });
  });

  it("warns tree/deep once for a tree of 9 levels and still builds", () => {
    let node: unknown = n("n8", "chance", [out("x"), out("y")]);
    for (let i = 7; i >= 0; i--) node = n(`n${i}`, "decision", [node, out(`o${i}`)]);
    const { diagram, issues } = run(tree(node));
    expect(diagram, "buildDecisionTree returned no diagram").toBeDefined();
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

  it("warns size/large at 61 nodes and not at 60", () => {
    const flat = (count: number) =>
      tree(
        n(
          "all",
          "decision",
          Array.from({ length: count - 1 }, (_, i) => out(`p${i}`)),
        ),
      );
    expect(run(flat(60)).issues).toEqual([]);
    const { diagram, issues } = run(flat(61));
    expect(diagram, "buildDecisionTree returned no diagram").toBeDefined();
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "size/large",
        path: "root",
        message: "61 nodes",
        hint: "a decision tree reads best under 60 nodes; consider one tree per decision",
        data: { metric: "nodes", actual: 61, limit: 60 },
      },
    ]);
  });
});
