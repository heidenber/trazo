// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { didYouMean, type Issue } from "../validate/issues.js";
import { architectureSchema, buildArchitecture, type Architecture } from "./architecture.js";
import { describe, error_, fromZod } from "./common.js";
import { buildComponent, componentSchema, type Component } from "./component.js";
import { buildChen, chenSchema, type Chen } from "./chen.js";
import { buildDeployment, deploymentSchema, type Deployment } from "./deployment.js";
import { buildErd, erdSchema, type Erd } from "./erd.js";
import { buildClass, classSchema, type ClassDiagram } from "./class.js";
import { activitySchema, buildActivity, type ActivityDiagram } from "./activity.js";
import { buildModuleGraph, moduleGraphSchema, type ModuleGraph } from "./module-graph.js";
import { buildWbs, wbsSchema, type Wbs } from "./wbs.js";
import { attackTreeSchema, buildAttackTree, type AttackTree } from "./attack-tree.js";
import { buildFaultTree, faultTreeSchema, type FaultTree } from "./fault-tree.js";
import { buildDecisionTree, decisionTreeSchema, type DecisionTree } from "./decision-tree.js";
import {
  buildDocumentSchema,
  documentSchemaSchema,
  type DocumentSchema,
} from "./document-schema.js";
import { buildMindMap, mindMapSchema, type MindMap } from "./mind-map.js";
import { buildOrgChart, orgChartSchema, type OrgChart } from "./org-chart.js";
import { buildObject, objectSchema, type ObjectDiagram } from "./object.js";
import { buildDfd, dfdSchema, type DfdDiagram } from "./dfd.js";
import { buildPackage, packageSchema, type PackageDiagram } from "./package.js";
import { buildUseCase, useCaseSchema, type UseCaseDiagram } from "./use-case.js";
import { buildState, checkUnsupported, stateSchema, type State } from "./state.js";
import { buildSequence, sequenceSchema, type Sequence } from "./sequence.js";
import { buildWorkflow, workflowSchema, type Workflow } from "./workflow.js";

export type Diagram =
  | Architecture
  | Workflow
  | Erd
  | Sequence
  | Chen
  | State
  | ClassDiagram
  | Component
  | Deployment
  | UseCaseDiagram
  | PackageDiagram
  | DfdDiagram
  | ActivityDiagram
  | ObjectDiagram
  | ModuleGraph
  | OrgChart
  | Wbs
  | AttackTree
  | FaultTree
  | DecisionTree
  | DocumentSchema
  | MindMap;

export const DIAGRAM_TYPES = [
  "architecture",
  "workflow",
  "erd",
  "sequence",
  "chen",
  "state",
  "class",
  "component",
  "deployment",
  "use-case",
  "package",
  "dfd",
  "activity",
  "object",
  "module-graph",
  "org-chart",
  "wbs",
  "attack-tree",
  "fault-tree",
  "decision-tree",
  "document-schema",
  "mind-map",
] as const;

export interface ValidationResult {
  diagram?: Diagram;
  issues: Issue[];
}

