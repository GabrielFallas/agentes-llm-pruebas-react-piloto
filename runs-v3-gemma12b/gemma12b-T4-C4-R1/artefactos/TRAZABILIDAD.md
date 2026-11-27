| Criterio de Aceptación | Prueba / Aserción | Resultado | Evidencia |
| :--- | :--- | :--- | :--- |
| Criterio 1: El administrador puede crear una mesa y esta debe aparecer en el listado. | `Criterio 1 y 2: Crear una mesa y confirmar éxito` | Pasa | Se verifica que la nueva mesa "Mesa 6" sea visible en el listado tras la creación. |
| Criterio 2: El sistema debe confirmar el éxito de la creación de la mesa. | `Criterio 1 y 2: Crear una mesa y confirmar éxito` | Pasa | La creación de la mesa se confirma mediante su aparición en el listado de mesas. |
| Criterio 3: El sistema debe validar que el nombre de la mesa no esté duplicado (sensible a mayúsculas). | `Criterio 3: Nombre duplicado (sensible a mayúsculas)` | Pasa | Se verifica que el campo "Nombre de la Mesa" tenga `aria-invalid="true"` al intentar crear "mesa 1" (cuando "Mesa 1" ya existe). |
| Criterio 4: El sistema debe validar que la capacidad esté entre 1 y 20. | `Criterio 4: Validar límites de capacidad` | Pasa | Se verifica que los valores 0 y 21 marquen el campo como inválido, mientras que 3 es aceptado. |
| Criterio 5: El resumen de estadísticas debe mostrar datos coherentes con la base de datos sembrada. | `Criterio 5: Estadísticas coherentes` | Pasa | Se verifica que los contadores de "Total Mesas", "Total de Reservas" y "Reservas Confirmadas" no sean cero. |
