[English](decision-tree.md) | Español  ·  [Volver al README](../../README_ES.md)

# decision-tree

Una decisión, los azares que le siguen y los resultados a los que llevan. `root` es la primera decisión y cada nodo lista en `children` sus ramas, así que el árbol es el anidado del JSON. Cada nodo tiene un `id`, un `label`, un `kind` y una `note` opcional (se ve al pasar el cursor). `kind` es `decision` (un cuadrado: una elección tuya), `chance` (un círculo: algo que te pasa) u `outcome` (un triángulo que apunta a lo largo del árbol: donde termina un camino). `edge` es el texto de la rama que llega a un nodo, dibujado sobre su conector (`Launch now`, `p = 0.3`); la raíz no tiene. Un resultado puede llevar un `value`, que se muestra bajo su etiqueta. Ambos son texto, se muestran tal como los escribes: trazo nunca calcula un valor esperado, nunca suma probabilidades ni las compara. Los conectores son líneas en codo sin flechas y `direction` es `right` (por defecto) o `down`. Una leyenda lista solo los tipos que usa el diagrama.

La raíz debe ser una `decision` (`decision-tree/root-not-decision`). Un `outcome` no tiene hijos (`decision-tree/outcome-with-children`) y una `decision` o `chance` los necesita (`decision-tree/no-branches`). Un `edge` en la raíz es un error (`decision-tree/edge-on-root`), igual que un `value` en una decisión o un azar (`decision-tree/value-on-non-outcome`). Una decisión o un azar con una sola rama avisa (`decision-tree/single-branch`). Un id repetido es un error (`ref/duplicate-id`). Más de 8 niveles (`tree/deep`) o más de 60 nodos (`size/large`) avisan: dibuja un árbol por decisión.

| | `decision-tree` | [`fault-tree`](fault-tree.es.md) | [`workflow`](workflow.es.md) |
|---|---|---|---|
| Describe | las opciones de una decisión, los azares que siguen y dónde termina cada camino | las causas de una caída y cómo se combinan | pasos y decisiones en orden |
| Forma | un árbol de decisiones, azares y resultados | un árbol con puertas AND/OR/XOR | un flujo con ramas |

Si la pregunta es «¿qué pasa si elijo esto?», usa `decision-tree`; para las causas de una caída, [`fault-tree`](fault-tree.es.md); para un proceso, [`workflow`](workflow.es.md). `trazo check` lo valida y `trazo example decision-tree` imprime «Launch the product now?» con nueve nodos.

```sh
trazo example decision-tree
trazo schema decision-tree
```
