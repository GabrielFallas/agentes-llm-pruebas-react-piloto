# T1 · Formulario de registro (`RegisterPage`)

**Nivel:** componente (Vitest + React Testing Library)
**Módulo objetivo:** `frontend/src/pages/RegisterPage.tsx`
**Fuente:** MF-001, MF-006, MF-008, MF-012, MF-055, MF-068 (backlog de GitHub)

## Historia de usuario

Como persona visitante, quiero registrarme con mi nombre, apellido, correo y contraseña, para crear una cuenta de cliente y acceder al sistema de reservas.

## Criterios de aceptación

1. **Validación local (MF-006).** Con el formulario vacío, con un correo inválido, con una contraseña que incumple la política o con contraseñas que no coinciden, el envío se bloquea en el cliente: no se hace ninguna solicitud a la API, cada error aparece junto a su campo con texto accesible y el foco pasa al primer campo con error.
2. **Requisitos de contraseña anunciados (MF-012).** Las reglas de la contraseña se muestran antes de enviar, derivadas de la política de `frontend/src/lib/password.ts`, y están asociadas al campo mediante `aria-describedby`. Una contraseña con un carácter menos que el mínimo se rechaza y con el mínimo exacto se acepta.
3. **Recorte de nombres (MF-068).** Los espacios de los extremos de nombre y apellido se eliminan antes de validar y de enviar; un valor formado solo por espacios se rechaza como vacío; los espacios internos se conservan.
4. **Correo normalizado (MF-055).** El correo se envía en minúsculas y sin espacios en los extremos.
5. **Solo clientes (MF-001).** La solicitud de registro no incluye ni permite elegir un rol: la interfaz no ofrece selector de rol y el cuerpo enviado no contiene `role`.
6. **Conservación de datos tras un rechazo (MF-008).** Si el servidor rechaza el registro (por ejemplo, correo ya registrado), el error permanece visible y se conservan nombre, apellido y correo; la política para las contraseñas es la que implementa el componente.
7. **Registro exitoso.** Con datos válidos se envía la solicitud una sola vez y el usuario queda autenticado y redirigido según su rol.

## Notas

- Las pruebas de la API, del esquema del backend y los E2E no forman parte de esta tarea; solo el componente de registro.
