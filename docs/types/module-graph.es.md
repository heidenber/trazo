[English](module-graph.md) | Español  ·  [Volver al README](../../README_ES.md)

# module-graph

Grafos de dependencias: qué módulo importa a cuál y dónde los imports se cierran en un ciclo. Cada entrada de `modules` tiene un `id`, una `label` opcional (por defecto el id), una `note` opcional e `imports`, los ids de los módulos que importa; la flecha va del módulo que importa al importado. Los `groups` opcionales (un solo nivel, para capas o carpetas) son cajas que contienen los módulos cuyo `group` los nombra. Los módulos que se importan entre sí forman un ciclo: se dibujan con un contorno más grueso y sus imports discontinuos y más gruesos, así la marca se ve también en escala de grises, y solo entonces aparece una leyenda (Import, Import cycle). Un ciclo es una advertencia (`module-graph/import-cycle`), no un error: el diagrama se dibuja igual. Un módulo que se importa a sí mismo es un error, y más de 60 módulos avisa.

| | [`package`](package.es.md) | [`architecture`](architecture.es.md) | `module-graph` |
|---|---|---|---|
| Describe | carpetas UML, anidadas, con tipos «import» | servicios, almacenes y colas en ejecución | quién importa a quién |
| Relación | tipos de dependencia | aristas sync, async y de datos | un import, una dirección |
| Ciclos | solo advertencia en texto | no se comprueban | marcados en el dibujo |

Si describes carpetas anidadas, usa [`package`](package.es.md); un sistema en ejecución, [`architecture`](architecture.es.md); «¿quién importa a quién, hay ciclos?», `module-graph`. `trazo check` lo valida y `trazo example module-graph` imprime una tienda pequeña con un ciclo. Ese ciclo está a propósito, así que `trazo check` avisa `module-graph/import-cycle` con el ejemplo y aun así lo dibuja. `trazo make` lo dibuja de arriba abajo por defecto.

```sh
trazo example module-graph
trazo schema module-graph
```
