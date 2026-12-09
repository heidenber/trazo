// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { z } from "zod";
import { sizeWarning, type Issue } from "../validate/issues.js";
import { IdRegistry } from "../validate/refs.js";
import {
  edgeSchema,
  error_,
  idSchema,
  textSchema,
  themeSchema,
  warning,
  type ThemeName,
} from "./common.js";

export const ACTIVITY_KINDS = [
  "initial",
  "final",
  "flow-final",
  "action",
  "decision",
  "merge",
  "fork",
  "join",
  "object",
] as const;

export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

export interface ActivityNode {
  id: string;
  kind: ActivityKind;
  label?: string;
  state?: string;
  note?: string;
  source?: string;
}

export interface ActivityFlow {
  from: string;
  to: string;
  label?: string;
}

export interface ActivityPartition {
  id: string;
  label: string;
  note?: string;
  nodes: string[];
}

export interface ActivityDiagram {
  type: "activity";
  title: string;
  description?: string;
  theme: ThemeName;
  direction: "down" | "right";
  nodes: ActivityNode[];
  flows: ActivityFlow[];
  partitions: ActivityPartition[];
}

// Only "->" is a flow; the shared parser always sets style "sync", which is ignored.
const activityFlow = edgeSchema("activity", ["->"], ["sync"]);

export const activitySchema = z.strictObject({
  type: z.literal("activity"),
  title: textSchema,
  description: textSchema.optional(),
  theme: themeSchema.optional(),
  direction: z.enum(["down", "right"]).optional(),
  nodes: z
    .array(
      z.strictObject({
        id: idSchema,
        label: textSchema.optional(),
        // The string step makes a missing kind report schema/required, not an enum error.
        kind: z.string().pipe(z.enum(ACTIVITY_KINDS)),
        state: textSchema.optional(),
        note: textSchema.optional(),
        source: textSchema.optional(),
      }),
    )
    .min(1),
  flows: z.array(activityFlow).optional(),
  partitions: z
    .array(
      z.strictObject({
        id: idSchema,
        label: textSchema.optional(),
        note: textSchema.optional(),
        nodes: z.array(idSchema).min(1),
      }),
    )
    .optional(),
});

type Parsed = z.output<typeof activitySchema>;

const LARGE_DIAGRAM = 40;
const MAX_PARTITIONS = 6;

// [code, incoming rule, outgoing rule, hint] per kind; a rule is "one" (exactly 1) or "many" (at least 2).
// Codes are literals so the docs-sync test can find them in src/.
const ARITY: Partial<Record<ActivityKind, [string, "one" | "many", "one" | "many", string]>> = {
  decision: [
    "activity/decision-arity",
    "one",
    "many",
    "a decision chooses between at least two outcomes",
  ],
  fork: [
    "activity/fork-arity",
    "one",
    "many",
    "a fork splits one flow into at least two parallel branches",
  ],
  merge: [
    "activity/merge-arity",
    "many",
    "one",
    "a merge joins at least two alternative flows into one",
  ],
  join: [
    "activity/join-arity",
    "many",
    "one",
    "a join waits for at least two parallel branches and continues as one",
  ],
};
const WORDS = { one: "exactly one", many: "at least two" };
const meets = (rule: "one" | "many", n: number) => (rule === "one" ? n === 1 : n >= 2);

