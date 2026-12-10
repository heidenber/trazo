[English](package.md) | Español  ·  [Volver al README](../../README_ES.md)

# package

Diagramas de paquetes UML: `packages` dibujados como carpetas con una pestaña de nombre, anidados con `children`, los `elements` que contienen (una fila cada uno, en paquetes sin hijos) y las dependencias entre paquetes: `dependsOn` como flecha punteada, `imports`, `accesses` y `merges` como la misma flecha con las etiquetas «import», «access» y «merge». Un paquete que depende de sí mismo, de su padre o de uno de sus hijos, y un par con dos tipos de dependencia, son errores; paquetes que dependen entre sí en ciclo, una advertencia. `trazo check` lo valida y `trazo example package` imprime los módulos de una tienda. `trazo make` lo dibuja de arriba hacia abajo por defecto, o de izquierda a derecha con `"direction": "right"`.

```sh
trazo example package
trazo schema package
```
