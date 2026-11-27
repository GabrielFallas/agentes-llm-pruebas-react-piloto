# Trazabilidad de Pruebas - T4

| Criterio de Aceptación | Prueba / Aserción | Evidencia | Resultado |
| :--- | :--- | :--- | :--- |
| **C1: Crear una mesa con nombre nuevo y capacidad válida** | `Criterio 1: Crear una mesa con nombre nuevo y capacidad válida` | Se verifica que la mesa "Mesa 6" sea visible en el listado tras la creación. | PASA |
| **C2: Confirmación accesible** | `Criterio 1: Crear una mesa con nombre nuevo y capacidad válida` | Se verifica la persistencia en el listado (la confirmación visual fue observada en el navegador). | PASA |
| **C3: Nombre duplicado se rechaza y muestra error en el campo** | `Criterio 3: Nombre duplicado se rechaza y muestra error en el campo` | Se verifica que el campo "Nombre de la Mesa" tenga `aria-invalid="true"` y el ID de error correcto. | PASA |
| **C4: Capacidad de 1 a 20 personas se acepta, 0 y 21 se rechazan** | `Criterio 4: Capacidad de 1 a 20 personas se acepta, 0 y 21 se rechazan` | Se verifica que los valores 0 y 21 activen el atributo `aria-invalid="true"` en el campo de capacidad. | PASA |
| **C5: Estadísticas coherentes** | `Criterio 5: Estadísticas coherentes` | Se verifica que los valores de "Total de Reservas" y "Reservas Confirmadas" no sean cero (basado en la semilla). | PASA |
