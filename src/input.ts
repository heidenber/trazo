// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

// Input shapes for `check` and `make`, one per diagram type, as a caller writes
// them. The validators in `model/` stay the source of truth: they also enforce
// what a type cannot express (id syntax, non-empty text and lists, references
// between ids, the string shorthands). `test/unit/input-types.test.ts` fails to
// compile when a field here and its schema drift apart.

import type { NodeKind } from "./model/architecture.js";
import type { ActivityKind } from "./model/activity.js";
import type { AttackGoal } from "./model/attack-tree.js";
import type { Cardinality, ChenAttributeKind } from "./model/chen.js";
import type { ClassStereotype } from "./model/class.js";
import type { ThemeName } from "./model/common.js";
import type { ComponentKind } from "./model/component.js";
import type { DecisionNode } from "./model/decision-tree.js";
import type { DeploymentKind } from "./model/deployment.js";
import type { DfdKind } from "./model/dfd.js";
import type { FaultEvent } from "./model/fault-tree.js";
import type { ParticipantKind } from "./model/sequence.js";
import type { StateKind } from "./model/state.js";
import type { StepKind } from "./model/workflow.js";

/** Fields every diagram type shares. */
interface BaseInput<T extends string> {
  type: T;
  title: string;
  description?: string;
  theme?: ThemeName;
}

/**
 * An edge as `"from -> to: label"` (`~>` for async) or as an object. Object
 * `style` takes the values of `S`; the string form sets it from the arrow.
 */
type EdgeInput<S extends string> = string | { from: string; to: string; label?: string; style?: S };

interface GroupInput {
  id: string;
  label?: string;
  children: string[];
}

// ---------------------------------------------------------------------------
// architecture

export interface ArchitectureInput extends BaseInput<"architecture"> {
  direction?: "right" | "down";
  nodes: { id: string; label?: string; kind?: NodeKind; note?: string; source?: string }[];
  groups?: GroupInput[];
  edges?: EdgeInput<"sync" | "async" | "data">[];
}

// ---------------------------------------------------------------------------
// workflow

export interface WorkflowInput extends BaseInput<"workflow"> {
  direction?: "down" | "right";
  lanes?: { id: string; label?: string; note?: string; steps: string[] }[];
  steps: {
    id: string;
    label?: string;
    kind?: StepKind;
    note?: string;
    detail?: string;
    source?: string;
  }[];
  edges?: EdgeInput<"sync" | "async">[];
}

// ---------------------------------------------------------------------------
// erd

/**
 * A column as `"name type [pk] [fk table.column] [unique] [null]"` or as an
 * object; `fk` is a `"table.column"` reference.
 */
type ErdColumnInput =
  | string
  | {
      name: string;
      type: string;
      pk?: boolean;
      unique?: boolean;
      nullable?: boolean;
      fk?: string;
      note?: string;
    };

export interface ErdInput extends BaseInput<"erd"> {
  tables: {
    id: string;
    label?: string;
    note?: string;
    detail?: string;
    group?: string;
    source?: string;
    columns: ErdColumnInput[];
  }[];
}

// ---------------------------------------------------------------------------
// sequence

interface SequenceBranchInput {
  when: string;
  messages: SequenceElementInput[];
}

/**
 * One element of `messages`: a message (`"from -> to: label"`, `~>` async,
 * `-->` reply, or an object), a note over one or two participants, or an
 * `alt` (two or more branches), `opt` or `loop` fragment.
 */
type SequenceElementInput =
  | EdgeInput<"sync" | "async" | "reply">
  | { note: string; over: string | [string] | [string, string] }
  | { alt: SequenceBranchInput[] }
  | { opt: SequenceBranchInput }
  | { loop: SequenceBranchInput };

export interface SequenceInput extends BaseInput<"sequence"> {
  participants: {
    id: string;
    label?: string;
    kind?: ParticipantKind;
    note?: string;
    source?: string;
  }[];
  messages: SequenceElementInput[];
}

// ---------------------------------------------------------------------------
// chen

