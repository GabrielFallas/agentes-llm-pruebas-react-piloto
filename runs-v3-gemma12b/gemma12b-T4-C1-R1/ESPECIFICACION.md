# T4 · El administrador de restaurante crea una mesa y consulta estadísticas

**Nivel:** end-to-end (Playwright)
**Flujo:** `/restaurant-admin-dashboard` con la sesión de `restaurant@mesafacil.com`
**Fuente:** MF-053, MF-058, MF-059, MF-067, MF-138 (backlog de GitHub)

## Historia de usuario

Como administrador de restaurante, quiero crear mesas y consultar las estadísticas de reservas, para dimensionar la capacidad del restaurante y seguir su ocupación.

## Criterios de aceptación

1. **Crear una mesa.** Con un nombre nuevo (la semilla ocupa «Mesa 1» a «Mesa 4») y una capacidad válida, la mesa se crea y aparece en el listado de mesas.
2. **Confirmación accesible (MF-059).** Al crear la mesa con éxito se muestra una confirmación anunciada mediante una región activa; si la creación falla, se muestra el error y no la confirmación.
3. **Nombre duplicado (MF-058, MF-138).** Un nombre que ya existe, también cuando solo difiere en mayúsculas («Mesa 1» y «mesa 1»), se rechaza: el mensaje del servidor se muestra asociado al campo «Nombre» dentro del formulario, no en un `alert()`, y se conservan los valores escritos.
4. **Capacidad (MF-067).** Se aceptan capacidades de 1 a 20 personas, incluidas las impares (por ejemplo 3 y 12), y se rechazan 0 y 21 con un mensaje claro.
5. **Estadísticas coherentes (MF-053).** El resumen del administrador muestra las estadísticas de reservas, y los valores corresponden a las reservas existentes: no aparecen en cero cuando hay reservas, y cambian de forma consistente cuando se crea una reserva.
6. **Intervalos de estadísticas.** [POR CONFIRMAR con el equipo: el comportamiento de los intervalos de fechas del resumen; hasta confirmarlo, esta tarea solo exige la coherencia del criterio 5.]

## Notas

- El sistema se ejecuta con datos sembrados (`npm run db:seed`) y la contraseña de las cuentas de ejemplo está en la variable de entorno `SEED_PASSWORD`.
