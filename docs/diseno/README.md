# Diseño oficial — TrustLoop

Referencia visual aprobada proveniente del tablero de Figma **TrustLoop** (26 pantallas a 1920×1080 en `01.png`–`26.png`).

## Mapa de pantallas (`01.png`–`26.png`)

| Captura | Pantalla / Estado |
| :--- | :--- |
| `01.png` | `SPLASH` (logotipo, barra de carga, *Cargando perfiles y ajustes de este equipo...*) |
| `02.png`–`03.png` | `USER_SELECT` (perfiles locales con botón `Continuar` y eliminar por perfil, panel *Ingresar o crear perfil*, `Crear perfil` en el pie, y diálogo *Eliminar perfil*) |
| `04.png`–`05.png` | `MENU` (con partida en curso: *Compañero 3 de 6 · Ronda 4*, y sin partida en curso; botones circulares `Continuar`, `Jugar`, `Ver avance`, `Ajustes`; aviso no clínico al pie) |
| `06.png` | `SETTINGS` (ajustes y vista previa en vivo de la fase `decide`) |
| `07.png`–`08.png` | `RECORDS` (*Resumen de partidas* con 4 tarjetas, *Historial de partidas*, y detalle por compañero con botón `Ver retroalimentación`) |
| `09.png`–`11.png` | `GUIDE` (pasos 1, 2 y 3) |
| `12.png` | Diálogo modal *Empezar una partida nueva* (`Descartar y empezar`) |
| `13.png` | `PRE` (autorreporte inicial Likert 1–5) |
| `14.png`–`15.png` | `GAME` `intro` (Bloque 1: *Ahora juegas con Bruno*; Bloque 2: aviso de estilos más difíciles) |
| `16.png`, `22.png`, `24.png` | `GAME` `decide` (`Cooperar (C)` y `Protegerme (P)`, historial lateral y tabla de puntos) |
| `17.png`–`20.png` | `GAME` `result` (ambos cooperan; cooperaste y el otro se protegió; te protegiste y el otro cooperó; ambos se protegieron en Bloque 2, 5 rondas) |
| `21.png` | `GAME` `guess` (*¿Cómo crees que juega Bruno?*, 6 estilos y *No estoy seguro*) |
| `23.png` | `POST` (autorreporte final Likert 1–5) |
| `25.png` | `FEEDBACK` vista completa (*Así fue tu partida*, 5 tarjetas, 4 mensajes, tabla por compañero, detalle por ronda desplegable) |
| `26.png` | `FEEDBACK` vista de resumen previa (2 tarjetas —Nivel de cooperación y Respuesta ante una traición— y mensaje de cooperación; variante con cooperación baja y sin traiciones con respuesta) |

## Paleta oficial

| Token | Hex | Uso principal |
| :--- | :--- | :--- |
| Navy principal | `#192C52` | Cabecera y pie, texto principal |
| Fondo principal | `#F4F7FF` / `#F6F9FF` | Fondo general de la aplicación |
| Superficie | `#FFFFFF` | Tarjetas, paneles, tablas y diálogos |
| Superficie suave | `#DFE6F6` / `#DDE6FC` / `#E3EAFA` / `#ECF1FF` / `#DFE8FF` | Contenedores suaves, paneles de apoyo y cabeceras de tabla |
| Texto secundario | `#586782` | Subtítulos, etiquetas secundarias y notas |
| Primario azul | `#365CF4` | Botones primarios (`Siguiente`, `Empezar a jugar`, `Cambiar usuario`) y selección Likert |
| Barra de carga | `#8AA1FF` | Indicador de progreso en `SPLASH` |
| Teal Cooperar | `#21CFB3` | Botón `Cooperar`, símbolo infinito del isologo e insignia `DURANTE` |
| Teal oscuro | `#087F73` | Puntuación del compañero en resultados y tablas |
| Violeta Protegerme | `#7A5AF8` | Botón `Protegerme` e insignia `AL FINAL` |
| Coral peligro / retorno | `#FF5757` / `#FF3C3C` | `Volver al menú`, `Pausar y salir` y `Eliminar perfil` |
| Rojo descartar | `#D7433D` | Confirmación destructiva `Descartar y empezar` |
| Violeta logotipo | `#6B44D5` | Letras del isologo |
| Rosa crear perfil | `#CB6CE6` | Botón `Crear perfil` en `USER_SELECT` |
| Salmón avance | `#FF8A73` | Insignia `FIN DE ENCUENTRO` y acento de `Ver avance` |
| Círculos del menú | `#FFE88D` / `#FFDE59` · `#8AE6D7` · `#FF8A73` · `#CAADFF` | Tarjetas circulares `Continuar`, `Jugar`, `Ver avance` y `Ajustes` |
| Tarjetas de Ver avance | `#FFBD59` · `#FF751F` | Acentos de tarjetas resumen en `RECORDS` |

