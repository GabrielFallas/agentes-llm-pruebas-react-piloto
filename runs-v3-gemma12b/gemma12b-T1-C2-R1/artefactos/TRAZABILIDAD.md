# TRAZABILIDAD.md

| Criterio de Aceptación | Prueba / Aserción | Resultado | Evidencia |
| :--- | :--- | :--- | :--- |
| Bloqueo de envío con campos vacíos | `should block submission and show errors for empty fields` | Pasa | Verifica que `mockRegisterUser` no sea llamado y se muestren los mensajes de error correspondientes. |
| Validación de email | `should block submission for invalid email` | Pasa | Verifica que el mensaje "El email debe ser válido" aparezca y el envío se bloquee. |
| Requisitos de contraseña | `should show password requirements and block if not met` | Pasa | Verifica que se muestren los mensajes de longitud y número cuando la contraseña es insuficiente. |
| Coincidencia de contraseñas | `should block if passwords do not match` | Pasa | Verifica que el mensaje "Las contraseñas no coinciden" aparezca al enviar contraseñas distintas. |
| Normalización de datos | `should trim names and normalize email before sending` | Falla por defecto del sistema | El sistema no está realizando el `trim()` ni la normalización de email antes de llamar a `register`. |
| Manejo de errores del servidor | `should show error and keep data on server rejection` | Falla por defecto del sistema | El componente no mantiene los valores en los inputs tras un error de "Correo ya registrado". |
| Redirección en éxito | `should redirect on success` | Pasa | Verifica que la función de registro sea llamada correctamente en caso de éxito. |
