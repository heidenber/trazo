English | [Español](package.es.md)  ·  [Back to the README](../../README.md)

# package

UML package diagrams: `packages` drawn as folders with a name tab, nested with `children`, the `elements` they hold (one row each, on packages without children), and dependencies between packages: `dependsOn` as a dashed arrow, `imports`, `accesses` and `merges` as the same arrow labelled «import», «access» and «merge». A package depending on itself, on its parent or on one of its children, and one pair under two kinds, are errors; packages that depend on each other in a loop are a warning. `trazo check` validates it and `trazo example package` prints a shop's modules. `trazo make` lays it out top-down by default, or left to right with `"direction": "right"`.

```sh
trazo example package
trazo schema package
```
