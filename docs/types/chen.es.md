[English](chen.md) | Español  ·  [Volver al README](../../README_ES.md)

# chen

Diagramas entidad-relación de Chen para enseñar: entidades y entidades débiles, atributos (clave, clave parcial, multivaluado, derivado, compuesto), relaciones binarias con cardinalidad 1, N y M y participación total o parcial. Las relaciones ternarias se rechazan por ahora. Los atributos de cada entidad van en una columna a su lado, cada línea termina exactamente sobre el contorno de sus figuras y debajo del diagrama se dibuja una leyenda de la notación (en inglés). Como el ERD, no tiene animación de flujo. `trazo example chen` imprime el ejemplo Universidad.

<p align="center"><a href="https://github.com/heidenber/trazo/blob/main/docs/chen-light.png"><img src="https://raw.githubusercontent.com/heidenber/trazo/main/docs/chen-light.png" width="100%" alt="Ejemplo de Chen: una universidad con estudiantes, secciones, cursos, profesores y departamentos, sus columnas de atributos, rombos de relación y líneas dobles de participación total"></a></p>

```sh
trazo example chen
trazo schema chen
```
