// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { describe, expect, it } from "vitest";
import type { z } from "zod";
import {
  check,
  type ActivityInput,
  type ArchitectureInput,
  type AttackTreeInput,
  type ChenInput,
  type ClassInput,
  type ComponentInput,
  type DecisionTreeInput,
  type DeploymentInput,
  type DfdInput,
  type DiagramInput,
  type DocumentSchemaInput,
  type ErdInput,
  type FaultTreeInput,
  type MindMapInput,
  type ModuleGraphInput,
  type ObjectInput,
  type OrgChartInput,
  type PackageInput,
  type SequenceInput,
  type StateInput,
  type UseCaseInput,
  type WbsInput,
  type WorkflowInput,
} from "../../src/index.js";
import type { activitySchema } from "../../src/model/activity.js";
import type { architectureSchema } from "../../src/model/architecture.js";
import type { attackTreeSchema } from "../../src/model/attack-tree.js";
import type { chenSchema } from "../../src/model/chen.js";
import type { classSchema } from "../../src/model/class.js";
import type { componentSchema } from "../../src/model/component.js";
import type { decisionTreeSchema } from "../../src/model/decision-tree.js";
import type { deploymentSchema } from "../../src/model/deployment.js";
import type { dfdSchema } from "../../src/model/dfd.js";
import type { documentSchemaSchema } from "../../src/model/document-schema.js";
import type { erdSchema } from "../../src/model/erd.js";
import type { faultTreeSchema } from "../../src/model/fault-tree.js";
import { DIAGRAM_TYPES } from "../../src/model/index.js";
import type { mindMapSchema } from "../../src/model/mind-map.js";
import type { moduleGraphSchema } from "../../src/model/module-graph.js";
import type { objectSchema } from "../../src/model/object.js";
import type { orgChartSchema } from "../../src/model/org-chart.js";
import type { packageSchema } from "../../src/model/package.js";
import type { sequenceSchema } from "../../src/model/sequence.js";
import type { stateSchema } from "../../src/model/state.js";
import type { useCaseSchema } from "../../src/model/use-case.js";
import type { wbsSchema } from "../../src/model/wbs.js";
import type { workflowSchema } from "../../src/model/workflow.js";

// ---------------------------------------------------------------------------
// Type-level drift checks, enforced by `npm run typecheck`.
//
// The public input types are written by hand, so they could drift from the
// validators. For every object level of every diagram type, the input and the
// schema's parsed output must have the same field names, and the input must
// accept every scalar value the schema accepts. Each input must also be
// assignable to the schema's own input type, which still carries the required
// fields and the value types of everything a shorthand does not preprocess.

type Check<T extends true> = T;
type Out<S extends z.ZodType> = z.output<S>;

/** The object form of a field: drops the string shorthand and `undefined`. */
type Obj<T> = Exclude<T, string | undefined>;
/** The object form of the elements of a list field. */
type Item<T> = Obj<T> extends readonly (infer E)[] ? Obj<E> : never;

type SameKeys<I, O> = [keyof Obj<I>] extends [keyof Obj<O>]
  ? [keyof Obj<O>] extends [keyof Obj<I>]
    ? true
    : false
  : false;
/** Scalar fields of an object level, required and without `undefined`. */
type Leaves<T> = {
  [K in keyof Obj<T> as NonNullable<Obj<T>[K]> extends object ? never : K]-?: NonNullable<
    Obj<T>[K]
  >;
};
/** Same field names, and every scalar value the schema accepts fits the input. */
type Level<I, O> = [I] extends [never]
  ? false
  : [O] extends [never]
    ? false
    : SameKeys<I, O> extends true
      ? Leaves<O> extends Leaves<I>
        ? true
        : false
      : false;
type Accepts<I, S extends z.ZodType> = I extends z.input<S> ? true : false;

