# Plan de re-corrida (v4)

**Estado (2026-11-27):** fases 0 y 1 preparadas en código (`PREREGISTRO-V4.md`, `config/experimento-v4.json`, `scripts/lanzar-v4.sh`, `scripts/compuerta-v4.mjs`, recuperación híbrida en `scripts/rag.mjs`, `scripts/rag-pertinencia.mjs`). Con la calibración existente la compuerta da NO (6/8 ejecutables, 1/8 con prueba aprobada), así que la fase 3 no debe lanzarse con gemma4:12b sin antes decidir el modelo (fase 4). Calibración v4 ejecutada: 4/8 ejecutables y 2/8 con prueba aprobada, compuerta NO; la corrida principal no se lanzó y el artículo presenta v3 más las calibraciones como piloto. Fase 5 (más defectos) no iniciada.

Objetivo: reducir los vacíos de los resultados (efecto suelo y corridas sin suite) para que los contrastes de RAG y MCP se puedan estimar. Se parte de `scripts/agente-min.mjs`, `scripts/ejecutar-v3.mjs` y `scripts/corrida-v3.mjs`.

## Principio rector
Corregir el agente cambia el tratamiento, así que **se repiten las 12 celdas completas** con el agente nuevo y no solo las 11 corridas fallidas. Repetir solo las fallidas selecciona corridas por su resultado. Las corridas de v3 se conservan como línea base (`runs-v3-gemma12b`) y las nuevas van a `runs-v4-*`.

## Fase 0. Congelar el diseño antes de correr (≈1 h, sin GPU)
1. Declarar por escrito, antes de lanzar, los indicadores principales (en v3 se añadieron a posteriori):
   - P1: suite ejecutable (carga y corre ≥1 prueba).
   - P2: al menos una prueba aprobada en el sistema original.
   - P3: proporción de pruebas aprobadas.
   - P4: defectos detectados sobre los definidos (secundario, depende de P2).
2. Fijar el análisis: proporciones agrupadas por nivel con intervalo de Wilson (o bootstrap por réplica), contrastes C2−C1, C4−C3 (RAG) y C3−C1, C4−C2 (MCP). Sin pruebas de hipótesis si siguen siendo pocas réplicas.
3. Fijar el criterio de parada: si en la calibración menos de 2/3 de las corridas dejan suite ejecutable, no se lanza el diseño.

## Fase 1. Robustez del agente (≈2–3 h de código, igual en las 4 configuraciones)
Cambios en `scripts/agente-min.mjs`, cada uno ligado a un modo de fallo observado en v3:

| Fallo en v3 | Corridas | Cambio |
|---|---|---|
| `write_file` con ruta mal formada (comilla invertida, paréntesis, o sin ruta) | 6 | Validar `path` con una expresión regular (`^[\w./-]+$`, ruta dentro del proyecto, extensión `.test.tsx` / `.spec.ts`) y devolver un error de herramienta explícito con el nombre válido esperado, sin escribir el archivo. Línea ~277. |
| Bucle repitiendo el mismo comando 41–53 veces | 3 | Contar llamadas idénticas consecutivas; a la 3.ª inyectar un mensaje de cambio de estrategia y a la 5.ª rechazar la llamada. El arnés ya "señala" tres idénticas: pasar de aviso a bloqueo. |
| Ollama abortó la generación por repetición de tokens | 1 (+1 de T3-C2-R3) | Reintentar el turno una vez con otra semilla (`semilla + 1000`) antes de terminar con `error-modelo` (línea ~216). |
| Comando `bash` que excede el límite de longitud del anfitrión (T3-C2-R3) | 1 | Rechazar comandos de más de N caracteres devolviendo el error como salida de herramienta, no como excepción del arnés. |
| Agotó 60 turnos leyendo código | 1 | Tope de `read_file` sin haber escrito suite: tras 12 lecturas sin `write_file`, recordar escribir la suite. |
| Contexto cerca del límite (27/36 ≥75 %) | — | Valorar subir `num_ctx` a 49 152 si cabe en 16 GB con caché q8_0; en cualquier caso registrar `prompt_eval_count` y truncamientos. Conservar el log de Ollama. |

Además: **registrar el log del servidor** (se perdió en v3) y añadir el campo `fallo_agente` (ruta-invalida, bucle, abort, límite) al resumen para clasificar automáticamente las corridas sin suite (`scripts/diagnosticar-v3.mjs`).

