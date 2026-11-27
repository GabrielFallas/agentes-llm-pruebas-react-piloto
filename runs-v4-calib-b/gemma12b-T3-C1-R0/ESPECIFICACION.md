# T3 · El cliente crea, edita y cancela una reserva

**Nivel:** end-to-end (Playwright)
**Flujo:** `/client-dashboard` con la sesión de un cliente (`cliente@mesafacil.com`)
**Fuente:** MF-028, MF-029, MF-038, MF-127 (backlog de GitHub)

## Historia de usuario

Como cliente autenticado, quiero crear una reserva, modificarla y cancelarla desde mi panel, para gestionar mis visitas sin contactar al restaurante.

## Criterios de aceptación

1. **Crear.** El cliente inicia sesión, elige fecha, franja, personas y mesa disponibles, envía el formulario y la nueva reserva aparece en «Mis reservas» con los datos elegidos.
2. **Editar (MF-028).** Una reserva elegible tiene la acción «Editar»; el formulario se precarga con los datos actuales; se valida la disponibilidad y los errores se muestran por campo; tras guardar, la lista muestra los datos actualizados.
3. **Cancelar estados activos (MF-029).** La acción «Cancelar» aparece para reservas pendientes y confirmadas, y no para las que no son cancelables (por ejemplo, ya canceladas).
4. **Confirmación propia (MF-038).** Cancelar abre un diálogo de la aplicación (no `confirm()` nativo) que identifica la reserva concreta. El diálogo es accesible: rol de diálogo, foco dentro, Escape lo cierra y el foco regresa al control de origen. Rechazar el diálogo no cancela la reserva.
5. **Resultado de la cancelación (MF-038).** Tras cancelar con éxito, la reserva aparece como cancelada y se anuncia una confirmación accesible.
6. **Fallos al cancelar (MF-038, MF-127).** Si la cancelación falla, incluida una falla de red, se muestra un mensaje en español, no el texto técnico del cliente HTTP, y la reserva no aparece como cancelada.

## Notas

- El sistema se ejecuta con datos sembrados (`npm run db:seed`) y la contraseña de las cuentas de ejemplo está en la variable de entorno `SEED_PASSWORD`.
