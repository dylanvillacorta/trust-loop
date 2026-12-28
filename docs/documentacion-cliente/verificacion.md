# Verificación técnica — TrustLoop v0.3.0

Registro de la compilación, las pruebas automatizadas y la compilación documental de la versión `0.3.0`.

## 1. Verificación del código fuente (`trust-loop`)

Comandos ejecutados sobre el árbol actual (`0.3.0`):

| Verificación | Comando | Resultado | Detalle observado |
| :--- | :--- | :--- | :--- |
| Instalación de dependencias | `pnpm install --frozen-lockfile` | Correcto (código de salida `0`) | `Lockfile is up to date`; 394 paquetes instalados con `pnpm v10.28.1` en 6.4 s. |
| Tipos TypeScript | `pnpm typecheck` | Correcto (código de salida `0`) | `tsc --noEmit` y `tsc -p tsconfig.electron.json --noEmit` sin errores. |
| Pruebas automatizadas | `pnpm test` | Correcto (código de salida `0`) | Vitest v2.1.9 (`vitest run`): **14 archivos de prueba aprobados (14/14)** y **116 pruebas aprobadas (116/116)** en 4.80 s. |
| Compilación de producción | `pnpm build` | Correcto (código de salida `0`) | Vite v5.4.21 generó `dist/` (85 módulos transformados), `dist-electron/electron/preload.js` (2 módulos transformados) y `dist-electron/package.json`. |
| Empaquetado | `pnpm dist` | Correcto (código de salida `0`) | Ejecutado previamente en el release `v0.3.0`; generó `TrustLoop-Setup-0.3.0.exe` y `TrustLoop-0.3.0-portable.exe`. |

## 2. Compilación de los documentos LaTeX (`docs/documentacion-cliente/`)

Cada submódulo se compiló desde su propia carpeta utilizando `xelatex` y `biber` directamente:

```powershell
xelatex -interaction=nonstopmode -file-line-error -output-directory=build main.tex
biber --input-directory=build --output-directory=build main
xelatex -interaction=nonstopmode -file-line-error -output-directory=build main.tex
xelatex -interaction=nonstopmode -file-line-error -output-directory=build main.tex
```

| Documento | Submódulo / Rama | Páginas | Conteo / Fragmentos | Estado del `.log` y revisión del PDF |
| :--- | :--- | :--- | :--- | :--- |
| Memoria Descriptiva | `Memoria_Descriptiva` (`trust-loop`) | 28 | Introducción: 4 párrafos, **585 palabras brutas / 533 limpias** (límite ≤ 650), sin referencia interna por número de sección. Sección III: 5 fragmentos (≤ 40 líneas cada uno). | Código de salida `0` (`biber=0`); 0 errores, 0 citas ni referencias indefinidas, 0 figuras faltantes, 0 cajas *Overfull*. Versión `0.3.0` y figuras `fig-01`, `fig-08` y `fig-09` actualizadas; portada y páginas cambiadas revisadas. |
| Manual de Usuario | `Manual_de_Usuario` (`trust-loop`) | 23 | Introducción: 4 párrafos, **223 palabras brutas / 221 limpias** (límite ≤ 225). | Código de salida `0`; 0 errores, 0 citas ni referencias indefinidas, 0 figuras faltantes, 0 cajas *Overfull*. Versión e instaladores actualizados a `0.3.0`, figuras `fig-01`, `fig-08` y `fig-09` actualizadas; portada y páginas cambiadas revisadas. |
| Código Fuente | `Code` (`trust-loop`) | 101 | Copia de `electron/` y `src/` idéntica byte a byte al repositorio principal. | Código de salida `0`; 0 errores, 0 referencias indefinidas, 0 cajas *Overfull*. Versión actualizada a `0.3.0`; portada y página de Introducción revisadas. |

### Detalle de los cinco fragmentos en `Memoria_Descriptiva` (sección III)

| Código | Archivo | Rango de líneas | Total de líneas |
| :--- | :--- | :--- | :--- |
| Código 1 | `src/shared/payoffs.ts` | 1--17 | 17 |
| Código 2 | `src/logic/gameRules.ts` | 25--61 | 37 |
| Código 3 | `src/logic/match.ts` | 46--80 | 35 |
| Código 4 | `src/logic/metrics.ts` | 60--98 | 39 |
| Código 5 | `electron/storage/atomicStore.ts` | 556--582 | 27 |
