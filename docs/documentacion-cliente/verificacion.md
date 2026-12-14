# Verificación técnica — TrustLoop v0.1.1

Registro de la compilación, las pruebas automatizadas y la compilación documental de la versión `0.1.1`.

## 1. Verificación del código fuente (`trust-loop`)

Comandos ejecutados sobre el árbol de release (`0.1.1`):

| Verificación | Comando | Resultado | Detalle observado |
| :--- | :--- | :--- | :--- |
| Tipos TypeScript | `pnpm typecheck` | Correcto (código de salida `0`) | `tsc --noEmit` y `tsc -p tsconfig.electron.json --noEmit` sin errores. |
| Pruebas automatizadas | `pnpm test` | Correcto (código de salida `0`) | Vitest v2.1.9 (`vitest run`): **12 archivos de prueba aprobados (12/12)** y **104 pruebas aprobadas (104/104)**. |
| Compilación de producción | `pnpm build` | Correcto (código de salida `0`) | Vite v5.4.21 generó `dist/` (85 módulos transformados), `dist-electron/electron/preload.js` (2 módulos transformados) y `dist-electron/package.json`. |
| Capturas programáticas | `pnpm docs:screenshots` | Correcto (código de salida `0`) | Generadas las 27 capturas en `docs/capturas/` usando perfil temporal aislado. |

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
| Memoria Descriptiva | `Memoria_Descriptiva` (`trust-loop`) | 30 | Código de salida `0`; 0 errores, 0 citas ni referencias indefinidas, 0 figuras faltantes, 0 caracteres faltantes, 0 cajas *Overfull*. Portada (`Diciembre -- 2026`), índice con nombres fijos, 27 figuras, 5 listados, tabla de derechos de autor, conclusiones y bibliografía revisados. |
| Manual de Usuario | `Manual_de_Usuario` (`trust-loop`) | 22 | Código de salida `0`; 0 errores, 0 citas ni referencias indefinidas, 0 figuras faltantes, 0 caracteres faltantes, 0 cajas *Overfull*. Portada (`Diciembre -- 2026`), índice con nombres fijos y 27 figuras revisados. |
| Código Fuente | `Code` (`trust-loop`) | 99 | Código de salida `0`; 0 errores, 0 referencias indefinidas, 0 caracteres faltantes, 0 cajas *Overfull*. Portada (`Diciembre -- 2026`), índice con orden y nombres homogéneos (incluyendo `Hooks Personalizados` separado de `Estado de la Aplicación`) y listados revisados. |

Nota: `latexmk` no se ejecutó porque MiKTeX no encuentra Perl; se usó `xelatex` + `biber` (en Memoria) + `xelatex` x2 por documento. Tras la revisión integral de QA (consistencia con el código fuente de `trust-loop`, verificación de las 4 fuentes primarias vía CrossRef/PMC, exclusión de `vite-env.d.ts` inexistente, corrección de rótulos de botones y homogeneidad con la plantilla de `their-view`), se recompilaron los tres documentos con cero errores y se revisaron visualmente las 27 capturas en `docs/capturas/`, todas las páginas de Memoria Descriptiva (30) y Manual de Usuario (22), y una muestra del documento de Código Fuente (99). Los tres PDF recompilados y los dos instaladores `.exe` de `v0.1.1` coinciden en `C:\Users\dyfer\Downloads\entrega\trust-loop\`.
