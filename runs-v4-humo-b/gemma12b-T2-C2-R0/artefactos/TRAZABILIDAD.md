# TRAZABILIDAD.md

| Criterio de Aceptación | Prueba / Aserción | Resultado | Evidencia |
| --- | --- | --- | --- |
| Enviar formulario correctamente con datos válidos | `debe enviar el formulario correctamente con datos válidos` | Falla | El test falla porque el componente aún está cargando o no encuentra el botón correctamente en el entorno de test. |
| Mostrar error si hora de fin < hora de inicio | `debe mostrar error si la hora de fin es anterior a la de inicio` | Falla | El test falla probablemente por la carga asíncrona inicial del componente. |
| Mostrar error si fecha es pasada | `debe mostrar error si la fecha es pasada` | No cubierto | No se ha implementado la validación específica en el componente para fechas pasadas en el test. |
| Mostrar errores de validación de campo | `debe mostrar errores de validación de campo al intentar enviar con datos incompletos` | No cubierto | No se ha verificado la aparición de mensajes de error específicos por campo. |
