// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { z } from "zod";
import type { Issue } from "../validate/issues.js";
import { idSchema, textSchema, themeSchema, type ThemeName } from "./common.js";
import { walkTree } from "./tree.js";

export interface MindMapTopic {
  id: string;
  label: string;
  note?: string;
  children: MindMapTopic[];
}

export interface MindMap {
  type: "mind-map";
  title: string;
  description?: string;
  theme: ThemeName;
  root: MindMapTopic;
}

interface TopicInput {
  id: string;
  label: string;
  note?: string;
  children?: TopicInput[];
}

// Cast: Zod types optional fields as `T | undefined`, which exactOptionalPropertyTypes rejects.
const topicSchema = z.strictObject({
  id: idSchema,
  label: textSchema,
  note: textSchema.optional(),
  get children() {
    return z.array(topicSchema).optional();
  },
}) as unknown as z.ZodType<TopicInput>;

export const mindMapSchema = z.strictObject({
  type: z.literal("mind-map"),
  title: textSchema,
  description: textSchema.optional(),
  theme: themeSchema.optional(),
  root: topicSchema,
});

type Parsed = z.output<typeof mindMapSchema>;

const LARGE_DIAGRAM = 40;

function normalize(t: TopicInput): MindMapTopic {
  const out: MindMapTopic = {
    id: t.id,
    label: t.label,
    children: (t.children ?? []).map(normalize),
  };
  if (t.note !== undefined) out.note = t.note;
  return out;
}

export function buildMindMap(input: Parsed): { diagram?: MindMap; issues: Issue[] } {
  const issues: Issue[] = [];
  walkTree(input.root, issues, {
    limit: LARGE_DIAGRAM,
    advice: `a mind map reads best under ${LARGE_DIAGRAM} topics; consider one map per branch`,
  });
  if (issues.some((issue) => issue.severity === "error")) return { issues };

  const diagram: MindMap = {
    type: "mind-map",
    title: input.title,
    theme: input.theme ?? "light",
    root: normalize(input.root),
  };
  if (input.description !== undefined) diagram.description = input.description;
  return { diagram, issues };
}
