English | [Español](module-graph.es.md)  ·  [Back to the README](../../README.md)

# module-graph

Dependency graphs: which module imports which, and where the imports loop back. Each `modules` entry has an `id`, an optional `label` (default the id), an optional `note` and `imports`, the ids of the modules it imports; the arrow runs from the importer to the imported module. Optional `groups` (one level, for layers or folders) are boxes that hold the modules whose `group` names them. Modules that import each other form a cycle: they are drawn with a heavier outline and their imports dashed and heavier, so the cue survives grayscale, and a legend (Import, Import cycle) appears only then. A cycle is a warning (`module-graph/import-cycle`), not an error: the diagram is still drawn. A module that imports itself is an error, and more than 60 modules warns.

| | [`package`](package.md) | [`architecture`](architecture.md) | `module-graph` |
|---|---|---|---|
| Describes | UML folders, nested, with «import» kinds | running services, stores and queues | who imports whom |
| Relation | dependency kinds | sync, async and data edges | one import, one direction |
| Cycles | text warning only | not checked | marked in the picture |

If you describe nested folders, use [`package`](package.md); a running system, [`architecture`](architecture.md); "who imports whom, any loops?", `module-graph`. `trazo check` validates it and `trazo example module-graph` prints a small shop with one cycle. That cycle is there on purpose, so `trazo check` reports a `module-graph/import-cycle` warning for the example and still renders it. `trazo make` lays it out top-down by default.

```sh
trazo example module-graph
trazo schema module-graph
```
