English | [Español](class.es.md)  ·  [Back to the README](../../README.md)

# class

UML class diagrams, basic notation: classes with attributes and methods written as UML strings (`"+ id: UUID"`, `"- total(): Money"`), the stereotypes `abstract`, `interface` and `enum`, and relations written on one line (`"Order 1 *-- 1..* OrderLine : has"`): association, directed association, composition, aggregation, generalization, realization and dependency, with optional multiplicities and label. Packages, generics and nested classes are not supported. `trazo check` validates it and `trazo example class` prints an online store. `trazo make` draws it with the classes in layers from left to right (each hierarchy is a small group at its edge): a box per class with name, attributes and methods, tinted by kind, and lines whose ends and markers sit exactly on the class borders (hollow triangle for generalization and realization, filled or hollow diamond for composition and aggregation, open arrow for directed association and dependency), with multiplicities and labels next to the ends. A legend of the kinds and relations used (in English) is drawn below the diagram, and like the ERD it has no Flow animation.

<p align="center"><a href="https://github.com/heidenber/trazo/blob/main/docs/class-light.png"><img src="https://raw.githubusercontent.com/heidenber/trazo/main/docs/class-light.png" width="100%" alt="Class example: an online store with Person, Customer, Order, OrderLine, Product, the Payment interface with two implementations and the OrderStatus enum, with hollow triangles, diamonds, an open arrow, multiplicities and a legend"></a></p>

```sh
trazo example class
trazo schema class
```
