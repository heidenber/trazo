English | [Español](wbs.es.md)  ·  [Back to the README](../../README.md)

# wbs

A project broken down into parts. `root` is the whole project and each element lists the parts it breaks into in `children`, so the tree is the nesting of the JSON. Every element has an `id`, a `label` and an optional `note` (shown on hover). trazo computes the WBS code of every card and shows it muted above the label: the root is `1`, its children `1.1`, `1.2`, their children `1.1.1`, in the order you wrote them. The code is never written in the input (a `code` field is an error), so reordering the JSON renumbers the chart. Elements without children are work packages and carry a thin accent bar on their left; parents do not. Connectors are elbow lines from each parent to its parts, `direction` is `down` (default) or `right`, and there is no legend.

Duplicate ids are an error (`ref/duplicate-id`). More than 8 levels (`tree/deep`) or more than 60 elements (`size/large`) warn: draw one chart per phase.

| | `wbs` | [`org-chart`](org-chart.md) | [`workflow`](workflow.md) |
|---|---|---|---|
| Describes | a project split into work | people and who they report to | steps and decisions in order |
| Shape | one tree with computed codes | one tree of people | a flow with branches |

If the question is "what work does this project contain?", use `wbs`; for people, [`org-chart`](org-chart.md); for a process, [`workflow`](workflow.md). `trazo check` validates it and `trazo example wbs` prints a website relaunch with eleven elements.

```sh
trazo example wbs
trazo schema wbs
```