export function buildActivity(input: Parsed): { diagram?: ActivityDiagram; issues: Issue[] } {
  const issues: Issue[] = [];
  const partitions = input.partitions ?? [];
  const ids = new IdRegistry(issues, { noun: "node", code: "ref/unknown-node" });
  const nodeIds = new Set(input.nodes.map((n) => n.id));
  input.nodes.forEach((n, i) => ids.claim(n.id, `nodes[${i}].id`));
  partitions.forEach((p, i) => ids.claim(p.id, `partitions[${i}].id`));

  let badRefs = false;
  const unknownNode = (id: string, path: string) => {
    const unknown = ids.unknown(id, path, nodeIds);
    badRefs ||= unknown;
    return unknown;
  };

  const partitionOf = new Map<string, string>();
  partitions.forEach((p, pi) =>
    p.nodes.forEach((id, ni) => {
      const at = `partitions[${pi}].nodes[${ni}]`;
      if (unknownNode(id, at)) return;
      const existing = partitionOf.get(id);
      if (existing !== undefined)
        return void issues.push(
          error_(
            "partition/multiple-partitions",
            at,
            `"${id}" is already in partition "${existing}"`,
            "a node belongs to one partition",
          ),
        );
      partitionOf.set(id, p.id);
    }),
  );

  input.nodes.forEach((n, i) => {
    const at = `nodes[${i}]`;
    if (partitions.length > 0 && !partitionOf.has(n.id))
      issues.push(
        error_(
          "partition/missing",
          at,
          `"${n.id}" is not in any partition`,
          "add it to a partition's nodes",
        ),
      );
    if ((n.kind === "action" || n.kind === "object") && n.label === undefined)
      issues.push(
        error_(
          "activity/label-required",
          at,
          `${n.kind} "${n.id}" has no label`,
          `give the ${n.kind} a label`,
        ),
      );
    if (n.state !== undefined && n.kind !== "object")
      issues.push(
        error_(
          "activity/state-on-non-object",
          `${at}.state`,
          "only object nodes have a state",
          'remove "state" or use kind "object"',
        ),
      );
  });

  const kindOf = new Map(input.nodes.map((n) => [n.id, n.kind]));
  const flows: ActivityFlow[] = [];
  const flowAt: number[] = []; // input index of each kept flow
  const seen = new Map<string, number>();
  (input.flows ?? []).forEach((f, i) => {
    const at = `flows[${i}]`;
    const badFrom = unknownNode(f.from, `${at}.from`);
    const badTo = unknownNode(f.to, `${at}.to`);
    if (badFrom || badTo) return;
    if (f.from === f.to)
      return void issues.push(
        error_("activity/self-flow", at, `node "${f.from}" flows to itself`, "remove the flow"),
      );
    const flow: ActivityFlow = { from: f.from, to: f.to };
    if (f.label !== undefined) flow.label = f.label;
    const key = JSON.stringify([f.from, f.to, f.label ?? null]);
    const first = seen.get(key);
    if (first !== undefined) issues.push(warning("edge/duplicate", at, `same as flows[${first}]`));
    else seen.set(key, i);
    flows.push(flow);
    flowAt.push(i);
  });

  if (!badRefs) checkStructure(input, flows, flowAt, kindOf, issues);

  if (input.nodes.length > LARGE_DIAGRAM)
    issues.push(
      sizeWarning(
        "nodes",
        "nodes",
        input.nodes.length,
        LARGE_DIAGRAM,
        `activities read best under ${LARGE_DIAGRAM} nodes; consider splitting by behavior`,
      ),
    );
  if (partitions.length > MAX_PARTITIONS)
    issues.push(
      warning(
        "partition/many",
        "partitions",
        `${partitions.length} partitions`,
        `activities read best with ${MAX_PARTITIONS} partitions or fewer; consider splitting the behavior`,
      ),
    );

  if (issues.some((issue) => issue.severity === "error")) return { issues };

  const diagram: ActivityDiagram = {
    type: "activity",
    title: input.title,
    theme: input.theme ?? "light",
    direction: input.direction ?? "down",
    nodes: input.nodes.map((n) => {
      const node: ActivityNode = { id: n.id, kind: n.kind };
      if (n.label !== undefined) node.label = n.label;
      if (n.state !== undefined) node.state = n.state;
      if (n.note !== undefined) node.note = n.note;
      if (n.source !== undefined) node.source = n.source;
      return node;
    }),
    flows,
    partitions: partitions.map((p) => {
      const out: ActivityPartition = { id: p.id, label: p.label ?? p.id, nodes: p.nodes };
      if (p.note !== undefined) out.note = p.note;
      return out;
    }),
  };
  if (input.description !== undefined) diagram.description = input.description;
  return { diagram, issues };
}

