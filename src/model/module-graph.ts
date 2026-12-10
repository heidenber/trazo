// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { z } from "zod";
import { sizeWarning, type Issue } from "../validate/issues.js";
import { IdRegistry } from "../validate/refs.js";
import { error_, idSchema, textSchema, themeSchema, warning, type ThemeName } from "./common.js";

export interface ModuleNode {
  id: string;
  label: string;
  group?: string;
  note?: string;
  source?: string;
}

export interface ModuleGroup {
  id: string;
  label: string;
}

export interface ModuleImport {
  from: string;
  to: string;
  /** Both ends are in the same import cycle. */
  cycle: boolean;
}

export interface ModuleGraph {
  type: "module-graph";
  title: string;
  description?: string;
  theme: ThemeName;
  direction: "right" | "down";
  modules: ModuleNode[];
  groups: ModuleGroup[];
  imports: ModuleImport[];
  /** One entry per cycle: its module ids in import order, from the first declared module. */
  cycles: string[][];
}

export const moduleGraphSchema = z.strictObject({
  type: z.literal("module-graph"),
  title: textSchema,
  description: textSchema.optional(),
  theme: themeSchema.optional(),
  direction: z.enum(["down", "right"]).optional(),
  modules: z
    .array(
      z.strictObject({
        id: idSchema,
        label: textSchema.optional(),
        imports: z.array(idSchema).min(1).optional(),
        group: idSchema.optional(),
        note: textSchema.optional(),
        source: textSchema.optional(),
      }),
    )
    .min(1),
  groups: z.array(z.strictObject({ id: idSchema, label: textSchema.optional() })).optional(),
});

type Parsed = z.output<typeof moduleGraphSchema>;

const LARGE_DIAGRAM = 60;

/** Strongly connected components with two or more modules (Tarjan), as sets of ids. */
function cyclicComponents(ids: string[], out: Map<string, string[]>): Set<string>[] {
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const on = new Set<string>();
  const found: Set<string>[] = [];
  const visit = (v: string) => {
    index.set(v, index.size);
    low.set(v, index.get(v)!);
    stack.push(v);
    on.add(v);
    for (const w of out.get(v) ?? []) {
      if (!index.has(w)) {
        visit(w);
        low.set(v, Math.min(low.get(v)!, low.get(w)!));
      } else if (on.has(w)) low.set(v, Math.min(low.get(v)!, index.get(w)!));
    }
    if (low.get(v) !== index.get(v)) return;
    const members = new Set<string>();
    let w: string;
    do {
      w = stack.pop()!;
      on.delete(w);
      members.add(w);
    } while (w !== v);
    if (members.size > 1) found.push(members);
  };
  ids.forEach((id) => index.has(id) || visit(id));
  return found;
}

export function buildModuleGraph(input: Parsed): { diagram?: ModuleGraph; issues: Issue[] } {
  const issues: Issue[] = [];
  const groups = input.groups ?? [];
  const ids = new IdRegistry(issues, { noun: "module", code: "ref/unknown-node" });
  const groupRefs = new IdRegistry(issues, { noun: "group", code: "ref/unknown-node" });
  input.modules.forEach((m, i) => ids.claim(m.id, `modules[${i}].id`));
  groups.forEach((g, i) => ids.claim(g.id, `groups[${i}].id`));
  const moduleIds = new Set(input.modules.map((m) => m.id));
  const groupIds = new Set(groups.map((g) => g.id));

  const imports: ModuleImport[] = [];
  const out = new Map<string, string[]>();
  const seen = new Map<string, string>();
  input.modules.forEach((m, i) => {
    if (m.group !== undefined) groupRefs.unknown(m.group, `modules[${i}].group`, groupIds);
    (m.imports ?? []).forEach((to, j) => {
      const at = `modules[${i}].imports[${j}]`;
      if (ids.unknown(to, at, moduleIds)) return;
      if (to === m.id)
        return void issues.push(
          error_(
            "module-graph/self-import",
            at,
            `module "${m.id}" imports itself`,
            "remove the reference to itself",
          ),
        );
      const key = JSON.stringify([m.id, to]);
      const first = seen.get(key);
      if (first !== undefined)
        return void issues.push(warning("edge/duplicate", at, `same as ${first}`));
      seen.set(key, at);
      imports.push({ from: m.id, to, cycle: false });
      out.set(m.id, [...(out.get(m.id) ?? []), to]);
    });
  });

  const cycles: string[][] = [];
  if (!issues.some((issue) => issue.severity === "error")) {
    const order = input.modules.map((m) => m.id);
    const inCycle = new Map<string, Set<string>>();
    const components = cyclicComponents(order, out)
      .map((c) => order.filter((id) => c.has(id)))
      .sort((a, b) => order.indexOf(a[0]!) - order.indexOf(b[0]!));
    for (const members of components) {
      const set = new Set(members);
      members.forEach((id) => inCycle.set(id, set));
      // Every member reaches the first one inside its component, so a loop through it exists.
      const start = members[0]!;
      const visited = new Set<string>();
      const walk = (id: string, path: string[]): string[] | undefined => {
        for (const next of out.get(id) ?? []) {
          if (next === start) return path;
          if (!set.has(next) || visited.has(next)) continue;
          visited.add(next);
          const loop = walk(next, [...path, next]);
          if (loop) return loop;
        }
        return undefined;
      };
      const loop = walk(start, [start])!;
      cycles.push(loop);
      issues.push(
        warning(
          "module-graph/import-cycle",
          `modules[${order.indexOf(start)}]`,
          `modules import each other: ${[...loop, start].join(" -> ")}`,
          "break the loop or merge the modules",
        ),
      );
    }
    imports.forEach(
      (e) => (e.cycle = inCycle.has(e.from) && inCycle.get(e.from) === inCycle.get(e.to)),
    );
  }

  if (input.modules.length > LARGE_DIAGRAM)
    issues.push(
      sizeWarning(
        "modules",
        "modules",
        input.modules.length,
        LARGE_DIAGRAM,
        `diagrams read best under ${LARGE_DIAGRAM} modules; consider splitting by subsystem`,
      ),
    );

  if (issues.some((issue) => issue.severity === "error")) return { issues };

  const diagram: ModuleGraph = {
    type: "module-graph",
    title: input.title,
    theme: input.theme ?? "light",
    direction: input.direction ?? "down",
    modules: input.modules.map((m) => {
      const node: ModuleNode = { id: m.id, label: m.label ?? m.id };
      if (m.group !== undefined) node.group = m.group;
      if (m.note !== undefined) node.note = m.note;
      if (m.source !== undefined) node.source = m.source;
      return node;
    }),
    groups: groups.map((g) => ({ id: g.id, label: g.label ?? g.id })),
    imports,
    cycles,
  };
  if (input.description !== undefined) diagram.description = input.description;
  return { diagram, issues };
}
