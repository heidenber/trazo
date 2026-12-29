// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fromZod } from "../../src/model/common.js";
import { buildFaultTree, faultTreeSchema } from "../../src/model/fault-tree.js";
import type { Issue } from "../../src/validate/issues.js";

// Contract (proposed):
// - `kind` is "event" (default), "basic" or "undeveloped"; the model keeps it on every event.
// - `gate` ("and" | "or" | "xor") is required on an event with children, absent otherwise; the
//   model keeps no gate on a leaf.
// - probability is free text (a string), shown as written, never computed or checked (D7).
// - errors: fault-tree/gate-required, fault-tree/leaf-with-children, fault-tree/gate-on-leaf,
//   fault-tree/root-not-event. Limit 60 events (same as the other trees).
function run(raw: unknown) {
  const parsed = faultTreeSchema.safeParse(raw, { reportInput: true });
  if (!parsed.success) return { issues: fromZod(parsed.error, faultTreeSchema) };
  return buildFaultTree(parsed.data) as { diagram?: any; issues: Issue[] };
}

const example = JSON.parse(
  readFileSync(new URL("../../examples/fault-tree.json", import.meta.url), "utf8"),
);

const e = (id: string, children?: unknown[], rest: Record<string, unknown> = {}) => ({
  id,
  label: id.toUpperCase(),
  ...rest,
  children,
});
const tree = (root: unknown, rest: Record<string, unknown> = {}) => ({
  type: "fault-tree",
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

describe("fault-tree: valid input", () => {
  it("accepts the example with no issues", () => {
    const { diagram, issues } = run(example);
    expect(diagram, "buildFaultTree returned no diagram").toBeDefined();
    expect(issues).toEqual([]);
    expect(diagram.type).toBe("fault-tree");
    expect(diagram.root.gate).toBe("or");
    expect(diagram.root.children.map((c: any) => [c.id, c.kind, c.gate])).toEqual([
      ["payment", "event", "and"],
      ["cart", "event", "xor"],
      ["site", "event", "or"],
    ]);
  });

  it("applies defaults: light theme, down, kind event, empty children, no gate on a leaf", () => {
    const { diagram, issues } = run(
      tree({
        id: "a",
        label: "Top",
        gate: "or",
        children: [{ id: "b", label: "Cause", kind: "basic" }],
      }),
    );
    expect(issues).toEqual([]);
    expect(diagram).toEqual({
      type: "fault-tree",
      title: "T",
      theme: "light",
      direction: "down",
      root: {
        id: "a",
        label: "Top",
        kind: "event",
        gate: "or",
        children: [{ id: "b", label: "Cause", kind: "basic", children: [] }],
      },
    });
  });

  it("defaults a lone root to a gateless event", () => {
    const { diagram, issues } = run(tree({ id: "a", label: "Solo" }));
    expect(issues).toEqual([]);
    expect(diagram?.root).toEqual({ id: "a", label: "Solo", kind: "event", children: [] });
  });

  it("keeps description, direction, note, kind, gate and probability as written", () => {
    const { diagram, issues } = run(
      tree(
        e(
          "a",
          [e("b", undefined, { kind: "basic", probability: "1e-3", note: "From the SLA" }), e("c")],
          { gate: "xor" },
        ),
        { description: "d", direction: "right" },
      ),
    );
    expect(issues).toEqual([]);
    expect(diagram.description).toBe("d");
    expect(diagram.direction).toBe("right");
    expect(diagram.root.gate).toBe("xor");
    expect(diagram.root.children[0]).toEqual({
      id: "b",
      label: "B",
      kind: "basic",
      probability: "1e-3",
      note: "From the SLA",
      children: [],
    });
  });

  it("never computes a probability for the gates", () => {
    const { diagram } = run(
      tree(
        e("a", [e("b", undefined, { kind: "basic", probability: "0.1" }), e("c")], { gate: "and" }),
      ),
    );
    expect(diagram, "buildFaultTree returned no diagram").toBeDefined();
    expect(diagram.root.probability).toBeUndefined();
  });

  it("rejects a numeric probability: it is text", () => {
    expect(only(tree(e("a", undefined, { probability: 0.1 })))).toMatchObject({
      severity: "error",
      code: "schema/type",
      path: "root.probability",
    });
  });
});

describe("fault-tree: schema", () => {
  it("rejects an unknown top-level field and lists the allowed ones", () => {
    expect(only({ ...example, color: "red" })).toEqual({
      severity: "error",
      code: "schema/unknown-field",
      path: "color",
      message: "unknown field",
      hint: "allowed: type, title, description, theme, direction, root",
    });
  });

  it("rejects an unknown field on an event and lists the allowed ones", () => {
    expect(only(tree({ id: "a", label: "A", cost: "5" }))).toEqual({
      severity: "error",
      code: "schema/unknown-field",
      path: "root.cost",
      message: "unknown field",
      hint: "allowed: id, label, kind, gate, probability, note, children",
    });
  });

  it("rejects an unknown direction", () => {
    expect(only(tree(e("a"), { direction: "up" }))).toEqual({
      severity: "error",
      code: "schema/enum",
      path: "direction",
      message: 'unknown value "up"',
      hint: "use one of: down, right",
    });
  });

  it("rejects an unknown kind", () => {
    expect(only(tree(e("a", [e("b", undefined, { kind: "house" })], { gate: "or" })))).toEqual({
      severity: "error",
      code: "schema/enum",
      path: "root.children[0].kind",
      message: 'unknown value "house"',
      hint: "use one of: event, basic, undeveloped",
    });
  });

  it("rejects an unknown gate", () => {
    expect(only(tree(e("a", [e("b")], { gate: "nope" })))).toEqual({
      severity: "error",
      code: "schema/enum",
      path: "root.gate",
      message: 'unknown value "nope"',
      hint: "use one of: and, or, xor",
    });
  });

  it("requires a root and a label on every event", () => {
    expect(only({ type: "fault-tree", title: "T" })).toMatchObject({
      code: "schema/required",
      path: "root",
    });
    expect(only(tree({ id: "a", children: [] }))).toMatchObject({
      code: "schema/required",
      path: "root.label",
    });
  });

  it("rejects an empty probability", () => {
    expect(only(tree(e("a", undefined, { probability: "" })))).toMatchObject({
      code: "schema/empty",
      path: "root.probability",
    });
  });
});

describe("fault-tree: tree rules", () => {
  it("rejects a duplicate id at its second use", () => {
    expect(only(tree(e("a", [e("b"), e("b")], { gate: "or" })))).toEqual({
      severity: "error",
      code: "ref/duplicate-id",
      path: "root.children[1]",
      message: 'duplicate id "b"',
      hint: "first used at root.children[0]",
    });
  });

  it("warns tree/deep once for a tree of 9 levels and still builds", () => {
    let node: unknown = e("n8");
    for (let i = 7; i >= 0; i--) node = e(`n${i}`, [node], { gate: "or" });
    const { diagram, issues } = run(tree(node));
    expect(diagram, "buildFaultTree returned no diagram").toBeDefined();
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

  it("warns size/large at 61 events and not at 60", () => {
    const flat = (n: number) =>
      tree(
        e(
          "all",
          Array.from({ length: n - 1 }, (_, i) => e(`p${i}`)),
          { gate: "or" },
        ),
      );
    expect(run(flat(60)).issues).toEqual([]);
    const { diagram, issues } = run(flat(61));
    expect(diagram, "buildFaultTree returned no diagram").toBeDefined();
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "size/large",
        path: "root",
        message: "61 nodes",
        hint: "a fault tree reads best under 60 events; consider one tree per branch",
        data: { metric: "nodes", actual: 61, limit: 60 },
      },
    ]);
  });
});

describe("fault-tree: gate and kind rules", () => {
  it("requires a gate on an event with children", () => {
    expect(only(tree(e("a", [e("b")])))).toEqual({
      severity: "error",
      code: "fault-tree/gate-required",
      path: "root.gate",
      message: 'an event with children needs a "gate"',
      hint: 'set "gate" to "and", "or" or "xor"',
    });
    expect(only(tree(e("a", [e("b", [e("c")], { kind: "event" })], { gate: "or" })))).toMatchObject(
      {
        code: "fault-tree/gate-required",
        path: "root.children[0].gate",
      },
    );
  });

  it("rejects children on a basic event", () => {
    expect(only(tree(e("a", [e("b", [e("c")], { kind: "basic" })], { gate: "or" })))).toEqual({
      severity: "error",
      code: "fault-tree/leaf-with-children",
      path: "root.children[0].children",
      message: 'a "basic" event cannot have children',
      hint: 'remove the children, or make it an "event" with a gate',
    });
  });

  it("rejects children on an undeveloped event, with or without a gate (one error)", () => {
    for (const rest of [{}, { gate: "and" }]) {
      expect(
        only(tree(e("a", [e("b", [e("c")], { kind: "undeveloped", ...rest })], { gate: "or" }))),
      ).toMatchObject({
        code: "fault-tree/leaf-with-children",
        path: "root.children[0].children",
        message: 'an "undeveloped" event cannot have children',
      });
    }
  });

  it("rejects a gate on an event with no children, whatever its kind", () => {
    for (const [kind, path] of [
      ["event", "root.children[0].gate"],
      ["basic", "root.children[0].gate"],
      ["undeveloped", "root.children[0].gate"],
    ] as const) {
      expect(
        only(tree(e("a", [e("b", undefined, { kind, gate: "and" })], { gate: "or" }))),
      ).toEqual({
        severity: "error",
        code: "fault-tree/gate-on-leaf",
        path,
        message: '"gate" on an event with no children',
        hint: "remove it, or add the inputs it combines",
      });
    }
  });

  it("requires the root to be an event", () => {
    for (const kind of ["basic", "undeveloped"]) {
      expect(only(tree({ id: "a", label: "A", kind }))).toEqual({
        severity: "error",
        code: "fault-tree/root-not-event",
        path: "root.kind",
        message: 'the top of a fault tree must be an "event"',
        hint: "make the root an event with a gate; basic and undeveloped events are leaves",
      });
    }
  });

  it("accepts every gate on two or more children, and a gate on a single child", () => {
    for (const gate of ["and", "or", "xor"]) {
      const { diagram, issues } = run(tree(e("a", [e("b"), e("c")], { gate })));
      expect(diagram, "buildFaultTree returned no diagram").toBeDefined();
      expect(issues).toEqual([]);
      expect(diagram.root.gate).toBe(gate);
    }
    expect(run(tree(e("a", [e("b")], { gate: "and" }))).issues).toEqual([]);
  });

  it("reports every broken event, in pre-order", () => {
    const { diagram, issues } = run(
      tree(e("a", [e("b", [e("x")]), e("c", undefined, { gate: "or" })], { gate: "or" })),
    );
    expect(diagram).toBeUndefined();
    expect(issues.map((i) => [i.code, i.path])).toEqual([
      ["fault-tree/gate-required", "root.children[0].gate"],
      ["fault-tree/gate-on-leaf", "root.children[1].gate"],
    ]);
  });
});