// Runs only when every reference resolved. Arity counts distinct neighbours, so a
// repeated flow (already an edge/duplicate warning) does not also break an arity rule.
function checkStructure(
  input: Parsed,
  flows: ActivityFlow[],
  flowAt: number[],
  kindOf: Map<string, ActivityKind>,
  issues: Issue[],
): void {
  const ins = new Map<string, Set<string>>();
  const outs = new Map<string, Set<string>>();
  const next = new Map<string, string[]>();
  const add = (m: Map<string, Set<string>>, k: string, v: string) =>
    m.set(k, (m.get(k) ?? new Set()).add(v));
  for (const f of flows) {
    add(outs, f.from, f.to);
    add(ins, f.to, f.from);
    next.set(f.from, [...(next.get(f.from) ?? []), f.to]);
  }
  const nIn = (id: string) => ins.get(id)?.size ?? 0;
  const nOut = (id: string) => outs.get(id)?.size ?? 0;

  flows.forEach((f, k) => {
    const kind = kindOf.get(f.from)!;
    const at = `flows[${flowAt[k]}]`;
    if (kind === "final" || kind === "flow-final")
      issues.push(
        error_(
          "activity/final-outgoing",
          at,
          `${kind} "${f.from}" has an outgoing flow`,
          "nothing happens after a final node; remove the flow",
        ),
      );
    if (kind === "object" && kindOf.get(f.to) === "object")
      issues.push(
        error_(
          "activity/object-flow",
          at,
          `object "${f.from}" flows straight to object "${f.to}"`,
          "route it through an action",
        ),
      );
    if (kind === "decision" && f.label === undefined)
      issues.push(
        warning(
          "activity/decision-guard",
          at,
          `flow "${f.from}" -> "${f.to}" leaving a decision has no guard`,
          `write the condition, e.g. "${f.from} -> ${f.to}: yes"`,
        ),
      );
  });

  const initials = input.nodes.filter((n) => n.kind === "initial");
  input.nodes.forEach((n, i) => {
    const at = `nodes[${i}]`;
    const [inn, out] = [nIn(n.id), nOut(n.id)];
    if (n.kind === "initial") {
      if (inn > 0)
        issues.push(
          error_(
            "activity/initial-incoming",
            at,
            `initial "${n.id}" has an incoming flow`,
            "an initial node only starts the flow",
          ),
        );
      else if (out !== 1)
        issues.push(
          error_(
            "activity/initial-incoming",
            at,
            `initial "${n.id}" needs exactly one outgoing flow (has ${out})`,
            "give it a single flow to the first step",
          ),
        );
    }
    const rule = ARITY[n.kind];
    if (rule && !(meets(rule[1], inn) && meets(rule[2], out)))
      issues.push(
        error_(
          rule[0],
          at,
          `${n.kind} "${n.id}" needs ${WORDS[rule[1]]} incoming and ${WORDS[rule[2]]} outgoing flows (has ${inn} in, ${out} out)`,
          rule[3],
        ),
      );
    if (n.kind === "object" && (inn > 1 || out > 1)) {
      const [count, dir] = inn > 1 ? [inn, "incoming"] : [out, "outgoing"];
      issues.push(
        error_(
          "activity/object-flow",
          at,
          `object "${n.id}" has ${count} ${dir} flows`,
          "an object holds one flow in and one out; combine them in an action",
        ),
      );
    }
    if (out === 0 && n.kind !== "final" && n.kind !== "flow-final" && n.kind !== "initial")
      issues.push(
        warning(
          "activity/dead-end",
          at,
          `"${n.id}" has no outgoing flow`,
          "connect it onward or end it with a final node",
        ),
      );
  });

  if (initials.length === 0)
    issues.push(
      warning(
        "activity/no-initial",
        "nodes",
        "no initial node",
        'add a node of kind "initial" where the flow starts',
      ),
    );
  else {
    const reached = new Set(initials.map((n) => n.id));
    const queue = [...reached];
    for (let id = queue.pop(); id !== undefined; id = queue.pop())
      for (const to of next.get(id) ?? [])
        if (!reached.has(to)) {
          reached.add(to);
          queue.push(to);
        }
    input.nodes.forEach((n, i) => {
      if (!reached.has(n.id))
        issues.push(
          warning(
            "activity/unreachable",
            `nodes[${i}]`,
            `"${n.id}" cannot be reached from an initial node`,
            "connect it to the flow",
          ),
        );
    });
  }
  if (!input.nodes.some((n) => n.kind === "final" || n.kind === "flow-final"))
    issues.push(
      warning(
        "activity/no-final",
        "nodes",
        "no final node",
        'end the flow with a node of kind "final" or "flow-final"',
      ),
    );
}
