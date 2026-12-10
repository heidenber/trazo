[English](dfd.md) | Español  ·  [Volver al README](../../README_ES.md)

# dfd

Diagramas de flujo de datos en notación Gane-Sarson: entidades externas (tarjetas cuadradas), procesos (tarjetas redondeadas, numerados 1, 2, … en el orden en que se declaran) y almacenes de datos (cajas abiertas con un id, D1, D2, …), unidos por `flows` escritos `"origen -> destino: datos"`, donde la etiqueta es el dato que se mueve. Los `boundaries` opcionales dibujan cajas punteadas alrededor de nodos (límites de confianza, para un DFD de modelado de amenazas) y se anidan. Los datos deben pasar por un proceso: almacén a almacén, externa a externa y externa a almacén son errores, igual que un nodo que se envía datos a sí mismo; un flujo sin etiqueta, un proceso sin entrada o sin salida y un nodo sin flujos son advertencias. Una leyenda nombra Proceso, Almacén de datos y Entidad externa (en inglés: Process, Data store, External entity). `trazo check` lo valida y `trazo example dfd` imprime un ejemplo de gestión de pedidos. `trazo make` lo dibuja de izquierda a derecha por defecto, o de arriba hacia abajo con `"direction": "down"`.

```sh
trazo example dfd
trazo schema dfd
```
