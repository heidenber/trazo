// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { z } from "zod";
import type { Issue } from "../validate/issues.js";
import { idSchema, textSchema, themeSchema, type ThemeName } from "./common.js";
import { walkTree } from "./tree.js";

export interface FaultEvent {
  id: string;
  label: string;
  /** "event" by default. Basic and undeveloped events are leaves. */
  kind: "event" | "basic" | "undeveloped";
  /** How the children combine; present exactly when the event has children. */
  gate?: "and" | "or" | "xor";
  /** Shown as written, never computed. */
  probability?: string;
  note?: string;
  children: FaultEvent[];
}

export interface FaultTree {
  type: "fault-tree";
  title: string;
  description?: string;
  theme: ThemeName;
  direction: "down" | "right";
  root: FaultEvent;
}

interface EventInput {
  id: string;
  label: string;
  kind?: FaultEvent["kind"];
  gate?: "and" | "or" | "xor";
  probability?: string;
  note?: string;
  children?: EventInput[];
}

// Cast: Zod types optional fields as `T | undefined`, which exactOptionalPropertyTypes rejects.
const eventSchema = z.strictObject({
  id: idSchema,
  label: textSchema,
  kind: z.enum(["event", "basic", "undeveloped"]).optional(),
  gate: z.enum(["and", "or", "xor"]).optional(),
  probability: textSchema.optional(),
  note: textSchema.optional(),
  get children() {
    return z.array(eventSchema).optional();
  },
}) as unknown as z.ZodType<EventInput>;

export const faultTreeSchema = z.strictObject({
  type: z.literal("fault-tree"),
  title: textSchema,
  description: textSchema.optional(),
  theme: themeSchema.optional(),
  direction: z.enum(["down", "right"]).optional(),
  root: eventSchema,
});

type Parsed = z.output<typeof faultTreeSchema>;

const LARGE_DIAGRAM = 60;

function normalize(e: EventInput): FaultEvent {
  const children = (e.children ?? []).map(normalize);
  const out: FaultEvent = { id: e.id, label: e.label, kind: e.kind ?? "event", children };
  if (children.length > 0 && e.gate !== undefined) out.gate = e.gate;
  if (e.probability !== undefined) out.probability = e.probability;
  if (e.note !== undefined) out.note = e.note;
  return out;
}

const error = (code: string, path: string, message: string, hint: string): Issue => ({
  severity: "error",
  code,
  path,
  message,
  hint,
});

export function buildFaultTree(input: Parsed): { diagram?: FaultTree; issues: Issue[] } {
  const issues: Issue[] = [];
  const walked = walkTree(input.root as EventInput, issues, {
    limit: LARGE_DIAGRAM,
    advice: `a fault tree reads best under ${LARGE_DIAGRAM} events; consider one tree per branch`,
  });
  if (issues.some((issue) => issue.severity === "error")) return { issues };

  for (const { node, path } of walked) {
    const kind = node.kind ?? "event";
    const kids = node.children?.length ?? 0;
    if (path === "root" && kind !== "event")
      issues.push(
        error(
          "fault-tree/root-not-event",
          "root.kind",
          'the top of a fault tree must be an "event"',
          "make the root an event with a gate; basic and undeveloped events are leaves",
        ),
      );
    if (kids > 0 && kind !== "event")
      issues.push(
        error(
          "fault-tree/leaf-with-children",
          `${path}.children`,
          `${kind === "basic" ? "a" : "an"} "${kind}" event cannot have children`,
          'remove the children, or make it an "event" with a gate',
        ),
      );
    else if (kids > 0 && node.gate === undefined)
      issues.push(
        error(
          "fault-tree/gate-required",
          `${path}.gate`,
          'an event with children needs a "gate"',
          'set "gate" to "and", "or" or "xor"',
        ),
      );
    else if (kids === 0 && node.gate !== undefined)
      issues.push(
        error(
          "fault-tree/gate-on-leaf",
          `${path}.gate`,
          '"gate" on an event with no children',
          "remove it, or add the inputs it combines",
        ),
      );
  }
  if (issues.some((issue) => issue.severity === "error")) return { issues };

  const diagram: FaultTree = {
    type: "fault-tree",
    title: input.title,
    theme: input.theme ?? "light",
    direction: input.direction ?? "down",
    root: normalize(input.root as EventInput),
  };
  if (input.description !== undefined) diagram.description = input.description;
  return { diagram, issues };
}