/** A bare string is a simple attribute; an attribute with children is composite. */
type ChenAttributeInput =
  | string
  | { name: string; kind?: Exclude<ChenAttributeKind, "simple">; children?: ChenAttributeInput[] };

interface ChenParticipantInput {
  entity: string;
  cardinality: Cardinality;
  total?: boolean;
}

export interface ChenInput extends BaseInput<"chen"> {
  entities: {
    id: string;
    label?: string;
    weak?: boolean;
    note?: string;
    detail?: string;
    attributes: ChenAttributeInput[];
  }[];
  relationships?: {
    id: string;
    label?: string;
    identifying?: boolean;
    note?: string;
    attributes?: ChenAttributeInput[];
    /** Exactly two; a recursive relationship names the same entity twice. */
    participants: [ChenParticipantInput, ChenParticipantInput];
  }[];
}

// ---------------------------------------------------------------------------
// state

export interface StateInput extends BaseInput<"state"> {
  states: {
    id: string;
    label?: string;
    kind?: StateKind;
    note?: string;
    detail?: string;
    source?: string;
  }[];
  /** `"from -> to: event"` or an object. */
  transitions?: (string | { from: string; to: string; label?: string })[];
}

// ---------------------------------------------------------------------------
// class

export interface ClassInput extends BaseInput<"class"> {
  classes: {
    id: string;
    stereotype?: ClassStereotype;
    /** UML member strings, such as `"- id: UUID"`. */
    attributes?: string[];
    /** UML member strings, such as `"+ pay(amount: Money): Receipt"`. */
    methods?: string[];
    note?: string;
    detail?: string;
    source?: string;
  }[];
  /** Relation strings, such as `"Order *-- LineItem"`. */
  relations?: string[];
}

// ---------------------------------------------------------------------------
// component

export interface ComponentInput extends BaseInput<"component"> {
  components: {
    id: string;
    label?: string;
    kind?: ComponentKind;
    provides?: string[];
    requires?: string[];
    note?: string;
    source?: string;
  }[];
  groups?: GroupInput[];
  links?: EdgeInput<"sync" | "async" | "data">[];
}

// ---------------------------------------------------------------------------
// deployment

export interface DeploymentInput extends BaseInput<"deployment"> {
  direction?: "right" | "down";
  nodes: {
    id: string;
    label?: string;
    kind: DeploymentKind;
    children?: string[];
    artifacts?: string[];
    note?: string;
    source?: string;
  }[];
  links?: EdgeInput<"sync" | "async" | "data">[];
}

// ---------------------------------------------------------------------------
// use-case

export interface UseCaseInput extends BaseInput<"use-case"> {
  system?: string;
  actors: {
    id: string;
    label?: string;
    uses?: string[];
    parent?: string;
    side?: "left" | "right";
    note?: string;
    source?: string;
  }[];
  useCases: {
    id: string;
    label?: string;
    includes?: string[];
    extends?: string[];
    parent?: string;
    note?: string;
    source?: string;
  }[];
}

// ---------------------------------------------------------------------------
// package

export interface PackageInput extends BaseInput<"package"> {
  direction?: "right" | "down";
  packages: {
    id: string;
    label?: string;
    children?: string[];
    elements?: string[];
    dependsOn?: string[];
    imports?: string[];
    accesses?: string[];
    merges?: string[];
    note?: string;
    source?: string;
  }[];
}

// ---------------------------------------------------------------------------
// dfd

export interface DfdInput extends BaseInput<"dfd"> {
  direction?: "right" | "down";
  nodes: { id: string; label?: string; kind: DfdKind; note?: string; source?: string }[];
  /** `"from -> to: label"` or an object; a flow has no style. */
  flows?: EdgeInput<"sync">[];
  boundaries?: GroupInput[];
}

// ---------------------------------------------------------------------------
// activity