type ArchOut = Out<typeof architectureSchema>;
export type ArchitectureChecks = [
  Check<Accepts<ArchitectureInput, typeof architectureSchema>>,
  Check<Level<ArchitectureInput, ArchOut>>,
  Check<Level<Item<ArchitectureInput["nodes"]>, Item<ArchOut["nodes"]>>>,
  Check<Level<Item<ArchitectureInput["groups"]>, Item<ArchOut["groups"]>>>,
  Check<Level<Item<ArchitectureInput["edges"]>, Item<ArchOut["edges"]>>>,
];

type WorkflowOut = Out<typeof workflowSchema>;
export type WorkflowChecks = [
  Check<Accepts<WorkflowInput, typeof workflowSchema>>,
  Check<Level<WorkflowInput, WorkflowOut>>,
  Check<Level<Item<WorkflowInput["lanes"]>, Item<WorkflowOut["lanes"]>>>,
  Check<Level<Item<WorkflowInput["steps"]>, Item<WorkflowOut["steps"]>>>,
  Check<Level<Item<WorkflowInput["edges"]>, Item<WorkflowOut["edges"]>>>,
];

type ErdOut = Out<typeof erdSchema>;
type ErdTableIn = Item<ErdInput["tables"]>;
type ErdTableOut = Item<ErdOut["tables"]>;
export type ErdChecks = [
  Check<Accepts<ErdInput, typeof erdSchema>>,
  Check<Level<ErdInput, ErdOut>>,
  Check<Level<ErdTableIn, ErdTableOut>>,
  Check<Level<Item<ErdTableIn["columns"]>, Item<ErdTableOut["columns"]>>>,
];

// Sequence elements are dispatched by hand, not by the schema; the fixture
// below exercises every element form instead.
type SequenceOut = Out<typeof sequenceSchema>;
export type SequenceChecks = [
  Check<Accepts<SequenceInput, typeof sequenceSchema>>,
  Check<Level<SequenceInput, SequenceOut>>,
  Check<Level<Item<SequenceInput["participants"]>, Item<SequenceOut["participants"]>>>,
];

type ChenOut = Out<typeof chenSchema>;
type ChenEntityIn = Item<ChenInput["entities"]>;
type ChenEntityOut = Item<ChenOut["entities"]>;
type ChenRelationshipIn = Item<ChenInput["relationships"]>;
type ChenRelationshipOut = Item<ChenOut["relationships"]>;
export type ChenChecks = [
  Check<Accepts<ChenInput, typeof chenSchema>>,
  Check<Level<ChenInput, ChenOut>>,
  Check<Level<ChenEntityIn, ChenEntityOut>>,
  Check<Level<Item<ChenEntityIn["attributes"]>, Item<ChenEntityOut["attributes"]>>>,
  Check<Level<ChenRelationshipIn, ChenRelationshipOut>>,
  Check<Level<Item<ChenRelationshipIn["participants"]>, Item<ChenRelationshipOut["participants"]>>>,
];

type StateOut = Out<typeof stateSchema>;
export type StateChecks = [
  Check<Accepts<StateInput, typeof stateSchema>>,
  Check<Level<StateInput, StateOut>>,
  Check<Level<Item<StateInput["states"]>, Item<StateOut["states"]>>>,
  Check<Level<Item<StateInput["transitions"]>, Item<StateOut["transitions"]>>>,
];

type ClassOut = Out<typeof classSchema>;
export type ClassChecks = [
  Check<Accepts<ClassInput, typeof classSchema>>,
  Check<Level<ClassInput, ClassOut>>,
  Check<Level<Item<ClassInput["classes"]>, Item<ClassOut["classes"]>>>,
];

type ComponentOut = Out<typeof componentSchema>;
export type ComponentChecks = [
  Check<Accepts<ComponentInput, typeof componentSchema>>,
  Check<Level<ComponentInput, ComponentOut>>,
  Check<Level<Item<ComponentInput["components"]>, Item<ComponentOut["components"]>>>,
  Check<Level<Item<ComponentInput["groups"]>, Item<ComponentOut["groups"]>>>,
  Check<Level<Item<ComponentInput["links"]>, Item<ComponentOut["links"]>>>,
];

