// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { describe, expect, it } from "vitest";
import { buildDfd, dfdSchema } from "../../src/model/dfd.js";
import { fromZod } from "../../src/model/common.js";
import type { Issue } from "../../src/validate/issues.js";

function run(raw: unknown) {
  const parsed = dfdSchema.safeParse(raw, { reportInput: true });
  if (!parsed.success) return { issues: fromZod(parsed.error, dfdSchema) };
  return buildDfd(parsed.data);
}

// The approved design example (odd/trazo/t5-dfd-design.md section 2).
const base = {
  type: "dfd",
  title: "Order handling",
  nodes: [
    { id: "customer", label: "Customer", kind: "external" },
    { id: "take", label: "Take order", kind: "process" },
    { id: "bill", label: "Bill order", kind: "process" },
    { id: "orders", label: "Orders", kind: "store" },
    { id: "bank", label: "Bank", kind: "external" },
  ],
  flows: [
    "customer -> take: order details",
    "take -> orders: new order",
    "orders -> bill: order total",
    "bill -> bank: payment request",
    "bank -> bill: payment result",
    "bill -> customer: invoice",
  ],
  boundaries: [{ id: "internal", label: "Shop backend", children: ["take", "bill", "orders"] }],
};

const withNodes = (nodes: unknown[], rest: Record<string, unknown> = {}) => ({
  type: "dfd",
  title: "T",
  nodes,
  ...rest,
});

function only(raw: unknown): Issue {
  const { diagram, issues } = run(raw);
  expect(issues).toHaveLength(1);
  expect(diagram).toBeUndefined();
  return issues[0]!;
}

const p = (id: string) => ({ id, kind: "process" });
const s = (id: string) => ({ id, kind: "store" });
const x = (id: string) => ({ id, kind: "external" });

describe("dfd: valid input", () => {
  it("accepts the full design example and normalizes it", () => {
    const { diagram, issues } = run(base);
    expect(issues).toEqual([]);
    expect(diagram).toEqual({
      type: "dfd",
      title: "Order handling",
      theme: "light",
      direction: "right",
      nodes: base.nodes,
      flows: [
        { from: "customer", to: "take", label: "order details" },
        { from: "take", to: "orders", label: "new order" },
        { from: "orders", to: "bill", label: "order total" },
        { from: "bill", to: "bank", label: "payment request" },
        { from: "bank", to: "bill", label: "payment result" },
        { from: "bill", to: "customer", label: "invoice" },
      ],
      boundaries: [{ id: "internal", label: "Shop backend", children: ["take", "bill", "orders"] }],
    });
  });

  it("applies defaults: label = id, theme light, direction right, no flows, no boundaries", () => {
    const { diagram } = run(
      withNodes([x("a"), { id: "b", kind: "process", note: "n", source: "b.ts" }]),
    );
    expect(diagram).toEqual({
      type: "dfd",
      title: "T",
      theme: "light",
      direction: "right",
      nodes: [
        { id: "a", label: "a", kind: "external" },
        { id: "b", label: "b", kind: "process", note: "n", source: "b.ts" },
      ],
      flows: [],
      boundaries: [],
    });
  });

  it("keeps description, theme and direction", () => {
    const { diagram } = run({ ...base, description: "d", theme: "dark", direction: "down" });
    expect(diagram?.description).toBe("d");
    expect(diagram?.theme).toBe("dark");
    expect(diagram?.direction).toBe("down");
  });

  it("accepts the object flow form and a flow without a label", () => {
    const { diagram } = run(
      withNodes([x("a"), p("b")], {
        flows: [
          { from: "a", to: "b", label: "data" },
          { from: "a", to: "b" },
        ],
      }),
    );
    expect(diagram?.flows).toEqual([
      { from: "a", to: "b", label: "data" },
      { from: "a", to: "b" },
    ]);
  });

  it("allows nested boundaries", () => {
    const { diagram, issues } = run(
      withNodes([x("a"), p("b")], {
        flows: ["a -> b: d", "b -> a: r"],
        boundaries: [
          { id: "outer", children: ["inner"] },
          { id: "inner", label: "Inner", children: ["b"] },
        ],
      }),
    );
    expect(issues).toEqual([]);
    expect(diagram?.boundaries).toEqual([
      { id: "outer", label: "outer", children: ["inner"] },
      { id: "inner", label: "Inner", children: ["b"] },
    ]);
  });

  it("allows two opposite flows between the same pair without a warning", () => {
    const { diagram, issues } = run(
      withNodes([x("a"), p("b")], { flows: ["a -> b: q", "b -> a: r"] }),
    );
    expect(issues).toEqual([]);
    expect(diagram?.flows).toHaveLength(2);
  });
});

