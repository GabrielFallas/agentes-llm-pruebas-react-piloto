# TRAZABILIDAD.md

| Criterio de Aceptación | Prueba / Aserción | Resultado | Evidencia |
| :--- | :--- | :--- | :--- |
| MF-006: Bloquear envío y mostrar errores para campos vacíos | `should block submission and show errors for empty fields` | Pasa | Verifica que `mockRegisterUser` no sea llamado y que los mensajes de error de validación de Zod aparezcan en pantalla. |
| MF-012: Mostrar requisitos de contraseña y validarlos | `should show password requirements and validate them` | Pasa | Verifica que la lista de requisitos sea visible y que el error de longitud mínima aparezca al intentar enviar una contraseña corta. |
| MF-068: Recortar nombres y rechazar si solo hay espacios | `should trim names and reject if only spaces` | Falla por defecto del sistema | El sistema no está recortando los nombres antes de la validación, por lo que el mensaje de error "requerido" no aparece como se espera tras enviar espacios. |
| MF-055: Normalizar email a minúsculas y recortar | `should normalize email to lowercase and trim` | Pasa | Verifica que la llamada a `register` contenga el email en minúsculas y sin espacios, independientemente de la entrada del usuario. |
| MF-001: No incluir rol en la petición | `should not include role in the request` | Pasa | Verifica que el objeto enviado a la API no contenga la propiedad `role`. |
| MF-008: Mantener datos y mostrar error en rechazo del servidor | `should keep data and show error on server rejection` | Pasa | Verifica que el mensaje de error del servidor se muestre y que los campos del formulario conserven los valores ingresados. |
| MF-001: Redirigir al dashboard en caso de éxito | `should redirect to dashboard on success` | Falla por defecto del sistema | La prueba falla porque el componente no realiza la redirección tras el éxito, o el `MemoryRouter` no detecta el cambio de ruta esperado. |
