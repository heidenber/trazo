// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fromZod } from "../../src/model/common.js";
import { buildMindMap, mindMapSchema } from "../../src/model/mind-map.js";
import type { Issue } from "../../src/validate/issues.js";

function run(raw: unknown) {
  const parsed = mindMapSchema.safeParse(raw, { reportInput: true });
  if (!parsed.success) return { issues: fromZod(parsed.error, mindMapSchema) };
  return buildMindMap(parsed.data) as { diagram?: any; issues: Issue[] };
}

const example = JSON.parse(
  readFileSync(new URL("../../examples/mind-map.json", import.meta.url), "utf8"),
);

const t = (id: string, children?: unknown[]) => ({ id, label: id.toUpperCase(), children });
const map = (root: unknown, rest: Record<string, unknown> = {}) => ({
  type: "mind-map",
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

describe("mind-map: valid input", () => {
  it("accepts the example with no issues", () => {
    const { diagram, issues } = run(example);
    expect(diagram, "buildMindMap returned no diagram").toBeDefined();
    expect(issues).toEqual([]);
    expect(diagram.type).toBe("mind-map");
    expect(diagram.root.id).toBe("launch");
    expect(diagram.root.children).toHaveLength(6);
  });

  it("applies defaults: light theme and empty children", () => {
    const { diagram, issues } = run(
      map({ id: "a", label: "Plan", children: [{ id: "b", label: "Do" }] }),
    );
    expect(issues).toEqual([]);
    expect(diagram).toEqual({
      type: "mind-map",
      title: "T",
      theme: "light",
      root: { id: "a", label: "Plan", children: [{ id: "b", label: "Do", children: [] }] },
    });
  });

  it("keeps description, theme and note", () => {
    const { diagram, issues } = run(
      map(
        { id: "a", label: "A", note: "Why", children: [t("b")] },
        { description: "d", theme: "dark" },
      ),
    );
    expect(issues).toEqual([]);
    expect(diagram, "buildMindMap returned no diagram").toBeDefined();
    expect(diagram.description).toBe("d");
    expect(diagram.theme).toBe("dark");
    expect(diagram.root.note).toBe("Why");
  });

  it("accepts a lone central topic", () => {
    const { diagram, issues } = run(map(t("a")));
    expect(issues).toEqual([]);
    expect(diagram, "buildMindMap returned no diagram").toBeDefined();
    expect(diagram.root.children).toEqual([]);
  });
});

describe("mind-map: schema", () => {
  // The side of a branch is computed from the tree, so there is no direction to choose.
  it("rejects direction as an unknown field and lists the allowed ones", () => {
    expect(only(map(t("a"), { direction: "right" }))).toEqual({
      severity: "error",
      code: "schema/unknown-field",
      path: "direction",
      message: "unknown field",
      hint: "allowed: type, title, description, theme, root",
    });
  });

  it("rejects an unknown field on a topic and suggests the right one", () => {
    expect(
      only(map({ id: "a", label: "A", children: [{ id: "b", label: "B", nota: "x" }] })),
    ).toEqual({
      severity: "error",
      code: "schema/unknown-field",
      path: "root.children[0].nota",
      message: "unknown field",
      hint: 'did you mean "note"?',
    });
  });

  it("requires a root", () => {
    expect(only({ type: "mind-map", title: "T" })).toMatchObject({
      code: "schema/required",
      path: "root",
    });
  });

  it("requires a label on every topic", () => {
    expect(only(map({ id: "a", children: [] }))).toMatchObject({
      code: "schema/required",
      path: "root.label",
    });
  });
});

describe("mind-map: tree rules", () => {
  it("rejects a duplicate id at its second use", () => {
    expect(only(map(t("a", [t("b"), t("b")])))).toEqual({
      severity: "error",
      code: "ref/duplicate-id",
      path: "root.children[1]",
      message: 'duplicate id "b"',
      hint: "first used at root.children[0]",
    });
  });

  it("warns tree/deep once for a tree of 9 levels and still builds", () => {
    let node: unknown = t("n8");
    for (let i = 7; i >= 0; i--) node = t(`n${i}`, [node]);
    const { diagram, issues } = run(map(node));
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

  // Limit 40 topics: a mind map is read at a glance; past 40 it is one map per branch.
  it("warns size/large at 41 topics and not at 40", () => {
    const flat = (n: number) =>
      map(
        t(
          "all",
          Array.from({ length: n - 1 }, (_, i) => t(`p${i}`)),
        ),
      );
    const small = run(flat(40));
    expect(small.diagram).toBeDefined();
    expect(small.issues).toEqual([]);
    const { diagram, issues } = run(flat(41));
    expect(diagram).toBeDefined();
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "size/large",
        path: "root",
        message: "41 nodes",
        hint: "a mind map reads best under 40 topics; consider one map per branch",
        data: { metric: "nodes", actual: 41, limit: 40 },
      },
    ]);
  });
});
