English | [Español](document-schema.es.md)  ·  [Back to the README](../../README.md)

# document-schema

The shape of a document: its objects, their fields and the references between them. `root` is the document and every nested object or array item is a node in `children`, so the tree is the nesting of the JSON. A node has an `id`, a `name` (the card header), optional `fields` and an optional `note` (shown on hover). Each field has a `name`, a `type` (text, shown as written: `string`, `int`, `array`) and optionally `required: true`, which draws a `*` on its row. Nothing is checked against the type text.

A child says which field of its parent holds it with `field`: the connector leaves the right edge of that row and ends on the child's header. `direction` is `right` (default) or `down`; with `down` the nested objects are placed right to left (last field first) so connectors never cross. A field can carry `ref`, the id of another node: trazo draws a dashed line with an arrowhead from that row to the referenced card, outside the tree, and never moves a card for it. There is no legend.

Every child needs `field` (`document-schema/field-required`) and it must name a field of its parent (`document-schema/field-unknown`). The root has none (`document-schema/field-on-root`), and two children cannot share one parent field (`document-schema/field-taken`). A node cannot list a field name twice (`document-schema/duplicate-field`). `ref` must name a node (`ref/unknown-node`) other than its own (`document-schema/ref-self`). Duplicate ids are an error (`ref/duplicate-id`). More than 8 levels (`tree/deep`) or more than 60 nodes (`size/large`, fields do not count) warn: draw one diagram per document.

| | `document-schema` | [`erd`](erd.md) | [`class`](class.md) |
|---|---|---|---|
| Describes | the nested objects of one document and the fields of each | tables and the relations between them | classes, their members and their relationships |
| Shape | one tree of cards with field rows and dashed refs | tables joined by relations | boxes joined by typed relationships |

If the question is "what does this document look like inside?", use `document-schema`; for relational tables, [`erd`](erd.md); for code, [`class`](class.md). `trazo check` validates it and `trazo example document-schema` prints an order document with six objects.

```sh
trazo example document-schema
trazo schema document-schema
```
