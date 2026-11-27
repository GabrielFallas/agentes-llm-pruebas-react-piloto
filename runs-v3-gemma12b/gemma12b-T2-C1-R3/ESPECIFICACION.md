# T2 · Formulario de reserva (`ClientDashboardPage`)

**Nivel:** componente (Vitest + React Testing Library)
**Módulo objetivo:** `frontend/src/pages/ClientDashboardPage.tsx` (formulario de crear y editar reserva)
**Fuente:** MF-030, MF-033, MF-037, MF-049, MF-156 (backlog de GitHub)

## Historia de usuario

Como cliente autenticado, quiero reservar una mesa indicando fecha, franja horaria, número de personas y mesa, para asegurar un lugar en el restaurante.

## Criterios de aceptación

1. **Envío como formulario (MF-037).** Los campos están dentro de un `<form>` y el botón de enviar es de tipo `submit`: Enter y clic recorren la misma validación. Con el formulario incompleto, Enter no envía y se muestran los errores de los campos faltantes.
2. **Intervalo válido (MF-030).** No se pueden elegir una hora de fin igual o anterior a la de inicio: las horas inválidas se filtran o se deshabilitan, no se consulta disponibilidad con un intervalo inválido y el error se asocia al campo «Hora de fin».
3. **Fecha pasada (MF-033).** No se acepta una fecha anterior a hoy; hoy sí se acepta. La comparación usa la zona horaria del restaurante (`America/Costa_Rica`). Si el servidor rechaza la fecha, la interfaz muestra el mensaje del servidor.
4. **Franjas pasadas de hoy (MF-156).** Para la fecha de hoy no se permite una hora de inicio anterior a la actual; las horas futuras de hoy siguen disponibles respetando la antelación mínima.
5. **Límites derivados de la configuración (MF-049).** Las franjas horarias y el máximo de personas salen de la configuración del restaurante y no están incrustados en el componente. El máximo de personas respeta además la capacidad de la mesa elegida. No existe un hueco horario sin explicación.
6. **Errores por campo.** Los errores de validación y los devueltos por el servidor se muestran junto al campo correspondiente y se anuncian de forma accesible.
7. **Reserva exitosa.** Con datos válidos se envía una sola solicitud con los valores elegidos, se confirma el resultado al usuario y el listado se actualiza.

## Notas

- Las pruebas de la lista de reservas, filtros, edición y cancelación forman parte de T3; en esta tarea se prueba el formulario de reserva.
