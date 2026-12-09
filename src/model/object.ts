// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { z } from "zod";
import { sizeWarning, type Issue } from "../validate/issues.js";
import { IdRegistry } from "../validate/refs.js";
import { error_, idSchema, textSchema, themeSchema, warning, type ThemeName } from "./common.js";

export interface ObjectSlot {
  name: string;
  value: string;
}

export interface ObjectNode {
  id: string;
  class: string;
  slots: ObjectSlot[];
  note?: string;
  detail?: string;
  source?: string;
}

export interface ObjectLink {
  from: string;
  to: string;
  fromRole?: string;
  toRole?: string;
  label?: string;
}

export interface ObjectDiagram {
  type: "object";
  title: string;
  description?: string;
  theme: ThemeName;
  objects: ObjectNode[];
  links: ObjectLink[];
}

export const objectSchema = z.strictObject({
  type: z.literal("object"),
  title: textSchema,
  description: textSchema.optional(),
  theme: themeSchema.optional(),
  objects: z
    .array(
      z.strictObject({
        id: idSchema,
        class: textSchema,
        slots: z.array(textSchema).optional(),
        note: textSchema.optional(),
        detail: textSchema.optional(),
        source: textSchema.optional(),
      }),
    )
    .min(1),
  links: z.array(textSchema).optional(),
});

type Parsed = z.output<typeof objectSchema>;

const LARGE_DIAGRAM = 40;
const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
// Same id pattern as class relations (class.ts keeps its parser private).
const OBJECT_ID = /^[A-Za-z_][A-Za-z0-9_.-]*$/;
const SLOT = /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(\S.*)$/;
const SLOT_HINT = 'write "status = PLACED"';
const LINK_HINT =
  'write "order1 -- line1 : has"; for inheritance or multiplicities use a class diagram';

/** `from [role] -- [role] to : label`; undefined when the string is not that. */
function parseLink(text: string): ObjectLink | undefined {
  const colon = text.indexOf(":");
  const label = colon < 0 ? "" : text.slice(colon + 1).trim();
  const tokens = (colon < 0 ? text : text.slice(0, colon)).trim().split(/\s+/);
  const op = tokens[1] === "--" ? 1 : tokens[2] === "--" ? 2 : 0;
  if (op === 0 || tokens.length < op + 2 || tokens.length > op + 3) return undefined;
  const from = tokens[0]!;
  const to = tokens[tokens.length - 1]!;
  const fromRole = op === 2 ? tokens[1] : undefined;
  const toRole = tokens.length === op + 3 ? tokens[op + 1] : undefined;
  if (!OBJECT_ID.test(from) || !OBJECT_ID.test(to)) return undefined;
  if ([fromRole, toRole].some((r) => r !== undefined && !NAME.test(r))) return undefined;
  const link: ObjectLink = { from, to };
  if (fromRole !== undefined) link.fromRole = fromRole;
  if (toRole !== undefined) link.toRole = toRole;
  if (label) link.label = label;
  return link;
}

export function buildObject(input: Parsed): { diagram?: ObjectDiagram; issues: Issue[] } {
  const issues: Issue[] = [];
  const ids = new IdRegistry(issues, { noun: "object", code: "ref/unknown-object" });

  const objects: ObjectNode[] = input.objects.map((o, i) => {
    ids.claim(o.id, `objects[${i}].id`);
    const node: ObjectNode = { id: o.id, class: o.class, slots: [] };
    const names = new Set<string>();
    (o.slots ?? []).forEach((text, j) => {
      const at = `objects[${i}].slots[${j}]`;
      const match = SLOT.exec(text.trim());
      if (!match) {
        issues.push(
          error_("object/slot-syntax", at, `cannot read slot ${JSON.stringify(text)}`, SLOT_HINT),
        );
        return;
      }
      const [, name, value] = match as unknown as [string, string, string];
      if (names.has(name))
        issues.push(
          warning(
            "object/duplicate-slot",
            at,
            `slot "${name}" is set twice in "${o.id}"`,
            "an instance has one value per attribute; keep one",
          ),
        );
      names.add(name);
      node.slots.push({ name, value });
    });
    if (o.note !== undefined) node.note = o.note;
    if (o.detail !== undefined) node.detail = o.detail;
    if (o.source !== undefined) node.source = o.source;
    return node;
  });

  const links: ObjectLink[] = [];
  const seen = new Map<string, number>();
  const used = new Set<string>();
  (input.links ?? []).forEach((text, i) => {
    const at = `links[${i}]`;
    const link = parseLink(text);
    if (!link) {
      issues.push(
        error_("object/link-syntax", at, `cannot read link ${JSON.stringify(text)}`, LINK_HINT),
      );
      return;
    }
    const badFrom = ids.unknown(link.from, `${at}.from`);
    const badTo = ids.unknown(link.to, `${at}.to`);
    if (badFrom || badTo) return;
    used.add(link.from).add(link.to);
    const key = JSON.stringify(link);
    const first = seen.get(key);
    if (first !== undefined) issues.push(warning("edge/duplicate", at, `same as links[${first}]`));
    else seen.set(key, i);
    links.push(link);
  });

  // Links dropped for errors would make objects look unused.
  if (links.length > 0 && !issues.some((issue) => issue.severity === "error"))
    input.objects.forEach((o, i) => {
      if (!used.has(o.id))
        issues.push(warning("object/unused", `objects[${i}]`, `"${o.id}" is in no link`));
    });

  if (objects.length > LARGE_DIAGRAM)
    issues.push(
      sizeWarning(
        "objects",
        "objects",
        objects.length,
        LARGE_DIAGRAM,
        `diagrams read best under ${LARGE_DIAGRAM} objects; consider splitting by area`,
      ),
    );

  if (issues.some((issue) => issue.severity === "error")) return { issues };

  const diagram: ObjectDiagram = {
    type: "object",
    title: input.title,
    theme: input.theme ?? "light",
    objects,
    links,
  };
  if (input.description !== undefined) diagram.description = input.description;
  return { diagram, issues };
}
