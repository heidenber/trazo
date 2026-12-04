// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { z } from "zod";
import { sizeWarning, type Issue } from "../validate/issues.js";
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

export const DEPLOYMENT_KINDS = ["device", "executionEnvironment"] as const;

export type DeploymentKind = (typeof DEPLOYMENT_KINDS)[number];
export type LinkStyle = "sync" | "async" | "data";

export interface DeploymentNode {
  id: string;
  label: string;
  kind: DeploymentKind;
  children: string[];
  artifacts: string[];
  note?: string;
  source?: string;
}

export interface DeploymentLink {
  from: string;
  to: string;
  label?: string;
  style: LinkStyle;
}

export interface Deployment {
  type: "deployment";
  title: string;
  description?: string;
  theme: ThemeName;
  direction: "right" | "down";
  nodes: DeploymentNode[];
  links: DeploymentLink[];
}

const linkSchema = edgeSchema("deployment", ["->", "~>"], ["sync", "async", "data"]);

export const deploymentSchema = z.strictObject({
  type: z.literal("deployment"),
  title: textSchema,
  description: textSchema.optional(),
  theme: themeSchema.optional(),
  direction: z.enum(["right", "down"]).optional(),
  nodes: z
    .array(
      z.strictObject({
        id: idSchema,
        label: textSchema.optional(),
        kind: z.enum(DEPLOYMENT_KINDS),
        children: z.array(idSchema).min(1).optional(),
        artifacts: z.array(textSchema).min(1).optional(),
        note: textSchema.optional(),
        source: textSchema.optional(),
      }),
    )
    .min(1),
  links: z.array(linkSchema).optional(),
});

type Parsed = z.output<typeof deploymentSchema>;

const LARGE_DIAGRAM = 60;

export function buildDeployment(input: Parsed): { diagram?: Deployment; issues: Issue[] } {
  const issues: Issue[] = [];
  const ids = new IdRegistry(issues, { noun: "node", code: "ref/unknown-node" });
  input.nodes.forEach((n, i) => ids.claim(n.id, `nodes[${i}].id`));

  // Containers are the nodes with children; nesting rules are the group rules.
  const containers = input.nodes.flatMap((n, i) =>
    n.children ? [{ id: n.id, children: n.children, index: i }] : [],
  );
  checkGroups(containers, ids, issues, {
    path: (g, c) => `nodes[${containers[g]!.index}].children[${c}]`,
    noun: "node",
    hint: "a node sits inside one node; nest the containers instead",
  });

  const kindOf = new Map(input.nodes.map((n) => [n.id, n.kind]));
  input.nodes.forEach((n, i) => {
    if (n.children && n.artifacts)
      issues.push(
        error_(
          "deployment/artifact-on-container",
          `nodes[${i}].artifacts`,
          `"${n.id}" holds both nodes and artifacts`,
          "deploy the artifacts on one of the nodes inside it",
        ),
      );
    if (n.kind !== "executionEnvironment") return;
    (n.children ?? []).forEach((child, c) => {
      if (kindOf.get(child) === "device")
        issues.push(
          error_(
            "deployment/kind-nesting",
            `nodes[${i}].children[${c}]`,
            `device "${child}" cannot sit inside execution environment "${n.id}"`,
            "put the execution environment inside the device instead",
          ),
        );
    });
  });

  const links: DeploymentLink[] = [];
  const seen = new Map<string, number>();
  (input.links ?? []).forEach((link, i) => {
    const badFrom = ids.unknown(link.from, `links[${i}].from`);
    const badTo = ids.unknown(link.to, `links[${i}].to`);
    if (badFrom || badTo) return;
    const out: DeploymentLink = { from: link.from, to: link.to, style: link.style ?? "sync" };
    if (link.label !== undefined) out.label = link.label;
    const key = JSON.stringify([out.from, out.to, out.label ?? null, out.style]);
    const first = seen.get(key);
    if (first !== undefined)
      issues.push(warning("edge/duplicate", `links[${i}]`, `same as links[${first}]`));
    else seen.set(key, i);
    links.push(out);
  });

  if (input.nodes.length > LARGE_DIAGRAM) {
    issues.push(
      sizeWarning(
        "nodes",
        "nodes",
        input.nodes.length,
        LARGE_DIAGRAM,
        `diagrams read best under ${LARGE_DIAGRAM} nodes; consider splitting by environment`,
      ),
    );
  }

  if (issues.some((issue) => issue.severity === "error")) return { issues };

  const diagram: Deployment = {
    type: "deployment",
    title: input.title,
    theme: input.theme ?? "light",
    direction: input.direction ?? "down",
    nodes: input.nodes.map((n) => {
      const out: DeploymentNode = {
        id: n.id,
        label: n.label ?? n.id,
        kind: n.kind,
        children: n.children ?? [],
        artifacts: n.artifacts ?? [],
      };
      if (n.note !== undefined) out.note = n.note;
      if (n.source !== undefined) out.source = n.source;
      return out;
    }),
    links,
  };
  if (input.description !== undefined) diagram.description = input.description;
  return { diagram, issues };
}
