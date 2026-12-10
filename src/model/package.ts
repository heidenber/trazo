// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { z } from "zod";
import { sizeWarning, type Issue } from "../validate/issues.js";
import { checkGroups } from "../validate/groups.js";
import { IdRegistry } from "../validate/refs.js";
import { error_, idSchema, textSchema, themeSchema, warning, type ThemeName } from "./common.js";

export type PackageDependencyKind = "dependency" | "import" | "access" | "merge";

export interface PackageNode {
  id: string;
  label: string;
  children: string[];
  elements: string[];
  note?: string;
  source?: string;
}

export interface PackageDependency {
  from: string;
  to: string;
  kind: PackageDependencyKind;
}

export interface PackageDiagram {
  type: "package";
  title: string;
  description?: string;
  theme: ThemeName;
  direction: "right" | "down";
  packages: PackageNode[];
  dependencies: PackageDependency[];
}

const idList = z.array(idSchema).min(1).optional();

export const packageSchema = z.strictObject({
  type: z.literal("package"),
  title: textSchema,
  description: textSchema.optional(),
  theme: themeSchema.optional(),
  direction: z.enum(["right", "down"]).optional(),
  packages: z
    .array(
      z.strictObject({
        id: idSchema,
        label: textSchema.optional(),
        children: idList,
        elements: z.array(textSchema).min(1).optional(),
        dependsOn: idList,
        imports: idList,
        accesses: idList,
        merges: idList,
        note: textSchema.optional(),
        source: textSchema.optional(),
      }),
    )
    .min(1),
});

type Parsed = z.output<typeof packageSchema>;

const LARGE_DIAGRAM = 60;

// Declaration order of the relation fields is the order of the output list.
const RELATIONS = [
  ["dependsOn", "dependency"],
  ["imports", "import"],
  ["accesses", "access"],
  ["merges", "merge"],
] as const;

export function buildPackage(input: Parsed): { diagram?: PackageDiagram; issues: Issue[] } {
  const issues: Issue[] = [];
  const ids = new IdRegistry(issues, { noun: "package", code: "ref/unknown-node" });
  input.packages.forEach((p, i) => ids.claim(p.id, `packages[${i}].id`));

  const containers = input.packages.flatMap((p, i) =>
    p.children ? [{ id: p.id, children: p.children, index: i }] : [],
  );
  checkGroups(containers, ids, issues, {
    path: (g, c) => `packages[${containers[g]!.index}].children[${c}]`,
    noun: "package",
    hint: "a package sits inside one package; nest the packages instead",
  });

  input.packages.forEach((p, i) => {
    if (p.children && p.elements)
      issues.push(
        error_(
          "package/elements-on-container",
          `packages[${i}].elements`,
          `"${p.id}" holds both packages and elements`,
          "put the elements in one of the packages inside it",
        ),
      );
  });

  // First parent wins, as in checkGroups; the step bound survives nesting cycles (already errors).
  const parentOf = new Map<string, string>();
  input.packages.forEach((p) =>
    p.children?.forEach((c) => parentOf.has(c) || parentOf.set(c, p.id)),
  );
  const inside = (inner: string, outer: string) => {
    let up = parentOf.get(inner);
    for (let n = 0; up !== undefined && n <= input.packages.length; n++, up = parentOf.get(up))
      if (up === outer) return true;
    return false;
  };

  const dependencies: PackageDependency[] = [];
  const seen = new Map<string, { path: string; kind: PackageDependencyKind }>();
  input.packages.forEach((p, i) => {
    for (const [field, kind] of RELATIONS) {
      (p[field] ?? []).forEach((to, j) => {
        const at = `packages[${i}].${field}[${j}]`;
        if (ids.unknown(to, at)) return;
        if (to === p.id)
          return void issues.push(
            error_(
              "package/self-dependency",
              at,
              `package "${p.id}" depends on itself`,
              "remove the reference to itself",
            ),
          );
        if (inside(p.id, to) || inside(to, p.id))
          return void issues.push(
            error_(
              "package/nested-dependency",
              at,
              `"${p.id}" cannot depend on "${to}": one is inside the other`,
              "relate packages that do not contain each other",
            ),
          );
        const first = seen.get(JSON.stringify([p.id, to]));
        if (first === undefined) {
          seen.set(JSON.stringify([p.id, to]), { path: at, kind });
        } else {
          if (first.kind === kind)
            issues.push(warning("edge/duplicate", at, `same as ${first.path}`));
          else
            issues.push(
              error_(
                "package/conflicting-dependency",
                at,
                `"${p.id}" -> "${to}" is already declared as ${first.kind}`,
                "use one kind per pair of packages",
              ),
            );
          return;
        }
        dependencies.push({ from: p.id, to, kind });
      });
    }
  });

  // Depth-first search in declaration order; the first loop found is reported once.
  const out = new Map<string, string[]>();
  dependencies.forEach((d) => out.set(d.from, [...(out.get(d.from) ?? []), d.to]));
  const state = new Map<string, 1 | 2>();
  const stack: string[] = [];
  const find = (id: string): string[] | undefined => {
    state.set(id, 1);
    stack.push(id);
    for (const next of out.get(id) ?? []) {
      if (state.get(next) === 1) return [...stack.slice(stack.indexOf(next)), next];
      if (!state.has(next)) {
        const loop = find(next);
        if (loop) return loop;
      }
    }
    stack.pop();
    state.set(id, 2);
    return undefined;
  };
  for (const p of input.packages) {
    const loop = state.has(p.id) ? undefined : find(p.id);
    if (loop) {
      issues.push(
        warning(
          "package/dependency-cycle",
          `packages[${input.packages.findIndex((q) => q.id === loop[0])}]`,
          `packages depend on each other: ${loop.join(" -> ")}`,
          "break the loop or merge the packages",
        ),
      );
      break;
    }
  }

  if (input.packages.length > LARGE_DIAGRAM)
    issues.push(
      sizeWarning(
        "packages",
        "packages",
        input.packages.length,
        LARGE_DIAGRAM,
        `diagrams read best under ${LARGE_DIAGRAM} packages; consider splitting by subsystem`,
      ),
    );

  if (issues.some((issue) => issue.severity === "error")) return { issues };

  const diagram: PackageDiagram = {
    type: "package",
    title: input.title,
    theme: input.theme ?? "light",
    direction: input.direction ?? "down",
    packages: input.packages.map((p) => {
      const node: PackageNode = {
        id: p.id,
        label: p.label ?? p.id,
        children: p.children ?? [],
        elements: p.elements ?? [],
      };
      if (p.note !== undefined) node.note = p.note;
      if (p.source !== undefined) node.source = p.source;
      return node;
    }),
    dependencies,
  };
  if (input.description !== undefined) diagram.description = input.description;
  return { diagram, issues };
}