type DeploymentOut = Out<typeof deploymentSchema>;
export type DeploymentChecks = [
  Check<Accepts<DeploymentInput, typeof deploymentSchema>>,
  Check<Level<DeploymentInput, DeploymentOut>>,
  Check<Level<Item<DeploymentInput["nodes"]>, Item<DeploymentOut["nodes"]>>>,
  Check<Level<Item<DeploymentInput["links"]>, Item<DeploymentOut["links"]>>>,
];

type UseCaseOut = Out<typeof useCaseSchema>;
export type UseCaseChecks = [
  Check<Accepts<UseCaseInput, typeof useCaseSchema>>,
  Check<Level<UseCaseInput, UseCaseOut>>,
  Check<Level<Item<UseCaseInput["actors"]>, Item<UseCaseOut["actors"]>>>,
  Check<Level<Item<UseCaseInput["useCases"]>, Item<UseCaseOut["useCases"]>>>,
];

type PackageOut = Out<typeof packageSchema>;
export type PackageChecks = [
  Check<Accepts<PackageInput, typeof packageSchema>>,
  Check<Level<PackageInput, PackageOut>>,
  Check<Level<Item<PackageInput["packages"]>, Item<PackageOut["packages"]>>>,
];

type DfdOut = Out<typeof dfdSchema>;
export type DfdChecks = [
  Check<Accepts<DfdInput, typeof dfdSchema>>,
  Check<Level<DfdInput, DfdOut>>,
  Check<Level<Item<DfdInput["nodes"]>, Item<DfdOut["nodes"]>>>,
  Check<Level<Item<DfdInput["flows"]>, Item<DfdOut["flows"]>>>,
  Check<Level<Item<DfdInput["boundaries"]>, Item<DfdOut["boundaries"]>>>,
];

type ActivityOut = Out<typeof activitySchema>;
export type ActivityChecks = [
  Check<Accepts<ActivityInput, typeof activitySchema>>,
  Check<Level<ActivityInput, ActivityOut>>,
  Check<Level<Item<ActivityInput["nodes"]>, Item<ActivityOut["nodes"]>>>,
  Check<Level<Item<ActivityInput["flows"]>, Item<ActivityOut["flows"]>>>,
  Check<Level<Item<ActivityInput["partitions"]>, Item<ActivityOut["partitions"]>>>,
];

type ObjectOut = Out<typeof objectSchema>;
export type ObjectChecks = [
  Check<Accepts<ObjectInput, typeof objectSchema>>,
  Check<Level<ObjectInput, ObjectOut>>,
  Check<Level<Item<ObjectInput["objects"]>, Item<ObjectOut["objects"]>>>,
];

type ModuleGraphOut = Out<typeof moduleGraphSchema>;
export type ModuleGraphChecks = [
  Check<Accepts<ModuleGraphInput, typeof moduleGraphSchema>>,
  Check<Level<ModuleGraphInput, ModuleGraphOut>>,
  Check<Level<Item<ModuleGraphInput["modules"]>, Item<ModuleGraphOut["modules"]>>>,
  Check<Level<Item<ModuleGraphInput["groups"]>, Item<ModuleGraphOut["groups"]>>>,
];

// Tree types nest one node shape, so the root and its children cover it.
type Root<T> = T extends { root: infer R } ? R : never;
type Children<T> = Item<T extends { children?: infer C } ? C : never>;
type TreeOk<I, S extends z.ZodType> = [
  Accepts<I, S>,
  Level<I, Out<S>>,
  Level<Root<I>, Root<Out<S>>>,
  Level<Children<Root<I>>, Children<Root<Out<S>>>>,
][number] extends true
  ? true
  : false;

