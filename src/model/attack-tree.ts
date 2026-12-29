// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { z } from "zod";
import type { Issue } from "../validate/issues.js";
import { idSchema, textSchema, themeSchema, warning, type ThemeName } from "./common.js";
import { walkTree } from "./tree.js";

export interface AttackGoal {
  id: string;
  label: string;
  /** How the children combine: any one ("or") or all of them ("and"). Always "or" on a leaf. */
  refine: "or" | "and";
  /** Shown as written, never computed. */
  cost?: string;
  likelihood?: string;
  note?: string;
  children: AttackGoal[];
}

export interface AttackTree {
  type: "attack-tree";
  title: string;
  description?: string;
  theme: ThemeName;
  direction: "down" | "right";
  root: AttackGoal;
}

interface GoalInput {
  id: string;
  label: string;
  refine?: "or" | "and";
  cost?: string;
  likelihood?: string;
  note?: string;
  children?: GoalInput[];
}

// Cast: Zod types optional fields as `T | undefined`, which exactOptionalPropertyTypes rejects.
const goalSchema = z.strictObject({
  id: idSchema,
  label: textSchema,
  refine: z.enum(["or", "and"]).optional(),
  cost: textSchema.optional(),
  likelihood: textSchema.optional(),
  note: textSchema.optional(),
  get children() {
    return z.array(goalSchema).optional();
  },
}) as unknown as z.ZodType<GoalInput>;

export const attackTreeSchema = z.strictObject({
  type: z.literal("attack-tree"),
  title: textSchema,
  description: textSchema.optional(),
  theme: themeSchema.optional(),
  direction: z.enum(["down", "right"]).optional(),
  root: goalSchema,
});

type Parsed = z.output<typeof attackTreeSchema>;

const LARGE_DIAGRAM = 60;

function normalize(g: GoalInput): AttackGoal {
  const children = (g.children ?? []).map(normalize);
  const out: AttackGoal = {
    id: g.id,
    label: g.label,
    refine: children.length > 0 ? (g.refine ?? "or") : "or",
    children,
  };
  if (g.cost !== undefined) out.cost = g.cost;
  if (g.likelihood !== undefined) out.likelihood = g.likelihood;
  if (g.note !== undefined) out.note = g.note;
  return out;
}

export function buildAttackTree(input: Parsed): { diagram?: AttackTree; issues: Issue[] } {
  const issues: Issue[] = [];
  const walked = walkTree(input.root as GoalInput & { children?: GoalInput[] }, issues, {
    limit: LARGE_DIAGRAM,
    advice: `an attack tree reads best under ${LARGE_DIAGRAM} goals; consider one tree per sub-goal`,
  });
  if (issues.some((issue) => issue.severity === "error")) return { issues };

  for (const { node, path } of walked) {
    const kids = node.children?.length ?? 0;
    if (node.refine !== undefined && kids === 0)
      issues.push(
        warning(
          "attack-tree/refine-on-leaf",
          `${path}.refine`,
          '"refine" on a goal with no children is ignored',
          "remove it, or add the sub-goals it combines",
        ),
      );
    else if (node.refine === "and" && kids === 1)
      issues.push(
        warning(
          "attack-tree/and-single-child",
          `${path}.refine`,
          '"and" on a goal with one child combines nothing',
          'add the other sub-goals that must all happen, or use "or"',
        ),
      );
  }

  const diagram: AttackTree = {
    type: "attack-tree",
    title: input.title,
    theme: input.theme ?? "light",
    direction: input.direction ?? "down",
    root: normalize(input.root),
  };
  if (input.description !== undefined) diagram.description = input.description;
  return { diagram, issues };
}
