[English](class.md) | Español  ·  [Volver al README](../../README_ES.md)

# class

Diagramas de clases UML, notación básica: clases con atributos y métodos escritos como cadenas UML (`"+ id: UUID"`, `"- total(): Money"`), los estereotipos `abstract`, `interface` y `enum`, y relaciones escritas en una línea (`"Order 1 *-- 1..* OrderLine : has"`): asociación, asociación dirigida, composición, agregación, generalización, realización y dependencia, con multiplicidades y etiqueta opcionales. No admite paquetes, genéricos ni clases anidadas. `trazo check` lo valida y `trazo example class` imprime una tienda en línea. `trazo make` lo dibuja con las clases en capas de izquierda a derecha (cada jerarquía es un grupo pequeño en su borde): una caja por clase con nombre, atributos y métodos, teñida según su tipo, y líneas cuyos extremos y marcadores quedan exactamente sobre el borde de las clases (triángulo hueco para generalización y realización, rombo lleno o hueco para composición y agregación, flecha abierta para asociación dirigida y dependencia), con multiplicidades y etiquetas junto a los extremos. Debajo del diagrama se dibuja una leyenda de los tipos y relaciones usados (en inglés) y, como el ERD, no tiene animación Flow.

<p align="center"><a href="https://github.com/heidenber/trazo/blob/main/docs/class-light.png"><img src="https://raw.githubusercontent.com/heidenber/trazo/main/docs/class-light.png" width="100%" alt="Ejemplo de clases: una tienda en línea con Person, Customer, Order, OrderLine, Product, la interfaz Payment con dos implementaciones y el enum OrderStatus, con triángulos huecos, rombos, una flecha abierta, multiplicidades y una leyenda"></a></p>

```sh
trazo example class
trazo schema class
```
