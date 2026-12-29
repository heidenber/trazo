English | [Español](fault-tree.es.md)  ·  [Back to the README](../../README.md)

# fault-tree

A failure traced back to its causes. `root` is the top event and each event lists its causes in `children`, so the tree is the nesting of the JSON. Every event has an `id`, a `label` and an optional `note` (shown on hover). `kind` is `event` (the default, a rectangle), `basic` (a circle: a cause that is not broken down further) or `undeveloped` (a diamond: a cause left for later). An event with children needs a `gate` that says how they combine: `and` (all of them), `or` (any one) or `xor` (exactly one). The gate symbol is drawn right below the event's card (to its right with `direction` `right`), and the connectors leave from it. `probability` is text, shown as written under the label (`p = 1e-3`); trazo never computes or compares it. Connectors are elbow lines without arrowheads and `direction` is `down` (default) or `right`. A legend lists only the gates and event kinds the diagram uses.

Basic and undeveloped events are leaves: children on them are an error (`fault-tree/leaf-with-children`), as is a `gate` on an event without children (`fault-tree/gate-on-leaf`), an event with children and no `gate` (`fault-tree/gate-required`) and a root that is not an `event` (`fault-tree/root-not-event`). Duplicate ids are an error (`ref/duplicate-id`). More than 8 levels (`tree/deep`) or more than 60 events (`size/large`) warn: draw one tree per branch.

| | `fault-tree` | [`attack-tree`](attack-tree.md) | [`workflow`](workflow.md) |
|---|---|---|---|
| Describes | the causes of a failure and how they combine | the ways to reach an attacker's goal | steps and decisions in order |
| Shape | one tree with AND/OR/XOR gates and event kinds | one tree with AND/OR refinement | a flow with branches |

If the question is "which faults lead to this failure?", use `fault-tree`; for an attacker's goal, [`attack-tree`](attack-tree.md); for a process, [`workflow`](workflow.md). `trazo check` validates it and `trazo example fault-tree` prints "Checkout unavailable" with eleven events.

```sh
trazo example fault-tree
trazo schema fault-tree
```
