// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import type { DIAGRAM_TYPES } from "../model/index.js";

// Written by hand to stay small; test/unit/reference.test.ts checks it against the Zod schemas.

const architecture = `architecture: boxes (services, stores, queues, people) and the arrows between them.

Top level
  type          "architecture"
  title         text
  description?  text
  theme?        light | dark | lagoon | dusk
  direction?    right | down
  nodes         node[], at least 1
  groups?       group[]
  edges?        edge[]

node
  id            unique; letters, digits, _ . -; starts with a letter or _
  label?        shown text; defaults to id
  kind?         client | user | gateway | service | function | database | cache | queue | storage | external
  note?         shown under the label, up to 3 lines; whole on hover
  source?       "path/file.ts:line", shown on hover

group (a box around nodes or other groups)
  id            unique among nodes and groups
  label?        shown text; defaults to id
  children      ids of nodes or groups, at least 1

edge
  "a -> b: label"              sync call
  "a ~> b: label"              async: events, queues, jobs
  {from, to, label?, style?}   style: sync | async | data

defaults
  theme light, direction right, kind service, style sync

rules
  ids are unique across nodes and groups
  a node or group sits in one group only
  a group cannot contain itself, directly or not
  edges need existing node or group ids
  no coordinates, sizes or colors
  more than 60 nodes warns: split the diagram by area
  texts must not be empty
`;

const workflow = `workflow: steps joined by arrows, optionally in lanes (one row or column per actor or team).

Top level
  type          "workflow"
  title         text
  description?  text
  theme?        light | dark | lagoon | dusk
  direction?    down | right
  steps         step[], at least 1
  lanes?        lane[]
  edges?        edge[]

step
  id            unique; letters, digits, _ . -; starts with a letter or _
  label?        shown text; defaults to id ("Start" or "End" for those kinds)
  kind?         task | start | end | decision | wait | subprocess
  note?         shown under the label in task, wait and subprocess boxes, up to 3 lines; whole on hover
  detail?       longer text for the viewer's detail card only (not in the SVG); the card falls back to note
  source?       "path/file.ts:line", shown on hover

lane
  id            unique among steps and lanes
  label?        shown text; defaults to id
  note?         role line under the lane name, one line, clipped with "…"
  steps         ids of steps, at least 1

edge
  "a -> b: label"              next step
  "a ~> b: label"              async handoff
  {from, to, label?, style?}   style: sync | async

defaults
  theme light, kind task, style sync, direction down (with lanes: whichever fits the screen best)

rules
  start has no incoming edges; end has no outgoing edges
  decision needs at least 2 outgoing edges; label each with its answer
  with lanes, every step is in exactly one lane; direction right makes lanes rows, down makes them columns
  edges need existing step ids
  more than 40 steps warns: split into subprocesses
  texts must not be empty
`;

const erd = `erd: tables with typed columns; each foreign key draws a relation.

Top level
  type          "erd"
  title         text
  description?  text
  theme?        light | dark | lagoon | dusk
  tables        table[], at least 1

table
  id            unique; letters, digits, _ . -; may contain dots (public.users)
  label?        shown text; defaults to id
  note?         shown under the title, up to 3 lines; whole on hover
  detail?       longer text for the viewer's detail card only (not in the SVG); the card falls back to note
  group?        name that groups related tables (stored for now; the overview uses it later)
  source?       "path/file.ts:line", shown on hover
  columns       column[], at least 1

column, short form (a string)
  "name type [pk] [fk table.column] [unique] [null]"
  "id uuid pk"   "author_id uuid fk users.id"   "email text unique"   "bio text null"
  "nullable" is the same mark as "null": "email text nullable" reads as "email text null"
  type is everything between the name and the first mark: "numeric(10, 2)"
  marks may come in any order, once each, in any letter case

column, object form
  {name, type, pk?, unique?, nullable?, fk?, note?}   fk: "table.column"

defaults
  theme light; pk, unique and nullable false

relation ends, deduced from the fk column
  not unique: many rows here per parent; unique: at most one
  null: the parent is optional

rules
  column names are unique within a table
  fk targets one existing column, never a list (no composite keys)
  the target should be pk or unique and have the same type, or it warns
  a table without pk warns
  more than 40 tables, or 30 columns in a table, warns
  texts must not be empty
`;

