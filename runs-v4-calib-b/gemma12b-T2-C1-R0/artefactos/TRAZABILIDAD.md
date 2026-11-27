| Criterio de Aceptación | Prueba / Aserción | Resultado | Evidencia |
| :--- | :--- | :--- | :--- |
| El formulario de reserva debe mostrarse cuando el parámetro `create=true` está presente en la URL. | `debe mostrar el formulario de reserva cuando el parámetro "create" está presente` | Pasa | Verifica que el título "Nueva Reserva" sea visible en el DOM. |
| El formulario no debe enviarse si campos obligatorios están vacíos. | `debe validar que el formulario no se envía si está incompleto y mostrar errores` | Pasa | Verifica que `ReservationService.createReservation` no sea llamado al hacer clic en enviar con campos vacíos. |
| Debe mostrar un mensaje de error si la hora de fin es igual o anterior a la hora de inicio. | `debe mostrar error si la hora de fin es igual o anterior a la de inicio` | Pasa | Verifica que el texto de error de rango de tiempo sea visible tras ingresar horas inválidas. |
| Debe mostrar un mensaje de éxito tras una reserva exitosa. | `debe enviar una solicitud exitosa y mostrar mensaje de éxito` | Falla por defecto del sistema | La prueba falla porque el componente no muestra el mensaje de éxito esperado tras la llamada exitosa a la API. |
