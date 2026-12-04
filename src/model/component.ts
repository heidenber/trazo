// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { z } from "zod";
import { didYouMean, sizeWarning, type Issue } from "../validate/issues.js";
import { checkGroups } from "../validate/groups.js";
import { IdRegistry } from "../validate/refs.js";
import {
  edgeSchema,
  error_,
  idSchema,
  textSchema,
  themeSchema,
  warning,
  type ThemeName,
} from "./common.js";

export const COMPONENT_KINDS = ["component", "client", "external", "database"] as const;

export type ComponentKind = (typeof COMPONENT_KINDS)[number];
export type LinkStyle = "sync" | "async" | "data";

export interface ComponentNode {
  id: string;
  label: string;
  kind: ComponentKind;
  provides: string[];
  requires: string[];
  note?: string;
  source?: string;
}

export interface ComponentGroup {
  id: string;
  label: string;
  children: string[];
}

export interface ComponentLink {
  from: string;
  to: string;
  label?: string;
  style: LinkStyle;
}

export interface Component {
  type: "component";
  title: string;
  description?: string;
  theme: ThemeName;
  components: ComponentNode[];
  groups: ComponentGroup[];
  links: ComponentLink[];
}

const linkSchema = edgeSchema("component", ["->", "~>"], ["sync", "async", "data"]);

export const componentSchema = z.strictObject({
  type: z.literal("component"),
  title: textSchema,
  description: textSchema.optional(),
  theme: themeSchema.optional(),
  components: z
    .array(
      z.strictObject({
        id: idSchema,
        label: textSchema.optional(),
        kind: z.enum(COMPONENT_KINDS).optional(),
        provides: z.array(idSchema).optional(),
        requires: z.array(idSchema).optional(),
        note: textSchema.optional(),
        source: textSchema.optional(),
      }),
    )
    .min(1),
  groups: z
    .array(
      z.strictObject({
        id: idSchema,
        label: textSchema.optional(),
        children: z.array(idSchema).min(1),
      }),
    )
    .optional(),
  links: z.array(linkSchema).optional(),
});

type Parsed = z.output<typeof componentSchema>;

const LARGE_DIAGRAM = 60;

export function buildComponent(input: Parsed): { diagram?: Component; issues: Issue[] } {
  const issues: Issue[] = [];
  const ids = new IdRegistry(issues, { noun: "component", code: "ref/unknown-component" });

  input.components.forEach((c, i) => ids.claim(c.id, `components[${i}].id`));
  (input.groups ?? []).forEach((group, i) => ids.claim(group.id, `groups[${i}].id`));

  checkGroups(input.groups ?? [], ids, issues);

  // Interface rules: one provider per name, no self-use, no repeats per list.
  const providerOf = new Map<string, string>();
  input.components.forEach((c, i) => {
    const provides = c.provides ?? [];
    const requires = c.requires ?? [];
    for (const [list, names] of [
      ["provides", provides],
      ["requires", requires],
    ] as const) {
      const seen = new Set<string>();
      names.forEach((name, j) => {
        const path = `components[${i}].${list}[${j}]`;
        if (seen.has(name)) {
          issues.push(
            error_(
              "component/duplicate-interface",
              path,
              `interface "${name}" is listed twice in ${list}`,
              "list each interface once",
            ),
          );
          return;
        }
        seen.add(name);
        if (list === "provides") {
          const first = providerOf.get(name);
          if (first === undefined) providerOf.set(name, c.id);
          else
            issues.push(
              error_(
                "component/multiple-providers",
                path,
                `interface "${name}" is already provided by "${first}"`,
                "give each provider its own interface name",
              ),
            );
        } else if (provides.includes(name)) {
          issues.push(
            error_(
              "component/provide-and-require",
              path,
              `"${c.id}" both provides and requires "${name}"`,
              "a component cannot use its own interface; remove one",
            ),
          );
        }
      });
    }
  });
  // Needs every provider known, so it runs after the loop above.
  input.components.forEach((c, i) =>
    (c.requires ?? []).forEach((name, j) => {
      if (providerOf.has(name) || (c.provides ?? []).includes(name)) return;
      const issue = warning(
        "component/unprovided-interface",
        `components[${i}].requires[${j}]`,
        `"${c.id}" requires "${name}", but no component provides it`,
        didYouMean(name, providerOf.keys()) ??
          "add it to the provides of the component that implements it",
      );
      issues.push(issue);
    }),
  );

  const links: ComponentLink[] = [];
  const seen = new Map<string, number>();
  (input.links ?? []).forEach((link, i) => {
    const badFrom = ids.unknown(link.from, `links[${i}].from`);
    const badTo = ids.unknown(link.to, `links[${i}].to`);
    if (badFrom || badTo) return;
    const out: ComponentLink = { from: link.from, to: link.to, style: link.style ?? "sync" };
    if (link.label !== undefined) out.label = link.label;
    const key = JSON.stringify([out.from, out.to, out.label ?? null, out.style]);
    const first = seen.get(key);
    if (first !== undefined)
      issues.push(warning("edge/duplicate", `links[${i}]`, `same as links[${first}]`));
    else seen.set(key, i);
    links.push(out);
  });

  if (input.components.length > LARGE_DIAGRAM) {
    issues.push(
      sizeWarning(
        "components",
        "components",
        input.components.length,
        LARGE_DIAGRAM,
        `diagrams read best under ${LARGE_DIAGRAM} components; consider splitting by area`,
      ),
    );
  }

  if (issues.some((issue) => issue.severity === "error")) return { issues };

  const diagram: Component = {
    type: "component",
    title: input.title,
    theme: input.theme ?? "light",
    components: input.components.map((c) => {
      const out: ComponentNode = {
        id: c.id,
        label: c.label ?? c.id,
        kind: c.kind ?? "component",
        provides: c.provides ?? [],
        requires: c.requires ?? [],
      };
      if (c.note !== undefined) out.note = c.note;
      if (c.source !== undefined) out.source = c.source;
      return out;
    }),
    groups: (input.groups ?? []).map((group) => ({
      id: group.id,
      label: group.label ?? group.id,
      children: group.children,
    })),
    links,
  };
  if (input.description !== undefined) diagram.description = input.description;
  return { diagram, issues };
}
