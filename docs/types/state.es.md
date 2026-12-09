[English](state.md) | Español  ·  [Volver al README](../../README_ES.md)

# state

Diagramas de estados UML, notación básica: estados, un estado inicial y uno final, y transiciones con la etiqueta de un evento (también autotransiciones). Los estados compuestos, los pseudoestados de historia y de decisión y las regiones se rechazan por ahora. `trazo check` lo valida y `trazo example state` imprime un pedido de compra. `trazo make` lo dibuja como un riel: el camino feliz (la cadena más larga de estados ordinarios desde el inicial) es una fila gruesa de izquierda a derecha, las transiciones que vuelven a él van por arriba y las de cancelación y fallo por abajo, punteadas, con los estados de excepción teñidos del color de fallo; el nombre del evento va sobre la línea y una autotransición es un lazo sobre su estado. Debajo del diagrama se dibuja una leyenda (en inglés) de los elementos usados, y el visor no tiene el interruptor Flow.

<p align="center"><a href="https://github.com/heidenber/trazo/blob/main/docs/state-light.png"><img src="https://raw.githubusercontent.com/heidenber/trazo/main/docs/state-light.png" width="100%" alt="Ejemplo de estados: un pedido de compra cuyo camino feliz va de Draft a Delivered en una fila, con Rejected arriba, Cancelled abajo en rojo punteado y una leyenda"></a></p>

```sh
trazo example state
trazo schema state
```
