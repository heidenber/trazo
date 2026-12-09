[English](deployment.md) | Español  ·  [Volver al README](../../README_ES.md)

# deployment

Diagramas de despliegue UML: nodos de `kind` `device` o `executionEnvironment`, anidados con `children`, los `artifacts` desplegados en cada nodo hoja (una fila cada uno) y `links` como caminos de comunicación con el protocolo como etiqueta. Un contenedor se dibuja como una caja con el ícono de su tipo y el título en una franja superior; un link puede terminar en un contenedor. Poner artifacts en un nodo con hijos, o un device dentro de un execution environment, son errores. `trazo check` lo valida y `trazo example deployment` imprime una plataforma de pedidos. `trazo make` lo dibuja de arriba hacia abajo por defecto, o de izquierda a derecha con `"direction": "right"`.

```sh
trazo example deployment
trazo schema deployment
```
