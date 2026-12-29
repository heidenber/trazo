[English](document-schema.md) | Español  ·  [Volver al README](../../README_ES.md)

# document-schema

La forma de un documento: sus objetos, sus campos y las referencias entre ellos. `root` es el documento y cada objeto anidado o elemento de un array es un nodo en `children`, así que el árbol es el anidado del JSON. Un nodo tiene un `id`, un `name` (la cabecera de la tarjeta), `fields` opcionales y una `note` opcional (se ve al pasar el cursor). Cada campo tiene un `name`, un `type` (texto, se muestra tal como lo escribes: `string`, `int`, `array`) y opcionalmente `required: true`, que dibuja un `*` en su fila. No se comprueba nada contra el texto del tipo.

Un hijo indica con `field` qué campo de su padre lo contiene: el conector sale del borde derecho de esa fila y termina en la cabecera del hijo. `direction` es `right` (por defecto) o `down`; con `down` los objetos anidados se colocan de derecha a izquierda (el último campo primero) para que los conectores nunca se crucen. Un campo puede llevar `ref`, el id de otro nodo: trazo dibuja una línea discontinua con flecha desde esa fila hasta la tarjeta referenciada, fuera del árbol, y nunca mueve una tarjeta por ella. No hay leyenda.

Todo hijo necesita `field` (`document-schema/field-required`) y debe nombrar un campo de su padre (`document-schema/field-unknown`). La raíz no lo lleva (`document-schema/field-on-root`) y dos hijos no pueden compartir un campo del padre (`document-schema/field-taken`). Un nodo no puede repetir el nombre de un campo (`document-schema/duplicate-field`). `ref` debe nombrar un nodo (`ref/unknown-node`) distinto del propio (`document-schema/ref-self`). Un id repetido es un error (`ref/duplicate-id`). Más de 8 niveles (`tree/deep`) o más de 60 nodos (`size/large`, los campos no cuentan) avisan: dibuja un diagrama por documento.

| | `document-schema` | [`erd`](erd.es.md) | [`class`](class.es.md) |
|---|---|---|---|
| Describe | los objetos anidados de un documento y los campos de cada uno | tablas y las relaciones entre ellas | clases, sus miembros y sus relaciones |
| Forma | un árbol de tarjetas con filas de campos y refs discontinuas | tablas unidas por relaciones | cajas unidas por relaciones tipadas |

Si la pregunta es "¿cómo es este documento por dentro?", usa `document-schema`; para tablas relacionales, [`erd`](erd.es.md); para código, [`class`](class.es.md). `trazo check` lo valida y `trazo example document-schema` imprime un documento de pedido con seis objetos.

```sh
trazo example document-schema
trazo schema document-schema
```
