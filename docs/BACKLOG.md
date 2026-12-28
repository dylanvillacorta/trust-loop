# Backlog — TrustLoop

Un solo sprint. Cada ítem se marca `[x]` en la misma rama que lo integra a `develop`. Con todos los ítems completados se
prepara el release sin preguntar (reglas globales `agent-rules` §3); solo su publicación espera aprobación (G1).

Fuente funcional y técnica: [`docs/SPECIFICATION.md`](SPECIFICATION.md). Ante una duda de flujo, manda el
[wireframe](wireframe/wireframe-trustloop.html) salvo donde el diseño oficial lo cambia.

La estética visual oficial del diseñador (tablero de Figma [`docs/diseno/README.md`](diseno/README.md), paleta, tipografía local `Nunito Sans` e `Inter`, logotipo, íconos e ilustraciones de los compañeros) ya está definida y sirve de referencia para toda la interfaz.

---

## Sprint 1 → v0.1.0

Las olas se ejecutan en orden. Los ítems de una misma ola pueden ir en paralelo porque sus fronteras no se cruzan.

### Ola 1 — Base

- [x] **B0 · Diseño oficial, especificación alineada y backlog.** Incorporación de las 26 pantallas de Figma en
  `docs/diseno/`, recursos gráficos y fuentes locales en `src/renderer/assets/`, alineación de
  `docs/SPECIFICATION.md` y `AGENTS.md`, y creación de este backlog.
- [x] **B1 · Scaffold.** `package.json` con las dependencias aprobadas de la sección 2 y scripts de la sección 12,
  `pnpm-lock.yaml`, `tsconfig.json`, configs de `vite`, `electron-builder.yml`, `.gitignore`, `electron/main.ts` y
  `electron/preload.ts` mínimos con la seguridad de la sección 11, `src/shared/types.ts`, `ipcChannels.ts`,
  `partners.ts`, `styles.ts` y `payoffs.ts` completos, `src/renderer/main.tsx` y `App.tsx` mínimos, tokens CSS del diseño
  con las fuentes locales, `src/logic/profileName.ts` con tests y un test de humo (reutilizando la base de TheirView).
  *Acepta:* `pnpm install`, `pnpm typecheck`, `pnpm test` y `pnpm build` en verde; `pnpm dev` abre la ventana sin
  errores.

### Ola 2 — Núcleo (paralelo)

- [x] **B2 · Persistencia e IPC.** Frontera: `electron/storage/`, `electron/ipcValidation.ts`, handlers en
  `electron/main.ts`, `electron/preload.ts`, `tests/storage/`.
  *Acepta:* tests con carpeta temporal en los tres escenarios, aislamiento entre perfiles, argumentos inválidos rechazados.
- [x] **B3 · Lógica pura.** Frontera: `src/logic/` salvo `profileName.ts`, `src/shared/feedbackTexts.ts`, `tests/logic/`:
  `createMatch`, `payoff`, `partnerDecision`, `resolveRound`, `computeMetrics`, `selectFeedback`, `getResumeState`,
  `getStartDestination`.
  *Acepta:* cada regla de la sección 5 cubierta por tests deterministas.

### Ola 3 — Interfaz base y navegación

- [x] **B4 · Interfaz base y navegación.** Frontera: `src/renderer/` salvo `GameScreen`, audio y la vista previa de
  ajustes. Componentes reutilizables, hook de estado sobre `window.trustLoopApi` y las pantallas `SPLASH`,
  `USER_SELECT`, `MENU`, `GUIDE`, `SETTINGS` (sin vista previa), `RECORDS`, `PRE`, `POST` y `FEEDBACK` según el diseño
  oficial.
  *Acepta:* navegación completa sin callejones sin salida, teclado completo, ajustes aplicados al instante.

### Ola 4 — Juego y vista previa (paralelo)

- [x] **B5 · Pantalla GAME y sonido.** Frontera: `src/renderer/screens/GameScreen*`, `src/renderer/audio/`,
  `tests/renderer/` del juego.
  *Acepta:* partida completa (6 encuentros, 33 rondas) jugable con mouse y teclado (`C`/`P`, `Enter`/`Espacio`); cerrar a
  mitad de partida y reabrir ofrece `Continuar` en el punto exacto.
- [x] **B6 · Vista previa de ajustes.** Frontera: `src/renderer/components/SettingsPreview*` y su uso en
  `SettingsScreen`.
  *Acepta:* alto contraste, tamaño de texto y fase `decide` se ven al instante en la vista previa.

### Ola 5 — Cierre

- [x] **B7 · Capturas programáticas** (`scripts/capture-screenshots*`, `docs/capturas/`).
  *Acepta:* `pnpm docs:screenshots` genera todas las pantallas y estados de la sección 13 sin tocar la carpeta real.
- [x] **B8 · Empaquetado** (`electron-builder.yml`, `build/`, `tests/packaging/`). Ícono de aplicación derivado del símbolo
  infinito oficial (`src/renderer/assets/logo/infinity.svg`).
  *Acepta:* `pnpm dist` genera instalador por usuario y portable con el ícono oficial, sin administrador y con la misma
  carpeta de datos.
- [x] **B9 · QA integral.** Recorrer los criterios de aceptación de la sección 14 sobre la app empaquetada en los tres
  escenarios de datos, compararla con `docs/diseno/` y corregir.
  *Acepta:* todos los criterios de la sección 14 cumplidos con evidencia.

---

## Marca → v0.3.0

- [ ] **C1 · Isologo apilado e ícono.** Frontera: `src/renderer/assets/logo/`, `BrandLogo.tsx`, sus estilos y tokens,
  `scripts/`, `build/`, `package.json` (solo el script `check:brand`), `tests/`, `docs/capturas/` y
  `docs/diseno/logo-portada.png`.
  *Acepta:* se cumplen las secciones Isologo y Control del isologo de [`docs/diseno/README.md`](diseno/README.md#isologo);
  las pruebas demuestran que un logo distinto del aprobado, con otro nombre o copiado a la vez en todos los documentos
  hace fallar el control.
- [ ] **C2 · Documentos de cliente al día (v0.3.0).** Frontera: `docs/documentacion-cliente/` (submódulos, rama `trust-loop`).
  Se hace en la rama del release.
  *Acepta:* los tres documentos llevan el logo de portada, las figuras, el código y la versión `0.3.0`; compilan sin
  errores, la portada se revisó en el PDF, `verificacion.md` está actualizado y `pnpm check:brand --release` termina en verde.
