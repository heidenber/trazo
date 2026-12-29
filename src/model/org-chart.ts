// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { z } from "zod";
import type { Issue } from "../validate/issues.js";
import { IdRegistry } from "../validate/refs.js";
import { error_, idSchema, textSchema, themeSchema, warning, type ThemeName } from "./common.js";
import { walkTree } from "./tree.js";

export interface OrgPerson {
  id: string;
  name: string;
  title?: string;
  note?: string;
  children: OrgPerson[];
}

export interface OrgDotted {
  from: string;
  to: string;
  label?: string;
}

export interface OrgChart {
  type: "org-chart";
  title: string;
  description?: string;
  theme: ThemeName;
  direction: "down" | "right";
  root: OrgPerson;
  dotted: OrgDotted[];
}

interface PersonInput {
  id: string;
  name: string;
  title?: string;
  note?: string;
  children?: PersonInput[];
}

// Cast: Zod types optional fields as `T | undefined`, which exactOptionalPropertyTypes rejects.
const personSchema = z.strictObject({
  id: idSchema,
  name: textSchema,
  title: textSchema.optional(),
  note: textSchema.optional(),
  get children() {
    return z.array(personSchema).optional();
  },
}) as unknown as z.ZodType<PersonInput>;

export const orgChartSchema = z.strictObject({
  type: z.literal("org-chart"),
  title: textSchema,
  description: textSchema.optional(),
  theme: themeSchema.optional(),
  direction: z.enum(["down", "right"]).optional(),
  root: personSchema,
  dotted: z
    .array(z.strictObject({ from: idSchema, to: idSchema, label: textSchema.optional() }))
    .optional(),
});

type Parsed = z.output<typeof orgChartSchema>;

const LARGE_DIAGRAM = 60;

function normalize(p: PersonInput): OrgPerson {
  const out: OrgPerson = { id: p.id, name: p.name, children: (p.children ?? []).map(normalize) };
  if (p.title !== undefined) out.title = p.title;
  if (p.note !== undefined) out.note = p.note;
  return out;
}

export function buildOrgChart(input: Parsed): { diagram?: OrgChart; issues: Issue[] } {
  const issues: Issue[] = [];
  const walked = walkTree(input.root, issues, {
    limit: LARGE_DIAGRAM,
    advice: `org charts read best under ${LARGE_DIAGRAM} people; consider one chart per department`,
  });
  const people = new Set(walked.map((w) => w.node.id));
  const parentOf = new Map(walked.map((w) => [w.node.id, w.parent?.id]));
  const refs = new IdRegistry(issues, { noun: "person", code: "ref/unknown-node" });

  (input.dotted ?? []).forEach((d, i) => {
    const at = `dotted[${i}]`;
    const bad = [
      refs.unknown(d.from, `${at}.from`, people),
      refs.unknown(d.to, `${at}.to`, people),
    ];
    if (bad.some(Boolean)) return;
    if (d.from === d.to)
      return void issues.push(
        error_(
          "org-chart/dotted-self",
          at,
          `dotted line from "${d.from}" to itself`,
          "point it at a different person",
        ),
      );
    const [child, parent] = parentOf.get(d.from) === d.to ? [d.from, d.to] : [d.to, d.from];
    if (parentOf.get(child) === parent)
      issues.push(
        warning(
          "org-chart/dotted-redundant",
          at,
          `"${child}" already reports to "${parent}"`,
          "remove the dotted line, or point it at someone else",
        ),
      );
  });

  if (issues.some((issue) => issue.severity === "error")) return { issues };

  const diagram: OrgChart = {
    type: "org-chart",
    title: input.title,
    theme: input.theme ?? "light",
    direction: input.direction ?? "down",
    root: normalize(input.root),
    dotted: (input.dotted ?? []).map((d) =>
      d.label === undefined
        ? { from: d.from, to: d.to }
        : { from: d.from, to: d.to, label: d.label },
    ),
  };
  if (input.description !== undefined) diagram.description = input.description;
  return { diagram, issues };
}
