// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { z } from "zod";
import { sizeWarning, type Issue } from "../validate/issues.js";
import { IdRegistry } from "../validate/refs.js";
import { error_, idSchema, textSchema, themeSchema, warning, type ThemeName } from "./common.js";

export interface UseCaseActor {
  id: string;
  label: string;
  uses: string[];
  side: "left" | "right";
  parent?: string;
  note?: string;
  source?: string;
}

export interface UseCaseNode {
  id: string;
  label: string;
  includes: string[];
  extends: string[];
  parent?: string;
  note?: string;
  source?: string;
}

export interface UseCaseDiagram {
  type: "use-case";
  title: string;
  description?: string;
  system?: string;
  theme: ThemeName;
  actors: UseCaseActor[];
  useCases: UseCaseNode[];
}

const refs = z.array(idSchema).min(1).optional();

export const useCaseSchema = z.strictObject({
  type: z.literal("use-case"),
  title: textSchema,
  description: textSchema.optional(),
  theme: themeSchema.optional(),
  system: textSchema.optional(),
  actors: z
    .array(
      z.strictObject({
        id: idSchema,
        label: textSchema.optional(),
        uses: refs,
        parent: idSchema.optional(),
        side: z.enum(["left", "right"]).optional(),
        note: textSchema.optional(),
        source: textSchema.optional(),
      }),
    )
    .min(1),
  useCases: z
    .array(
      z.strictObject({
        id: idSchema,
        label: textSchema.optional(),
        includes: refs,
        extends: refs,
        parent: idSchema.optional(),
        note: textSchema.optional(),
        source: textSchema.optional(),
      }),
    )
    .min(1),
});

type Parsed = z.output<typeof useCaseSchema>;

const LARGE_DIAGRAM = 60;

/** Reports each generalization cycle once, on the edge that closes it. */
function checkParentCycles(
  items: { id: string; parent?: string | undefined }[],
  list: string,
  issues: Issue[],
): void {
  const parentOf = new Map(items.map((x) => [x.id, x.parent]));
  const index = new Map(items.map((x, i) => [x.id, i]));
  const done = new Set<string>();
  for (const start of parentOf.keys()) {
    const walk = new Set<string>();
    let cur: string | undefined = start;
    while (cur !== undefined && !done.has(cur)) {
      walk.add(cur);
      const next: string | undefined = parentOf.get(cur);
      if (next !== undefined && next !== cur && walk.has(next)) {
        issues.push(
          error_(
            "usecase/parent-cycle",
            `${list}[${index.get(cur)}].parent`,
            `"${cur}" closes a generalization cycle through "${next}"`,
            "generalization must form a tree; remove one parent",
          ),
        );
        break;
      }
      cur = next !== undefined && next !== cur && parentOf.has(next) ? next : undefined;
    }
    walk.forEach((id) => done.add(id));
  }
}