type OrgChartOut = Out<typeof orgChartSchema>;
export type OrgChartChecks = [
  Check<TreeOk<OrgChartInput, typeof orgChartSchema>>,
  Check<Level<Item<OrgChartInput["dotted"]>, Item<OrgChartOut["dotted"]>>>,
];
export type WbsChecks = Check<TreeOk<WbsInput, typeof wbsSchema>>;
export type AttackTreeChecks = Check<TreeOk<AttackTreeInput, typeof attackTreeSchema>>;
export type FaultTreeChecks = Check<TreeOk<FaultTreeInput, typeof faultTreeSchema>>;
export type DecisionTreeChecks = Check<TreeOk<DecisionTreeInput, typeof decisionTreeSchema>>;
export type DocumentSchemaChecks = [
  Check<TreeOk<DocumentSchemaInput, typeof documentSchemaSchema>>,
  Check<
    Level<
      Item<DocumentSchemaInput["root"]["fields"]>,
      Item<Out<typeof documentSchemaSchema>["root"]["fields"]>
    >
  >,
];
export type MindMapChecks = Check<TreeOk<MindMapInput, typeof mindMapSchema>>;

// `DiagramInput` covers exactly the registered diagram types.
type DiagramType = (typeof DIAGRAM_TYPES)[number];
export type UnionChecks = [
  Check<DiagramType extends DiagramInput["type"] ? true : false>,
  Check<DiagramInput["type"] extends DiagramType ? true : false>,
];

// ---------------------------------------------------------------------------
// One typed input per diagram type. The mapped type makes a new entry in
// DIAGRAM_TYPES fail to compile here until it has an input type and a fixture.

