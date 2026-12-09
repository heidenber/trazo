// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { z } from "zod";
import { sizeWarning, type Issue } from "../validate/issues.js";
import { checkGroups } from "../validate/groups.js";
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

export const DFD_KINDS = ["process", "store", "external"] as const;

export type DfdKind = (typeof DFD_KINDS)[number];

export interface DfdNode {
  id: string;
  label: string;
  kind: DfdKind;
  note?: string;
  source?: string;
}

export interface DfdFlow {
  from: string;
  to: string;
  label?: string;
}

export interface DfdBoundary {
  id: string;
  label: string;
  children: string[];
}

export interface DfdDiagram {
  type: "dfd";
  title: string;
  description?: string;
  theme: ThemeName;
  direction: "right" | "down";
  nodes: DfdNode[];
  flows: DfdFlow[];
  boundaries: DfdBoundary[];
}

// Only "->" is a flow; the shared parser always sets style "sync", which is ignored.
const dfdFlow = edgeSchema("dfd", ["->"], ["sync"]);

export const dfdSchema = z.strictObject({
  type: z.literal("dfd"),
  title: textSchema,
  description: textSchema.optional(),
  theme: themeSchema.optional(),
  direction: z.enum(["right", "down"]).optional(),
  nodes: z
    .array(
      z.strictObject({
        id: idSchema,
        label: textSchema.optional(),
        // The string step makes a missing kind report schema/required, not an enum error.
        kind: z.string().pipe(z.enum(DFD_KINDS)),
        note: textSchema.optional(),
        source: textSchema.optional(),
      }),
    )
    .min(1),
  flows: z.array(dfdFlow).optional(),
  boundaries: z
    .array(
      z.strictObject({
        id: idSchema,
        label: textSchema.optional(),
        children: z.array(idSchema).min(1),
      }),
    )
    .optional(),
});

type Parsed = z.output<typeof dfdSchema>;

const LARGE_DIAGRAM = 60;

export function buildDfd(input: Parsed): { diagram?: DfdDiagram; issues: Issue[] } {
  const issues: Issue[] = [];
  const boundaries = input.boundaries ?? [];
  const ids = new IdRegistry(issues, { noun: "node", code: "ref/unknown-node" });
  input.nodes.forEach((n, i) => ids.claim(n.id, `nodes[${i}].id`));
  boundaries.forEach((b, i) => ids.claim(b.id, `boundaries[${i}].id`));

  checkGroups(boundaries, ids, issues, {
    path: (g, c) => `boundaries[${g}].children[${c}]`,
    noun: "boundary",
    hint: "a node belongs to one boundary; nest boundaries instead",
  });

  const kindOf = new Map(input.nodes.map((n) => [n.id, n.kind]));
  const flows: DfdFlow[] = [];
  const inCount = new Map<string, number>();
  const outCount = new Map<string, number>();
  const seen = new Map<string, number>();
  (input.flows ?? []).forEach((f, i) => {
    const at = `flows[${i}]`;
    const badFrom = ids.unknown(f.from, `${at}.from`);
    const badTo = ids.unknown(f.to, `${at}.to`);
    if (badFrom || badTo) return;
    if (f.from === f.to)
      return void issues.push(
        error_("dfd/self-flow", at, `node "${f.from}" sends data to itself`, "remove the flow"),
      );
    const a = kindOf.get(f.from);
    const b = kindOf.get(f.to);
    // A boundary id is not a node: it passes ref checks but has no kind.
    if (a === undefined || b === undefined)
      return void issues.push(
        error_(
          "ref/unknown-node",
          `${at}.${a === undefined ? "from" : "to"}`,
          `"${a === undefined ? f.from : f.to}" is a boundary, not a node`,
          "connect nodes, not boundaries",
        ),
      );
    if (a !== "process" && b !== "process")
      return void issues.push(
        error_(
          "dfd/flow-without-process",
          at,
          `"${f.from}" -> "${f.to}" is ${a} to ${b}`,
          "route the flow through a process",
        ),
      );
    const flow: DfdFlow = { from: f.from, to: f.to };
    if (f.label !== undefined) flow.label = f.label;
    else
      issues.push(
        warning(
          "dfd/unnamed-flow",
          at,
          `flow "${f.from}" -> "${f.to}" has no label`,
          `write what data moves, e.g. "${f.from} -> ${f.to}: order"`,
        ),
      );
    const key = JSON.stringify([f.from, f.to, f.label ?? null]);
    const first = seen.get(key);
    if (first !== undefined) issues.push(warning("edge/duplicate", at, `same as flows[${first}]`));
    else seen.set(key, i);
    outCount.set(f.from, (outCount.get(f.from) ?? 0) + 1);
    inCount.set(f.to, (inCount.get(f.to) ?? 0) + 1);
    flows.push(flow);
  });

  // Flows dropped for errors would make nodes look unconnected.
  if (!issues.some((issue) => issue.severity === "error"))
    input.nodes.forEach((n, i) => {
      const inn = inCount.get(n.id) ?? 0;
      const out = outCount.get(n.id) ?? 0;
      const at = `nodes[${i}]`;
      if (inn + out === 0)
        issues.push(
          warning(
            "dfd/unconnected",
            at,
            `node "${n.id}" has no flows`,
            "connect it with a flow or remove it",
          ),
        );
      else if (n.kind === "process" && inn === 0)
        issues.push(
          warning(
            "dfd/no-input",
            at,
            `process "${n.id}" has outputs but no input`,
            "add a flow into it",
          ),
        );
      else if (n.kind === "process" && out === 0)
        issues.push(
          warning(
            "dfd/no-output",
            at,
            `process "${n.id}" has inputs but no output`,
            "add a flow out of it",
          ),
        );
    });

  if (input.nodes.length > LARGE_DIAGRAM)
    issues.push(
      sizeWarning(
        "nodes",
        "nodes",
        input.nodes.length,
        LARGE_DIAGRAM,
        `diagrams read best under ${LARGE_DIAGRAM} nodes; consider splitting by area`,
      ),
    );

  if (issues.some((issue) => issue.severity === "error")) return { issues };

  const diagram: DfdDiagram = {
    type: "dfd",
    title: input.title,
    theme: input.theme ?? "light",
    direction: input.direction ?? "right",
    nodes: input.nodes.map((n) => {
      const node: DfdNode = { id: n.id, label: n.label ?? n.id, kind: n.kind };
      if (n.note !== undefined) node.note = n.note;
      if (n.source !== undefined) node.source = n.source;
      return node;
    }),
    flows,
    boundaries: boundaries.map((b) => ({ id: b.id, label: b.label ?? b.id, children: b.children })),
  };
  if (input.description !== undefined) diagram.description = input.description;
  return { diagram, issues };
}