const sequence = `sequence: participants and the messages between them, in time order.

Top level
  type          "sequence"
  title         text
  description?  text
  theme?        light | dark | lagoon | dusk
  participants  participant[], at least 1
  messages      element[], at least 1

participant
  id            unique; letters, digits, _ . -; starts with a letter or _
  label?        shown text; defaults to id
  kind?         actor | service | database | queue | external
  note?         hover text
  source?       "path/file.ts:line", shown on hover

element: one of these in messages
  "a -> b: label"                 sync call
  "a ~> b: label"                 async
  "a --> b: label"                reply
  {from, to, label?, style?}      style: sync | async | reply
  {note, over}                    over: an id or a list of 1 or 2 ids
  {opt: {when, messages}}         runs only if when holds
  {loop: {when, messages}}        repeats while when holds
  {alt: [{when, messages}, ...]}  one branch per case, at least 2

defaults
  theme light, kind service, style sync

rules
  a message needs existing participant ids; "a -> a" is a self-call
  a reply to itself is an error; a reply with no earlier request warns
  opt, loop and alt nest at most 2 levels
  more than 8 participants or 60 messages warns
  texts must not be empty
`;

const chen = `chen: Chen entity-relationship diagram: entities, attributes and binary relationships.

Top level
  type            "chen"
  title           text
  description?    text
  theme?          light | dark | lagoon | dusk
  entities        entity[], at least 1
  relationships?  relationship[]

entity
  id          unique among entities and relationships; letters, digits, _ . -
  label?      shown text; defaults to id
  weak?       true for a weak entity
  note?       hover text
  detail?     longer text for the viewer's detail card only
  attributes  attribute[]

relationship
  id            unique among entities and relationships
  label?        shown text; defaults to id (write it in capitals: ENROLLS)
  identifying?  true when it identifies a weak entity
  note?         hover text
  attributes?   attribute[]
  participants  participant[], exactly 2

participant
  {entity, cardinality, total?}   cardinality: 1 | N | M; total: true for total participation

attribute: a string (plain attribute) or an object
  {name, kind?, children?}   kind: key | partial | multivalued | derived
  children = a composite attribute: attribute[], at least 1, up to 2 levels

defaults: theme light; weak, identifying and total false

rules
  participants name existing entities; a recursive relationship names one twice
  3 or more participants (ternary) are rejected for now
  a weak entity needs an identifying relationship with total on its side
  an identifying relationship needs a weak entity
  partial only on weak entities, key never on weak; neither on relationships or in children
  a composite takes no kind except multivalued
  an entity without key (or weak without partial) warns
  attribute names are unique among siblings
  texts must not be empty
`;

const state = `state: UML state diagram, basic notation: states and transitions with an event.

Top level
  type         "state"
  title        text
  description? text
  theme?       light | dark | lagoon | dusk
  states       state[], at least 1
  transitions? transition[]

state
  id       unique; letters, digits, _ . -
  label?   shown text; defaults to id ("Initial state" and "Final state" for those kinds)
  kind?    state | initial | final | exception
  note?    hover text
  detail?  longer text for the viewer's detail card only
  source?  "path/file.ts:line"

transition: a string or an object
  "from -> to: event"   the only arrow is ->; ": event" is optional
  {from, to, label?}    label = the event; from = to is a self-transition

defaults: theme light; kind state

rules
  exactly 1 initial state, with exactly 1 outgoing and no incoming transition
  a final state has no outgoing transition; there may be several
  exception is a plain state drawn off the main path (rejected, cancelled)
  transitions name existing states; a transition without an event warns
  composite states, history, decision (choice) pseudostates and regions are not supported
  texts must not be empty
`;