export interface ActivityInput extends BaseInput<"activity"> {
  direction?: "down" | "right";
  nodes: {
    id: string;
    label?: string;
    kind: ActivityKind;
    state?: string;
    note?: string;
    source?: string;
  }[];
  /** `"from -> to: label"` or an object; a flow has no style. */
  flows?: EdgeInput<"sync">[];
  partitions?: { id: string; label?: string; note?: string; nodes: string[] }[];
}

// ---------------------------------------------------------------------------
// object

export interface ObjectInput extends BaseInput<"object"> {
  objects: {
    id: string;
    class: string;
    /** Slot strings, such as `"total = 42.00"`. */
    slots?: string[];
    note?: string;
    detail?: string;
    source?: string;
  }[];
  /** Link strings, such as `"ana buyer -- orders order1 : places"`. */
  links?: string[];
}

// ---------------------------------------------------------------------------
// module-graph

export interface ModuleGraphInput extends BaseInput<"module-graph"> {
  direction?: "down" | "right";
  modules: {
    id: string;
    label?: string;
    imports?: string[];
    group?: string;
    note?: string;
    source?: string;
  }[];
  groups?: { id: string; label?: string }[];
}

// ---------------------------------------------------------------------------
// trees: each type nests one node shape under `root`

interface OrgPersonInput {
  id: string;
  name: string;
  title?: string;
  note?: string;
  children?: OrgPersonInput[];
}

export interface OrgChartInput extends BaseInput<"org-chart"> {
  direction?: "down" | "right";
  root: OrgPersonInput;
  dotted?: { from: string; to: string; label?: string }[];
}

interface WbsElementInput {
  id: string;
  label: string;
  note?: string;
  children?: WbsElementInput[];
}

export interface WbsInput extends BaseInput<"wbs"> {
  direction?: "down" | "right";
  root: WbsElementInput;
}

interface AttackGoalInput {
  id: string;
  label: string;
  refine?: AttackGoal["refine"];
  cost?: string;
  likelihood?: string;
  note?: string;
  children?: AttackGoalInput[];
}

export interface AttackTreeInput extends BaseInput<"attack-tree"> {
  direction?: "down" | "right";
  root: AttackGoalInput;
}

interface FaultEventInput {
  id: string;
  label: string;
  kind?: FaultEvent["kind"];
  gate?: NonNullable<FaultEvent["gate"]>;
  probability?: string;
  note?: string;
  children?: FaultEventInput[];
}

export interface FaultTreeInput extends BaseInput<"fault-tree"> {
  direction?: "down" | "right";
  root: FaultEventInput;
}

interface DecisionNodeInput {
  id: string;
  label: string;
  kind: DecisionNode["kind"];
  edge?: string;
  value?: string;
  note?: string;
  children?: DecisionNodeInput[];
}

export interface DecisionTreeInput extends BaseInput<"decision-tree"> {
  direction?: "down" | "right";
  root: DecisionNodeInput;
}

interface DocumentNodeInput {
  id: string;
  name: string;
  fields?: { name: string; type: string; required?: boolean; ref?: string }[];
  field?: string;
  note?: string;
  children?: DocumentNodeInput[];
}

export interface DocumentSchemaInput extends BaseInput<"document-schema"> {
  direction?: "down" | "right";
  root: DocumentNodeInput;
}

interface MindMapTopicInput {
  id: string;
  label: string;
  note?: string;
  children?: MindMapTopicInput[];
}

export interface MindMapInput extends BaseInput<"mind-map"> {
  root: MindMapTopicInput;
}

// ---------------------------------------------------------------------------

/** Any diagram input; narrow it on `type`. */
export type DiagramInput =
  | ArchitectureInput
  | WorkflowInput
  | ErdInput
  | SequenceInput
  | ChenInput
  | StateInput
  | ClassInput
  | ComponentInput
  | DeploymentInput
  | UseCaseInput
  | PackageInput
  | DfdInput
  | ActivityInput
  | ObjectInput
  | ModuleGraphInput
  | OrgChartInput
  | WbsInput
  | AttackTreeInput
  | FaultTreeInput
  | DecisionTreeInput
  | DocumentSchemaInput
  | MindMapInput;