export function validateDiagram(raw: unknown): ValidationResult {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { issues: [error_("schema/type", "$", `expected an object, got ${describe(raw)}`)] };
  }
  const type = (raw as { type?: unknown }).type;
  const types: readonly string[] = DIAGRAM_TYPES;
  if (type === undefined) {
    return {
      issues: [error_("schema/required", "type", "missing", `use one of: ${types.join(", ")}`)],
    };
  }
  if (typeof type !== "string" || !types.includes(type)) {
    const hint =
      (typeof type === "string" && didYouMean(type, types)) || `use one of: ${types.join(", ")}`;
    return {
      issues: [error_("schema/enum", "type", `unknown value ${JSON.stringify(type)}`, hint)],
    };
  }

  if (type === "sequence") {
    const parsed = sequenceSchema.safeParse(raw, { reportInput: true });
    if (!parsed.success)
      return { issues: withStartHint(fromZod(parsed.error, sequenceSchema), type) };
    return buildSequence(parsed.data);
  }
  if (type === "state") {
    const unsupported = checkUnsupported(raw);
    if (unsupported.length > 0) return { issues: unsupported };
    const parsed = stateSchema.safeParse(raw, { reportInput: true });
    if (!parsed.success) return { issues: withStartHint(fromZod(parsed.error, stateSchema), type) };
    return buildState(parsed.data);
  }
  if (type === "class") {
    const parsed = classSchema.safeParse(raw, { reportInput: true });
    if (!parsed.success) return { issues: withStartHint(fromZod(parsed.error, classSchema), type) };
    return buildClass(parsed.data);
  }
  if (type === "chen") {
    const parsed = chenSchema.safeParse(raw, { reportInput: true });
    if (!parsed.success) return { issues: withStartHint(fromZod(parsed.error, chenSchema), type) };
    return buildChen(parsed.data);
  }
  if (type === "erd") {
    const parsed = erdSchema.safeParse(raw, { reportInput: true });
    if (!parsed.success) return { issues: withStartHint(fromZod(parsed.error, erdSchema), type) };
    return buildErd(parsed.data);
  }
  if (type === "component") {
    const parsed = componentSchema.safeParse(raw, { reportInput: true });
    if (!parsed.success)
      return { issues: withStartHint(fromZod(parsed.error, componentSchema), type) };
    return buildComponent(parsed.data);
  }
  if (type === "deployment") {
    const parsed = deploymentSchema.safeParse(raw, { reportInput: true });
    if (!parsed.success)
      return { issues: withStartHint(fromZod(parsed.error, deploymentSchema), type) };
    return buildDeployment(parsed.data);
  }
  if (type === "use-case") {
    const parsed = useCaseSchema.safeParse(raw, { reportInput: true });
    if (!parsed.success)
      return { issues: withStartHint(fromZod(parsed.error, useCaseSchema), type) };
    return buildUseCase(parsed.data);
  }
  if (type === "package") {
    const parsed = packageSchema.safeParse(raw, { reportInput: true });
    if (!parsed.success)
      return { issues: withStartHint(fromZod(parsed.error, packageSchema), type) };
    return buildPackage(parsed.data);
  }
  if (type === "dfd") {
    const parsed = dfdSchema.safeParse(raw, { reportInput: true });
    if (!parsed.success) return { issues: withStartHint(fromZod(parsed.error, dfdSchema), type) };
    return buildDfd(parsed.data);
  }
  if (type === "activity") {
    const parsed = activitySchema.safeParse(raw, { reportInput: true });
    if (!parsed.success)
      return { issues: withStartHint(fromZod(parsed.error, activitySchema), type) };
    return buildActivity(parsed.data);
  }
  if (type === "object") {
    const parsed = objectSchema.safeParse(raw, { reportInput: true });
    if (!parsed.success)
      return { issues: withStartHint(fromZod(parsed.error, objectSchema), type) };
    return buildObject(parsed.data);
  }
  if (type === "module-graph") {
    const parsed = moduleGraphSchema.safeParse(raw, { reportInput: true });
    if (!parsed.success)
      return { issues: withStartHint(fromZod(parsed.error, moduleGraphSchema), type) };
    return buildModuleGraph(parsed.data);
  }
  if (type === "org-chart") {
    const parsed = orgChartSchema.safeParse(raw, { reportInput: true });
    if (!parsed.success)
      return { issues: withStartHint(fromZod(parsed.error, orgChartSchema), type) };
    return buildOrgChart(parsed.data);
  }
  if (type === "wbs") {
    const parsed = wbsSchema.safeParse(raw, { reportInput: true });
    if (!parsed.success) return { issues: withStartHint(fromZod(parsed.error, wbsSchema), type) };
    return buildWbs(parsed.data);
  }
  if (type === "attack-tree") {
    const parsed = attackTreeSchema.safeParse(raw, { reportInput: true });
    if (!parsed.success)
      return { issues: withStartHint(fromZod(parsed.error, attackTreeSchema), type) };
    return buildAttackTree(parsed.data);
  }
  if (type === "document-schema") {
    const parsed = documentSchemaSchema.safeParse(raw, { reportInput: true });
    if (!parsed.success)
      return { issues: withStartHint(fromZod(parsed.error, documentSchemaSchema), type) };
    return buildDocumentSchema(parsed.data);
  }
  if (type === "mind-map") {
    const parsed = mindMapSchema.safeParse(raw, { reportInput: true });
    if (!parsed.success)
      return { issues: withStartHint(fromZod(parsed.error, mindMapSchema), type) };
    return buildMindMap(parsed.data);
  }
  if (type === "decision-tree") {
    const parsed = decisionTreeSchema.safeParse(raw, { reportInput: true });
    if (!parsed.success)
      return { issues: withStartHint(fromZod(parsed.error, decisionTreeSchema), type) };
    return buildDecisionTree(parsed.data);
  }
  if (type === "fault-tree") {
    const parsed = faultTreeSchema.safeParse(raw, { reportInput: true });
    if (!parsed.success)
      return { issues: withStartHint(fromZod(parsed.error, faultTreeSchema), type) };
    return buildFaultTree(parsed.data);
  }
  if (type === "workflow") {
    const parsed = workflowSchema.safeParse(raw, { reportInput: true });
    if (!parsed.success)
      return { issues: withStartHint(fromZod(parsed.error, workflowSchema), type) };
    return buildWorkflow(parsed.data);
  }
  if (type !== "architecture") throw new Error(`unregistered diagram type "${type}"`);
  const parsed = architectureSchema.safeParse(raw, { reportInput: true });
  if (!parsed.success)
    return { issues: withStartHint(fromZod(parsed.error, architectureSchema), type) };
  return buildArchitecture(parsed.data);
}

/** A missing top-level field points at the example; nested paths keep their own hints. */
function withStartHint(issues: Issue[], type: string): Issue[] {
  return issues.map((issue) =>
    issue.code === "schema/required" && issue.hint === undefined && !/[.[]/.test(issue.path)
      ? { ...issue, hint: `run "trazo example ${type}" for a starting point` }
      : issue,
  );
}