export function buildUseCase(input: Parsed): { diagram?: UseCaseDiagram; issues: Issue[] } {
  const issues: Issue[] = [];
  const ids = new IdRegistry(issues, { noun: "use case", code: "ref/unknown-node" });
  input.actors.forEach((a, i) => ids.claim(a.id, `actors[${i}].id`));
  input.useCases.forEach((u, i) => ids.claim(u.id, `useCases[${i}].id`));
  const actorRef = new IdRegistry(issues, { noun: "actor", code: "ref/unknown-node" });
  const actorIds = new Set(input.actors.map((a) => a.id));
  const caseIds = new Set(input.useCases.map((u) => u.id));
  const used = new Set<string>();

  // Duplicate ids inside one list are a warning, like a repeated edge elsewhere.
  const list = (values: string[] | undefined, path: string, owner?: string): void => {
    const seen = new Set<string>();
    (values ?? []).forEach((id, k) => {
      const at = `${path}[${k}]`;
      if (seen.has(id)) issues.push(warning("edge/duplicate", at, `"${id}" is listed twice`));
      seen.add(id);
      if (id === owner)
        issues.push(
          error_(
            "usecase/self-relation",
            at,
            `use case "${id}" relates to itself`,
            "relate it to a different use case",
          ),
        );
      else if (!ids.unknown(id, at, caseIds)) used.add(id);
    });
  };

  input.actors.forEach((a, i) => {
    list(a.uses, `actors[${i}].uses`);
    if (a.parent === undefined) return;
    if (a.parent === a.id)
      issues.push(
        error_(
          "usecase/self-relation",
          `actors[${i}].parent`,
          `actor "${a.id}" is its own parent`,
          "name a different actor",
        ),
      );
    else actorRef.unknown(a.parent, `actors[${i}].parent`, actorIds);
  });

  const related = new Set<string>();
  input.useCases.forEach((u, i) => {
    list(u.includes, `useCases[${i}].includes`, u.id);
    list(u.extends, `useCases[${i}].extends`, u.id);
    if (u.parent === u.id)
      issues.push(
        error_(
          "usecase/self-relation",
          `useCases[${i}].parent`,
          `use case "${u.id}" is its own parent`,
          "name a different use case",
        ),
      );
    else if (u.parent !== undefined) ids.unknown(u.parent, `useCases[${i}].parent`, caseIds);
    for (const t of [...(u.includes ?? []), ...(u.extends ?? []), ...(u.parent ? [u.parent] : [])])
      if (t !== u.id && caseIds.has(t)) {
        related.add(u.id);
        related.add(t);
      }
  });

  // The same pair may not be both included and extended, whichever way each is declared.
  const included = new Set<string>();
  input.useCases.forEach((u) =>
    (u.includes ?? []).forEach((t) => included.add([u.id, t].sort().join("\0"))),
  );
  input.useCases.forEach((u, i) =>
    (u.extends ?? []).forEach((t, k) => {
      if (t !== u.id && included.has([u.id, t].sort().join("\0")))
        issues.push(
          error_(
            "usecase/both-include-extend",
            `useCases[${i}].extends[${k}]`,
            `"${u.id}" and "${t}" are related by both include and extend`,
            "keep one of the two relations",
          ),
        );
    }),
  );

  checkParentCycles(input.actors, "actors", issues);
  checkParentCycles(input.useCases, "useCases", issues);

  if (input.useCases.length > 1)
    input.useCases.forEach((u, i) => {
      if (!used.has(u.id) && !related.has(u.id))
        issues.push(
          warning(
            "usecase/unused",
            `useCases[${i}]`,
            `use case "${u.id}" is used by no actor and has no relations`,
            "add it to an actor's uses or relate it to another use case",
          ),
        );
    });

  if (input.useCases.length > LARGE_DIAGRAM)
    issues.push(
      sizeWarning(
        "useCases",
        "use cases",
        input.useCases.length,
        LARGE_DIAGRAM,
        `diagrams read best under ${LARGE_DIAGRAM} use cases; consider splitting by subsystem`,
      ),
    );

  if (issues.some((issue) => issue.severity === "error")) return { issues };

  const diagram: UseCaseDiagram = {
    type: "use-case",
    title: input.title,
    theme: input.theme ?? "light",
    actors: input.actors.map((a) => {
      const out: UseCaseActor = {
        id: a.id,
        label: a.label ?? a.id,
        uses: a.uses ?? [],
        side: a.side ?? "left",
      };
      if (a.parent !== undefined) out.parent = a.parent;
      if (a.note !== undefined) out.note = a.note;
      if (a.source !== undefined) out.source = a.source;
      return out;
    }),
    useCases: input.useCases.map((u) => {
      const out: UseCaseNode = {
        id: u.id,
        label: u.label ?? u.id,
        includes: u.includes ?? [],
        extends: u.extends ?? [],
      };
      if (u.parent !== undefined) out.parent = u.parent;
      if (u.note !== undefined) out.note = u.note;
      if (u.source !== undefined) out.source = u.source;
      return out;
    }),
  };
  if (input.description !== undefined) diagram.description = input.description;
  if (input.system !== undefined) diagram.system = input.system;
  return { diagram, issues };
}
