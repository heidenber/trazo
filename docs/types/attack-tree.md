English | [Español](attack-tree.es.md)  ·  [Back to the README](../../README.md)

# attack-tree

An attacker's goal broken into the ways to reach it. `root` is the goal and each goal lists its sub-goals in `children`, so the tree is the nesting of the JSON. Every goal has an `id`, a `label` and an optional `note` (shown on hover). `refine` says how the children combine: `or` (the default) means any one is enough, `and` means all of them are needed. An `and` goal draws an arc across its child connectors, just below the parent; `or` goals are plain. `cost` and `likelihood` are text, shown as written on a small muted line of the card (`cost 5k · likelihood low`); trazo never computes or compares them. Connectors are elbow lines without arrowheads and `direction` is `down` (default) or `right`. A legend (AND, OR) appears only when the tree draws at least one arc.

Duplicate ids are an error (`ref/duplicate-id`). `refine` on a goal without children is ignored (`attack-tree/refine-on-leaf`, warning); an `and` goal with one child combines nothing and draws no arc (`attack-tree/and-single-child`, warning). More than 8 levels (`tree/deep`) or more than 60 goals (`size/large`) warn: draw one tree per sub-goal.

| | `attack-tree` | [`wbs`](wbs.md) | [`workflow`](workflow.md) |
|---|---|---|---|
| Describes | the ways to reach an attacker's goal | a project split into work | steps and decisions in order |
| Shape | one tree with AND/OR refinement | one tree with computed codes | a flow with branches |

If the question is "how could someone reach this goal?", use `attack-tree`; for project work, [`wbs`](wbs.md); for a process, [`workflow`](workflow.md). `trazo check` validates it and `trazo example attack-tree` prints "Read a customer's account" with thirteen goals.

```sh
trazo example attack-tree
trazo schema attack-tree
```