describe("dfd: schema", () => {
  it("rejects an unknown field and lists the allowed ones", () => {
    expect(only({ ...base, color: "red" })).toEqual({
      severity: "error",
      code: "schema/unknown-field",
      path: "color",
      message: "unknown field",
      hint: "allowed: type, title, description, theme, direction, nodes, flows, boundaries",
    });
  });

  it("rejects a node without kind", () => {
    expect(only(withNodes([{ id: "a" }]))).toEqual({
      severity: "error",
      code: "schema/required",
      path: "nodes[0].kind",
      message: "missing",
    });
  });

  it("rejects an unknown kind and lists the three kinds", () => {
    expect(only(withNodes([{ id: "a", kind: "db" }]))).toEqual({
      severity: "error",
      code: "schema/enum",
      path: "nodes[0].kind",
      message: 'unknown value "db"',
      hint: "use one of: process, store, external",
    });
  });

  it("rejects an unknown direction", () => {
    expect(only({ ...base, direction: "up" })).toEqual({
      severity: "error",
      code: "schema/enum",
      path: "direction",
      message: 'unknown value "up"',
      hint: "use one of: right, down",
    });
  });

  it("rejects an empty node list", () => {
    expect(only({ ...base, nodes: [] })).toEqual({
      severity: "error",
      code: "schema/empty",
      path: "nodes",
      message: "must not be empty",
    });
  });

  it("rejects an invalid node id", () => {
    expect(only(withNodes([{ id: "web app", kind: "process" }]))).toEqual({
      severity: "error",
      code: "schema/id",
      path: "nodes[0].id",
      message: 'invalid id "web app"',
      hint: "start with a letter or _, then letters, digits, _, . or -",
    });
  });

  it("rejects a boundary without children", () => {
    expect(only({ ...base, boundaries: [{ id: "b", children: [] }] })).toEqual({
      severity: "error",
      code: "schema/empty",
      path: "boundaries[0].children",
      message: "must not be empty",
    });
  });

  it("rejects a flow that is not readable", () => {
    expect(only({ ...base, flows: ["customer => take"] })).toMatchObject({
      severity: "error",
      code: "edge/syntax",
      path: "flows[0]",
      message: 'cannot read "customer => take"',
    });
  });

  it("rejects the async and reply arrows", () => {
    expect(only({ ...base, flows: ["customer ~> take"] })).toMatchObject({
      severity: "error",
      code: "edge/arrow",
      path: "flows[0]",
      message: 'arrow "~>" is not available in dfd diagrams',
    });
    expect(only({ ...base, flows: ["customer --> take"] })).toMatchObject({
      severity: "error",
      code: "edge/arrow",
      path: "flows[0]",
      message: 'arrow "-->" is not available in dfd diagrams',
    });
  });
});

describe("dfd: references", () => {
  it("rejects an unknown flow endpoint with a suggestion", () => {
    expect(only({ ...base, flows: ["customer -> taek: order"] })).toEqual({
      severity: "error",
      code: "ref/unknown-node",
      path: "flows[0].to",
      message: 'unknown node "taek"',
      hint: 'did you mean "take"?',
    });
    expect(only({ ...base, flows: ["custmer -> take: order"] })).toMatchObject({
      code: "ref/unknown-node",
      path: "flows[0].from",
      message: 'unknown node "custmer"',
    });
  });

  it("rejects an unknown boundary child", () => {
    expect(only({ ...base, boundaries: [{ id: "b", children: ["taek"] }] })).toEqual({
      severity: "error",
      code: "ref/unknown-node",
      path: "boundaries[0].children[0]",
      message: 'unknown node "taek"',
      hint: 'did you mean "take"?',
    });
  });

  it("rejects duplicate ids, also between a node and a boundary", () => {
    expect(only(withNodes([p("a"), p("b"), p("a")]))).toEqual({
      severity: "error",
      code: "ref/duplicate-id",
      path: "nodes[2].id",
      message: 'duplicate id "a"',
      hint: "first used at nodes[0].id",
    });
    expect(
      only(
        withNodes([p("a"), x("b")], {
          flows: ["b -> a: d", "a -> b: r"],
          boundaries: [{ id: "a", children: ["b"] }],
        }),
      ),
    ).toMatchObject({
      code: "ref/duplicate-id",
      path: "boundaries[0].id",
      message: 'duplicate id "a"',
      hint: "first used at nodes[0].id",
    });
  });
});

describe("dfd: boundary nesting", () => {
  it("rejects a node inside two boundaries", () => {
    expect(
      only(
        withNodes([x("a"), p("b")], {
          flows: ["a -> b: d", "b -> a: r"],
          boundaries: [
            { id: "one", children: ["b"] },
            { id: "two", children: ["b"] },
          ],
        }),
      ),
    ).toEqual({
      severity: "error",
      code: "group/multiple-parents",
      path: "boundaries[1].children[0]",
      message: '"b" is already inside boundary "one"',
      hint: "a node belongs to one boundary; nest boundaries instead",
    });
  });

  it("rejects a boundary nesting cycle", () => {
    expect(
      only({
        ...base,
        boundaries: [
          { id: "a", children: ["b"] },
          { id: "b", children: ["a"] },
        ],
      }),
    ).toEqual({
      severity: "error",
      code: "group/cycle",
      path: "boundaries[1].children[0]",
      message: 'boundary "a" would end up inside itself',
    });
  });
});

