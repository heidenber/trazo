[English](org-chart.md) | Español  ·  [Volver al README](../../README_ES.md)

# org-chart

Quién reporta a quién. `root` es la persona de arriba y cada persona lista en `children` a quienes reportan a ella, así que el árbol es el anidado del JSON. Cada persona tiene un `id`, un `name` y, opcionales, un `title` (se muestra atenuado bajo el nombre) y una `note` (se ve al pasar el cursor). Las líneas de reporte se dibujan como conectores en codo de cada jefe a sus reportes, con los hermanos en el orden en que los escribiste y cada jefe centrado sobre su equipo. `direction` es `down` (por defecto) o `right`.

`dotted` agrega relaciones que no son la línea de reporte, como un jefe de línea punteada o un líder de proyecto: cada entrada tiene `from`, `to` (ids de personas) y una `label` opcional. Se dibujan discontinuas, van junto al organigrama y nunca mueven una tarjeta. No hay leyenda. Una línea punteada hacia una persona desconocida es un error (`ref/unknown-node`), una línea de una persona a sí misma es un error (`org-chart/dotted-self`), y una línea entre una persona y su propio jefe o reporte avisa (`org-chart/dotted-redundant`) porque la línea de reporte ya lo muestra. Más de 8 niveles (`tree/deep`) o más de 60 personas (`size/large`) también avisan: dibuja un organigrama por área.

| | `org-chart` | [`architecture`](architecture.es.md) | [`workflow`](workflow.es.md) |
|---|---|---|---|
| Describe | personas y a quién reportan | servicios en ejecución y quién llama a quién | pasos y decisiones en orden |
| Forma | un árbol, una sola cabeza | cualquier grafo | un flujo con ramas |

Si la pregunta es «¿quién reporta a quién?», usa `org-chart`; para un sistema, [`architecture`](architecture.es.md); para un proceso, [`workflow`](workflow.es.md). `trazo check` lo valida y `trazo example org-chart` imprime una empresa pequeña con nueve personas y una línea punteada.

```sh
trazo example org-chart
trazo schema org-chart
```
