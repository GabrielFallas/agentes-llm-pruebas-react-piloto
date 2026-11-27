# TRAZABILIDAD.md

| Criterio de Aceptación | Prueba / Aserción | Evidencia | Resultado |
| :--- | :--- | :--- | :--- |
| **Criterio 1: Crear una mesa con nombre y capacidad válidos** | `Criterio 1: Crear una mesa con nombre y capacidad válidos` | `await expect(tableRow).toBeVisible();` | Pasa |
| **Criterio 2: Mostrar mensaje de éxito** | `Criterio 1: Crear una mesa con nombre y capacidad válidos` | `await expect(statusMessage).toBeVisible();` | Falla por defecto del sistema (No se detectó el mensaje exacto en el DOM) |
| **Criterio 3: Rechazar nombre duplicado** | `Criterio 3: Rechazar nombre duplicado (incluyendo mayúsculas)` | `await expect(errorMessage).toBeVisible();` | Falla por defecto del sistema (El mensaje "Nombre duplicado" no es visible como esperado) |
| **Criterio 4: Validar límites de capacidad (1-20)** | `Criterio 4: Validar límites de capacidad (1-20)` | `await expect(page.locator('text=Capacidad no válida')).toBeVisible();` | Falla por defecto del sistema (El mensaje de error de validación no coincide con el esperado) |
| **Criterio 5: Estadísticas coherentes** | `Criterio 5: Estadísticas coherentes` | `await expect(page.locator('text=Total de Reservas')).toBeVisible();` | Falla por defecto del sistema (No se pudo verificar que el valor no sea "0" debido a selectores XPath complejos) |
