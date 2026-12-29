English | [Español](decision-tree.es.md)  ·  [Back to the README](../../README.md)

# decision-tree

A choice, the chances that follow it and the outcomes they lead to. `root` is the first decision and every node lists its branches in `children`, so the tree is the nesting of the JSON. Every node has an `id`, a `label`, a `kind` and an optional `note` (shown on hover). `kind` is `decision` (a square: a choice you make), `chance` (a circle: something that happens to you) or `outcome` (a triangle pointing along the tree: where a path ends). `edge` is the text of the branch into a node, drawn on its connector (`Launch now`, `p = 0.3`); the root has none. An outcome can carry a `value`, shown under its label. Both are text, shown as written: trazo never computes an expected value, never adds up probabilities and never compares them. Connectors are elbow lines without arrowheads and `direction` is `right` (default) or `down`. A legend lists only the kinds the diagram uses.

The root must be a `decision` (`decision-tree/root-not-decision`). An `outcome` has no children (`decision-tree/outcome-with-children`) and a `decision` or `chance` needs them (`decision-tree/no-branches`). `edge` on the root is an error (`decision-tree/edge-on-root`), as is `value` on a decision or chance (`decision-tree/value-on-non-outcome`). A decision or chance with a single branch warns (`decision-tree/single-branch`). Duplicate ids are an error (`ref/duplicate-id`). More than 8 levels (`tree/deep`) or more than 60 nodes (`size/large`) warn: draw one tree per decision.

| | `decision-tree` | [`fault-tree`](fault-tree.md) | [`workflow`](workflow.md) |
|---|---|---|---|
| Describes | the options of a choice, the chances after it and where each path ends | the causes of a failure and how they combine | steps and decisions in order |
| Shape | one tree of decisions, chances and outcomes | one tree with AND/OR/XOR gates | a flow with branches |

If the question is "what happens if I choose this?", use `decision-tree`; for the causes of a failure, [`fault-tree`](fault-tree.md); for a process, [`workflow`](workflow.md). `trazo check` validates it and `trazo example decision-tree` prints "Launch the product now?" with nine nodes.

```sh
trazo example decision-tree
trazo schema decision-tree
```
