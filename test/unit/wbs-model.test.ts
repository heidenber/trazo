// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fromZod } from "../../src/model/common.js";
import { buildWbs, wbsSchema } from "../../src/model/wbs.js";
import type { Issue } from "../../src/validate/issues.js";

function run(raw: unknown) {
  const parsed = wbsSchema.safeParse(raw, { reportInput: true });
  if (!parsed.success) return { issues: fromZod(parsed.error, wbsSchema) };
  return buildWbs(parsed.data) as { diagram?: any; issues: Issue[] };
}

const example = JSON.parse(
  readFileSync(new URL("../../examples/wbs.json", import.meta.url), "utf8"),
);

const e = (id: string, children?: unknown[]) => ({ id, label: id.toUpperCase(), children });
const wbs = (root: unknown, rest: Record<string, unknown> = {}) => ({
  type: "wbs",
  title: "T",
  root,
  ...rest,
});

function built(raw: unknown) {
  const { diagram } = run(raw);
  expect(diagram, "buildWbs returned no diagram").toBeDefined();
  return diagram;
}

function only(raw: unknown): Issue {
  const { diagram, issues } = run(raw);
  expect(issues).toHaveLength(1);
  expect(diagram).toBeUndefined();
  return issues[0]!;
}

const codes = (n: any): [string, string][] => [[n.id, n.code], ...n.children.flatMap(codes)];

describe("wbs: valid input", () => {
  it("accepts the example with no issues", () => {
    const { diagram, issues } = run(example);
    expect(diagram, "buildWbs returned no diagram").toBeDefined();
    expect(issues).toEqual([]);
    expect(diagram.type).toBe("wbs");
  });

  it("applies defaults: light theme, down, empty children", () => {
    const { diagram, issues } = run(
      wbs({ id: "a", label: "Plan", children: [{ id: "b", label: "Do" }] }),
    );
    expect(issues).toEqual([]);
    expect(diagram).toEqual({
      type: "wbs",
      title: "T",
      theme: "light",
      direction: "down",
      root: {
        id: "a",
        label: "Plan",
        code: "1",
        children: [{ id: "b", label: "Do", code: "1.1", children: [] }],
      },
    });
  });

  it("keeps description, direction and note", () => {
    const { diagram, issues } = run(
      wbs(
        { id: "a", label: "A", note: "Scope", children: [e("b")] },
        {
          description: "d",
          direction: "right",
        },
      ),
    );
    expect(diagram, "buildWbs returned no diagram").toBeDefined();
    expect(issues).toEqual([]);
    expect(diagram.description).toBe("d");
    expect(diagram.direction).toBe("right");
    expect(diagram.root.note).toBe("Scope");
  });
});

describe("wbs: computed codes (D7)", () => {
  it("numbers the root 1, children 1.1, 1.2 and grandchildren 1.1.1 in input order", () => {
    const { diagram, issues } = run(
      wbs(e("a", [e("b", [e("c"), e("d")]), e("f"), e("g", [e("h")])])),
    );
    expect(diagram, "buildWbs returned no diagram").toBeDefined();
    expect(issues).toEqual([]);
    expect(codes(diagram.root)).toEqual([
      ["a", "1"],
      ["b", "1.1"],
      ["c", "1.1.1"],
      ["d", "1.1.2"],
      ["f", "1.2"],
      ["g", "1.3"],
      ["h", "1.3.1"],
    ]);
  });

  it("goes to depth 4 (1.1.1.1) and follows input order, not id order", () => {
    const diagram = built(wbs(e("z", [e("y", [e("x", [e("w")])]), e("a")])));
    expect(codes(diagram.root)).toEqual([
      ["z", "1"],
      ["y", "1.1"],
      ["x", "1.1.1"],
      ["w", "1.1.1.1"],
      ["a", "1.2"],
    ]);
  });

  it("numbers the example: root 1, Build 1.2, CMS setup 1.2.3, Go-live 1.3.2", () => {
    const got = Object.fromEntries(codes(built(example).root));
    expect(got).toMatchObject({
      web: "1",
      design: "1.1",
      build: "1.2",
      cms: "1.2.3",
      golive: "1.3.2",
    });
  });

  it("rejects a code written by the user: it is computed", () => {
    expect(only(wbs({ id: "a", label: "A", code: "9" }))).toEqual({
      severity: "error",
      code: "schema/unknown-field",
      path: "root.code",
      message: "unknown field",
      hint: "allowed: id, label, note, children",
    });
  });
});

describe("wbs: schema", () => {
  it("rejects an unknown top-level field and lists the allowed ones", () => {
    expect(only({ ...example, color: "red" })).toEqual({
      severity: "error",
      code: "schema/unknown-field",
      path: "color",
      message: "unknown field",
      hint: "allowed: type, title, description, theme, direction, root",
    });
  });

  it("rejects an unknown field on an element and suggests the right one", () => {
    expect(
      only(wbs({ id: "a", label: "A", children: [{ id: "b", label: "B", nota: "x" }] })),
    ).toEqual({
      severity: "error",
      code: "schema/unknown-field",
      path: "root.children[0].nota",
      message: "unknown field",
      hint: 'did you mean "note"?',
    });
  });

  it("rejects an unknown direction", () => {
    expect(only(wbs(e("a"), { direction: "up" }))).toEqual({
      severity: "error",
      code: "schema/enum",
      path: "direction",
      message: 'unknown value "up"',
      hint: "use one of: down, right",
    });
  });

  it("requires a root", () => {
    expect(only({ type: "wbs", title: "T" })).toMatchObject({
      code: "schema/required",
      path: "root",
    });
  });

  it("requires a label on every element", () => {
    expect(only(wbs({ id: "a", children: [] }))).toMatchObject({
      code: "schema/required",
      path: "root.label",
    });
  });
});

describe("wbs: tree rules", () => {
  it("rejects a duplicate id at its second use", () => {
    expect(only(wbs(e("a", [e("b"), e("b")])))).toEqual({
      severity: "error",
      code: "ref/duplicate-id",
      path: "root.children[1]",
      message: 'duplicate id "b"',
      hint: "first used at root.children[0]",
    });
  });

  it("warns tree/deep once for a tree of 9 levels and still builds", () => {
    let node: unknown = e("n8");
    for (let i = 7; i >= 0; i--) node = e(`n${i}`, [node]);
    const { diagram, issues } = run(wbs(node));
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

  // Limit 60 elements: same as every node-count metric; a WBS past it is one chart per phase.
  it("warns size/large at 61 elements and not at 60", () => {
    const flat = (n: number) =>
      wbs(
        e(
          "all",
          Array.from({ length: n - 1 }, (_, i) => e(`p${i}`)),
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
        hint: "a WBS reads best under 60 elements; consider one chart per phase",
        data: { metric: "nodes", actual: 61, limit: 60 },
      },
    ]);
  });
});
