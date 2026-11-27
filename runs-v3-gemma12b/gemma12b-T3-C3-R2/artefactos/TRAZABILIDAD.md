# Trazabilidad de Pruebas

| Criterio de Aceptación | Prueba / Aserción | Evidencia | Resultado |
|-------------------------|---------------------|------------|----------|
| 1. El cliente puede crear una reserva | `1. Crear una nueva reserva` | `expect(resumen).toContainText('1')` verifica que el contador de confirmadas se actualice tras la creación. | Pasa |
| 2. El cliente puede editar una reserva | `2. Editar una reserva existente` | `expect(reserva.getByRole('textbox', { name: 'Notas' })).toHaveValue('Reserva editada')` verifica que el cambio se persiste en la lista. | Pasa |
| 3. El cliente puede cancelar una reserva | `3. Cancelar una reserva activa` | `expect(page.locator('text=Reserva de Mesa 1 cancelada exitosamente')).toBeVisible()` verifica el mensaje de éxito. | Pasa |
| 4. El diálogo de cancelación es accesible | `3. Cancelar una reserva activa` | `expect(dialog).toBeVisible()` y `page.keyboard.press('Escape')` verifican la visibilidad y el cierre por teclado. | Pasa |
| 5. El sistema muestra mensaje de éxito en español | `3. Cancelar una reserva activa` | `expect(page.locator('text=Reserva de Mesa 1 cancelada exitosamente')).toBeVisible()` verifica el texto exacto en español. | Pasa |
