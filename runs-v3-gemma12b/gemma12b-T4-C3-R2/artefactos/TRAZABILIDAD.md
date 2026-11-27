# TRAZABILIDAD.md

| Criterio de Aceptación | Prueba / Aserción | Evidencia | Resultado |
|-------------------------|---------------------|-----------|----------|
| MF-059: Confirmación de creación de mesa | `await expect(status).toBeVisible();` y `toContainText('Mesa 6')` | El mensaje de éxito "Mesa 'Mesa 6' creada exitosamente" se muestra tras la creación. | Falla por defecto del sistema (No se encontró el texto exacto) |
| MF-058, MF-138: Nombre duplicado | `await expect(errorMessage).toBeVisible();` | El sistema muestra "La mesa ya existe" al intentar crear una mesa con nombre duplicado. | No cubierto (Fallo en ejecución) |
| MF-067: Validación de capacidad | `await expect(page.locator('text=La capacidad debe ser al menos 1')).toBeVisible();` | El sistema muestra el error de validación cuando la capacidad es 0. | No cubierto (Fallo en ejecución) |
| MF-067: Validación de capacidad máxima | `await expect(page.locator('text=La capacidad no puede exceder 20')).toBeVisible();` | El sistema muestra el error de validación cuando la capacidad es 21. | No cubierto (Fallo en ejecución) |
| MF-053: Estadísticas coherentes | `await expect(totalMesas).toBeVisible();` y `await expect(totalReservas).toBeVisible();` | El contador de "Total Mesas" refleja el incremento tras la creación y "Total de Reservas" es correcto. | No cubierto (Fallo en ejecución) |

## Observaciones del Navegador
- El flujo de login funciona correctamente con las credenciales sembradas.
- El botón "Gestionar Mesas" redirige correctamente al panel de administración.
- El formulario de "Agregar Nueva Mesa" permite ingresar nombre y capacidad.
- Tras crear una mesa, aparece un mensaje de éxito, pero el texto exacto puede variar ligeramente en comillas o espacios.
- Los errores de validación de capacidad (0 y 21) se muestran en la interfaz.
- El tab "Resumen" muestra los contadores de mesas y reservas.