Prueba de humo: 4 corridas (T1-C1, T2-C2, T3-C3, T4-C4, réplica 0) con las reglas nuevas. Meta: 4/4 dejan suite ejecutable.

## Fase 2. Calibración con compuerta (≈30 min)
Ejecutar 8 corridas descartables (réplica 0, una por tarea × {C1, C4}). Compuerta: ≥6/8 con suite ejecutable y ≥3/8 con al menos una prueba aprobada. Si no se cumple, pasar a la alternativa de modelo (Fase 4) en lugar de gastar horas de GPU.

## Fase 3. Corrida principal (≈10–11 h de pared, en la GPU)
- 10 réplicas × 12 celdas = 120 corridas. En v3 una réplica tomó ≈63 min con 2 trabajadores; 10 réplicas ≈ 10,5 h. Lanzar en bloques de réplicas (`--replicas 1,2,3` … `--replicas 10`) para poder reanudar, ya que `ejecutar-v3.mjs` omite las corridas con `evaluacion.json`.
- Semillas nuevas (`config.semilla` distinta de v3) para que no sean las mismas trayectorias.
- Tras cada bloque, revisar `resumen-v3.mjs` y confirmar que la tasa de corridas sin suite se mantiene baja; si reaparece un modo de fallo nuevo, **no** corregir a mitad: anotarlo y seguir para no cambiar el tratamiento entre réplicas.
- Con 10 réplicas: componente = 20 corridas por configuración; E2E = 20 por configuración. Es suficiente para ver diferencias de ≈30 puntos porcentuales en proporciones, no efectos pequeños.

## Fase 4. Alternativa o complemento de modelo (si falla la compuerta)
- **Local más capaz:** ya existe `runs-v3-coder30b`; revisar por qué no se usó (memoria o descarga a CPU) antes de descartarlo.
- **Modelo por API (p. ej. un modelo de Claude):** requiere registrar costo por token y fijar un tope de gasto antes de lanzar. Conviene una corrida piloto de 12 celdas × 1 réplica para estimar el costo real antes de comprometer las 120.

## Fase 5. Mejorar la medición (en paralelo, sin GPU, ≈4–6 h)
1. **Más defectos por tarea:** pasar de 3 a 5–6 en `defectos/defectos.json` y validar cada uno con pruebas de referencia (`defectos/referencia`), como en v3. Reduce la granularidad de 1/3.
2. **Detección sin exigir prueba aprobada:** añadir una métrica secundaria, por ejemplo "defecto señalado por un cambio de resultado en cualquier prueba que pasa en el original **o** por una prueba que falla en el original por una causa distinta del defecto". Documentarla como exploratoria.
3. Alinear la trazabilidad: el arnés pidió citar fragmentos y ninguna corrida lo hizo; medir la trazabilidad de contexto por coincidencia entre fragmentos recuperados y archivos leídos o escritos, en vez de por citas.

## Fase 6. Análisis y reescritura (≈3 h)
1. Regenerar tablas con `resumen-v3.mjs` / `tablas-v3.mjs` (adaptados a v4): embudo, tabla de efectos con intervalos, anexo por réplica.
2. Mantener v3 en el artículo como "estudio piloto" (o anexo) y presentar v4 como el experimento principal, o reemplazarlo si v4 lo supera en todo; en ambos casos declarar que el agente cambió.
3. Actualizar resumen, limitaciones (ya no 11/36 corridas perdidas, si se confirma) y conclusiones.

## Calendario orientativo
| Fase | Duración | GPU |
|---|---|---|
| 0 Diseño congelado | 1 h | no |
| 1 Código del agente + humo | 3 h | breve |
| 2 Calibración | 0,5 h | sí |
| 3 Corrida principal | 10–11 h | sí |
| 5 Defectos y métricas (en paralelo con 3) | 4–6 h | no |
| 6 Análisis y artículo | 3 h | no |

Total: ≈2 días de trabajo, con la corrida principal desatendida durante la noche.

## Riesgos
- Las reglas nuevas del agente pueden cambiar el comportamiento del modelo de formas no previstas: por eso la prueba de humo y la compuerta.
- Si el modelo sigue produciendo pocas pruebas aprobadas, P4 seguirá casi vacío: los indicadores P1–P3 deben ser los protagonistas.
- Más réplicas no corrigen la validez externa (un sistema, un modelo, cuatro tareas).
