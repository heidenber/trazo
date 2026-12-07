[English](README.md) | Español

<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/heidenber/trazo/main/docs/logo/trazo-horizontal-reversed.svg">
    <img alt="trazo" src="https://raw.githubusercontent.com/heidenber/trazo/main/docs/logo/trazo-horizontal.svg" height="56">
  </picture>
</h1>

[![CI](https://github.com/heidenber/trazo/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/heidenber/trazo/actions/workflows/ci.yml) [![npm](https://img.shields.io/npm/v/@heidenber/trazo)](https://www.npmjs.com/package/@heidenber/trazo)

<p align="center"><img src="https://raw.githubusercontent.com/heidenber/trazo/main/docs/trazo-banner-es.gif" width="720" alt="Demo de trazo: un agente escribe platform.json, luego trazo acomoda el diagrama de arquitectura y el visor hace zoom y desplazamiento"></p>

<p align="center"><strong>Escribe JSON, obtén un diagrama listo.</strong></p>

<p align="center">Pídele un diagrama a un agente y ubicará cada caja a mano: texto superpuesto, flechas que cruzan nodos.<br><strong>Tú dices qué hay; trazo decide dónde va cada cosa.</strong></p>

<p align="center"><sub>Mismo JSON, mismo diagrama · Un único HTML autocontenido · Sin servidor ni red · Exporta PNG, SVG y PDF</sub></p>

![Diagrama entidad-relación generado por trazo, con tablas, columnas y claves foráneas](https://raw.githubusercontent.com/heidenber/trazo/main/docs/erd-light.png)

## Inicio rápido

Necesitas un agente que pueda ejecutar comandos, como Claude Code, Codex, Pi, Cursor, Cline, Copilot CLI, Gemini CLI u OpenCode.

1. Instala trazo. Ejecuta esto en una terminal (necesita [Node.js](https://nodejs.org) 22 o superior):

   ```sh
   npm i -g @heidenber/trazo
   ```

2. Opcional: instala la skill, que le explica a tu agente cómo usar bien trazo. Ejecuta `trazo skill install --agent claude` (o `pi`, `codex`, `cursor`, `cline`, `copilot`, `gemini`, `opencode`; consulta [Skill para agentes](#skill-para-agentes)) o pídeselo a tu agente:

   > Instala la skill de trazo para ti, siguiendo https://github.com/heidenber/trazo/blob/main/README_ES.md#skill-para-agentes

3. Pide un diagrama a tu agente, por ejemplo:

   > Usa trazo para dibujar la arquitectura de este proyecto. Ejecuta `trazo example architecture` para ver el formato, escribe el JSON, ejecuta `trazo make` y dime dónde quedó el archivo HTML.

   Abre el archivo HTML en el navegador. Para cambiar el diagrama, vuelve a pedírselo al agente.

Los otros tipos son `workflow`, `erd`, `sequence`, `chen`, `state`, `class`, `component`, `deployment`, `use-case` y `package` (ver [Tipos de diagrama](#tipos-de-diagrama)).

## Demo

`demo.json`:

```json
{
  "type": "architecture",
  "title": "Orders",
  "nodes": [{ "id": "web", "kind": "client" }, { "id": "api" }, { "id": "db", "kind": "database" }],
  "edges": ["web -> api: HTTPS", "api -> db: SQL"]
}
```

```sh
trazo make demo.json
```

![El diagrama de la demo: web, api y db conectados de izquierda a derecha con flechas HTTPS y SQL](https://raw.githubusercontent.com/heidenber/trazo/main/docs/demo-light.png)

Esto escribe `demo.html` junto al archivo de entrada e imprime su ruta. Ábrelo en el navegador: puedes mover y hacer zoom (la barra muestra el nivel de zoom; también funcionan `+`, `-` y `0`), pasar el cursor sobre un nodo (o enfocarlo con el teclado) para ver una tarjeta con su tipo, su nota completa, su origen y sus conexiones (un clic la fija, Esc la cierra), buscar nodos por etiqueta o nota con `/` moverte con el minimapa y ver el sentido del flujo con el botón Flow (esferas sobre cada arista en workflow, arquitectura y secuencia; activo por defecto, apagado con movimiento reducido, nunca en exportaciones ni impresión). La nota de un nodo también se muestra bajo su etiqueta, hasta tres líneas. El menú de temas cambia entre los cuatro temas dentro de la página y el menú Export ofrece PNG (1x, 2x o transparente), SVG, PDF con el diálogo de impresión (imprime solo el diagrama), variantes en blanco y negro de PNG, SVG y PDF para cualquier tipo de diagrama (tinta sobre blanco, sin tintes, con guiones y líneas dobles) y copiar como PNG, SVG o JSON. Las exportaciones usan el tema que estás viendo. Copiar una imagen necesita acceso al portapapeles, que algunos navegadores bloquean en páginas abiertas desde un archivo; el menú lo avisa y puedes descargarla en su lugar. "Copy JSON source" funciona cuando la entrada pesa como máximo 64 KB, porque la página la incrusta como JSON. No necesita servidor ni realiza solicitudes de red. Al pie de la página hay un enlace discreto "Made with trazo"; los archivos exportados, el minimapa y la barra no forman parte del diagrama que exportas o imprimes.

## ¿Por qué no pedirle el diagrama directamente al agente?

Puede dibujarlo, pero tiene que ubicar él mismo cada caja, flecha y etiqueta. En nuestro benchmark:

- **SVG escrito a mano:** 20 de 24 diagramas tenían texto superpuesto, etiquetas fuera de sus cajas o aristas que cruzaban nodos. También fue la opción de mayor costo en tokens: el agente escribe todo el dibujo como tokens de salida, los más caros.
- **Mermaid:** es más barato, pero 7 de 24 de sus diagramas tenían defectos de layout.
- **trazo:** el agente solo dice qué hay en el sistema; trazo hace el layout, valida la entrada y genera siempre el mismo HTML. Ningún defecto de layout en 46 ejecuciones, válido al primer intento.

Detalles: [bench/README.md](bench/README.md#baseline-trazo-vs-hand-written-svg-vs-mermaid)

## Cuándo usarlo

trazo hace una sola cosa: un agente (o tú) describe el diagrama, y el código lo acomoda.

- La entrada no tiene coordenadas, tamaños ni estilos, así que hay poco para leer y poco que pueda fallar. Antes de escribir un diagrama, un agente lee `trazo schema` y `trazo example` de ese tipo: unos 700 tokens, unos 1.100 con la skill (estimado como caracteres / 4).
- Los errores nombran la ruta exacta dentro del JSON y traen una pista, así que un agente puede corregir su entrada a partir del mensaje. En las ejecuciones de agentes registradas, Claude Sonnet 5.5 obtuvo un diagrama válido en el primer `make` en todas las ejecuciones y Claude Haiku 4.5 en el 92 a 96%; todas terminaron con un diagrama válido.
- El mismo JSON siempre da el mismo HTML, byte por byte, sin navegador y sin red.
- Las claves foráneas del ERD apuntan a columnas, no solo a tablas. Los ERD con dos o más tablas también incluyen un overview colapsable dentro del SVG con conteos, relaciones clave e índice de tablas; las exportaciones conservan su estado expandido o colapsado.

Números y método: [bench/README.md](bench/README.md). En el mismo benchmark (Codex, gpt-6-luna, 8 tareas, 3 ejecuciones cada una): el costo en tokens de Mermaid fue entre un 35 y un 40% menor que el de trazo (con la salida ponderada entre 4 y 8 veces la entrada y la entrada en caché a un décimo; ver la sección de costo en tokens), y 5 de 24 ejecuciones de Mermaid necesitaron una corrección tras un error de sintaxis.

Lo que no hace:

- Solo los [tipos de diagrama soportados](#tipos-de-diagrama), no un lienzo libre. Mermaid, PlantUML y D2 cubren más clases de diagrama.
- No se renderiza dentro de Markdown. GitHub, GitLab y muchos editores muestran bloques de Mermaid directamente; con trazo abres el HTML o exportas SVG o PNG desde ahí.
- No se edita en la salida: cambias el JSON y vuelves a ejecutar `make`.
- No importa Mermaid, no trae íconos de nube ni de marcas, no genera páginas explicativas ni revisa el resultado en un navegador.

Las skills de diagramas para agentes más grandes hacen más de esto. trazo lo cambia por menos para leer y un layout que no depende del modelo.

## Instalación

Node 22 o superior:

```sh
npm i -g @heidenber/trazo
```

Esto instala el comando `trazo`. Para usar trazo como librería en un proyecto, ejecuta `npm i @heidenber/trazo` en su lugar.

Para instalarlo desde el código fuente:

```sh
git clone https://github.com/heidenber/trazo
cd trazo
npm ci
npm run build
npm i -g .
```

## Comandos

| Comando | Qué hace |
|---|---|
| `trazo make <input> [-o, --out <file>] [--theme light\|dark\|lagoon\|dusk] [--json]` | Valida, acomoda y escribe un HTML autocontenido. |
| `trazo check <input> [--json]` | Solo valida; no escribe nada. |
| `trazo schema <type>` | Imprime la referencia compacta de campos de un tipo de diagrama. |
| `trazo example <type>` | Imprime un diagrama de ejemplo completo, entrada válida para `make`. |
| `trazo doctor [--json]` | Revisa Node, `.trazo.json`, el contraste de los temas y las copias instaladas de la skill en las 16 rutas de agentes; solo lectura, sin red. Sale con 1 solo si una revisión falla. |
| `trazo skill install --agent claude\|pi\|codex\|cursor\|cline\|copilot\|gemini\|opencode [--scope user\|project]` | Instala la skill de trazo para un agente, en tu directorio personal por defecto o en el proyecto actual con `--scope project`; si ya existe una copia, se actualiza. |

`<input>` es un archivo JSON, o `-` para leer de stdin. `<type>` es `architecture`, `workflow`, `erd`, `sequence`, `chen`, `state`, `class`, `component`, `deployment`, `use-case` o `package`. Sin `-o`, `make` escribe `<input>` con extensión `.html`; con `-o -`, o cuando `<input>` es `-` y no hay `-o`, escribe el HTML en stdout. `--json` imprime una línea JSON en lugar de texto plano y cubre los resultados (`make`, `check`); los errores de uso (salida 2) son siempre texto plano en stderr.

Cuatro temas: `light` y `dark`, más `lagoon` (claro, turquesa) y `dusk` (oscuro, violeta). Se eligen con el campo JSON `theme` o con `--theme`; el botón de la página alterna entre el tema claro y el oscuro de cada par.

Configuración del proyecto: `make` y `check` leen `.trazo.json` solo en el directorio actual (sin buscar en carpetas superiores). Ambas claves son opcionales y no se acepta nada más: `{"theme": "dusk", "themes": {"dusk": {"accent": "#8a5cf6"}}}`. `theme` es el tema por defecto de los diagramas que no definen uno; el orden es `--theme`, el `theme` del diagrama, `.trazo.json`, `light`. `themes` cambia los roles `accent`, `bg`, `surface`, `text` y `muted` (`#rrggbb`) de un tema incluido; un color que no cumple el contraste WCAG AA es un error. Un archivo inválido hace que `make` y `check` terminen con código 2 y un mensaje de una línea que nombra `.trazo.json`; no se escribe nada.

Los nodos son tarjetas suaves con un ícono sobre una pastilla del color del tipo (inicio, fin y decisión llevan relleno y borde teñidos), y las aristas son redondeadas y se colorean por estilo (sync azul, async violeta, data verde azulado, reply gris) en todos los temas; nunca escribes colores en el JSON. Una leyenda bajo el diagrama, dentro del SVG para que las exportaciones PNG y SVG la conserven, nombra los tipos y estilos que usa el diagrama; se omite cuando solo hay un tipo y un estilo.

Códigos de salida: 0 correcto, 1 entrada inválida, 2 error de uso, 3 error interno.

```sh
trazo example erd | trazo make - -o erd.html
```

## Tipos de diagrama

- `architecture`: servicios, almacenes, colas y personas, agrupados en cajas. `trazo example architecture`
- `workflow`: pasos y decisiones, opcionalmente en carriles. `trazo example workflow`
- `erd`: tablas, columnas y claves foráneas, con terminaciones de pata de gallo; los ERD de varias tablas agregan un overview con índice de tablas. `trazo example erd`
- `sequence`: mensajes entre participantes, con notas y fragmentos `alt`, `opt` y `loop`. `trazo example sequence`
- `chen`: diagramas entidad-relación de Chen para enseñar: entidades y entidades débiles, atributos (clave, clave parcial, multivaluado, derivado, compuesto), relaciones binarias con cardinalidad 1, N y M y participación total o parcial. Las relaciones ternarias se rechazan por ahora. Los atributos de cada entidad van en una columna a su lado, cada línea termina exactamente sobre el contorno de sus figuras y debajo del diagrama se dibuja una leyenda de la notación (en inglés). Como el ERD, no tiene animación de flujo. `trazo example chen` imprime el ejemplo Universidad.
- `state`: diagramas de estados UML, notación básica: estados, un estado inicial y uno final, y transiciones con la etiqueta de un evento (también autotransiciones). Los estados compuestos, los pseudoestados de historia y de decisión y las regiones se rechazan por ahora. `trazo check` lo valida y `trazo example state` imprime un pedido de compra. `trazo make` lo dibuja como un riel: el camino feliz (la cadena más larga de estados ordinarios desde el inicial) es una fila gruesa de izquierda a derecha, las transiciones que vuelven a él van por arriba y las de cancelación y fallo por abajo, punteadas, con los estados de excepción teñidos del color de fallo; el nombre del evento va sobre la línea y una autotransición es un lazo sobre su estado. Debajo del diagrama se dibuja una leyenda (en inglés) de los elementos usados, y el visor no tiene el interruptor Flow.
- `class`: diagramas de clases UML, notación básica: clases con atributos y métodos escritos como cadenas UML (`"+ id: UUID"`, `"- total(): Money"`), los estereotipos `abstract`, `interface` y `enum`, y relaciones escritas en una línea (`"Order 1 *-- 1..* OrderLine : has"`): asociación, asociación dirigida, composición, agregación, generalización, realización y dependencia, con multiplicidades y etiqueta opcionales. No admite paquetes, genéricos ni clases anidadas. `trazo check` lo valida y `trazo example class` imprime una tienda en línea. `trazo make` lo dibuja con las clases en capas de izquierda a derecha (cada jerarquía es un grupo pequeño en su borde): una caja por clase con nombre, atributos y métodos, teñida según su tipo, y líneas cuyos extremos y marcadores quedan exactamente sobre el borde de las clases (triángulo hueco para generalización y realización, rombo lleno o hueco para composición y agregación, flecha abierta para asociación dirigida y dependencia), con multiplicidades y etiquetas junto a los extremos. Debajo del diagrama se dibuja una leyenda de los tipos y relaciones usados (en inglés) y, como el ERD, no tiene animación Flow.
- `component`: diagramas de componentes UML, notación básica: componentes con las interfaces que `provides` (ofrece) y `requires` (necesita), por nombre, y `links` simples para otras dependencias. Cada interfaz requerida se dibuja como una línea desde quien la necesita hasta el único componente que la ofrece; las interfaces aparecen como bolas (ofrecidas, borde izquierdo) y sockets (requeridas, borde derecho). Una interfaz con dos proveedores es un error; una que nadie ofrece, una advertencia. `trazo check` lo valida y `trazo example component` imprime un módulo de pedidos. `trazo make` lo dibuja de izquierda a derecha con los grupos como límites.
- `deployment`: diagramas de despliegue UML: nodos de `kind` `device` o `executionEnvironment`, anidados con `children`, los `artifacts` desplegados en cada nodo hoja (una fila cada uno) y `links` como caminos de comunicación con el protocolo como etiqueta. Un contenedor se dibuja como una caja con el ícono de su tipo y el título en una franja superior; un link puede terminar en un contenedor. Poner artifacts en un nodo con hijos, o un device dentro de un execution environment, son errores. `trazo check` lo valida y `trazo example deployment` imprime una plataforma de pedidos. `trazo make` lo dibuja de arriba hacia abajo por defecto, o de izquierda a derecha con `"direction": "right"`.
- `use-case`: diagramas de casos de uso UML: `actors` (monigotes, fuera del cuadro del sistema) con los casos que `uses` (usan), y `useCases` (elipses) que `includes` (incluyen) o `extends` (extienden) a otros; `parent` marca una generalización entre actores o entre casos de uso. El título `system` dibuja el cuadro alrededor de los casos de uso. Una autorrelación, un ciclo de `parent` y un par incluido y extendido a la vez son errores; un caso de uso que nadie usa, una advertencia. `trazo check` lo valida y `trazo example use-case` imprime una tienda en línea. `trazo make` dibuja los actores en columnas junto al cuadro (`side` izquierda o derecha) con líneas simples a sus casos de uso, flechas punteadas con las etiquetas «include» y «extend», y triángulos huecos para la generalización.
- `package`: diagramas de paquetes UML: `packages` dibujados como carpetas con una pestaña de nombre, anidados con `children`, los `elements` que contienen (una fila cada uno, en paquetes sin hijos) y las dependencias entre paquetes: `dependsOn` como flecha punteada, `imports`, `accesses` y `merges` como la misma flecha con las etiquetas «import», «access» y «merge». Un paquete que depende de sí mismo, de su padre o de uno de sus hijos, y un par con dos tipos de dependencia, son errores; paquetes que dependen entre sí en ciclo, una advertencia. `trazo check` lo valida y `trazo example package` imprime los módulos de una tienda. `trazo make` lo dibuja de arriba hacia abajo por defecto, o de izquierda a derecha con `"direction": "right"`.

`trazo schema <type>` imprime los campos de cada tipo en unas 40 líneas.

Los ejemplos incluidos (`trazo example <type>`) tal como los dibuja trazo; el ERD es la imagen del principio. Haz clic en uno para verlo en tamaño completo.

<p align="center"><a href="https://github.com/heidenber/trazo/blob/main/docs/architecture-light.png"><img src="https://raw.githubusercontent.com/heidenber/trazo/main/docs/architecture-light.png" width="100%" alt="Ejemplo de arquitectura: una tienda de impresión de fotos con storefront, API gateway, servicios de backend, almacenes de datos y proveedores externos"></a></p>
<p align="center"><a href="https://github.com/heidenber/trazo/blob/main/docs/workflow-light.png"><img src="https://raw.githubusercontent.com/heidenber/trazo/main/docs/workflow-light.png" width="100%" alt="Ejemplo de workflow: una solicitud de compra que pasa por los carriles Requester, Procurement y Finance, con decisiones y un reintento"></a></p>
<p align="center"><a href="https://github.com/heidenber/trazo/blob/main/docs/sequence-light.png"><img src="https://raw.githubusercontent.com/heidenber/trazo/main/docs/sequence-light.png" width="600" alt="Ejemplo de secuencia: un checkout entre comprador, storefront, API de pedidos, inventario y proveedor de pago, con fragmentos alt y loop"></a></p>
<p align="center"><a href="https://github.com/heidenber/trazo/blob/main/docs/chen-light.png"><img src="https://raw.githubusercontent.com/heidenber/trazo/main/docs/chen-light.png" width="100%" alt="Ejemplo de Chen: una universidad con estudiantes, secciones, cursos, profesores y departamentos, sus columnas de atributos, rombos de relación y líneas dobles de participación total"></a></p>
<p align="center"><a href="https://github.com/heidenber/trazo/blob/main/docs/state-light.png"><img src="https://raw.githubusercontent.com/heidenber/trazo/main/docs/state-light.png" width="100%" alt="Ejemplo de estados: un pedido de compra cuyo camino feliz va de Draft a Delivered en una fila, con Rejected arriba, Cancelled abajo en rojo punteado y una leyenda"></a></p>
<p align="center"><a href="https://github.com/heidenber/trazo/blob/main/docs/class-light.png"><img src="https://raw.githubusercontent.com/heidenber/trazo/main/docs/class-light.png" width="100%" alt="Ejemplo de clases: una tienda en línea con Person, Customer, Order, OrderLine, Product, la interfaz Payment con dos implementaciones y el enum OrderStatus, con triángulos huecos, rombos, una flecha abierta, multiplicidades y una leyenda"></a></p>

## Skill para agentes

`skill/` trae una skill corta que le indica al agente que lea el código antes de dibujar y dibuje solo lo que encontró, cite cada parte en `source`, parta de `trazo example`, valide el JSON y corrija los errores a partir de los mensajes. trazo nunca la instala por su cuenta (no hay postinstall). Después de instalar el paquete de forma global, ejecuta un comando para tu agente, en cualquier terminal:

```sh
trazo skill install --agent claude                   # user: ~/.claude/skills/trazo/SKILL.md
trazo skill install --agent cursor --scope project   # project: ./.cursor/skills/trazo/SKILL.md
```

Sin `--scope` instala para el usuario (`--scope user`); `--scope project` instala bajo el directorio actual. Muestra `installed <ruta>`, o `updated <ruta>` si ya había una copia anterior; vuelve a ejecutarlo después de actualizar trazo. trazo solo copia el archivo a esa ubicación; no promete que todas las versiones de un agente la carguen, así que compruébala con la versión que uses en su documentación:

| agente | ruta de usuario | ruta de proyecto | documentación oficial |
|---|---|---|---|
| `claude` | `~/.claude/skills/trazo/` | `.claude/skills/trazo/` | https://code.claude.com/docs/en/skills |
| `pi` | `~/.pi/agent/skills/trazo/` | `.pi/skills/trazo/` | https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/skills.md |
| `codex` | `~/.agents/skills/trazo/` | `.agents/skills/trazo/` | https://developers.openai.com/codex/skills |
| `cursor` | `~/.cursor/skills/trazo/` | `.cursor/skills/trazo/` | https://cursor.com/docs/context/skills |
| `cline` | `~/.cline/skills/trazo/` | `.cline/skills/trazo/` | https://docs.cline.bot/customization/skills |
| `copilot` | `~/.copilot/skills/trazo/` | `.github/skills/trazo/` | https://docs.github.com/en/copilot/concepts/agents/about-agent-skills |
| `gemini` | `~/.gemini/skills/trazo/` | `.gemini/skills/trazo/` | https://geminicli.com/docs/cli/skills/ |
| `opencode` | `~/.config/opencode/skills/trazo/` | `.opencode/skills/trazo/` | https://opencode.ai/docs/skills/ |

La ruta de proyecto de `pi` (`.pi/skills`) sale de la documentación de configuración de Pi (docs/configuration.md en el paquete instalado), no de la página enlazada. Varios agentes también leen `.claude/skills` o `.agents/skills` (por ejemplo Cursor, Cline, Copilot, Gemini, OpenCode, Pi y Codex): instala para un solo agente por ámbito, o la skill puede cargarse dos veces. `skill/AGENTS.md` conserva el mismo texto como bloque de `AGENTS.md` para versiones de Codex sin skills.

## Librería

```js
import { check, make } from "@heidenber/trazo";

const result = check(jsonTextOrObject);
// { ok: boolean, issues: Issue[] }

const made = await make(jsonTextOrObject, { theme: "dark" });
// { ok, issues, html?: string }  html solo viene cuando ok es true
```

Las dos aceptan texto JSON o un objeto ya parseado. `make` también devuelve en `issues` los avisos de geometría.

La parte estable de un `Issue` es `severity`, `code`, `path` y `hint`. El texto de `message` puede cambiar entre versiones, así que no lo uses para comparar.
Consulta la [lista de códigos de validación](docs/issue-codes.md) (en inglés).

## Rendimiento

El costo de lectura, el tiempo de generación y el tamaño de la salida los mide un script de este repositorio. En [bench/README.md](bench/README.md) está qué se mide, cómo ejecutarlo y los resultados registrados.

## Desarrollo

```sh
npm test            # tests unitarios y de CLI
npm run gen:check   # los archivos generados están al día
npm run bench       # benchmark determinista (requiere npm run build)
```

¿Quieres ayudar? Lee [CONTRIBUTING.md](CONTRIBUTING.md) (en inglés) y busca los issues con la etiqueta [good first issue](https://github.com/heidenber/trazo/labels/good%20first%20issue).

## Licencia

trazo se distribuye bajo la Apache License 2.0. Copyright 2026 Heidenber Palacio Garzón. Ver LICENSE y NOTICE.

Material de terceros:
- Íconos Lucide: ISC License. Íconos derivados de Feather: MIT License.
- Tipografía Inter: SIL Open Font License 1.1.
- elkjs: Eclipse Public License 2.0.
- zod: MIT License.

Versiones y textos completos: THIRD_PARTY_NOTICES.md.
