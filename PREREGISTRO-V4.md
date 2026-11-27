# Preregistro de la re-corrida v4 (congelado antes de lanzar)

Fecha de congelación: 2026-11-27. Este documento se fecha antes de ejecutar cualquier corrida de v4; si se cambia algo
después, se anota abajo, en «Desviaciones», con la fecha y el motivo.

## Qué cambia respecto de v3 (el tratamiento cambia, por eso se repiten las 12 celdas completas)
| Aspecto | v3 | v4 |
|---|---|---|
| Agente | `scripts/agente-min.mjs` | `scripts/agente-min-v4.mjs` (validación de ruta, bloqueo de llamada repetida, reintento con otra semilla, límite de comando, recordatorio de escribir) |
| Recuperación RAG | top-5 por similitud semántica (90/90 fragmentos fueron requisitos de otros módulos; ninguno leído) | híbrida (semántica + BM25, fusión RRF) con cupo por tipo: código 2, pruebas 2, documentación 1; un fragmento por archivo |
| Semilla / réplicas | 20261122 / 3 | 20261201 / hasta 10 (en bloques) |
| Configuración | `config/experimento.json` | `config/experimento-v4.json` (`EXPERIMENTO_CONFIG=experimento-v4.json`) |
| Modelo, ventana, temperatura, tareas, defectos, límites | gemma4:12b, 32 768, 0,2, T1–T4, 12 defectos, 10 min/10 ejec./60 turnos | **sin cambio** |

## Indicadores principales (fijados antes de correr)
- **P1** suite ejecutable (carga y corre ≥1 prueba).
- **P2** al menos una prueba aprobada en el sistema original.
- **P3** proporción de pruebas aprobadas.
- **P4** defectos detectados / defectos definidos (secundario: solo existe con P2).
- Uso del contexto recuperado (`scripts/rag-pertinencia.mjs --corridas`): fragmentos recuperados cuyo archivo el agente leyó o escribió. No depende de que el agente cite.

## Análisis
- Proporciones agrupadas por nivel y por configuración (nunca solo por factor: se reporta la tabla de las cuatro configuraciones E2E para ver la interacción).
- Contrastes: RAG = C2−C1 y C4−C3; MCP = C3−C1 y C4−C2; interacción = (C4−C3)−(C2−C1). Intervalos de Wilson (o bootstrap por réplica). Sin pruebas de hipótesis salvo que se alcancen ≥10 réplicas.
- Una diferencia de P1–P3 se considera relevante a partir de 30 puntos porcentuales en proporciones agrupadas.

## Compuerta de calibración (`node scripts/compuerta-v4.mjs <carpeta>`)
8 corridas descartables (réplica 0; T1–T4 × {C1, C4}/{C1, C2} como en `runs-v4-calib/lanzar.sh`) con el agente v4 y la configuración v4.
Se lanza la corrida principal solo si **≥ 6/8 con suite ejecutable y ≥ 3/8 con al menos una prueba aprobada**. Si no, se pasa a un modelo más capaz (Fase 4 del plan) y no se gastan horas de GPU.

## Compuerta de recuperación (sin GPU, antes de la calibración)
`node scripts/rag-pertinencia.mjs --previa` genera `config/rag-etiquetado-v4.csv`. El autor etiqueta la pertinencia (0/1/2) de los fragmentos recuperados por la estrategia híbrida para T1–T4. Se exige que **al menos 2 de los 5 fragmentos de cada tarea tengan pertinencia ≥ 1**; si no, se rediseña la recuperación antes de continuar.

## Reglas durante la corrida
- No se corrige nada a mitad de la corrida principal. Un modo de fallo nuevo se anota y se sigue, para no cambiar el tratamiento entre réplicas.
- Las corridas fallidas no se repiten; cuentan como corridas sin suite.
- Se conserva el log del servidor de Ollama (en v3 se perdió).

## Resultado de la compuerta (2026-11-27)
Calibración con agente v4 y recuperación híbrida (`runs-v4-calib-b`, 8 corridas, réplica 0): 4/8 suites ejecutables y 2/8 con prueba aprobada. Compuerta: NO. La corrida principal no se lanzó; v3 más las calibraciones se presentan como estudio piloto.

## Desviaciones
- No se conservó el registro del servidor de Ollama durante la calibración.
- La calibración anterior (`runs-v4-calib`) quedó registrada como `v3-agente-minimo` aunque usó el agente v4 (el import se cambió a mano).
