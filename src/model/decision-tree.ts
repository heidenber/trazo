// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { z } from "zod";
import type { Issue } from "../validate/issues.js";
import { walkTree } from "./tree.js";
import { idSchema, textSchema, themeSchema, type ThemeName } from "./common.js";

export interface DecisionNode {
  id: string;
  label: string;
  kind: "decision" | "chance" | "outcome";
  /** Label of the branch into this node; never on the root. */
  edge?: string;
  /** Shown under an outcome as written, never computed. */
  value?: string;
  note?: string;
  children: DecisionNode[];
}

export interface DecisionTree {
  type: "decision-tree";
  title: string;
  description?: string;
  theme: ThemeName;
  direction: "down" | "right";
  root: DecisionNode;
}

interface NodeInput {
  id: string;
  label: string;
  kind: DecisionNode["kind"];
  edge?: string;
  value?: string;
  note?: string;
  children?: NodeInput[];
}

const nodeSchema = z.strictObject({
  id: idSchema,
  label: textSchema,
  kind: z.enum(["decision", "chance", "outcome"]),
  edge: textSchema.optional(),
  value: textSchema.optional(),
  note: textSchema.optional(),
  get children() {
    return z.array(nodeSchema).optional();
  },
}) as unknown as z.ZodType<NodeInput>;

export const decisionTreeSchema = z.strictObject({
  type: z.literal("decision-tree"),
  title: textSchema,
  description: textSchema.optional(),
  theme: themeSchema.optional(),
  direction: z.enum(["down", "right"]).optional(),
  root: nodeSchema,
});

type Parsed = z.output<typeof decisionTreeSchema>;

const LARGE_DIAGRAM = 60;

function normalize(n: NodeInput): DecisionNode {
  const out: DecisionNode = {
    id: n.id,
    label: n.label,
    kind: n.kind,
    children: (n.children ?? []).map(normalize),
  };
  if (n.edge !== undefined) out.edge = n.edge;
  if (n.value !== undefined) out.value = n.value;
  if (n.note !== undefined) out.note = n.note;
  return out;
}

const issue = (
  severity: Issue["severity"],
  code: string,
  path: string,
  message: string,
  hint: string,
): Issue => ({ severity, code, path, message, hint });

export function buildDecisionTree(input: Parsed): { diagram?: DecisionTree; issues: Issue[] } {
  const issues: Issue[] = [];
  const walked = walkTree(input.root as NodeInput, issues, {
    limit: LARGE_DIAGRAM,
    advice: `a decision tree reads best under ${LARGE_DIAGRAM} nodes; consider one tree per decision`,
  });
  if (issues.some((i) => i.severity === "error")) return { issues };

  const problems: Issue[] = [];
  const singles: Issue[] = [];
  for (const { node, path } of walked) {
    const kids = node.children?.length ?? 0;
    if (path === "root" && node.kind !== "decision")
      problems.push(
        issue(
          "error",
          "decision-tree/root-not-decision",
          "root.kind",
          'the root of a decision tree must be a "decision"',
          "make the root a decision; chance nodes and outcomes come after a choice",
        ),
      );
    if (path === "root" && node.edge !== undefined)
      problems.push(
        issue(
          "error",
          "decision-tree/edge-on-root",
          "root.edge",
          '"edge" on the root',
          "remove it: edge labels the branch into a node, and the root has none",
        ),
      );
    if (node.value !== undefined && node.kind !== "outcome")
      problems.push(
        issue(
          "error",
          "decision-tree/value-on-non-outcome",
          `${path}.value`,
          `"value" on a "${node.kind}"`,
          "move it to an outcome, or remove it",
        ),
      );
    if (node.kind === "outcome" && kids > 0)
      problems.push(
        issue(
          "error",
          "decision-tree/outcome-with-children",
          `${path}.children`,
          'an "outcome" cannot have children',
          'remove the children, or make it a "decision" or "chance"',
        ),
      );
    if (node.kind !== "outcome" && kids === 0)
      problems.push(
        issue(
          "error",
          "decision-tree/no-branches",
          `${path}.children`,
          `a "${node.kind}" needs branches`,
          'add the children, or make it an "outcome"',
        ),
      );
    if (node.kind !== "outcome" && kids === 1)
      singles.push(
        issue(
          "warning",
          "decision-tree/single-branch",
          `${path}.children`,
          `a "${node.kind}" with a single branch`,
          "add the other branches, or drop the node",
        ),
      );
  }
  issues.push(...problems);
  if (problems.length > 0) return { issues };
  issues.push(...singles);

  const diagram: DecisionTree = {
    type: "decision-tree",
    title: input.title,
    theme: input.theme ?? "light",
    direction: input.direction ?? "right",
    root: normalize(input.root as NodeInput),
  };
  if (input.description !== undefined) diagram.description = input.description;
  return { diagram, issues };
}
