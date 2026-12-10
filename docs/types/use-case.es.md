[English](use-case.md) | Español  ·  [Volver al README](../../README_ES.md)

# use-case

Diagramas de casos de uso UML: `actors` (monigotes, fuera del cuadro del sistema) con los casos que `uses` (usan), y `useCases` (elipses) que `includes` (incluyen) o `extends` (extienden) a otros; `parent` marca una generalización entre actores o entre casos de uso. El título `system` dibuja el cuadro alrededor de los casos de uso. Una autorrelación, un ciclo de `parent` y un par incluido y extendido a la vez son errores; un caso de uso que nadie usa, una advertencia. `trazo check` lo valida y `trazo example use-case` imprime una tienda en línea. `trazo make` dibuja los actores en columnas junto al cuadro (`side` izquierda o derecha) con líneas simples a sus casos de uso, flechas punteadas con las etiquetas «include» y «extend», y triángulos huecos para la generalización.

```sh
trazo example use-case
trazo schema use-case
```
