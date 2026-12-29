// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import type { ThemeName } from "./model/common.js";

export interface Point {
  x: number;
  y: number;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TextBlock {
  lines: string[];
  x: number;
  /** Baseline of the first line. */
  y: number;
  size: number;
  weight: 400 | 600;
  anchor: "start" | "middle";
}

export type NodeShape =
  | "box"
  | "pill"
  | "end"
  | "diamond"
  | "subprocess"
  | "table"
  | "note"
  // Fault trees: a basic event is a circle (w === h).
  | "circle"
  // Decision trees: an outcome is a triangle pointing along the tree direction (w === h).
  | "triangle-right"
  | "triangle-down"
  // Chen notation: the box is the outer border, which connectors meet.
  | "entity"
  | "weak-entity"
  | "relationship"
  | "identifying"
  | "attribute"
  | "multivalued"
  // State diagrams: rounded state, initial dot, final ring.
  | "state"
  | "initial"
  | "final"
  // Class diagrams: a box with a name header and attribute and method compartments.
  | "class"
  // Use case diagrams: an ellipse use case, and a stick-figure actor with its name below.
  | "usecase"
  | "actor"
  // Data flow diagrams (Gane-Sarson): process card with a number band, open-ended store with an id cell, external square.
  | "process"
  | "store"
  | "external"
  // Activity diagrams: flow-final ring with an X, fork/join bar, square-cornered object node.
  | "flow-final"
  | "bar"
  | "object";

/** Chen attribute marks drawn on the label or the outline. */
export type ChenMark = "key" | "partial" | "derived";

export type EdgeEnd = "one" | "zero-or-one" | "many" | "zero-or-many";

export interface SceneRow {
  /** Absolute top of the row, same space as the node. */
  y: number;
  h: number;
  name: TextBlock;
  type: TextBlock;
  marks?: TextBlock;
  note?: string;
  key: boolean;
}

/** What a class box draws besides its outline and name. */
export interface SceneClass {
  /** Absolute y of the rules under the header and between the compartments. */
  rules: number[];
  /** "«interface»" line above the name. */
  stereotype?: TextBlock;
  /** The name is drawn in italics. */
  abstract?: true;
  /** Attributes then methods, one row each; `vis` is the visibility mark drawn before the text. */
  members: { vis?: TextBlock; text: TextBlock }[];
}

/** A provided (west) or required (east) interface on a component border; x/y are absolute. */
export interface ScenePort {
  side: "west" | "east";
  role: "provided" | "required";
  x: number;
  y: number;
  label: TextBlock;
}

export interface SceneNode extends Box {
  id: string;
  kind: string;
  /** Lucide icon name. */
  icon?: string;
  shape: NodeShape;
  label: TextBlock;
  /** Visible note below the label, cut to a few lines; `note` keeps the whole text for the tooltip. */
  subtitle?: TextBlock;
  note?: string;
  /** Viewer-only detail card text; the SVG never carries it. */
  detail?: string;
  source?: string;
  /** Id of the group or lane that directly contains the node. */
  parent?: string;
  /** Chen attributes only: underline (key, partial) or dashed outline (derived). */
  mark?: ChenMark;
  /** Optional family tint chosen by a layout (ERD table groups). */
  family?: string;
  /** Class nodes only. */
  class?: SceneClass;
  /** Table nodes only. */
  rows?: SceneRow[];
  /** Table header height; on a component or deployment node, the card area above its port or artifact rows. */
  header?: number;
  /** Component nodes only. */
  ports?: ScenePort[];
  /** DFD process and store only: the number ("1") or id ("D1"), in the top band of a process or the left cell of a store. */
  number?: TextBlock;
  /** Wbs only: a leaf, a work package (drawn with a left accent bar; absent on parents). */
  workPackage?: true;
  /** Deployment leaf nodes only: artifact names, one row each below the header. */
  artifacts?: TextBlock[];
  /** Module-graph only: the module is part of an import cycle (absent otherwise). */
  cycle?: true;
}

export interface SceneGroup extends Box {
  id: string;
  label: TextBlock;
  depth: number;
  variant: "group" | "lane" | "fragment" | "node" | "package";
  /** Deployment node variant only: Lucide icon and node kind. */
  icon?: string;
  kind?: string;
  /** Width of the label column at the left of a lane band, height of the label row atop a lane column, or height of the header band of a deployment node. */
  header?: number;
  /** Lane role line, muted, under the label. */
  note?: TextBlock;
  /** The lane is a column: steps flow down and its label sits in a row at the top. */
  columns?: true;
  /** Fragment or package tab box; `label` holds the operator (alt, opt, loop). The renderer does not measure text. */
  tab?: Box;
  /** Guard of the first branch. */
  guard?: TextBlock;
  /** Branch separators below the first branch. */
  dividers?: { y: number; guard: TextBlock }[];
}

/** What a Chen connector adds to a plain edge. */
export interface SceneChenLink {
  /** "link" joins an entity to a relationship; "attribute" joins an oval to its owner. */
  role: "link" | "attribute";
  /** Second line of a total participation: the double line. Both lines end on the borders. */
  second?: Point[];
  /** Cardinality (1, N, M) drawn next to the entity end, with a halo. */
  card?: TextBlock;
}

/** What a class relation adds to a plain edge: its kind and the multiplicities at its ends. */
export interface SceneRelation {
  kind:
    | "association"
    | "directed"
    | "composition"
    | "aggregation"
    | "generalization"
    | "realization"
    | "dependency";
  /** Next to the `from` and `to` ends; `box` is the area the text covers. */
  fromMult?: { box: Box; text: TextBlock };
  toMult?: { box: Box; text: TextBlock };
}

export interface SceneEdge {
  id: string;
  from: string;
  to: string;
  points: Point[];
  style: "sync" | "async" | "data" | "reply";
  label?: { box: Box; text: TextBlock };
  /** Crow's foot symbols; an edge with ends has no arrowhead. */
  ends?: { from: EdgeEnd; to: EdgeEnd };
  chen?: SceneChenLink;
  /** Class relations: `points` run from the border of `from` to the border of `to`; the renderer trims them for the markers. */
  rel?: SceneRelation;
  /** State transitions: the happy path is drawn thick, transitions into or out of an exception state dashed. */
  weight?: "main" | "exception";
  /** Module-graph only: the import closes a cycle (absent otherwise). */
  cycle?: true;
  /** Org-chart only: a dotted-line reporting relation, drawn dashed. */
  dotted?: true;
  /** Drawn without an arrowhead (org-chart lines). */
  noArrow?: true;
  /** Mind-map only: `points` are one cubic Bézier (start, two control points, end). */
  curve?: true;
  /** Mind-map only: family tint of the branch the connector belongs to. */
  family?: string;
}

export interface SceneLifeline {
  id: string;
  x: number;
  y1: number;
  y2: number;
}

export interface SceneLegendItem {
  family?: string;
  /** Chen, state or class notation symbol drawn inside the swatch box instead of a plain swatch. */
  glyph?: string;
  style?: SceneEdge["style"];
  /** Module-graph only: the swatch is the import-cycle line. */
  cycle?: true;
  swatch: Box;
  label: TextBlock;
}

/** ERD-only summary rendered below the diagram when it has two or more tables. */
export interface SceneOverview {
  top: number;
  /** Panel height expanded and collapsed; the scene height adds the gaps around the panel. */
  panelHeight: number;
  collapsedPanelHeight: number;
  /** Scene height when the panel is collapsed. */
  collapsedHeight: number;
  tables: {
    id: string;
    label: string;
    note?: string;
    columns: number;
    group?: string;
    referencedBy: string[];
  }[];
  /** One per foreign key: `parent` is the referenced table, `child` holds the fk column. */
  relations: {
    id: string;
    parent: string;
    child: string;
    column: string;
    cardinality: "1:N" | "1:1";
    optional: boolean;
    self: boolean;
  }[];
  stats: { pk: number; fk: number; optional: number; self: number };
}

/** Attack-tree only: the arc across an AND goal's child connectors, a quadratic curve a -> b with control point c. */
export interface SceneAndArc {
  parent: string;
  a: Point;
  b: Point;
  c: Point;
}

/** Fault-tree only: the gate symbol drawn right after a gated event's card, toward its children. */
export interface SceneGate {
  parent: string;
  gate: "and" | "or" | "xor";
  /** The tree direction: the symbol points its output at the card, its inputs along the connectors. */
  direction: "down" | "right";
  box: Box;
}

export interface Scene {
  type: string;
  title: string;
  description?: string;
  theme: ThemeName;
  width: number;
  height: number;
  /** Outer groups come before the groups they contain. */
  groups: SceneGroup[];
  nodes: SceneNode[];
  edges: SceneEdge[];
  /** Present only in sequence scenes. */
  lifelines?: SceneLifeline[];
  legend?: SceneLegendItem[];
  andArcs?: SceneAndArc[];
  gates?: SceneGate[];
  overview?: SceneOverview;
}
