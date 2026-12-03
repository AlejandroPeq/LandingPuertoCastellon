# Puerto de Castellón · Smart Port — Landing de entrada

Pantalla única a tamaño completo, pensada para cargarse en un **iframe a pantalla completa
dentro de ArcGIS Hub** (la cabecera la pone Hub). Sin dependencias ni proceso de build.

```
index.html
conf.json              ← todo lo configurable (enlaces, textos, colores, partículas)
css/style.css
js/index.js            ← puerto de partículas, interacción y transición de salida
resources/
  images/              ← logo.svg, favicon.svg, grid.svg
  fonts/fonts.css      ← Sora, Inter, JetBrains Mono (Google Fonts o .woff2 locales)
```

## Qué hace

- El puerto (grúas, buque, contenedores, torre de control y aerogenerador) está **dibujado con partículas**
  que emergen del mar y se ensamblan al cargar.
- El cursor **dispersa** las partículas del puerto y **arrastra en espiral** la constelación del cielo;
  el mar ondula a su paso.
- **Clic** en cualquier punto libre → onda expansiva que empuja partículas y agita el mar.
- Al pasar sobre un botón → **remolino** de partículas y chispas orbitando a su alrededor; el botón es "magnético".
- Al pulsarlo → **salto warp** (las partículas salen disparadas) y se navega al destino.

## Enlaces (conf.json → `links`)

| Clave         | Uso |
|---------------|-----|
| `main.url`    | Visor principal (botón "Explorar Smart Port") |
| `apps.url`    | Sitio con el resto de aplicaciones |
| `*.target`    | `_top` (por defecto: sale del iframe y navega la página de Hub), `_blank` (pestaña nueva), `_self` (dentro del iframe) |

> Si el iframe de Hub lleva atributo `sandbox`, debe incluir `allow-top-navigation-by-user-activation`
> (o `allow-popups` si usas `_blank`) para que los enlaces puedan salir del marco.

## Resto de conf.json

| Bloque       | Qué controla |
|--------------|--------------|
| `content`    | Marca, antetítulo, título, subtítulo, pista de interacción, etiqueta lateral |
| `theme`      | Paleta completa (se vuelca a variables CSS y al canvas) |
| `particles`  | Constelación: nº, distancia de enlace, velocidad, tamaño, radio del cursor, fuerza de giro |
| `port`       | Densidad (`gap`, menor = más partículas), muelle/amortiguación, repulsión del cursor, reflejo, intervalo del haz de escaneo, velocidad del aerogenerador, animación de entrada |
| `sea`        | Filas, separación y amplitud de las olas |
| `ripple`     | Velocidad y fuerza de la onda al hacer clic |
| `transition` | Activar/desactivar la transición warp y su duración (ms) |

## Ejecutar en local

`conf.json` se lee con `fetch`, así que hay que servir la carpeta por HTTP
(con doble clic en `index.html` funciona, pero con los valores por defecto del JS y sin URLs):

```powershell
python -m http.server 5510
```
