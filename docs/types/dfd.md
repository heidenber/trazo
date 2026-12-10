English | [Español](dfd.es.md)  ·  [Back to the README](../../README.md)

# dfd

Data flow diagrams in Gane-Sarson notation: external entities (square cards), processes (rounded cards, numbered 1, 2, … in declaration order) and data stores (open-ended boxes with an id, D1, D2, …), connected by `flows` written `"from -> to: data"`, where the label is the data that moves. Optional `boundaries` draw dashed boxes around nodes (trust boundaries, for a threat-model DFD) and nest. Data must pass through a process: store to store, external to external and external to store are errors, as is a node sending data to itself; a flow without a label, a process with no input or no output, and a node with no flows are warnings. A legend names Process, Data store and External entity. `trazo check` validates it and `trazo example dfd` prints an order-handling example. `trazo make` lays it out left to right by default, or top-down with `"direction": "down"`.

```sh
trazo example dfd
trazo schema dfd
```
