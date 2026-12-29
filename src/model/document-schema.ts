// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { z } from "zod";
import { didYouMean, type Issue } from "../validate/issues.js";
import { walkTree } from "./tree.js";
import { idSchema, textSchema, themeSchema, type ThemeName } from "./common.js";

export interface DocField {
  name: string;
  type: string;
  required?: boolean;
  /** Id of the node this field points at, drawn as a dashed link. */
  ref?: string;
}

export interface DocNode {
  id: string;
  name: string;
  fields: DocField[];
  /** Child only: the field of the parent that holds this object. */
  field?: string;
  note?: string;
  children: DocNode[];
}

export interface DocumentSchema {
  type: "document-schema";
  title: string;
  description?: string;
  theme: ThemeName;
  direction: "down" | "right";
  root: DocNode;
}

interface NodeInput {
  id: string;
  name: string;
  fields?: DocField[];
  field?: string;
  note?: string;
  children?: NodeInput[];
}

const fieldSchema = z.strictObject({
  name: textSchema,
  type: textSchema,
  required: z.boolean().optional(),
  ref: idSchema.optional(),
});

const nodeSchema = z.strictObject({
  id: idSchema,
  name: textSchema,
  fields: z.array(fieldSchema).optional(),
  field: textSchema.optional(),
  note: textSchema.optional(),
  get children() {
    return z.array(nodeSchema).optional();
  },
}) as unknown as z.ZodType<NodeInput>;

export const documentSchemaSchema = z.strictObject({
  type: z.literal("document-schema"),
  title: textSchema,
  description: textSchema.optional(),
  theme: themeSchema.optional(),
  direction: z.enum(["down", "right"]).optional(),
  root: nodeSchema,
});

type Parsed = z.output<typeof documentSchemaSchema>;

const LARGE_DIAGRAM = 60;

function normalize(n: NodeInput): DocNode {
  const out: DocNode = {
    id: n.id,
    name: n.name,
    fields: (n.fields ?? []).map((f) => ({ ...f })),
    children: (n.children ?? []).map(normalize),
  };
  if (n.field !== undefined) out.field = n.field;
  if (n.note !== undefined) out.note = n.note;
  return out;
}

const error = (code: string, path: string, message: string, hint: string): Issue => ({
  severity: "error",
  code,
  path,
  message,
  hint,
});

export function buildDocumentSchema(input: Parsed): { diagram?: DocumentSchema; issues: Issue[] } {
  const issues: Issue[] = [];
  const walked = walkTree(input.root as NodeInput, issues, {
    limit: LARGE_DIAGRAM,
    advice: `a document schema reads best under ${LARGE_DIAGRAM} nodes; consider one diagram per document`,
  });
  if (issues.some((i) => i.severity === "error")) return { issues };

  const ids = new Set(walked.map((w) => w.node.id));
  const problems: Issue[] = [];
  // parent id -> field -> id of the child that holds it
  const held = new Map<string, Map<string, string>>();
  for (const { node, path, parent } of walked) {
    const fields = node.fields ?? [];
    const firstUse = new Map<string, number>();
    fields.forEach((f, j) => {
      const first = firstUse.get(f.name);
      if (first === undefined) firstUse.set(f.name, j);
      else
        problems.push(
          error(
            "document-schema/duplicate-field",
            `${path}.fields[${j}].name`,
            `duplicate field "${f.name}"`,
            `first used at ${path}.fields[${first}]`,
          ),
        );
    });

    if (parent === undefined) {
      if (node.field !== undefined)
        problems.push(
          error(
            "document-schema/field-on-root",
            `${path}.field`,
            '"field" on the root',
            "remove it: field names the parent field that holds an object, and the root has no parent",
          ),
        );
    } else if (node.field === undefined) {
      problems.push(
        error(
          "document-schema/field-required",
          `${path}.field`,
          '"field" is missing',
          `name the field of "${parent.id}" that holds this object`,
        ),
      );
    } else if (!(parent.fields ?? []).some((f) => f.name === node.field)) {
      const names = (parent.fields ?? []).map((f) => f.name);
      problems.push(
        error(
          "document-schema/field-unknown",
          `${path}.field`,
          `"${parent.id}" has no field "${node.field}"`,
          names.length > 0
            ? `use one of: ${[...new Set(names)].join(", ")}`
            : `add the field to "${parent.id}", then name it here`,
        ),
      );
    } else {
      const slots = held.get(parent.id) ?? new Map<string, string>();
      held.set(parent.id, slots);
      const other = slots.get(node.field);
      if (other !== undefined)
        problems.push(
          error(
            "document-schema/field-taken",
            `${path}.field`,
            `field "${node.field}" already holds "${other}"`,
            "one object per field: use another field, or merge the two objects",
          ),
        );
      else slots.set(node.field, node.id);
    }

    fields.forEach((f, j) => {
      if (f.ref === undefined) return;
      const at = `${path}.fields[${j}].ref`;
      if (f.ref === node.id)
        problems.push(
          error(
            "document-schema/ref-self",
            at,
            `field "${f.name}" references its own node`,
            "point it at another node, or remove ref",
          ),
        );
      else if (!ids.has(f.ref)) {
        const issue: Issue = {
          severity: "error",
          code: "ref/unknown-node",
          path: at,
          message: `unknown node "${f.ref}"`,
        };
        const hint = didYouMean(f.ref, ids);
        if (hint !== undefined) issue.hint = hint;
        problems.push(issue);
      }
    });
  }
  issues.push(...problems);
  if (problems.length > 0) return { issues };

  const diagram: DocumentSchema = {
    type: "document-schema",
    title: input.title,
    theme: input.theme ?? "light",
    direction: input.direction ?? "right",
    root: normalize(input.root as NodeInput),
  };
  if (input.description !== undefined) diagram.description = input.description;
  return { diagram, issues };
}
