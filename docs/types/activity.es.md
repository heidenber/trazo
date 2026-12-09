[English](activity.md) | Español  ·  [Volver al README](../../README_ES.md)

# activity

Diagramas de actividad UML: cuáles son los pasos de un comportamiento, cuáles corren en paralelo y qué datos se mueven entre ellos. Los `nodes` tienen un `kind`: `action` (tarjeta redondeada), `initial` (punto relleno), `final` (anillo con punto, termina toda la actividad), `flow-final` (anillo con una X, termina solo una rama), `decision` y `merge` (rombos), `fork` y `join` (barras sólidas que dividen y esperan ramas en paralelo) y `object` (caja cuadrada con un `state` opcional, dibujado como `[state]`). Los `flows` se escriben `"origen -> destino: texto"`; el texto de un flujo que sale de una decisión es su guarda, dibujada como `[texto]`. Las `partitions` opcionales dicen quién hace cada paso y se dibujan como carriles (columnas de arriba hacia abajo, filas de izquierda a derecha); si se usan, cada nodo debe estar en exactamente una. Se comprueba cuántos flujos necesitan los nodos initial, final, decision, merge, fork y join, y un objeto no puede fluir directo a otro objeto; que falte el nodo initial o final, un flujo de decisión sin guarda y un nodo inalcanzable son advertencias. Una leyenda nombra los tipos presentes (en inglés: Action, Decision / merge, Fork / join, Object, Final, Flow final). Para un proceso secuencial con roles y sin ramas en paralelo ni objetos de datos, usa [`workflow`](workflow.es.md). `trazo check` lo valida y `trazo example activity` imprime un ejemplo de preparación de pedidos. `trazo make` lo dibuja de arriba hacia abajo por defecto, o de izquierda a derecha con `"direction": "right"`.

```sh
trazo example activity
trazo schema activity
```
