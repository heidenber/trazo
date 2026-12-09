// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { describe, expect, it } from "vitest";
import { activitySchema, buildActivity } from "../../src/model/activity.js";
import { fromZod } from "../../src/model/common.js";
import type { Issue } from "../../src/validate/issues.js";

function run(raw: unknown): { diagram?: unknown; issues: Issue[] } {
  const parsed = activitySchema.safeParse(raw, { reportInput: true });
  if (!parsed.success) return { issues: fromZod(parsed.error, activitySchema) };
  return buildActivity(parsed.data);
}

// The approved design example (odd/trazo/t5-activity-design.md section 2).
const base = {
  type: "activity",
  title: "Order fulfilment",
  direction: "down",
  partitions: [
    { id: "customer", label: "Customer", nodes: ["start", "place", "paid"] },
    {
      id: "shop",
      label: "Shop",
      nodes: ["check", "ok", "pay", "split", "pack", "ship", "sync", "order", "done", "rejected"],
    },
  ],
  nodes: [
    { id: "start", kind: "initial" },
    { id: "place", label: "Place order", kind: "action" },
    { id: "check", label: "Check stock", kind: "action" },
    { id: "ok", kind: "decision" },
    { id: "split", kind: "fork" },
    { id: "pay", label: "Charge card", kind: "action" },
    { id: "pack", label: "Pack items", kind: "action" },
    { id: "sync", kind: "join" },
    { id: "order", label: "Order", kind: "object", state: "paid" },
    { id: "ship", label: "Ship order", kind: "action" },
    { id: "done", kind: "final" },
    { id: "rejected", kind: "flow-final" },
    { id: "paid", label: "Notify customer", kind: "action" },
  ],
  flows: [
    "start -> place",
    "place -> check",
    "check -> ok",
    "ok -> split: in stock",
    "ok -> rejected: out of stock",
    "split -> pay",
    "split -> pack",
    "pay -> sync",
    "pack -> sync",
    "sync -> order",
    "order -> ship",
    "ship -> paid",
    "paid -> done",
  ],
};

const c = (id: string, kind: string) => ({ id, kind });
const a = (id: string) => ({ id, kind: "action", label: id });
const mini = (nodes: unknown[], flows: unknown[], rest: Record<string, unknown> = {}) => ({
  type: "activity",
  title: "T",
  nodes,
  flows,
  ...rest,
});
// initial -> action -> final: a graph with no issues.
const ok = (rest: Record<string, unknown> = {}) =>
  mini([c("s", "initial"), a("a"), c("f", "final")], ["s -> a", "a -> f"], rest);

/** All issues with one code; asserts the diagram state so "none" can never pass on a stub. */
function byCode(raw: unknown, code: string, expectDiagram: boolean): Issue[] {
  const { diagram, issues } = run(raw);
  expect(diagram !== undefined).toBe(expectDiagram);
  return issues.filter((i) => i.code === code);
}
const errors = (raw: unknown, code: string) => byCode(raw, code, false);
const warnings = (raw: unknown, code: string) => byCode(raw, code, true);

function only(raw: unknown): Issue {
  const { diagram, issues } = run(raw);
  expect(issues).toHaveLength(1);
  expect(diagram).toBeUndefined();
  return issues[0]!;
}

