[English](fault-tree.md) | Español  ·  [Volver al README](../../README_ES.md)

# fault-tree

Una caída rastreada hasta sus causas. `root` es el evento superior y cada evento lista en `children` sus causas, así que el árbol es el anidado del JSON. Cada evento tiene un `id`, un `label` y una `note` opcional (se ve al pasar el cursor). `kind` es `event` (por defecto, un rectángulo), `basic` (un círculo: una causa que no se desglosa más) o `undeveloped` (un rombo: una causa que se deja para después). Un evento con hijos necesita una `gate` que diga cómo se combinan: `and` (todos), `or` (cualquiera) o `xor` (exactamente uno). El símbolo de la puerta se dibuja justo debajo de la tarjeta del evento (a su derecha con `direction` `right`) y los conectores salen de él. `probability` es texto, se muestra tal como lo escribes bajo la etiqueta (`p = 1e-3`); trazo nunca lo calcula ni lo compara. Los conectores son líneas en codo sin flechas y `direction` es `down` (por defecto) o `right`. Una leyenda lista solo las puertas y los tipos de evento que usa el diagrama.

Los eventos básicos y sin desarrollar son hojas: ponerles hijos es un error (`fault-tree/leaf-with-children`), igual que una `gate` en un evento sin hijos (`fault-tree/gate-on-leaf`), un evento con hijos sin `gate` (`fault-tree/gate-required`) y una raíz que no sea un `event` (`fault-tree/root-not-event`). Un id repetido es un error (`ref/duplicate-id`). Más de 8 niveles (`tree/deep`) o más de 60 eventos (`size/large`) avisan: dibuja un árbol por rama.

| | `fault-tree` | [`attack-tree`](attack-tree.es.md) | [`workflow`](workflow.es.md) |
|---|---|---|---|
| Describe | las causas de una caída y cómo se combinan | las formas de lograr el objetivo de un atacante | pasos y decisiones en orden |
| Forma | un árbol con puertas AND/OR/XOR y tipos de evento | un árbol con refinamiento AND/OR | un flujo con ramas |

Si la pregunta es «¿qué fallos llevan a esta caída?», usa `fault-tree`; para el objetivo de un atacante, [`attack-tree`](attack-tree.es.md); para un proceso, [`workflow`](workflow.es.md). `trazo check` lo valida y `trazo example fault-tree` imprime «Checkout unavailable» con once eventos.

```sh
trazo example fault-tree
trazo schema fault-tree
```
