English | [Español](use-case.es.md)  ·  [Back to the README](../../README.md)

# use-case

UML use case diagrams: `actors` (stick figures, outside the system box) with the `uses` they take part in, and `useCases` (ellipses) that `includes` or `extends` others; `parent` marks a generalization between actors or between use cases. The `system` title draws the box around the use cases. A self-relation, a parent cycle and a pair that is both included and extended are errors; a use case nobody uses is a warning. `trazo check` validates it and `trazo example use-case` prints an online shop. `trazo make` draws actors in columns beside the box (`side` left or right) with plain lines to their use cases, dashed arrows labelled «include» and «extend», and hollow triangles for generalization.

```sh
trazo example use-case
trazo schema use-case
```
