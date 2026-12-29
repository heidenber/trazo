[English](mind-map.md) | Español  ·  [Volver al README](../../README_ES.md)

# mind-map

Ideas alrededor de un tema central. `root` es el tema central y cada tema lista sus subtemas en `children`, así que el mapa es el anidado del JSON. Cada tema tiene un `id`, un `label` y una `note` opcional (se ve al pasar el cursor). El tema central es una píldora en el centro con texto más grande. Sus ramas de primer nivel se reparten entre el lado derecho y el izquierdo, conservando el orden en que las escribiste de arriba abajo en cada lado: las primeras ramas van a la derecha hasta que ambos lados tienen casi el mismo número de hojas (un tema sin hijos es una hoja), y un empate da la rama extra a la derecha. Una sola rama va a la derecha. Cada lado es un árbol ordenado que crece hacia fuera y ambos se centran en el tema central. Las ramas son curvas suaves sin puntas de flecha, y cada rama de primer nivel con todo lo que cuelga de ella toma un color de la paleta de familias, en el orden de entrada. No hay `direction` (es un campo desconocido) ni leyenda.

Un id repetido es un error (`ref/duplicate-id`). Más de 8 niveles (`tree/deep`) o más de 40 temas (`size/large`) avisan: dibuja un mapa por rama.

| | `mind-map` | [`wbs`](wbs.es.md) | [`org-chart`](org-chart.es.md) |
|---|---|---|---|
| Describe | ideas alrededor de un tema | un proyecto dividido en trabajo | personas y a quién reportan |
| Forma | árbol a dos lados con curvas | un árbol con códigos calculados | un árbol de personas |

Si la pregunta es «¿qué pienso de este tema?», usa `mind-map`; para trabajo por hacer, [`wbs`](wbs.es.md); para personas, [`org-chart`](org-chart.es.md). `trazo check` lo valida y `trazo example mind-map` imprime un plan de lanzamiento con veintitrés temas.

```sh
trazo example mind-map
trazo schema mind-map
```