describe("dfd: flow rules", () => {
  const nodes = [x("e1"), x("e2"), s("d1"), s("d2"), p("pr")];
  // Each other node gets a labelled in and out flow through pr, so only the flow under test fires.
  const around = [
    "e1 -> pr: a",
    "pr -> e1: b",
    "d1 -> pr: c",
    "pr -> d1: d",
    "e2 -> pr: e",
    "pr -> e2: f",
    "d2 -> pr: g",
    "pr -> d2: h",
  ];
  const bad = (flow: string) => only(withNodes(nodes, { flows: [...around, flow] }));
  const expected = (from: string, to: string, kinds: string) => ({
    severity: "error",
    code: "dfd/flow-without-process",
    path: "flows[8]",
    message: `"${from}" -> "${to}" is ${kinds}`,
    hint: "route the flow through a process",
  });

  it("rejects store to store", () => {
    expect(bad("d1 -> d2: x")).toEqual(expected("d1", "d2", "store to store"));
  });

  it("rejects external to external", () => {
    expect(bad("e1 -> e2: x")).toEqual(expected("e1", "e2", "external to external"));
  });

  it("rejects external to store and store to external", () => {
    expect(bad("e1 -> d1: x")).toEqual(expected("e1", "d1", "external to store"));
    expect(bad("d1 -> e1: x")).toEqual(expected("d1", "e1", "store to external"));
  });

  it("accepts every flow that touches a process, process to process included", () => {
    const { diagram, issues } = run(
      withNodes([x("e"), s("d"), p("a"), p("b")], {
        flows: ["e -> a: 1", "a -> d: 2", "d -> b: 3", "a -> b: 4", "b -> e: 5"],
      }),
    );
    expect(issues).toEqual([]);
    expect(diagram?.flows).toHaveLength(5);
  });

  it("rejects a process that sends to itself", () => {
    expect(
      only(withNodes([x("e"), p("a")], { flows: ["e -> a: i", "a -> e: o", "a -> a: loop"] })),
    ).toEqual({
      severity: "error",
      code: "dfd/self-flow",
      path: "flows[2]",
      message: 'node "a" sends data to itself',
      hint: "remove the flow",
    });
  });
});

describe("dfd: warnings", () => {
  it("warns on a flow without a label", () => {
    const { diagram, issues } = run(
      withNodes([x("e"), p("a")], { flows: ["e -> a", "a -> e: out"] }),
    );
    expect(diagram?.flows).toHaveLength(2);
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "dfd/unnamed-flow",
        path: "flows[0]",
        message: 'flow "e" -> "a" has no label',
        hint: 'write what data moves, e.g. "e -> a: order"',
      },
    ]);
  });

  it("warns on a process with outputs but no input", () => {
    const { diagram, issues } = run(withNodes([p("a"), s("d")], { flows: ["a -> d: out"] }));
    expect(diagram).toBeDefined();
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "dfd/no-input",
        path: "nodes[0]",
        message: 'process "a" has outputs but no input',
        hint: "add a flow into it",
      },
    ]);
  });

  it("warns on a process with inputs but no output", () => {
    const { diagram, issues } = run(withNodes([x("e"), p("a")], { flows: ["e -> a: in"] }));
    expect(diagram).toBeDefined();
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "dfd/no-output",
        path: "nodes[1]",
        message: 'process "a" has inputs but no output',
        hint: "add a flow out of it",
      },
    ]);
  });

  it("does not apply the input/output checks to stores and externals", () => {
    const { diagram, issues } = run(
      withNodes([x("e"), s("d"), p("a")], { flows: ["e -> a: in", "a -> d: out"] }),
    );
    expect(diagram?.nodes).toHaveLength(3);
    expect(issues).toEqual([]);
  });

  it("warns once on a node with no flows (and not no-input/no-output)", () => {
    const { diagram, issues } = run(
      withNodes([x("e"), p("a"), p("lonely")], { flows: ["e -> a: in", "a -> e: out"] }),
    );
    expect(diagram?.nodes).toHaveLength(3);
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "dfd/unconnected",
        path: "nodes[2]",
        message: 'node "lonely" has no flows',
        hint: "connect it with a flow or remove it",
      },
    ]);
  });

  it("warns on a repeated flow and keeps both", () => {
    const { diagram, issues } = run(
      withNodes([x("e"), p("a")], { flows: ["e -> a: in", "a -> e: out", "e -> a: in"] }),
    );
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "edge/duplicate",
        path: "flows[2]",
        message: "same as flows[0]",
      },
    ]);
    expect(diagram?.flows).toHaveLength(3);
  });

  it("warns when there are more than 60 nodes", () => {
    const nodes = [x("hub"), ...Array.from({ length: 60 }, (_, i) => p(`p${i}`))];
    const flows = nodes.slice(1).flatMap((n) => [`hub -> ${n.id}: i`, `${n.id} -> hub: o`]);
    const { diagram, issues } = run(withNodes(nodes, { flows }));
    expect(diagram?.nodes).toHaveLength(61);
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "size/large",
        path: "nodes",
        message: "61 nodes",
        hint: "diagrams read best under 60 nodes; consider splitting by area",
        data: { metric: "nodes", actual: 61, limit: 60 },
      },
    ]);
  });
});
