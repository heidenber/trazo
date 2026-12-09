English | [Español](object.es.md)  ·  [Back to the README](../../README.md)

# object

UML object diagrams: a snapshot of which concrete instances exist, what values their attributes hold and how they are linked. Each `objects` entry has an `id` (the instance name), a `class` (the class name, free text) and optional `slots` written `"attr = value"`; the box header reads `id : Class`, underlined, followed by one row per slot. `links` are written `"a [role] -- [role] b : label"`: a plain line, with optional role names at the ends and a label. A slot without `=`, a link that cannot be read and class-only syntax (`--|>`, `*--`, multiplicities) are errors; a repeated slot name and an object in no link are warnings. No legend is drawn: the underlined header is the UML mark for an instance.

| | [`class`](class.md) | `object` |
|---|---|---|
| Subject | a kind of thing | one concrete instance of it |
| Header | `Order` | `order1 : Order`, underlined |
| Rows | attributes and methods | slots, `attr = value` |
| Relations | 7 kinds, multiplicities | plain links, optional roles |

If you describe a type or a rule, use [`class`](class.md); if you describe values, use `object`. `trazo check` validates it and `trazo example object` prints an order with two lines. `trazo make` lays it out from left to right.

```sh
trazo example object
trazo schema object
```