const classDiagram = `class: UML class diagram, basic notation: classes with members, and relations.

Top level
  type         "class"
  title        text
  description? text
  theme?       light | dark | lagoon | dusk
  classes      class[], at least 1
  relations?   string[]

class
  id           unique; letters, digits, _ . -
  stereotype?  abstract | interface | enum
  attributes?  string[]: "+ id: UUID"; an enum lists its constants: "PLACED"
  methods?     string[]: "- total(): Money"; not allowed on an enum
  note?        hover text
  detail?      longer text for the viewer's detail card only
  source?      "path/file.ts:line"

member: [visibility] name[: Type] or [visibility] name(params)[: Type]
  visibility   + public, - private, # protected, ~ package; optional

relation: "A [m] op [m] B [: label]"
  op           --  association        -->  directed association
               *-- composition (A is the whole)   o--  aggregation (A is the whole)
               --|> generalization (A inherits B)  ..|> realization (A implements B)
               ..> dependency
  m            1, 0..1, *, 1..*, 0..*, n..m; not on --|>, ..|> or ..>
  example      "Order 1 *-- 1..* OrderLine : has"

defaults: theme light; no stereotype = plain class

rules
  relations name existing classes; no packages, generics or nested classes
  a realization targets an interface; generalizations cannot form a cycle
  texts must not be empty
`;

const component = `component: software parts, the interfaces each provides and requires, and who depends on whom.

Top level
  type          "component"
  title         text
  description?  text
  theme?        light | dark | lagoon | dusk
  components    component[], at least 1
  groups?       group[]
  links?        link[]

component
  id            unique; letters, digits, _ . -; starts with a letter or _
  label?        shown text; defaults to id
  kind?         component | client | external | database
  provides?     interface names it offers (ids); drawn as a ball on the left border
  requires?     interface names it needs (ids); drawn as a socket on the right border
  note?         shown under the label, up to 3 lines; whole on hover
  source?       "path/file.ts:line", shown on hover

group (a box around components or other groups)
  id            unique among components and groups
  label?        shown text; defaults to id
  children      ids of components or groups, at least 1

link (a dependency that is not an interface)
  "a -> b: label"              sync call
  "a ~> b: label"              async: events, queues, jobs
  {from, to, label?, style?}   style: sync | async | data

defaults
  theme light, kind component, style sync

rules
  a required interface draws a line to the one component that provides it
  an interface name has one provider; list it once per component
  a component cannot provide and require the same interface
  a required interface nobody provides warns and draws no line
  ids are unique across components and groups; a component or group sits in one group only
  links need existing component or group ids
  layout is always left to right; no coordinates, sizes or colors
  more than 60 components warns: split the diagram by area
  texts must not be empty
`;

const deployment = `deployment: the machines and runtimes a system runs on, the artifacts deployed to each, and the links between them.

Top level
  type          "deployment"
  title         text
  description?  text
  theme?        light | dark | lagoon | dusk
  direction?    down | right
  nodes         node[], at least 1
  links?        link[]

node
  id            unique; letters, digits, _ . -; starts with a letter or _
  label?        shown text; defaults to id
  kind          device | executionEnvironment
  children?     ids of nodes it contains; drawn as a box around them
  artifacts?    deployed file names, one row each; only on a node without children
  note?         shown under the label, up to 3 lines; whole on hover
  source?       "path/file.ts:line", shown on hover

link (a communication path; the protocol is the label)
  "a -> b: HTTPS/443"          sync
  "a ~> b: AMQP"               async
  {from, to, label?, style?}   style: sync | async | data

defaults
  theme light, direction down, style sync

rules
  a node sits in one parent only; nesting cannot form a cycle
  an executionEnvironment cannot contain a device
  artifacts go on nodes without children
  links need existing node ids; a link may end on a container
  no coordinates, sizes or colors
  more than 60 nodes warns: split the diagram by area
  texts must not be empty
`;

