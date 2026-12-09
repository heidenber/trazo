English | [Español](component.es.md)  ·  [Back to the README](../../README.md)

# component

UML component diagrams, basic notation: components with the interfaces they `provides` and `requires` (names), and plain `links` for other dependencies. Each required interface is drawn as a line from the requirer to the one component that provides it; interfaces appear as balls (provided, left border) and sockets (required, right border). An interface with two providers is an error; one nobody provides is a warning. `trazo check` validates it and `trazo example component` prints an order module. `trazo make` lays it out from left to right with groups as boundaries.

```sh
trazo example component
trazo schema component
```
