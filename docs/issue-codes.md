# Validation issue codes

Use the `code` field to identify an issue in `trazo check --json` or the library API.
Errors block rendering. Warnings flag problems in a diagram that can still render.
Use `path` to locate the problem in the input or layout and `hint`, when present,
for a suggested fix.

| Code | Severity | Meaning |
| --- | --- | --- |
| `activity/dead-end` | Warning | A node other than a final or flow-final node has no outgoing flow. |
| `activity/decision-arity` | Error | A decision without exactly one incoming and at least two outgoing flows. |
| `activity/decision-guard` | Warning | A flow leaving a decision has no guard text. |
| `activity/final-outgoing` | Error | A final or flow-final node has an outgoing flow. |
| `activity/fork-arity` | Error | A fork without exactly one incoming and at least two outgoing flows. |
| `activity/initial-incoming` | Error | An initial node has an incoming flow, or does not have exactly one outgoing flow. |
| `activity/join-arity` | Error | A join without at least two incoming and exactly one outgoing flow. |
| `activity/label-required` | Error | An action or object node has no label. |
| `activity/merge-arity` | Error | A merge without at least two incoming and exactly one outgoing flow. |
| `activity/no-final` | Warning | The activity has neither a final nor a flow-final node. |
| `activity/no-initial` | Warning | The activity has no initial node. |
| `activity/object-flow` | Error | A flow joins two object nodes, or an object has more than one incoming or outgoing flow. |
| `activity/self-flow` | Error | A flow starts and ends at the same node. |
| `activity/state-on-non-object` | Error | `state` is set on a node that is not an object. |
| `activity/unreachable` | Warning | A node cannot be reached from any initial node. |
| `attack-tree/and-single-child` | Warning | An `and` goal has one child, which combines nothing; no arc is drawn and the diagram is drawn anyway. |
| `attack-tree/refine-on-leaf` | Warning | A goal without children sets `refine`; it is ignored. |
| `chen/attribute-kind` | Error | An attribute kind is not allowed there: a composite attribute with a kind other than `multivalued`, `key` or `partial` on a relationship attribute, or `key` or `partial` on a part of a composite. |
| `chen/duplicate-attribute` | Error | Two sibling attributes of one entity, relationship or composite have the same name. |
| `chen/identifying-no-weak` | Error | An identifying relationship has no weak entity among its participants. |
| `chen/key-on-weak` | Error | A weak entity has a `key` attribute; it takes a `partial` key instead. |
| `chen/nesting` | Error | Composite attributes nest more than 2 levels deep. |
| `chen/no-key` | Warning | A strong entity has no `key` attribute. |
| `chen/no-partial-key` | Warning | A weak entity has no `partial` key attribute. |
| `chen/partial-key` | Error | A `partial` key attribute sits on an entity that is not weak. |
| `chen/participants` | Error | A relationship has fewer than 2 participants. |
| `chen/ternary` | Error | A relationship has 3 or more participants; ternary relationships are not supported yet. |
| `chen/weak-not-identified` | Error | A weak entity is in no identifying relationship where it takes part with `total` participation. |
| `class/duplicate-member` | Warning | The same attribute or method string is listed twice in a class. |
| `class/enum-methods` | Error | An `enum` class has `methods`; list its constants in `attributes`. |
| `class/generalization-cycle` | Error | A generalization (`--|>`) would make a class inherit from itself, directly or through its parents. |
| `class/member-syntax` | Error | An attribute, method or enum constant string cannot be read (`"+ id: UUID"`, `"- total(): Money"`, `"PLACED"`). |
| `class/multiplicity` | Error | A multiplicity has its lower bound above its upper bound or starts at `*`, or sits on a generalization, realization or dependency. |
| `class/realization-target` | Error | The right side of a realization (`..|>`) is not an `interface`. |
| `class/relation-syntax` | Error | A relation string cannot be read (`"Order 1 *-- 1..* OrderLine : has"`). |
| `class/unused` | Warning | A class is in no relation, in a diagram that has relations. |
| `component/duplicate-interface` | Error | An interface name is listed twice in the same `provides` or `requires`. |
| `component/multiple-providers` | Error | Two components provide the same interface name; the error is on the later one. |
| `component/provide-and-require` | Error | A component both provides and requires the same interface. |
| `component/unprovided-interface` | Warning | A required interface has no provider in the diagram; the requirer is drawn with no line. |
| `column/duplicate` | Error | Two columns in the same table have the same name. |
| `column/fk-target` | Error | A foreign key lacks a valid `table.column` target. |
| `column/no-type` | Error | A column declaration has no type. |
| `column/repeated-mark` | Error | A column mark appears more than once. |
| `column/self-reference` | Error | A foreign key points to its own column. |
| `column/syntax` | Error | A column declaration has invalid syntax. |
| `column/unknown-mark` | Error | A column mark is unrecognised. |
| `decision-tree/edge-on-root` | Error | The root sets `edge`; it has no branch into it. |
| `decision-tree/no-branches` | Error | A `decision` or `chance` has no children. |
| `decision-tree/outcome-with-children` | Error | An `outcome` has children. |
| `decision-tree/root-not-decision` | Error | The root is a `chance` or an `outcome`; the root of a decision tree must be a `decision`. |
| `decision-tree/single-branch` | Warning | A `decision` or `chance` has a single child. |
| `decision-tree/value-on-non-outcome` | Error | A `decision` or `chance` sets `value`. |
| `document-schema/duplicate-field` | Error | A node lists the same field name twice. |
| `document-schema/field-on-root` | Error | The root sets `field`; it has no parent field. |
| `document-schema/field-required` | Error | A child has no `field` naming the parent field that holds it. |
| `document-schema/field-taken` | Error | Two children name the same field of their parent. |
| `document-schema/field-unknown` | Error | A child's `field` is not a field of its parent. |
| `document-schema/ref-self` | Error | A field's `ref` points at its own node. |
| `deployment/artifact-on-container` | Error | A deployment node has both `children` and `artifacts`; artifacts go on a node with no children. |
| `deployment/kind-nesting` | Error | A `device` is listed in the `children` of an `executionEnvironment`. |
| `dfd/flow-without-process` | Error | A flow joins two stores, two externals, or a store and an external; data must pass through a process. |
| `dfd/no-input` | Warning | A process has outgoing flows but no incoming flow. |
| `dfd/no-output` | Warning | A process has incoming flows but no outgoing flow. |
| `dfd/self-flow` | Error | A flow starts and ends at the same node. |
| `dfd/unconnected` | Warning | A node has no flows. |
| `dfd/unnamed-flow` | Warning | A flow has no label saying what data moves. |
| `edge/arrow` | Error | An edge uses an unsupported arrow. |
| `edge/duplicate` | Warning | An edge repeats an earlier edge. |
| `edge/syntax` | Error | An edge cannot be parsed from its declaration. |
| `fault-tree/gate-on-leaf` | Error | An event without children sets `gate`. |
| `fault-tree/gate-required` | Error | An event with children has no `gate`. |
| `fault-tree/leaf-with-children` | Error | A `basic` or `undeveloped` event has children. |
| `fault-tree/root-not-event` | Error | The root is a `basic` or `undeveloped` event; the top of a fault tree must be an `event`. |
| `fk/target-not-key` | Warning | A foreign key points to a column that is neither primary nor unique. |
| `fk/type-mismatch` | Warning | The source and target columns of a foreign key have different types. |
| `geometry/edge-through-node` | Warning | A routed edge crosses an unrelated node. |
| `geometry/label-overlap` | Warning | An edge label overlaps a node or another edge label. |
| `geometry/node-overlap` | Warning | Two laid-out nodes overlap. |
| `geometry/outside-canvas` | Warning | A node, group, or edge label extends past the canvas. |
| `geometry/outside-group` | Warning | A node extends past its containing group. |
| `geometry/text-overflow` | Warning | A node label is wider than its box. |
| `group/cycle` | Error | Group nesting would place a group inside itself. |
| `group/multiple-parents` | Error | A node or group belongs to more than one parent group. |
| `json/syntax` | Error | The input is malformed JSON. |
| `lane/missing` | Error | A workflow with lanes has a step outside all lanes. |
| `lane/multiple-lanes` | Error | A workflow step is listed in more than one lane. |
| `module-graph/import-cycle` | Warning | Modules import each other in a loop; one issue per cycle, and the diagram is drawn with the cycle marked. |
| `module-graph/self-import` | Error | A module lists itself in `imports`. |
| `object/duplicate-slot` | Warning | An object sets the same slot name twice; an instance has one value per attribute. |
| `object/link-syntax` | Error | A link string cannot be read (`"order1 -- line1 : has"`), or uses a class operator or multiplicity. |
| `object/slot-syntax` | Error | A slot is not `name = value` (`"status = PLACED"`). |
| `object/unused` | Warning | An object is in no link, in a diagram that has links. |
| `org-chart/dotted-redundant` | Warning | A dotted line joins a person and their own manager or report, which the reporting line already shows; the diagram is drawn anyway. |
| `org-chart/dotted-self` | Error | A dotted line starts and ends at the same person. |
| `package/conflicting-dependency` | Error | The same package pair is declared under two dependency kinds; the later declaration is reported. |
| `package/dependency-cycle` | Warning | Packages depend on each other in a loop; the diagram is drawn anyway. |
| `package/elements-on-container` | Error | A package has both `children` and `elements`; elements go in a package with no children. |
| `package/nested-dependency` | Error | A package depends on one of its own ancestors or descendants. |
| `package/self-dependency` | Error | A package lists itself in a relation field. |
| `partition/many` | Warning | An activity has more than 6 partitions. |
| `partition/missing` | Error | An activity with partitions has a node outside all partitions. |
| `partition/multiple-partitions` | Error | An activity node is listed in more than one partition. |
| `ref/duplicate-id` | Error | An identifier is declared more than once. |
| `ref/unknown-class` | Error | A relation names a class that is not declared. |
| `ref/unknown-column` | Error | A foreign key refers to a column that does not exist. |
| `ref/unknown-component` | Error | A link or group child names an undeclared component or group. |
| `ref/unknown-entity` | Error | A participant names an entity that is not declared (relationship ids do not count). |
| `ref/unknown-node` | Error | A reference names an undeclared node or group (architecture, or a `document-schema` field `ref`). |
| `ref/unknown-object` | Error | A link names an object that is not declared. |
| `ref/unknown-participant` | Error | A sequence element references an undeclared participant. |
| `ref/unknown-state` | Error | A transition names a state that is not declared. |
| `ref/unknown-step` | Error | A workflow reference names an undeclared step. |
| `ref/unknown-table` | Error | A foreign key refers to a table that does not exist. |
| `schema/empty` | Error | A field that requires content is empty. |
| `schema/enum` | Error | A value is outside the field's allowed choices. |
| `schema/id` | Error | An identifier contains invalid characters or starts with an invalid character. |
| `schema/invalid` | Error | A schema rule failed without a more specific issue code. |
| `schema/required` | Error | A required field is missing. |
| `schema/type` | Error | A value has the wrong type. |
| `schema/unknown-field` | Error | An object contains a field the schema does not recognise. |
| `sequence/alt-branches` | Error | An `alt` fragment has fewer than two branches. |
| `sequence/element` | Error | An element is unrecognised or combines multiple element kinds. |
| `sequence/long-label` | Warning | A sequence message label exceeds the recommended length. |
| `sequence/nesting` | Error | A sequence fragment exceeds the nesting limit. |
| `sequence/note-over` | Error | A note lists too many participants or repeats one. |
| `sequence/orphan-reply` | Warning | A reply has no earlier request in the opposite direction. |
| `sequence/self-reply` | Error | A participant sends a reply to itself. |
| `sequence/unused-participant` | Warning | A declared participant never appears in a message or note. |
| `size/large` | Warning | The diagram or table exceeds a recommended size. In `--json` it carries `data: {metric, actual, limit}`; `metric` is one of `nodes`, `tables`, `columns`, `messages`, `participants`, `steps`, `components`, `use cases`, `packages`, `objects`, `modules`. |
| `state/dead-end` | Warning | A state that is not final has no outgoing transitions. |
| `state/final-outgoing` | Error | A transition leaves a final state. |
| `state/initial-count` | Error | A state diagram does not have exactly one initial state. |
| `state/initial-incoming` | Error | A transition enters the initial state. |
| `state/initial-outgoing` | Error | The initial state does not have exactly one outgoing transition. |
| `state/no-event` | Warning | A transition (other than the one leaving the initial state) has no event label. |
| `state/unreachable` | Warning | A state cannot be reached from the initial state. |
| `state/unsupported` | Error | A history, decision (choice) or composite state, or a nested `children`, `states`, `regions` or `parent` field; only the basic notation is supported. |
| `table/no-pk` | Warning | A table has no primary key. |
| `theme/color-format` | Error | A theme role value is not a `#rrggbb` hex color. |
| `theme/contrast` | Error | A theme role override makes a pair fail WCAG AA (text 4.5:1 on fills; strokes, edges and accent 3:1). Nothing is rendered. |
| `theme/role-unknown` | Error | A role override names a theme or role outside the closed set (themes `light`, `dark`, `lagoon`, `dusk`; roles `accent`, `bg`, `surface`, `text`, `muted`). |
| `tree/deep` | Warning | A hierarchy is more than 8 levels deep; reported once, at the first node of the 9th level. |
| `usecase/both-include-extend` | Error | The same pair of use cases is related by both `includes` and `extends`. |
| `usecase/parent-cycle` | Error | Actor or use case `parent` links form a cycle; reported once, on the edge that closes it. |
| `usecase/self-relation` | Error | A use case includes, extends or has itself as `parent`, or an actor is its own `parent`. |
| `usecase/unused` | Warning | A use case is used by no actor and has no include, extend or parent relation (diagrams with more than one use case). |
| `workflow/dead-end` | Warning | A non-end step has no outgoing edges in a workflow that has edges. |
| `workflow/decision-label` | Warning | An edge leaving a decision step has no label. |
| `workflow/decision-outputs` | Error | A decision step has fewer than two outgoing edges. |
| `workflow/end-outgoing` | Error | An end step has an outgoing edge. |
| `workflow/many-lanes` | Warning | A workflow has more than 6 lanes. |
| `workflow/start-incoming` | Error | A start step has an incoming edge. |
| `workflow/unreachable` | Warning | A step cannot be reached from any start step. |

Removed: `state/render-unavailable` and `class/render-unavailable` were only reported while `state` and `class` diagrams could not be drawn; `trazo make` now draws them, so they no longer appear.