const useCase = `use-case: who uses a system and for what: actors outside a system box, use cases inside it, and how they relate.

Top level
  type          "use-case"
  title         text
  description?  text
  theme?        light | dark | lagoon | dusk
  system?       title of the box around the use cases; without it, no box
  actors        actor[], at least 1
  useCases      useCase[], at least 1

actor (drawn as a stick figure with its name below)
  id            unique among actors and use cases; letters, digits, _ . -; starts with a letter or _
  label?        shown text; defaults to id
  uses?         ids of the use cases it takes part in; a plain line each
  parent?       id of an actor it specializes; a hollow triangle points to it
  side?         left | right of the box
  note?         shown under the name, up to 3 lines; whole on hover
  source?       "path/file.ts:line", shown on hover

useCase (drawn as an ellipse)
  id            unique among actors and use cases
  label?        shown text; defaults to id
  includes?     ids of use cases it always needs; dashed arrow labelled «include»
  extends?      ids of use cases it optionally extends; dashed arrow labelled «extend»
  parent?       id of a use case it specializes; a hollow triangle points to it
  note?         shown under the label, up to 3 lines; whole on hover
  source?       "path/file.ts:line", shown on hover

defaults
  theme light, side left

rules
  ids are unique across actors and use cases; uses, includes, extends and parent need existing ids
  a use case cannot include, extend or have itself as parent; an actor cannot be its own parent
  parent links cannot form a cycle
  the same pair of use cases cannot be both included and extended
  a use case that no actor uses and that has no relations warns
  layout is automatic: actors stand in columns beside the box; no coordinates, sizes or colors
  more than 60 use cases warns: split the diagram by subsystem
  texts must not be empty
`;

const packageDiagram = `package: how code is organized: packages drawn as folders, nested in each other, with the dependencies between them.

Top level
  type          "package"
  title         text
  description?  text
  theme?        light | dark | lagoon | dusk
  direction?    down | right
  packages      package[], at least 1

package (drawn as a folder with a name tab)
  id            unique; letters, digits, _ . -; starts with a letter or _
  label?        name shown in the tab; defaults to id
  children?     ids of the packages inside it; each sits in one package only
  elements?     names listed as rows inside it (classes, files); not with children
  dependsOn?    ids of packages it depends on; dashed arrow
  imports?      same, labelled «import»
  accesses?     same, labelled «access»
  merges?       same, labelled «merge»
  note?         shown under the name, up to 3 lines; whole on hover
  source?       "path/file.ts:line", shown on hover

defaults
  theme light, direction down

rules
  dependsOn, imports, accesses, merges and children need existing package ids
  a package cannot depend on itself, on its parent or on a package inside it
  the same pair cannot appear under two kinds of dependency
  packages that depend on each other in a loop warn
  children cannot form a cycle; a package with children cannot list elements
  layout is automatic: no coordinates, sizes or colors
  more than 60 packages warns: split the diagram by subsystem
  texts must not be empty
`;

const dfd = `dfd: data flow diagram (Gane-Sarson): external entities, numbered processes and data stores, the data that flows between them, and optional trust boundaries.

Top level
  type          "dfd"
  title         text
  description?  text
  theme?        light | dark | lagoon | dusk
  direction?    right | down
  nodes         node[], at least 1
  flows?        flow[]
  boundaries?   boundary[]

node (process: rounded card with its number; store: open-ended box with its id; external: square card)
  id            unique; letters, digits, _ . -; starts with a letter or _
  kind          process | store | external (required)
  label?        text shown on the card; defaults to id
  note?         shown under the label, up to 3 lines; whole on hover
  source?       "path/file.ts:line", shown on hover

flow (an arrow; the label is the data that moves)
  "from -> to: data"
  {from, to, label?, style?}   style: sync (the only one: every flow looks the same)
  only "->" is accepted; two opposite flows are two separate lines

boundary (dashed box, e.g. a trust boundary)
  id            unique, also among node ids
  label?        text shown on the box; defaults to id
  children      node or boundary ids inside it, at least 1; each sits in one boundary only

defaults
  theme light, direction right; processes are numbered 1, 2, ... and stores D1, D2, ... in declaration order

rules
  from and to must be existing node ids (not boundaries)
  data must pass through a process: store to store, external to external and external to store are errors
  a node cannot send data to itself
  warns: a flow without a label, a process with outputs but no input (or inputs but no output), a node with no flows
  boundary children cannot form a cycle
  layout is automatic: no coordinates, sizes or colors
  more than 60 nodes warns: split the diagram by area
  texts must not be empty
`;

