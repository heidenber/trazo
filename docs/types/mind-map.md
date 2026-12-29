English | [Español](mind-map.es.md)  ·  [Back to the README](../../README.md)

# mind-map

Ideas around one central topic. `root` is the central topic and each topic lists its subtopics in `children`, so the map is the nesting of the JSON. Every topic has an `id`, a `label` and an optional `note` (shown on hover). The central topic is a pill in the middle with larger text. Its first-level branches are split between a right side and a left side, keeping the order you wrote them from top to bottom on each side: the first branches go right until both sides hold about the same number of leaves (a topic without children is one leaf), and a tie gives the extra branch to the right. A single branch goes right. Each side is a tidy tree growing outwards and both are centred on the central topic. Branches are smooth curves without arrowheads, and each first-level branch and everything under it take one colour from the family palette, in input order. There is no `direction` (it is an unknown field) and no legend.

Duplicate ids are an error (`ref/duplicate-id`). More than 8 levels (`tree/deep`) or more than 40 topics (`size/large`) warn: draw one map per branch.

| | `mind-map` | [`wbs`](wbs.md) | [`org-chart`](org-chart.md) |
|---|---|---|---|
| Describes | ideas around one topic | a project split into work | people and who they report to |
| Shape | two-sided tree with curves | one tree with computed codes | one tree of people |

If the question is "what do I think about this topic?", use `mind-map`; for work to be done, [`wbs`](wbs.md); for people, [`org-chart`](org-chart.md). `trazo check` validates it and `trazo example mind-map` prints a launch plan with twenty-three topics.

```sh
trazo example mind-map
trazo schema mind-map
```