const inputs: { [T in DiagramType]: Extract<DiagramInput, { type: T }> } = {
  architecture: {
    type: "architecture",
    title: "Tiny",
    direction: "down",
    nodes: [
      { id: "api", kind: "service" },
      { id: "db", label: "Orders DB", kind: "database" },
    ],
    groups: [{ id: "backend", children: ["api", "db"] }],
    edges: ["api -> db: reads", { from: "db", to: "api", style: "async" }],
  },
  workflow: {
    type: "workflow",
    title: "Review",
    lanes: [{ id: "team", label: "Team", steps: ["start", "work", "end"] }],
    steps: [
      { id: "start", kind: "start" },
      { id: "work", detail: "Longer text" },
      { id: "end", kind: "end" },
    ],
    edges: ["start -> work", { from: "work", to: "end", label: "done", style: "sync" }],
  },
  erd: {
    type: "erd",
    title: "Shop",
    tables: [
      { id: "users", columns: ["id uuid pk", { name: "email", type: "text", unique: true }] },
      {
        id: "orders",
        group: "sales",
        columns: [
          "id uuid pk",
          { name: "user_id", type: "uuid", fk: "users.id" },
          { name: "note", type: "text", nullable: true },
        ],
      },
    ],
  },
  sequence: {
    type: "sequence",
    title: "Lookup",
    participants: [{ id: "app", kind: "service" }, { id: "db" }],
    messages: [
      "app -> db: query",
      { from: "db", to: "app", label: "rows", style: "reply" },
      { note: "cached", over: "app" },
      { note: "shared", over: ["app", "db"] },
      {
        alt: [
          { when: "hit", messages: ["app -> db: ping"] },
          { when: "miss", messages: ["app ~> db: warm"] },
        ],
      },
      { opt: { when: "slow", messages: ["app -> db: retry"] } },
      { loop: { when: "paging", messages: ["db --> app: page"] } },
    ],
  },
  chen: {
    type: "chen",
    title: "School",
    entities: [
      {
        id: "student",
        attributes: [
          { name: "id", kind: "key" },
          "name",
          { name: "address", children: ["city", "street"] },
        ],
      },
      { id: "course", attributes: [{ name: "code", kind: "key" }] },
    ],
    relationships: [
      {
        id: "enrolls",
        attributes: ["grade"],
        participants: [
          { entity: "student", cardinality: "N" },
          { entity: "course", cardinality: "M", total: true },
        ],
      },
    ],
  },
  state: {
    type: "state",
    title: "Job",
    states: [{ id: "idle", kind: "initial" }, { id: "running" }, { id: "done", kind: "final" }],
    transitions: ["idle -> running: start", { from: "running", to: "done", label: "finish" }],
  },
  class: {
    type: "class",
    title: "Orders",
    classes: [
      { id: "Order", attributes: ["- id: UUID"], methods: ["+ total(): Money"] },
      { id: "LineItem" },
    ],
    relations: ["Order 1 *-- 1..* LineItem : has"],
  },
  component: {
    type: "component",
    title: "Shop",
    components: [
      { id: "web", kind: "client", requires: ["orders"] },
      { id: "api", provides: ["orders"] },
      { id: "db", kind: "database" },
    ],
    groups: [{ id: "backend", children: ["api", "db"] }],
    links: ["web -> api", { from: "api", to: "db", style: "data" }],
  },
  deployment: {
    type: "deployment",
    title: "Prod",
    nodes: [
      { id: "server", kind: "device", children: ["runtime"] },
      { id: "runtime", kind: "executionEnvironment", artifacts: ["app.jar"] },
      { id: "db", kind: "device" },
    ],
    links: [{ from: "runtime", to: "db", label: "SQL" }],
  },
  "use-case": {
    type: "use-case",
    title: "Shop",
    system: "Storefront",
    actors: [{ id: "shopper", uses: ["checkout"], side: "left" }],
    useCases: [{ id: "checkout", includes: ["pay"] }, { id: "pay" }],
  },
  package: {
    type: "package",
    title: "Layers",
    packages: [
      { id: "app", dependsOn: ["core"], elements: ["Main"] },
      { id: "core", children: ["util"] },
      { id: "util" },
    ],
  },
  dfd: {
    type: "dfd",
    title: "Orders",
    nodes: [
      { id: "user", kind: "external" },
      { id: "handle", kind: "process" },
      { id: "orders", kind: "store" },
    ],
    flows: ["user -> handle: request", { from: "handle", to: "orders", label: "save" }],
    boundaries: [{ id: "system", children: ["handle", "orders"] }],
  },
  activity: {
    type: "activity",
    title: "Ship",
    nodes: [
      { id: "start", kind: "initial" },
      { id: "pack", label: "Pack order", kind: "action" },
      { id: "end", kind: "final" },
    ],
    flows: ["start -> pack", { from: "pack", to: "end" }],
    partitions: [{ id: "warehouse", nodes: ["start", "pack", "end"] }],
  },
  object: {
    type: "object",
    title: "Snapshot",
    objects: [
      { id: "ana", class: "Customer", slots: ["name = Ana"] },
      { id: "order1", class: "Order" },
    ],
    links: ["ana -- order1 : places"],
  },
  "module-graph": {
    type: "module-graph",
    title: "Imports",
    modules: [
      { id: "app", imports: ["core"], group: "src" },
      { id: "core", group: "src" },
    ],
    groups: [{ id: "src", label: "src" }],
  },
  "org-chart": {
    type: "org-chart",
    title: "Team",
    root: {
      id: "ceo",
      name: "Ada",
      title: "CEO",
      children: [
        { id: "cto", name: "Lin" },
        { id: "cfo", name: "Sam" },
      ],
    },
    dotted: [{ from: "cto", to: "cfo", label: "budget" }],
  },
  wbs: {
    type: "wbs",
    title: "Launch",
    root: {
      id: "launch",
      label: "Launch",
      children: [
        { id: "design", label: "Design" },
        { id: "build", label: "Build", note: "Two sprints" },
      ],
    },
  },
  "attack-tree": {
    type: "attack-tree",
    title: "Data theft",
    root: {
      id: "steal",
      label: "Steal data",
      refine: "or",
      children: [
        { id: "phish", label: "Phish", cost: "low" },
        { id: "bribe", label: "Bribe", likelihood: "rare" },
      ],
    },
  },
  "fault-tree": {
    type: "fault-tree",
    title: "Outage",
    root: {
      id: "outage",
      label: "Outage",
      gate: "or",
      children: [
        { id: "power", label: "Power loss", kind: "basic", probability: "1e-3" },
        { id: "bug", label: "Bug", kind: "undeveloped" },
      ],
    },
  },
  "decision-tree": {
    type: "decision-tree",
    title: "Launch",
    root: {
      id: "launch",
      label: "Launch now?",
      kind: "decision",
      children: [
        {
          id: "market",
          label: "Market",
          kind: "chance",
          edge: "launch",
          children: [
            { id: "hit", label: "Hit", kind: "outcome", edge: "demand", value: "+10" },
            { id: "miss", label: "Miss", kind: "outcome", edge: "no demand", value: "-2" },
          ],
        },
        { id: "wait", label: "Wait", kind: "outcome", edge: "wait", value: "0" },
      ],
    },
  },
  "document-schema": {
    type: "document-schema",
    title: "Order",
    root: {
      id: "order",
      name: "Order",
      fields: [
        { name: "id", type: "string", required: true },
        { name: "buyer", type: "object" },
      ],
      children: [
        { id: "buyer", name: "Buyer", field: "buyer", fields: [{ name: "email", type: "string" }] },
      ],
    },
  },
  "mind-map": {
    type: "mind-map",
    title: "Ideas",
    root: { id: "idea", label: "Idea", children: [{ id: "a", label: "A", note: "first" }] },
  },
};