const activity = `activity: UML activity diagram: actions, decisions, parallel branches (fork and join), data objects and who does each step (partitions).

Top level
  type          "activity"
  title         text
  description?  text
  theme?        light | dark | lagoon | dusk
  direction?    down | right
  nodes         node[], at least 1
  flows?        flow[]
  partitions?   partition[]

node
  id            unique, also among partition ids; letters, digits, _ . -; starts with a letter or _
  kind          initial | final | flow-final | action | decision | merge | fork | join | object (required)
  label?        text; required for action and object, optional on the others
  state?        object only: shown as [state] under the name
  note?         shown under the label, up to 3 lines; whole on hover
  source?       "path/file.ts:line", shown on hover

flow (an arrow)
  "from -> to: text"
  {from, to, label?, style?}   style: sync (the only one: every flow looks the same)
  only "->" is accepted; on an edge leaving a decision the text is the guard, drawn as [text]

partition (a lane: a column when direction is down, a row when right)
  id            unique
  label?        text shown on the lane; defaults to id
  note?         shown under the label
  nodes         node ids, at least 1; each node sits in one partition

defaults
  theme light, direction down; no partitions means no lanes

rules
  from and to must be existing node ids
  initial: no incoming flow and exactly one outgoing; final and flow-final: no outgoing flow
  decision and fork: one incoming, at least two outgoing; merge and join: at least two incoming, one outgoing
  an object has at most one incoming and one outgoing flow, and no flow joins two objects
  with partitions every node must be in exactly one
  warns: no initial, no final, a decision flow without a guard, a node with no outgoing flow, an unreachable node, more than 6 partitions
  layout is automatic: no coordinates, sizes or colors
  more than 40 nodes warns: split the diagram by area
  texts must not be empty
  for a sequential process with roles and no parallel branches or data objects use workflow
`;

const object = `object: UML object diagram: concrete instances with the values of their slots, and the links between them.

Top level
  type         "object"
  title        text
  description? text
  theme?       light | dark | lagoon | dusk
  objects      object[], at least 1
  links?       string[]

object
  id           unique instance name, drawn as "id : Class"; letters, digits, _ . -
  class        text: the class name, shown after the id
  slots?       string[]: "status = PLACED"; the value is any text, kept as written
  note?        hover text
  detail?      longer text for the viewer's detail card only
  source?      "path/file.ts:line"

link: "a [role] -- [role] b [: label]"
  role         one word at an end, optional; plain line, no arrows
  example      "ana buyer -- orders order1 : places"

defaults: theme light; no legend

rules
  links name existing objects
  a slot is "name = value"; the same slot name twice warns
  an object in no link warns when the diagram has links
  more than 40 objects warns: split the diagram by area
  for inheritance, multiplicities or methods use class; for values of one instance use object
  texts must not be empty
`;

const moduleGraph = `module-graph: which module imports which, with import cycles marked.

Top level
  type         "module-graph"
  title        text
  description? text
  theme?       light | dark | lagoon | dusk
  direction?   down | right (default down)
  modules      module[], at least 1
  groups?      group[]: one level of layers or folders

module
  id           unique name; letters, digits, _ . -
  label?       text shown on the card (default: the id)
  imports?     module ids this module imports; the arrow runs from the importer to the imported module
  group?       group id: the module is drawn inside that group
  note?        text under the label (up to 3 lines)
  source?      "path/file.ts:line"

group
  id           unique name, also unique among modules
  label?       text shown on the group box (default: the id)

defaults: theme light, direction down; a legend (Import, Import cycle) appears only when there is a cycle

rules
  imports and group name existing modules and groups
  a module that imports itself is an error
  modules that import each other (a cycle) warn once per cycle; the diagram is still drawn, with the cycle modules
  and imports heavier and the imports dashed
  the same import twice warns
  more than 60 modules warns: split the diagram by area
  for nested folders and «import» kinds use package; for running services use architecture
  texts must not be empty
`;

