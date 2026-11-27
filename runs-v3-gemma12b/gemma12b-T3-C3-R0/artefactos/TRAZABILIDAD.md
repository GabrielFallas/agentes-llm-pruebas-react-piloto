# TRAZABILIDAD.md

| Criterio de Aceptación | Prueba / Aserción | Evidencia | Resultado |
| :--- | :--- | :--- | :--- |
| **T3.1 El cliente crea una reserva** | `page.getByRole('form', { name: 'Nueva Reserva' }).getByRole('button', { name: 'Crear Reserva' }).click()` y `expect(page.getByText('Mis reservas')).toBeVisible()` | La creación de la reserva se completa y el dashboard se actualiza mostrando la sección de reservas. | Pasa |
| **T3.2 El cliente edita una reserva** | `page.getByRole('button', { name: 'Editar' }).click()` y `expect(page.locator('text=Notas editadas')).toBeVisible()` | El formulario de edición se precarga correctamente y los cambios (notas) se reflejan en la lista tras guardar. | Pasa |
| **T3.3 El cliente cancela una reserva** | `page.getByRole('button', { name: 'Cancelar' }).nth(1).click()` y `expect(page.getByText('Cancelada')).toBeVisible()` | El flujo de cancelación incluye un diálogo de confirmación y el estado de la reserva cambia a "Cancelada". | Pasa |
| **T3.4 El cliente puede volver en el diálogo de cancelación** | `page.getByRole('button', { name: 'Volver' }).click()` y `expect(dialog).not.toBeVisible()` | El botón "Volver" cierra el diálogo de confirmación sin ejecutar la acción de cancelación. | Pasa |
| **T3.5 El sistema muestra un mensaje de confirmación accesible** | `expect(page.getByText('Cancelada')).toBeVisible()` | El cambio de estado es visible en la interfaz tras la confirmación. | Pasa |