describe("exported input types", () => {
  it("cover every diagram type", () => {
    expect(Object.keys(inputs).sort()).toEqual([...DIAGRAM_TYPES].sort());
  });

  const all: [string, DiagramInput][] = Object.entries(inputs);
  it.each(all)("a typed %s input passes check", (_, input) => {
    const result = check(input);
    expect(result.issues.filter((i) => i.severity === "error")).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it("narrow on type", () => {
    const input: DiagramInput = inputs.erd;
    if (input.type !== "erd") throw new Error("expected erd");
    expect(input.tables).toHaveLength(2);
  });

  // Each input below is wrong in the same way for the type and for check.
  it("reject what check rejects", () => {
    const wrongKind: ArchitectureInput = {
      type: "architecture",
      title: "Wrong kind",
      // @ts-expect-error "server" is not a node kind
      nodes: [{ id: "a", kind: "server" }],
    };
    // @ts-expect-error title is required
    const noTitle: WorkflowInput = { type: "workflow", steps: [{ id: "a" }] };
    const unknownField: MindMapInput = {
      type: "mind-map",
      title: "Extra",
      // @ts-expect-error mind-map topics have no "kind"
      root: { id: "a", label: "A", kind: "idea" },
    };
    const threeWay: ChenInput = {
      type: "chen",
      title: "Ternary",
      entities: [
        { id: "a", attributes: [] },
        { id: "b", attributes: [] },
        { id: "c", attributes: [] },
      ],
      relationships: [
        {
          id: "r",
          // @ts-expect-error a relationship has exactly two participants
          participants: [
            { entity: "a", cardinality: "1" },
            { entity: "b", cardinality: "N" },
            { entity: "c", cardinality: "M" },
          ],
        },
      ],
    };
    const wideNote: SequenceInput = {
      type: "sequence",
      title: "Note",
      participants: [{ id: "a" }, { id: "b" }, { id: "c" }],
      // @ts-expect-error a note spans one or two participants
      messages: ["a -> b", { note: "n", over: ["a", "b", "c"] }],
    };
    for (const input of [wrongKind, noTitle, unknownField, threeWay, wideNote]) {
      expect(check(input).ok).toBe(false);
    }
  });
});
