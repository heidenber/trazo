[English](object.md) | Español  ·  [Volver al README](../../README_ES.md)

# object

Diagramas de objetos UML: una instantánea de qué instancias concretas existen, qué valores tienen sus atributos y cómo se enlazan. Cada entrada de `objects` tiene un `id` (el nombre de la instancia), una `class` (el nombre de la clase, texto libre) y `slots` opcionales escritos `"atributo = valor"`; el encabezado de la caja dice `id : Class`, subrayado, seguido de una fila por atributo. Los `links` se escriben `"a [rol] -- [rol] b : etiqueta"`: una línea simple, con nombres de rol opcionales en los extremos y una etiqueta. Un slot sin `=`, un enlace ilegible y la sintaxis exclusiva de clases (`--|>`, `*--`, multiplicidades) son errores; repetir el nombre de un slot y un objeto sin enlaces son advertencias. No se dibuja leyenda: el encabezado subrayado es la marca UML de una instancia.

| | [`class`](class.es.md) | `object` |
|---|---|---|
| Describe | un tipo de cosa | una instancia concreta |
| Encabezado | `Order` | `order1 : Order`, subrayado |
| Filas | atributos y métodos | slots, `atributo = valor` |
| Relaciones | 7 clases, multiplicidades | enlaces simples, roles opcionales |

Si describes un tipo o una regla, usa [`class`](class.es.md); si describes valores, usa `object`. `trazo check` lo valida y `trazo example object` imprime un pedido con dos líneas. `trazo make` lo dibuja de izquierda a derecha.

```sh
trazo example object
trazo schema object
```
