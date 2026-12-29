[English](wbs.md) | Español  ·  [Volver al README](../../README_ES.md)

# wbs

Un proyecto desglosado en partes. `root` es el proyecto completo y cada elemento lista en `children` las partes en que se divide, así que el árbol es el anidado del JSON. Cada elemento tiene un `id`, un `label` y una `note` opcional (se ve al pasar el cursor). trazo calcula el código WBS de cada tarjeta y lo muestra atenuado sobre la etiqueta: la raíz es `1`, sus hijos `1.1`, `1.2`, los de estos `1.1.1`, en el orden en que los escribiste. El código nunca se escribe en la entrada (un campo `code` es un error), así que reordenar el JSON renumera el diagrama. Los elementos sin hijos son paquetes de trabajo y llevan una barra fina de acento a la izquierda; los padres no. Los conectores son líneas en codo de cada padre a sus partes, `direction` es `down` (por defecto) o `right`, y no hay leyenda.

Un id repetido es un error (`ref/duplicate-id`). Más de 8 niveles (`tree/deep`) o más de 60 elementos (`size/large`) avisan: dibuja un diagrama por fase.

| | `wbs` | [`org-chart`](org-chart.es.md) | [`workflow`](workflow.es.md) |
|---|---|---|---|
| Describe | un proyecto dividido en trabajo | personas y a quién reportan | pasos y decisiones en orden |
| Forma | un árbol con códigos calculados | un árbol de personas | un flujo con ramas |

Si la pregunta es «¿qué trabajo contiene este proyecto?», usa `wbs`; para personas, [`org-chart`](org-chart.es.md); para un proceso, [`workflow`](workflow.es.md). `trazo check` lo valida y `trazo example wbs` imprime un relanzamiento de sitio web con once elementos.

```sh
trazo example wbs
trazo schema wbs
```
