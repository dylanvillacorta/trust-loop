# Verificación técnica — TrustLoop v0.2.0

Registro de la compilación, las pruebas automatizadas y la compilación documental de la versión `0.2.0`.

## 1. Verificación del código fuente (`trust-loop`)

Comandos ejecutados sobre el árbol actual (`0.2.0`):

| Verificación | Comando | Resultado | Detalle observado |
| :--- | :--- | :--- | :--- |
| Tipos TypeScript | `pnpm typecheck` | Correcto (código de salida `0`) | `tsc --noEmit` y `tsc -p tsconfig.electron.json --noEmit` sin errores. |
| Pruebas automatizadas | `pnpm test` | Correcto (código de salida `0`) | Vitest v2.1.9 (`vitest run`): **13 archivos de prueba aprobados (13/13)** y **110 pruebas aprobadas (110/110)**. |
| Compilación de producción | `pnpm build` | Correcto (código de salida `0`) | Vite v5.4.21 generó `dist/` (85 módulos transformados), `dist-electron/electron/preload.js` (2 módulos transformados) y `dist-electron/package.json`. |
| Capturas programáticas | `pnpm docs:screenshots` | Correcto (código de salida `0`) | 28 capturas en `docs/capturas/` (incluyendo `24-feedback-resumen.png`, `25-feedback-partida-completa.png`, `26-feedback-resumen-cooperacion-baja.png`, `27-records-lista.png` y `28-records-detalle.png`). |

## 2. Compilación de los documentos LaTeX (`docs/documentacion-cliente/`)

Cada submódulo se compiló desde su propia carpeta utilizando `xelatex` y `biber` directamente (en lugar de `latexmk`, ya que este requiere Perl, no disponible en el entorno):

```powershell
xelatex -interaction=nonstopmode -file-line-error -output-directory=build main.tex
biber --input-directory=build --output-directory=build main
xelatex -interaction=nonstopmode -file-line-error -output-directory=build main.tex
xelatex -interaction=nonstopmode -file-line-error -output-directory=build main.tex
```

| Documento | Submódulo / Rama | Páginas | Estado del `.log` y revisión visual del PDF |
| :--- | :--- | :--- | :--- |
| Memoria Descriptiva | `Memoria_Descriptiva` (`trust-loop`) | 30 | Código de salida `0`; 0 errores, 0 citas ni referencias indefinidas, 0 figuras faltantes, 0 caracteres faltantes, 0 cajas *Overfull*. Portada (`Diciembre -- 2026`), índice con nombres fijos, 28 figuras, 5 listados, tabla de derechos de autor, conclusiones y bibliografía. |
| Manual de Usuario | `Manual_de_Usuario` (`trust-loop`) | 23 | Código de salida `0`; 0 errores, 0 citas ni referencias indefinidas, 0 figuras faltantes, 0 caracteres faltantes, 0 cajas *Overfull*. Portada (`Diciembre -- 2026`), índice con nombres fijos y 28 figuras. |
| Código Fuente | `Code` (`trust-loop`) | 101 | Código de salida `0`; 0 errores, 0 referencias indefinidas, 0 caracteres faltantes, 0 cajas *Overfull*. Portada (`Diciembre -- 2026`), índice con orden y nombres homogéneos y 48 listados de `electron/` y `src/` actualizados a `v0.2.0`. |

Nota: se usó `xelatex` + `biber` (en Memoria y Manual/Code) + `xelatex` x2 por documento desde su propia carpeta con `-output-directory=build`. Tras retirar el pie del aviso de alcance no clínico en `MenuScreen.tsx`, regenerar las 28 capturas con `pnpm docs:screenshots` y sincronizar las figuras y `MenuScreen.tsx` en los submódulos, se recompilaron los tres documentos y se copiaron los tres PDF actualizados (`Memoria_Descriptiva_TrustLoop.pdf`, `Manual_de_Usuario_TrustLoop.pdf` y `Code_TrustLoop.pdf`) a `C:\Users\dyfer\Downloads\entrega\trust-loop\`.
