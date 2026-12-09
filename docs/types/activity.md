English | [Español](activity.es.md)  ·  [Back to the README](../../README.md)

# activity

UML activity diagrams: what the steps of a behavior are, which ones run in parallel and what data moves between them. `nodes` have a `kind`: `action` (rounded card), `initial` (filled dot), `final` (ring with a dot, ends the whole activity), `flow-final` (ring with an X, ends one branch only), `decision` and `merge` (diamonds), `fork` and `join` (solid bars that split and wait for parallel branches) and `object` (square box with an optional `state`, drawn as `[state]`). `flows` are written `"from -> to: text"`; the text on a flow leaving a decision is its guard, drawn as `[text]`. Optional `partitions` say who does each step and are drawn as lanes (columns top-down, rows left to right); when used, every node must be in exactly one. Initial, final, decision, merge, fork and join nodes are checked for the flows they need, and an object cannot flow straight into another object; a missing initial or final node, a decision flow without a guard and an unreachable node are warnings. A legend names the kinds present. For a sequential process with roles and no parallel branches or data objects, use [`workflow`](workflow.md). `trazo check` validates it and `trazo example activity` prints an order-fulfilment example. `trazo make` lays it out top-down by default, or left to right with `"direction": "right"`.

```sh
trazo example activity
trazo schema activity
```
