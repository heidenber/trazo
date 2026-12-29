[English](attack-tree.md) | Español  ·  [Volver al README](../../README_ES.md)

# attack-tree

El objetivo de un atacante desglosado en las formas de lograrlo. `root` es el objetivo y cada objetivo lista en `children` sus subobjetivos, así que el árbol es el anidado del JSON. Cada objetivo tiene un `id`, un `label` y una `note` opcional (se ve al pasar el cursor). `refine` dice cómo se combinan los hijos: `or` (por defecto) significa que basta uno, `and` que hacen falta todos. Un objetivo `and` dibuja un arco que cruza los conectores de sus hijos, justo bajo el padre; los `or` van sin arco. `cost` y `likelihood` son texto, se muestran tal como los escribes en una línea pequeña y atenuada de la tarjeta (`cost 5k · likelihood low`); trazo nunca los calcula ni los compara. Los conectores son líneas en codo sin flecha y `direction` es `down` (por defecto) o `right`. La leyenda (AND, OR) aparece solo cuando el árbol dibuja al menos un arco.

Un id repetido es un error (`ref/duplicate-id`). `refine` en un objetivo sin hijos se ignora (`attack-tree/refine-on-leaf`, aviso); un objetivo `and` con un solo hijo no combina nada y no dibuja arco (`attack-tree/and-single-child`, aviso). Más de 8 niveles (`tree/deep`) o más de 60 objetivos (`size/large`) avisan: dibuja un árbol por subobjetivo.

| | `attack-tree` | [`wbs`](wbs.es.md) | [`workflow`](workflow.es.md) |
|---|---|---|---|
| Describe | las formas de lograr el objetivo de un atacante | un proyecto dividido en trabajo | pasos y decisiones en orden |
| Forma | un árbol con refinamiento AND/OR | un árbol con códigos calculados | un flujo con ramas |

Si la pregunta es «¿cómo podría alguien lograr este objetivo?», usa `attack-tree`; para el trabajo de un proyecto, [`wbs`](wbs.es.md); para un proceso, [`workflow`](workflow.es.md). `trazo check` lo valida y `trazo example attack-tree` imprime «Read a customer's account» con trece objetivos.

```sh
trazo example attack-tree
trazo schema attack-tree
```