describe("activity: valid input", () => {
  it("accepts the full design example with no issues and normalizes it", () => {
    const { diagram, issues } = run(base);
    expect(issues).toEqual([]);
    expect(diagram).toEqual({
      type: "activity",
      title: "Order fulfilment",
      theme: "light",
      direction: "down",
      partitions: base.partitions,
      nodes: base.nodes,
      flows: [
        { from: "start", to: "place" },
        { from: "place", to: "check" },
        { from: "check", to: "ok" },
        { from: "ok", to: "split", label: "in stock" },
        { from: "ok", to: "rejected", label: "out of stock" },
        { from: "split", to: "pay" },
        { from: "split", to: "pack" },
        { from: "pay", to: "sync" },
        { from: "pack", to: "sync" },
        { from: "sync", to: "order" },
        { from: "order", to: "ship" },
        { from: "ship", to: "paid" },
        { from: "paid", to: "done" },
      ],
    });
  });

  it("applies defaults: theme light, direction down, no partitions, partition label = id, no id fallback for control nodes", () => {
    const { diagram, issues } = run(
      ok({ partitions: [{ id: "p", nodes: ["s", "a", "f"] }], flows: ["s -> a", "a -> f"] }),
    );
    expect(issues).toEqual([]);
    expect(diagram).toMatchObject({
      theme: "light",
      direction: "down",
      partitions: [{ id: "p", label: "p", nodes: ["s", "a", "f"] }],
      nodes: [
        { id: "s", kind: "initial" },
        { id: "a", kind: "action", label: "a" },
        { id: "f", kind: "final" },
      ],
    });
    const none = run(ok());
    expect(none.issues).toEqual([]);
    expect(none.diagram).toMatchObject({ partitions: [] });
    expect((none.diagram as { nodes: object[] }).nodes[0]).not.toHaveProperty("label");
  });

  it("keeps description, theme, direction, note, source, a control label and the object form of a flow", () => {
    const { diagram, issues } = run({
      type: "activity",
      title: "T",
      description: "d",
      theme: "dark",
      direction: "right",
      nodes: [
        { id: "s", kind: "initial", label: "Go" },
        { id: "a", kind: "action", label: "A", note: "n", source: "a.ts" },
        c("f", "final"),
      ],
      flows: [
        { from: "s", to: "a", label: "x" },
        { from: "a", to: "f" },
      ],
    });
    expect(issues).toEqual([]);
    expect(diagram).toMatchObject({
      description: "d",
      theme: "dark",
      direction: "right",
      nodes: [
        { id: "s", kind: "initial", label: "Go" },
        { id: "a", kind: "action", label: "A", note: "n", source: "a.ts" },
        { id: "f", kind: "final" },
      ],
      flows: [
        { from: "s", to: "a", label: "x" },
        { from: "a", to: "f" },
      ],
    });
  });

  it("keeps a plain label on a flow that does not leave a decision", () => {
    const { diagram, issues } = run(
      mini([c("s", "initial"), a("a"), c("f", "final")], ["s -> a: go", "a -> f: done"]),
    );
    expect(issues).toEqual([]);
    expect((diagram as { flows: object[] }).flows).toEqual([
      { from: "s", to: "a", label: "go" },
      { from: "a", to: "f", label: "done" },
    ]);
  });
});

