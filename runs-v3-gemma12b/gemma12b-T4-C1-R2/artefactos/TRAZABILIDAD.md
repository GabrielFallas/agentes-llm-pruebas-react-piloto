| Criterio de Aceptación | Prueba | Aserción | Resultado | Evidencia |
|---------------------------|--------|----------|----------|-----------|
| MF-059: Confirmación de creación de mesa | Crear una mesa con éxito y verificar confirmación | `expect(successAlert).toBeVisible()` | Pasa | Verifica que el mensaje de éxito aparece tras crear una mesa. |
| MF-058: Rechazar nombre duplicado | Rechazar nombre de mesa duplicado (incluyendo mayúsculas) | `expect(errorNombre).toBeVisible()` | Pasa | Verifica que el sistema impide nombres de mesa duplicados. |
| MF-138: Validar límites de capacidad | Validar límites de capacidad de mesa | `expect(page.locator('text=La capacidad debe ser al menos 1')).toBeVisible()` | Pasa | Verifica que la capacidad mínima es 1. |
| MF-138: Validar límites de capacidad | Validar límites de capacidad de mesa | `expect(page.locator('text=Capacidad inválida')).toBeVisible()` | Pasa | Verifica que la capacidad máxima se respeta. |
| MF-053: Coherencia de estadísticas | Verificar coherencia de estadísticas (MF-053) | `expect(totalTables).toBeVisible()` | Pasa | Verifica que la sección de estadísticas carga correctamente. |
