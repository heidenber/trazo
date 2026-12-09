[English](component.md) | Español  ·  [Volver al README](../../README_ES.md)

# component

Diagramas de componentes UML, notación básica: componentes con las interfaces que `provides` (ofrece) y `requires` (necesita), por nombre, y `links` simples para otras dependencias. Cada interfaz requerida se dibuja como una línea desde quien la necesita hasta el único componente que la ofrece; las interfaces aparecen como bolas (ofrecidas, borde izquierdo) y sockets (requeridas, borde derecho). Una interfaz con dos proveedores es un error; una que nadie ofrece, una advertencia. `trazo check` lo valida y `trazo example component` imprime un módulo de pedidos. `trazo make` lo dibuja de izquierda a derecha con los grupos como límites.

```sh
trazo example component
trazo schema component
```
