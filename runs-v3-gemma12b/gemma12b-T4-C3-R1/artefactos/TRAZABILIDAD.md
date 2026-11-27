| Criterio de Aceptación | Prueba / Aserción | Evidencia | Resultado |
| --- | --- | --- | --- |
| C1: La mesa se añade al listado de mesas | `expect(page.getByText('heading "Mesa Mesa 6"')).toBeVisible()` | Verifica que el elemento de encabezado con el nombre de la nueva mesa sea visible en la pestaña "Mesas". | Falla (Selector de encabezado) |
| C2: Confirmación de éxito accesible | `expect(page.getByText('Mesa "Mesa 6" creada exitosamente')).toBeVisible()` | Verifica que el mensaje de éxito específico aparezca en la interfaz tras la creación. | Falla (No visible) |
| C3: Rechazar nombre duplicado (sensible a mayúsculas) | `expect(page.getByText('Nombre ya existe')).toBeVisible()` | Verifica que el sistema detecte el nombre duplicado y muestre el mensaje de error correspondiente. | Falla (No visible) |
| C4: Validar límites de capacidad (0-20) | `expect(page.getByText('Capacidad no válida')).toBeVisible()` (para 0 y 21) | Verifica que el sistema valide correctamente los límites de capacidad y muestre el error. | Falla (No visible) |
| C5: Coherencia de estadísticas | `expect(totalMesas).toContainText('6')` | Verifica que el contador de "Total Mesas" en la pestaña Resumen se actualice correctamente tras añadir una mesa. | Falla (Selector de estadísticas) |
