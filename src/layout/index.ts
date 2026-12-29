// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import type { Diagram } from "../model/index.js";
import type { Scene } from "../scene.js";
import { layoutArchitecture } from "./architecture.js";
import { layoutChen } from "./chen.js";
import { layoutComponent } from "./component.js";
import { layoutClass } from "./class.js";
import { layoutDeployment } from "./deployment.js";
import { layoutErd } from "./erd.js";
import { layoutActivity } from "./activity.js";
import { layoutDfd } from "./dfd.js";
import { layoutModuleGraph } from "./module-graph.js";
import { layoutWbs } from "./wbs.js";
import { layoutAttackTree } from "./attack-tree.js";
import { layoutFaultTree } from "./fault-tree.js";
import { layoutDecisionTree } from "./decision-tree.js";
import { layoutDocumentSchema } from "./document-schema.js";
import { layoutMindMap } from "./mind-map.js";
import { layoutOrgChart } from "./org-chart.js";
import { layoutObject } from "./object.js";
import { layoutPackage } from "./package.js";
import { layoutUseCase } from "./use-case.js";
import { addLegend } from "./legend.js";
import { layoutSequence } from "./sequence.js";
import { layoutState } from "./state.js";
import { layoutWorkflow } from "./workflow.js";

async function layoutScene(diagram: Diagram): Promise<Scene> {
  if (diagram.type === "class") return layoutClass(diagram);
  if (diagram.type === "state") return layoutState(diagram);
  if (diagram.type === "chen") return layoutChen(diagram);
  if (diagram.type === "sequence") return layoutSequence(diagram);
  if (diagram.type === "erd") return layoutErd(diagram);
  if (diagram.type === "component") return layoutComponent(diagram);
  if (diagram.type === "deployment") return layoutDeployment(diagram);
  if (diagram.type === "use-case") return layoutUseCase(diagram);
  if (diagram.type === "package") return layoutPackage(diagram);
  if (diagram.type === "dfd") return layoutDfd(diagram);
  if (diagram.type === "activity") return layoutActivity(diagram);
  if (diagram.type === "object") return layoutObject(diagram);
  if (diagram.type === "module-graph") return layoutModuleGraph(diagram);
  if (diagram.type === "org-chart") return layoutOrgChart(diagram);
  if (diagram.type === "wbs") return layoutWbs(diagram);
  if (diagram.type === "attack-tree") return layoutAttackTree(diagram);
  if (diagram.type === "fault-tree") return layoutFaultTree(diagram);
  if (diagram.type === "decision-tree") return layoutDecisionTree(diagram);
  if (diagram.type === "document-schema") return layoutDocumentSchema(diagram);
  if (diagram.type === "mind-map") return layoutMindMap(diagram);
  if (diagram.type === "workflow") return layoutWorkflow(diagram);
  return layoutArchitecture(diagram);
}

/** Lays the diagram out, then adds the legend, the one step every type shares. */
export async function layoutDiagram(diagram: Diagram): Promise<Scene> {
  return addLegend(await layoutScene(diagram));
}