const orgChart = `org-chart: who reports to whom, as a tree of cards with optional dotted-line relations.

Top level
  type         "org-chart"
  title        text
  description? text
  theme?       light | dark | lagoon | dusk
  direction?   down | right (default down)
  root         person: the top of the chart, with its reports nested in children
  dotted?      dotted[]: relations outside the reporting lines

person
  id           unique name; letters, digits, _ . -
  name         text shown on the card
  title?       job title, shown muted under the name (up to 3 lines)
  note?        text shown on hover
  children?    person[]: the people who report to this one, in drawing order

dotted
  from         person id
  to           person id
  label?       text on the line

defaults: theme light, direction down; no legend; dotted lines are dashed and run beside the chart

rules
  ids are unique across the whole tree
  dotted from and to name existing people; a line from a person to themselves is an error
  a dotted line between a person and their own manager or report warns: it repeats a reporting line
  more than 8 levels deep warns once; more than 60 people warns: draw one chart per department
  texts must not be empty
`;

const wbs = `wbs: a work breakdown structure: the project as a tree of cards, each with its computed code (1, 1.1, 1.2.3).

Top level
  type         "wbs"
  title        text
  description? text
  theme?       light | dark | lagoon | dusk
  direction?   down | right (default down)
  root         element: the whole project, with its parts nested in children

element
  id           unique name; letters, digits, _ . -
  label        text shown on the card
  note?        text shown on hover
  children?    element[]: the parts this one breaks into, in drawing order

defaults: theme light, direction down; no legend
the code is computed, never written: root 1, its children 1.1, 1.2, theirs 1.1.1, in input order
an element without children is a work package: drawn with a thin bar on its left

rules
  ids are unique across the whole tree
  more than 8 levels deep warns once; more than 60 elements warns: draw one chart per phase
  texts must not be empty
`;

const attackTree = `attack-tree: an attack tree: the attacker's goal as a tree of cards; each goal is reached by any of its sub-goals (or) or only by all of them (and).

Top level
  type         "attack-tree"
  title        text
  description? text
  theme?       light | dark | lagoon | dusk
  direction?   down | right (default down)
  root         goal: the attacker's final goal, with its sub-goals nested in children

goal
  id           unique name; letters, digits, _ . -
  label        text shown on the card
  refine?      or | and: how the children combine (default or)
  cost?        text shown as written, e.g. "5k"; never computed
  likelihood?  text shown as written, e.g. "low"; never computed
  note?        text shown on hover
  children?    goal[]: the sub-goals, in drawing order

defaults: theme light, direction down, refine or
an and goal with two or more children draws an arc across its child connectors
cost and likelihood show on the card as a muted line: cost 5k · likelihood low
the legend (AND, OR) appears only when the tree has an arc

rules
  ids are unique across the whole tree
  refine on a goal without children warns (attack-tree/refine-on-leaf) and is ignored
  an and goal with one child warns (attack-tree/and-single-child): no arc is drawn
  more than 8 levels deep warns once; more than 60 goals warns: draw one tree per sub-goal
  texts must not be empty
`;

const faultTree = `fault-tree: a fault tree: a top event traced to its causes; the gate under each event says how its children combine (and, or, xor).

Top level
  type         "fault-tree"
  title        text
  description? text
  theme?       light | dark | lagoon | dusk
  direction?   down | right (default down)
  root         event: the top event, with its causes nested in children

event
  id           unique name; letters, digits, _ . -
  label        text shown in the shape
  kind?        event | basic | undeveloped (default event)
  gate?        and | or | xor: how the children combine; required when there are children
  probability? text shown as written, e.g. "1e-3"; never computed
  note?        text shown on hover
  children?    event[]: the causes, in drawing order

defaults: theme light, direction down, kind event
event is a rectangle with its gate symbol below it (right of it with direction right)
basic is a circle and undeveloped is a diamond; both are leaves
probability shows under the label as: p = 1e-3
the legend lists only the gates and event kinds the diagram uses

rules
  ids are unique across the whole tree
  an event with children needs a gate (fault-tree/gate-required)
  basic and undeveloped events have no children (fault-tree/leaf-with-children)
  gate on an event without children is an error (fault-tree/gate-on-leaf)
  the root must be an event (fault-tree/root-not-event)
  more than 8 levels deep warns once; more than 60 events warns: draw one tree per branch
  texts must not be empty
`;

