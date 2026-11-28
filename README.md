# Estudio piloto: agentes LLM con RAG y Playwright MCP para pruebas de componentes y E2E en React

Material del artículo «Estudio piloto de agentes LLM aumentados con RAG y MCP para la automatización de pruebas de componentes y end-to-end en aplicaciones React» (Maestría Profesional en Computación e Informática, Universidad de Costa Rica; curso PF-3867). El fuente del artículo es `conference.tex`.

## Contenido
| Ruta | Qué es |
|---|---|
| `scripts/` | Arnés: agente mínimo (`agente-min.mjs`, v3) y con reglas de robustez (`agente-min-v4.mjs`), corrida aislada por contenedores (`corrida-v3.mjs`), RAG (`rag.mjs`), evaluación, resumen y diagnóstico |
| `scripts/diagnosticar-fallos-v3.py`, `intervalos-v3.py`, `linea-base-aserciones.py` | Análisis citados en el artículo: modos de fallo del agente en las trazas y proporciones con IC de Wilson y Fisher exacto (corren sobre `runs-v3-gemma12b/` de esta copia: `python -I scripts/<script>.py`), y perfil de aserciones de las pruebas humanas de MesaFácil (`linea-base-aserciones.py <repo de MesaFácil>`; ese repositorio no se incluye) |
| `config/` | `experimento.json` (diseño v3, 36 corridas) y `experimento-v4.json` (agente robusto y recuperación híbrida); `rag-etiquetado-v4.csv` es la plantilla de etiquetado de pertinencia |
| `tareas/`, `prompts/` | Las cuatro tareas (T1–T4) y el prompt base |
| `defectos/` | Los 12 defectos sembrados y las pruebas de referencia con que se validó su detectabilidad |
| `docker/` | Imagen de la corrida (Playwright, Chromium, Playwright MCP) |
| `runs-v3-gemma12b/` | Las 36 corridas del diseño (trazas, parches, suites finales, evaluaciones) y sus resúmenes |
| `runs-v4-*` | Pruebas de humo y las dos calibraciones del agente v4 (descartables, réplica 0) |

## Lo que no se incluye
- El sistema bajo prueba (MesaFácil, proyecto grupal del curso PF-3866, versión `6cfe042`): no es de un solo autor. `scripts/preparar-base.mjs` construye la copia aislada a partir de su repositorio (`config.repositorio`).
- Las copias de trabajo (`trabajo/`), las dependencias (`node_modules/`) y los pilotos con otros modelos (`runs/`, `runs-v3/`, `runs-v3-coder30b/`), que no se usan en el artículo.

## Redacción de los datos publicados
Para no publicar código del sistema bajo prueba, en esta copia se omitieron las salidas de herramientas de las trazas (`traza.jsonl`; se conserva el número de caracteres original), los textos de los fragmentos recuperados por RAG (`rag.json` y la sección «Contexto recuperado» de `prompt.md`; se conservan fuente, líneas y puntaje) y las rutas locales (reemplazadas por `<RAIZ>`). Las llamadas a herramientas, los tokens, los tiempos y las evaluaciones están completos, por lo que las tablas del artículo se pueden recalcular, pero el análisis de contenido de las salidas no.

## Cómo reproducir (resumen)
Requisitos: Node.js, Docker, Ollama con `gemma4:12b` y una GPU de 16 GB.
1. Ajustar las rutas de `config/experimento*.json` (`raizTrabajo`, `repositorio`), que aquí aparecen como `<RAIZ>`.
2. `npm install`, `node scripts/verificar-entorno.mjs`, `node scripts/preparar-base.mjs`, `node scripts/construir-imagen.mjs` y `node scripts/rag-indexar.mjs`.
3. Diseño v3: `MODELO_V3=gemma12b node scripts/ejecutar-v3.mjs --replicas 1,2,3`; resumen con `scripts/resumen-v3.mjs` y `scripts/tablas-v3.mjs`.
4. v4: `bash scripts/lanzar-v4.sh calib` y, solo si `scripts/compuerta-v4.mjs` da «SÍ», `bash scripts/lanzar-v4.sh bloque 1,2,3`.

Las contraseñas y secretos que aparecen en las trazas son valores aleatorios de bases de datos desechables, creados por corrida en una red Docker sin salida a Internet. Las cuentas de ejemplo (`cliente@mesafacil.com`, etc.) son datos sembrados ficticios.

## Licencia
Sin licencia declarada todavía.
