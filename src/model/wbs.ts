// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { z } from "zod";
import type { Issue } from "../validate/issues.js";
import { idSchema, textSchema, themeSchema, type ThemeName } from "./common.js";
import { walkTree } from "./tree.js";

export interface WbsElement {
  id: string;
  label: string;
  note?: string;
  /** Computed, never written: "1" for the root, "1.2.3" below it, in input order. */
  code: string;
  children: WbsElement[];
}

export interface Wbs {
  type: "wbs";
  title: string;
  description?: string;
  theme: ThemeName;
  direction: "down" | "right";
  root: WbsElement;
}

interface ElementInput {
  id: string;
  label: string;
  note?: string;
  children?: ElementInput[];
}

// Cast: Zod types optional fields as `T | undefined`, which exactOptionalPropertyTypes rejects.
const elementSchema = z.strictObject({
  id: idSchema,
  label: textSchema,
  note: textSchema.optional(),
  get children() {
    return z.array(elementSchema).optional();
  },
}) as unknown as z.ZodType<ElementInput>;

export const wbsSchema = z.strictObject({
  type: z.literal("wbs"),
  title: textSchema,
  description: textSchema.optional(),
  theme: themeSchema.optional(),
  direction: z.enum(["down", "right"]).optional(),
  root: elementSchema,
});

type Parsed = z.output<typeof wbsSchema>;

const LARGE_DIAGRAM = 60;

function normalize(e: ElementInput, code: string): WbsElement {
  const out: WbsElement = {
    id: e.id,
    label: e.label,
    code,
    children: (e.children ?? []).map((c, i) => normalize(c, `${code}.${i + 1}`)),
  };
  if (e.note !== undefined) out.note = e.note;
  return out;
}

export function buildWbs(input: Parsed): { diagram?: Wbs; issues: Issue[] } {
  const issues: Issue[] = [];
  walkTree(input.root, issues, {
    limit: LARGE_DIAGRAM,
    advice: `a WBS reads best under ${LARGE_DIAGRAM} elements; consider one chart per phase`,
  });
  if (issues.some((issue) => issue.severity === "error")) return { issues };

  const diagram: Wbs = {
    type: "wbs",
    title: input.title,
    theme: input.theme ?? "light",
    direction: input.direction ?? "down",
    root: normalize(input.root, "1"),
  };
  if (input.description !== undefined) diagram.description = input.description;
  return { diagram, issues };
}
