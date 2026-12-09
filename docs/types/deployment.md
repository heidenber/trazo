English | [Español](deployment.es.md)  ·  [Back to the README](../../README.md)

# deployment

UML deployment diagrams: nodes of `kind` `device` or `executionEnvironment`, nested with `children`, the `artifacts` deployed on each leaf node (one row each), and `links` as communication paths with the protocol as label. A container is drawn as a box with its kind icon and title in a header band; a link may end on a container. Artifacts on a node with children, or a device inside an execution environment, are errors. `trazo check` validates it and `trazo example deployment` prints an order platform. `trazo make` lays it out top-down by default, or left to right with `"direction": "right"`.

```sh
trazo example deployment
trazo schema deployment
```