const decisionTree = `decision-tree: a decision tree: a choice, the chances that follow and the outcomes they lead to.

Top level
  type         "decision-tree"
  title        text
  description? text
  theme?       light | dark | lagoon | dusk
  direction?   right | down (default right)
  root         node: the first decision, with the rest nested in children

node
  id           unique name; letters, digits, _ . -
  label        text shown in the shape
  kind         decision | chance | outcome
  edge?        text on the branch into this node, e.g. "Buy" or "p = 0.3"; not on the root
  value?       text shown under an outcome as written, e.g. "+$900k"; never computed
  note?        text shown on hover
  children?    node[]: the branches, in drawing order

defaults: theme light, direction right
decision is a square, chance a circle and outcome a triangle pointing along the direction
the legend lists only the kinds the diagram uses

rules
  ids are unique across the whole tree
  the root must be a decision (decision-tree/root-not-decision)
  an outcome has no children (decision-tree/outcome-with-children)
  a decision or chance needs children (decision-tree/no-branches)
  edge on the root is an error (decision-tree/edge-on-root)
  value on a decision or chance is an error (decision-tree/value-on-non-outcome)
  a decision or chance with a single branch warns (decision-tree/single-branch)
  more than 8 levels deep warns once; more than 60 nodes warns: draw one tree per decision
  texts must not be empty
`;

const documentSchema = `document-schema: a document and its nested objects, with their fields and references.

Top level
  type         "document-schema"
  title        text
  description? text
  theme?       light | dark | lagoon | dusk
  direction?   right | down (default right)
  root         node: the document, with the nested objects in children

node
  id           unique name; letters, digits, _ . -
  name         text shown in the card header
  fields?      field[]: one row each, in order
  note?        text shown on hover
  children?    node[]: nested objects or array items; each needs field

field
  name         text, unique within the node
  type         text shown as written, e.g. "string", "int", "array"
  required?    true draws a * on the row
  ref?         id of another node: a dashed line to it

defaults: theme light, direction right, no fields, no children
a child names in field the field of its parent that holds it; the connector leaves that row
a ref is a dashed line with an arrowhead, routed outside the tree; there is no legend
with direction down the nested objects are placed right to left (last field first) so connectors never cross

rules
  ids are unique across the whole tree
  a child needs field (document-schema/field-required)
  field must be a field of the parent (document-schema/field-unknown)
  field on the root is an error (document-schema/field-on-root)
  two children cannot share a parent field (document-schema/field-taken)
  field names are unique in a node (document-schema/duplicate-field)
  ref must name a node (ref/unknown-node)
  ref to its own node is an error (document-schema/ref-self)
  more than 8 levels deep warns once; more than 60 nodes warns: draw one diagram per document
  texts must not be empty
`;

const mindMap = `mind-map: a central topic with branches on both sides.

Top level
  type         "mind-map"
  title        text
  description? text
  theme?       light | dark | lagoon | dusk
  root         topic: the central topic, with the branches in children

topic
  id           unique name; letters, digits, _ . -
  label        text
  note?        text shown on hover
  children?    topic[]

defaults: theme light, no children
the branches of the root are split between the right and the left side by their number of leaves, in input order
each first-level branch and its subtopics share one colour, taken in input order; there is no direction and no legend

rules
  ids are unique across the whole tree
  more than 8 levels deep warns once; more than 40 topics warns: draw one map per branch
  texts must not be empty
`;

export const REFERENCE: Record<(typeof DIAGRAM_TYPES)[number], string> = {
  architecture,
  workflow,
  erd,
  sequence,
  chen,
  state,
  class: classDiagram,
  component,
  deployment,
  "use-case": useCase,
  package: packageDiagram,
  dfd,
  activity,
  object,
  "module-graph": moduleGraph,
  "org-chart": orgChart,
  wbs,
  "attack-tree": attackTree,
  "fault-tree": faultTree,
  "decision-tree": decisionTree,
  "document-schema": documentSchema,
  "mind-map": mindMap,
};
