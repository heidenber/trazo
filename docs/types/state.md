English | [Español](state.es.md)  ·  [Back to the README](../../README.md)

# state

UML state diagrams, basic notation: states, an initial and a final state, and transitions labelled with an event (self-transitions included). Composite states, history and decision pseudostates and regions are rejected for now. `trazo check` validates it and `trazo example state` prints a purchase order. `trazo make` draws it as a rail: the happy path (the longest chain of ordinary states from the initial one) is one thick row from left to right, transitions that lead back to it run above, and cancel and failure transitions run below, dashed, with exception states tinted in the failure color; event names sit above the lines and a self-transition is a loop over its state. A legend of the elements used is drawn below the diagram, and the viewer has no Flow toggle.

<p align="center"><a href="https://github.com/heidenber/trazo/blob/main/docs/state-light.png"><img src="https://raw.githubusercontent.com/heidenber/trazo/main/docs/state-light.png" width="100%" alt="State example: a purchase order whose happy path runs from Draft to Delivered in one row, with Rejected above, Cancelled below in dashed red and a legend"></a></p>

```sh
trazo example state
trazo schema state
```
