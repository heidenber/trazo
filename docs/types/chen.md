English | [Español](chen.es.md)  ·  [Back to the README](../../README.md)

# chen

Chen entity-relationship diagrams for teaching: entities and weak entities, attributes (key, partial key, multivalued, derived, composite), binary relationships with 1, N and M cardinality and total or partial participation. Ternary relationships are rejected for now. Each entity's attributes sit in a column beside it, every line ends exactly on the outline of its shapes, and a notation legend (in English) is drawn below the diagram. Like the ERD it has no Flow animation. `trazo example chen` prints the University example.

<p align="center"><a href="https://github.com/heidenber/trazo/blob/main/docs/chen-light.png"><img src="https://raw.githubusercontent.com/heidenber/trazo/main/docs/chen-light.png" width="100%" alt="Chen example: a university with students, sections, courses, professors and departments, their attribute columns, relationship diamonds and total participation double lines"></a></p>

```sh
trazo example chen
trazo schema chen
```
