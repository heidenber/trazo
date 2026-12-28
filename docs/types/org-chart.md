English | [Español](org-chart.es.md)  ·  [Back to the README](../../README.md)

# org-chart

Who reports to whom. `root` is the person at the top and each person lists the people who report to them in `children`, so the tree is the nesting of the JSON. Every person has an `id`, a `name` and an optional `title` (shown muted under the name) and `note` (shown on hover). Reporting lines are drawn as elbow connectors from each manager to their reports, with siblings in the order you wrote them and each manager centred over their team. `direction` is `down` (default) or `right`.

`dotted` adds relations that are not the reporting line, such as a dotted-line manager or a project lead: each entry has `from`, `to` (person ids) and an optional `label`. They are drawn dashed, run beside the chart, and never move a card. There is no legend. A dotted line to an unknown person is an error (`ref/unknown-node`), a dotted line from a person to themselves is an error (`org-chart/dotted-self`), and a dotted line between a person and their own manager or report warns (`org-chart/dotted-redundant`) because the reporting line already shows it. More than 8 levels (`tree/deep`) or more than 60 people (`size/large`) also warn: draw one chart per department.

| | `org-chart` | [`architecture`](architecture.md) | [`workflow`](workflow.md) |
|---|---|---|---|
| Describes | people and who they report to | running services and what calls what | steps and decisions in order |
| Shape | one tree, one top | any graph | a flow with branches |

If the question is "who reports to whom?", use `org-chart`; for a system, [`architecture`](architecture.md); for a process, [`workflow`](workflow.md). `trazo check` validates it and `trazo example org-chart` prints a small company with nine people and one dotted line.

```sh
trazo example org-chart
trazo schema org-chart
```