describe("activity: schema", () => {
  it("rejects an unknown field and lists the allowed ones", () => {
    expect(only({ ...base, color: "red" })).toEqual({
      severity: "error",
      code: "schema/unknown-field",
      path: "color",
      message: "unknown field",
      hint: "allowed: type, title, description, theme, direction, nodes, flows, partitions",
    });
  });

  it("rejects a node without kind", () => {
    expect(only(mini([{ id: "a", label: "A" }], []))).toEqual({
      severity: "error",
      code: "schema/required",
      path: "nodes[0].kind",
      message: "missing",
    });
  });

  it("rejects an unknown kind and lists the nine kinds", () => {
    expect(only(mini([{ id: "a", kind: "task" }], []))).toEqual({
      severity: "error",
      code: "schema/enum",
      path: "nodes[0].kind",
      message: 'unknown value "task"',
      hint: "use one of: initial, final, flow-final, action, decision, merge, fork, join, object",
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

  it("rejects an empty node list and an empty partition", () => {
    expect(only({ ...base, nodes: [] })).toEqual({
      severity: "error",
      code: "schema/empty",
      path: "nodes",
      message: "must not be empty",
    });
    expect(only({ ...base, partitions: [{ id: "p", nodes: [] }] })).toEqual({
      severity: "error",
      code: "schema/empty",
      path: "partitions[0].nodes",
      message: "must not be empty",
    });
  });

  it("rejects an invalid node id", () => {
    expect(only(mini([{ id: "web app", kind: "action", label: "W" }], []))).toEqual({
      severity: "error",
      code: "schema/id",
      path: "nodes[0].id",
      message: 'invalid id "web app"',
      hint: "start with a letter or _, then letters, digits, _, . or -",
    });
  });

  it("rejects an unreadable flow and the async and reply arrows", () => {
    expect(only({ ...base, flows: ["start => place"] })).toMatchObject({
      severity: "error",
      code: "edge/syntax",
      path: "flows[0]",
      message: 'cannot read "start => place"',
    });
    expect(only({ ...base, flows: ["start ~> place"] })).toMatchObject({
      severity: "error",
      code: "edge/arrow",
      path: "flows[0]",
      message: 'arrow "~>" is not available in activity diagrams',
    });
    expect(only({ ...base, flows: ["start --> place"] })).toMatchObject({
      severity: "error",
      code: "edge/arrow",
      path: "flows[0]",
      message: 'arrow "-->" is not available in activity diagrams',
    });
  });
});

describe("activity: references", () => {
  it("rejects an unknown flow endpoint with a suggestion", () => {
    expect(
      only(mini([c("s", "initial"), a("place"), c("f", "final")], ["s -> plcae", "place -> f"])),
    ).toEqual({
      severity: "error",
      code: "ref/unknown-node",
      path: "flows[0].to",
      message: 'unknown node "plcae"',
      hint: 'did you mean "place"?',
    });
    expect(
      only(mini([c("s", "initial"), a("place"), c("f", "final")], ["s -> place", "plcae -> f"])),
    ).toMatchObject({
      code: "ref/unknown-node",
      path: "flows[1].from",
      message: 'unknown node "plcae"',
    });
  });

  it("rejects an unknown partition node, and a partition id used as a node", () => {
    expect(only(ok({ partitions: [{ id: "p", nodes: ["s", "a", "f", "aa"] }] }))).toEqual({
      severity: "error",
      code: "ref/unknown-node",
      path: "partitions[0].nodes[3]",
      message: 'unknown node "aa"',
      hint: 'did you mean "a"?',
    });
    expect(
      only(ok({ partitions: [{ id: "p", nodes: ["s", "a", "f"] }], flows: ["s -> a", "a -> p"] })),
    ).toMatchObject({ code: "ref/unknown-node", path: "flows[1].to", message: 'unknown node "p"' });
  });

  it("rejects duplicate ids, also between a node and a partition", () => {
    expect(
      only(mini([c("s", "initial"), a("a"), a("a"), c("f", "final")], ["s -> a", "a -> f"])),
    ).toEqual({
      severity: "error",
      code: "ref/duplicate-id",
      path: "nodes[2].id",
      message: 'duplicate id "a"',
      hint: "first used at nodes[1].id",
    });
    expect(only(ok({ partitions: [{ id: "a", nodes: ["s", "a", "f"] }] }))).toMatchObject({
      code: "ref/duplicate-id",
      path: "partitions[0].id",
      message: 'duplicate id "a"',
      hint: "first used at nodes[1].id",
    });
  });

  it("runs the structure rules only when every reference resolves", () => {
    // d has one outgoing flow (arity violation) but a flow is dangling.
    const { diagram, issues } = run(
      mini(
        [c("s", "initial"), c("d", "decision"), c("f", "final")],
        ["s -> d", "d -> f: x", "d -> nope"],
      ),
    );
    expect(diagram).toBeUndefined();
    expect(issues.map((i) => i.code)).toEqual(["ref/unknown-node"]);
  });
});

describe("activity: flows", () => {
  it("rejects a flow from a node to itself", () => {
    const found = errors(
      mini([c("s", "initial"), a("a"), c("f", "final")], ["s -> a", "a -> a", "a -> f"]),
      "activity/self-flow",
    );
    expect(found).toEqual([
      {
        severity: "error",
        code: "activity/self-flow",
        path: "flows[1]",
        message: 'node "a" flows to itself',
        hint: "remove the flow",
      },
    ]);
  });

  it("warns on a repeated flow and keeps both", () => {
    const raw = mini(
      [c("s", "initial"), a("a"), c("f", "final")],
      ["s -> a: x", "s -> a: x", "a -> f"],
    );
    expect(warnings(raw, "edge/duplicate")).toEqual([
      {
        severity: "warning",
        code: "edge/duplicate",
        path: "flows[1]",
        message: "same as flows[0]",
      },
    ]);
    expect(
      warnings(
        mini([c("s", "initial"), a("a"), c("f", "final")], ["s -> a: x", "s -> a: y", "a -> f"]),
        "edge/duplicate",
      ),
    ).toEqual([]);
  });
});

describe("activity: initial and final nodes", () => {
  const s3 = [c("s", "initial"), a("a"), c("f", "final")];

  it("rejects an incoming flow into an initial node", () => {
    expect(errors(mini(s3, ["a -> s", "s -> a", "a -> f"]), "activity/initial-incoming")).toEqual([
      {
        severity: "error",
        code: "activity/initial-incoming",
        path: "nodes[0]",
        message: 'initial "s" has an incoming flow',
        hint: "an initial node only starts the flow",
      },
    ]);
  });

  it("rejects an initial node without exactly one outgoing flow", () => {
    expect(errors(mini(s3, ["a -> f"]), "activity/initial-incoming")).toEqual([
      {
        severity: "error",
        code: "activity/initial-incoming",
        path: "nodes[0]",
        message: 'initial "s" needs exactly one outgoing flow (has 0)',
        hint: "give it a single flow to the first step",
      },
    ]);
    const two = mini(
      [c("s", "initial"), a("a"), a("b"), c("f", "final")],
      ["s -> a", "s -> b", "a -> f", "b -> f"],
    );
    expect(errors(two, "activity/initial-incoming")).toMatchObject([
      { path: "nodes[0]", message: 'initial "s" needs exactly one outgoing flow (has 2)' },
    ]);
  });

  it("accepts an initial node with one outgoing flow and none incoming", () => {
    expect(warnings(ok(), "activity/initial-incoming")).toEqual([]);
  });

  it.each(["final", "flow-final"])("rejects an outgoing flow from a %s node", (kind) => {
    const raw = mini(
      [c("s", "initial"), a("a"), c("f", kind), a("b")],
      ["s -> a", "a -> f", "f -> b"],
    );
    expect(errors(raw, "activity/final-outgoing")).toEqual([
      {
        severity: "error",
        code: "activity/final-outgoing",
        path: "flows[2]",
        message: `${kind} "f" has an outgoing flow`,
        hint: "nothing happens after a final node; remove the flow",
      },
    ]);
  });
});

// A node `n` of the kind under test with `ins` feeding actions and `outs` receiving actions.
function arity(kind: string, ins: number, outs: number) {
  const feed = Array.from({ length: ins }, (_, i) => `i${i}`);
  const take = Array.from({ length: outs }, (_, i) => `o${i}`);
  return mini(
    [
      c("s", "initial"),
      c("n", kind),
      ...(ins > 1 ? [c("k", "fork")] : []),
      ...feed.map(a),
      ...take.map(a),
      c("f", "final"),
    ],
    [
      // Several feeders hang off a fork: an initial node may have only one outgoing flow.
      ...(ins > 1 ? ["s -> k"] : []),
      ...feed.flatMap((id) => [ins > 1 ? `k -> ${id}` : `s -> ${id}`, `${id} -> n`]),
      ...take.flatMap((id) => [kind === "decision" ? `n -> ${id}: g` : `n -> ${id}`, `${id} -> f`]),
    ],
  );
}

describe("activity: decision, merge, fork and join arity", () => {
  const rules: Record<string, [string, string, string]> = {
    decision: [
      "exactly one incoming",
      "at least two outgoing",
      "a decision chooses between at least two outcomes",
    ],
    fork: [
      "exactly one incoming",
      "at least two outgoing",
      "a fork splits one flow into at least two parallel branches",
    ],
    merge: [
      "at least two incoming",
      "exactly one outgoing",
      "a merge joins at least two alternative flows into one",
    ],
    join: [
      "at least two incoming",
      "exactly one outgoing",
      "a join waits for at least two parallel branches and continues as one",
    ],
  };
  const splitters: [number, number][] = [
    [1, 2],
    [1, 3],
  ];
  const joiners: [number, number][] = [
    [2, 1],
    [3, 1],
  ];
  const badSplit: [number, number][] = [
    [1, 1],
    [1, 0],
    [2, 2],
    [0, 2],
  ];
  const badJoin: [number, number][] = [
    [1, 1],
    [2, 2],
    [2, 0],
    [0, 1],
  ];

  for (const kind of Object.keys(rules)) {
    const [inRule, outRule, hint] = rules[kind]!;
    const split = kind === "decision" || kind === "fork";

    it(`${kind}: reports the counts it found, at the node`, () => {
      const [i, o] = [1, 1];
      expect(errors(arity(kind, i, o), `activity/${kind}-arity`)).toEqual([
        {
          severity: "error",
          code: `activity/${kind}-arity`,
          path: "nodes[1]",
          message: `${kind} "n" needs ${inRule} and ${outRule} flows (has ${i} in, ${o} out)`,
          hint,
        },
      ]);
    });

    it(`${kind}: rejects every wrong arity`, () => {
      for (const [i, o] of split ? badSplit : badJoin) {
        expect(errors(arity(kind, i, o), `activity/${kind}-arity`)).toHaveLength(1);
      }
    });

    it(`${kind}: accepts the boundary and larger arities`, () => {
      const good = split ? splitters : joiners;
      expect(good).toHaveLength(2);
      for (const [i, o] of good) {
        expect(warnings(arity(kind, i, o), `activity/${kind}-arity`)).toEqual([]);
      }
    });
  }
});

describe("activity: object nodes", () => {
  const obj = (id: string) => ({ id, kind: "object", label: id });

  it("rejects a flow between two object nodes", () => {
    const raw = mini(
      [c("s", "initial"), a("a"), obj("o1"), obj("o2"), a("b"), c("f", "final")],
      ["s -> a", "a -> o1", "o1 -> o2", "o2 -> b", "b -> f"],
    );
    expect(errors(raw, "activity/object-flow")).toEqual([
      {
        severity: "error",
        code: "activity/object-flow",
        path: "flows[2]",
        message: 'object "o1" flows straight to object "o2"',
        hint: "route it through an action",
      },
    ]);
  });

  it("rejects an object with more than one incoming or outgoing flow", () => {
    const manyIn = mini(
      [c("s", "initial"), c("k", "fork"), a("a"), a("b"), obj("o"), a("c"), c("f", "final")],
      ["s -> k", "k -> a", "k -> b", "a -> o", "b -> o", "o -> c", "c -> f"],
    );
    expect(errors(manyIn, "activity/object-flow")).toEqual([
      {
        severity: "error",
        code: "activity/object-flow",
        path: "nodes[4]",
        message: 'object "o" has 2 incoming flows',
        hint: "an object holds one flow in and one out; combine them in an action",
      },
    ]);
    const manyOut = mini(
      [c("s", "initial"), a("a"), obj("o"), a("b"), a("c"), c("f", "final")],
      ["s -> a", "a -> o", "o -> b", "o -> c", "b -> f", "c -> f"],
    );
    expect(errors(manyOut, "activity/object-flow")).toEqual([
      {
        severity: "error",
        code: "activity/object-flow",
        path: "nodes[2]",
        message: 'object "o" has 2 outgoing flows',
        hint: "an object holds one flow in and one out; combine them in an action",
      },
    ]);
  });

  it("accepts an object with one flow in and one out, and keeps a flow label on it", () => {
    const raw = mini(
      [c("s", "initial"), a("a"), obj("o"), a("b"), c("f", "final")],
      ["s -> a", "a -> o: data", "o -> b", "b -> f"],
    );
    expect(warnings(raw, "activity/object-flow")).toEqual([]);
  });

  it.each(["action", "object"])("rejects a %s without a label", (kind) => {
    const raw = mini([c("s", "initial"), { id: "x", kind }, c("f", "final")], ["s -> x", "x -> f"]);
    expect(errors(raw, "activity/label-required")).toEqual([
      {
        severity: "error",
        code: "activity/label-required",
        path: "nodes[1]",
        message: `${kind} "x" has no label`,
        hint: `give the ${kind} a label`,
      },
    ]);
  });

  it("accepts state on an object and rejects it on any other kind", () => {
    const good = mini(
      [c("s", "initial"), a("a"), { ...obj("o"), state: "paid" }, a("b"), c("f", "final")],
      ["s -> a", "a -> o", "o -> b", "b -> f"],
    );
    expect(warnings(good, "activity/state-on-non-object")).toEqual([]);
    const bad = mini(
      [c("s", "initial"), { ...a("a"), state: "x" }, c("f", "final")],
      ["s -> a", "a -> f"],
    );
    expect(errors(bad, "activity/state-on-non-object")).toEqual([
      {
        severity: "error",
        code: "activity/state-on-non-object",
        path: "nodes[1].state",
        message: "only object nodes have a state",
        hint: 'remove "state" or use kind "object"',
      },
    ]);
  });
});

describe("activity: partitions", () => {
  it("rejects a node listed in two partitions", () => {
    const raw = ok({
      partitions: [
        { id: "one", nodes: ["s", "a", "f"] },
        { id: "two", nodes: ["a"] },
      ],
    });
    expect(errors(raw, "partition/multiple-partitions")).toEqual([
      {
        severity: "error",
        code: "partition/multiple-partitions",
        path: "partitions[1].nodes[0]",
        message: '"a" is already in partition "one"',
        hint: "a node belongs to one partition",
      },
    ]);
  });

  it("rejects a node in no partition when partitions exist, one issue per node", () => {
    const raw = ok({ partitions: [{ id: "p", nodes: ["s"] }] });
    expect(errors(raw, "partition/missing")).toEqual([
      {
        severity: "error",
        code: "partition/missing",
        path: "nodes[1]",
        message: '"a" is not in any partition',
        hint: "add it to a partition's nodes",
      },
      {
        severity: "error",
        code: "partition/missing",
        path: "nodes[2]",
        message: '"f" is not in any partition',
        hint: "add it to a partition's nodes",
      },
    ]);
  });

  it("accepts no partitions, and accepts every node in exactly one", () => {
    expect(warnings(ok(), "partition/missing")).toEqual([]);
    expect(
      warnings(
        ok({
          partitions: [
            { id: "p", nodes: ["s", "a"] },
            { id: "q", nodes: ["f"] },
          ],
        }),
        "partition/missing",
      ),
    ).toEqual([]);
  });
});

describe("activity: warnings", () => {
  it("warns when there is no initial node", () => {
    const raw = mini([a("a"), c("f", "final")], ["a -> f"]);
    expect(warnings(raw, "activity/no-initial")).toEqual([
      {
        severity: "warning",
        code: "activity/no-initial",
        path: "nodes",
        message: "no initial node",
        hint: 'add a node of kind "initial" where the flow starts',
      },
    ]);
    expect(warnings(ok(), "activity/no-initial")).toEqual([]);
  });

  it("warns when there is no final or flow-final node, and accepts either", () => {
    const raw = mini([c("s", "initial"), a("a"), a("b")], ["s -> a", "a -> b"]);
    expect(warnings(raw, "activity/no-final")).toEqual([
      {
        severity: "warning",
        code: "activity/no-final",
        path: "nodes",
        message: "no final node",
        hint: 'end the flow with a node of kind "final" or "flow-final"',
      },
    ]);
    expect(warnings(ok(), "activity/no-final")).toEqual([]);
    const flowFinal = mini([c("s", "initial"), a("a"), c("f", "flow-final")], ["s -> a", "a -> f"]);
    expect(warnings(flowFinal, "activity/no-final")).toEqual([]);
  });

  it("warns on a flow leaving a decision without a guard, only there", () => {
    const nodes = [c("s", "initial"), c("d", "decision"), a("x"), a("y"), c("f", "final")];
    const flows = ["s -> d", "d -> x: yes", "d -> y", "x -> f", "y -> f"];
    expect(warnings(mini(nodes, flows), "activity/decision-guard")).toEqual([
      {
        severity: "warning",
        code: "activity/decision-guard",
        path: "flows[2]",
        message: 'flow "d" -> "y" leaving a decision has no guard',
        hint: 'write the condition, e.g. "d -> y: yes"',
      },
    ]);
    // Unlabelled flows elsewhere (s -> d, x -> f) never warn; a guarded decision is clean.
    expect(
      warnings(
        mini(nodes, ["s -> d", "d -> x: yes", "d -> y: no", "x -> f", "y -> f"]),
        "activity/decision-guard",
      ),
    ).toEqual([]);
  });

  it("warns on a node without outgoing flow, except final and flow-final", () => {
    const raw = mini(
      [c("s", "initial"), a("a"), a("b"), c("f", "final"), c("g", "flow-final")],
      ["s -> a", "a -> b"],
    );
    expect(warnings(raw, "activity/dead-end")).toEqual([
      {
        severity: "warning",
        code: "activity/dead-end",
        path: "nodes[2]",
        message: '"b" has no outgoing flow',
        hint: "connect it onward or end it with a final node",
      },
    ]);
  });

  it("warns on a node that no initial node reaches, and skips the check without an initial", () => {
    const raw = mini(
      [c("s", "initial"), a("a"), a("island"), c("f", "final")],
      ["s -> a", "a -> f", "island -> f"],
    );
    expect(warnings(raw, "activity/unreachable")).toEqual([
      {
        severity: "warning",
        code: "activity/unreachable",
        path: "nodes[2]",
        message: '"island" cannot be reached from an initial node',
        hint: "connect it to the flow",
      },
    ]);
    expect(warnings(mini([a("a"), c("f", "final")], ["a -> f"]), "activity/unreachable")).toEqual(
      [],
    );
    expect(warnings(ok(), "activity/unreachable")).toEqual([]);
  });

  it("warns above 6 partitions and not at 6", () => {
    // One node per partition; pad with extra actions to reach n partitions.
    const build = (n: number) => {
      const extra = Array.from({ length: n - 3 }, (_, i) => a(`x${i}`));
      const nodes = [c("s", "initial"), a("a"), c("f", "final"), ...extra];
      const flows = ["s -> a", "a -> f", ...extra.map((e) => `a -> ${e.id}`)];
      const owners = nodes.map((node) => node.id);
      return mini(nodes, flows, {
        partitions: owners.map((id, i) => ({ id: `p${i}`, nodes: [id] })),
      });
    };
    expect(warnings(build(7), "partition/many")).toEqual([
      {
        severity: "warning",
        code: "partition/many",
        path: "partitions",
        message: "7 partitions",
        hint: "activities read best with 6 partitions or fewer; consider splitting the behavior",
      },
    ]);
    expect(warnings(build(6), "partition/many")).toEqual([]);
  });

  it("warns above 40 nodes with the size metric, and not at 40", () => {
    const chain = (n: number) => {
      const mid = Array.from({ length: n - 2 }, (_, i) => a(`n${i}`));
      const nodes = [c("s", "initial"), ...mid, c("f", "final")];
      const flows = nodes.slice(1).map((node, i) => `${nodes[i]!.id} -> ${node.id}`);
      return mini(nodes, flows);
    };
    expect(warnings(chain(41), "size/large")).toEqual([
      {
        severity: "warning",
        code: "size/large",
        path: "nodes",
        message: "41 nodes",
        hint: "activities read best under 40 nodes; consider splitting by behavior",
        data: { metric: "nodes", actual: 41, limit: 40 },
      },
    ]);
    expect(run(chain(40)).issues).toEqual([]);
    expect(warnings(chain(40), "size/large")).toEqual([]);
  });
});