## Tipografía oficial

- **Principal:** `Nunito Sans` (`400` Regular y `700` Bold), incluida localmente en `src/renderer/assets/fonts/` bajo licencia OFL.
- **Complementaria:** `Inter` (`800` ExtraBold y `900` Black), incluida localmente en `src/renderer/assets/fonts/` bajo licencia OFL para los botones grandes `Cooperar` / `Protegerme` y cifras destacadas. *(Nota: el diseño de Figma usa `Anton` en las cifras grandes de `Ver avance`; en la implementación se sustituye por `Inter` ExtraBold para mantener solo las dos familias tipográficas aprobadas).*

## Isologo

Por decisión del usuario, el isologo es apilado: `Trust` arriba y `Loop` abajo. Reemplaza al de una sola línea que muestran
las capturas `01.png` a `26.png`; en este punto esta sección manda sobre ellas.

- **Originales aprobados:** `docs/diseno/marca/logo.svg` (isologo, sin fondo) y `docs/diseno/marca/icono.svg` (el mismo
  isologo dentro de un cuadrado claro de esquinas redondeadas). No se redibujan ni se recortan de Figma o de una captura.
- **Dentro de la app:** `SPLASH` y `MENU` muestran el isologo sin cuadrado, como una sola imagen, siempre con su proporción
  original y con el nombre accesible `TrustLoop`. Es el mismo en alto contraste. Cabe sin recortes ni solaparse con otros
  elementos en la ventana mínima y con texto grande.
- **Ícono de la aplicación:** solo aquí se usa el cuadrado. Todos los tamaños de `build/icon.png` y `build/icon.ico` salen
  de `icono.svg`, con esquinas transparentes.
- El símbolo infinito no se usa solo como marca: `infinity.svg` deja de existir.

### Control del isologo

- **Portada de los documentos:** `docs/diseno/logo-portada.png` se genera desde `logo.svg` con `pnpm docs:screenshots`, con
  fondo transparente, la proporción original y al menos 1500 px de ancho. Los tres documentos usan una copia idéntica.
- **Cambios de marca:** los archivos aprobados quedan registrados por su huella (SHA-256, sin depender del tipo de salto de
  línea en los SVG). Cambiarlos exige mostrar la imagen al usuario, obtener su aprobación y actualizar la huella en el
  mismo commit.
- **`pnpm check:brand`** comprueba, sin modificar nada, y termina con error indicando cada archivo que falle:
  1. `marca/logo.svg`, `marca/icono.svg`, `logo-portada.png`, `build/icon.png` y `build/icon.ico` coinciden con las huellas
     aprobadas, y `src/renderer/assets/logo/logo.svg` es igual a `marca/logo.svg`.
  2. En los SVG de marca no hay imágenes, texto, fuentes ni archivos externos, y ningún trazo puede formar picos.
  3. Las únicas imágenes en `src/` son `logo.svg` y las de `assets/icons/` y `assets/partners/` listadas en el control, sin
     importar cómo se llame el archivo. Agregar otra exige sumarla a la lista en el mismo commit.
  4. En los documentos de cliente, `img/logo-portada.png` es idéntico a `docs/diseno/logo-portada.png`; cada figura
     `fig-NN-*.png` es idéntica a su captura de `docs/capturas/`; y el código que transcriben es igual al del repositorio.
     Si los submódulos no están descargados, avisa y omite este punto.
- **`pnpm check:brand --release`** exige además los submódulos descargados y comprueba que la app empaquetada en
  `release/win-unpacked` contiene como único isologo el aprobado. Es obligatorio antes de la Puerta de producción.
- Los puntos 1 a 3 también corren dentro de `pnpm test`.

## Recursos gráficos

| Recurso | Ubicación | Descripción |
| :--- | :--- | :--- |
| Ilustraciones de compañeros | `src/renderer/assets/partners/` | `alba.png`, `bruno.png`, `clara.png`, `dario.png`, `eva.png`, `fabian.png` (retratos circulares) |
| Íconos del menú | `src/renderer/assets/icons/` | `continuar.png`, `jugar.png`, `ver-avance.png`, `ajustes.png` |
| Isologo | `src/renderer/assets/logo/logo.svg` | `Trust` sobre `Loop`, con el infinito como las dos `o`. Copia idéntica de [`marca/logo.svg`](marca/logo.svg) |
| Ícono de la aplicación | `build/icon.png`, `build/icon.ico` | El isologo dentro de un cuadrado claro. Se genera desde [`marca/icono.svg`](marca/icono.svg) |
| Fuentes locales | `src/renderer/assets/fonts/` | `NunitoSans-Variable.ttf`, `Inter-Variable.ttf` y sus licencias `*-OFL.txt` |
