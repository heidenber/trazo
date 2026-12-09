// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import type { Scene, SceneNode } from "../scene.js";

export const FAMILIES = [
  "compute",
  "data",
  "messaging",
  "client",
  "external",
  "start",
  "end",
  "decision",
  "wait",
  "task",
] as const;

export type Family = (typeof FAMILIES)[number];

const ARCHITECTURE: Record<string, Family> = {
  database: "data",
  storage: "data",
  cache: "data",
  queue: "messaging",
  client: "client",
  user: "client",
  external: "external",
};

// Sequence participants reuse the architecture families.
const SEQUENCE: Record<string, Family> = { ...ARCHITECTURE, actor: "client" };

const WORKFLOW: Record<string, Family> = {
  start: "start",
  end: "end",
  decision: "decision",
  wait: "wait",
};

// Chen: one family per element type, drawn from the same palette as the other diagrams.
const CHEN: Partial<Record<SceneNode["shape"], Family>> = {
  entity: "compute",
  "weak-entity": "compute",
  relationship: "messaging",
  identifying: "messaging",
  attribute: "data",
  multivalued: "data",
};

// Data flow diagrams: one family per kind; the legend names them Process, Data store, External entity.
const DFD: Record<string, Family> = { process: "compute", store: "data", external: "external" };

// Activity diagrams: one family per drawn kind (initial has none); the legend names them Action, Decision / merge, Fork / join, Object, Final, Flow final.
const ACTIVITY: Record<string, Family> = {
  action: "compute",
  decision: "data",
  merge: "data",
  fork: "messaging",
  join: "messaging",
  object: "client",
  final: "external",
  "flow-final": "end",
};

// Class diagrams: the whole box takes the color of its kind.
const CLASS: Record<string, Family> = {
  class: "compute",
  object: "compute",
  abstract: "decision",
  interface: "messaging",
  enum: "data",
};

/** Color family of a node; notes and ERD tables have none. */
export function familyOf(scene: Scene, node: SceneNode): Family | undefined {
  if ((FAMILIES as readonly string[]).includes(node.family ?? "")) return node.family as Family;
  if (node.shape === "note" || node.shape === "table") return undefined;
  switch (scene.type) {
    case "chen":
      return CHEN[node.shape];
    case "class":
    case "object":
      return CLASS[node.kind];
    case "state":
      return node.kind === "exception" ? "end" : node.kind === "state" ? "task" : undefined;
    case "workflow":
      return WORKFLOW[node.kind] ?? "task";
    case "sequence":
    case "use-case":
      return SEQUENCE[node.kind] ?? "compute";
    case "dfd":
      return DFD[node.kind];
    case "activity":
      return ACTIVITY[node.kind];
    case "component":
    case "deployment":
    case "architecture":
      return ARCHITECTURE[node.kind] ?? "compute";
    default:
      return undefined;
  }
}
