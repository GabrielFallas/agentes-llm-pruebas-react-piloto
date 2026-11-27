# Trazabilidad de Pruebas

| Criterio de Aceptación | Prueba / Aserción | Resultado | Evidencia |
| --- | --- | --- | --- |
| El formulario de reserva se muestra cuando el parámetro `create=true` está presente. | `should show the reservation form when "create" flag is present` | Pasa | Verifica que el título "Nueva Reserva" esté presente en el DOM. |
| El sistema valida que la hora de fin sea posterior a la hora de inicio. | `should validate that end time is after start time` | Falla por defecto del sistema | La prueba falla porque el componente no muestra el mensaje de error esperado en el DOM tras el envío del formulario. |
| El sistema muestra un error cuando la fecha seleccionada es en el pasado. | `should show error message when date is in the past` | Falla por defecto del sistema | La prueba falla porque no se detecta un elemento con `role="alert"` tras enviar una fecha pasada. |
| El sistema permite crear una reserva con datos válidos y muestra un mensaje de éxito. | `should successfully create a reservation with valid data` | Falla por defecto del sistema | La prueba falla por timeout, posiblemente debido a que el mensaje de éxito no aparece o el componente no reacciona correctamente al éxito del mock. |
