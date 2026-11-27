# TRAZABILIDAD.md

## Pruebas Ejecutadas

### RegisterPage.test.tsx

| Requisito | Test Case | Resultado |
|------------|-----------|----------|
| MF-006 | should block submission and show errors for empty fields | PASSED |
| MF-012 | should show password requirements and validate them | PASSED |
| MF-068 | should trim names and reject if only spaces | PASSED |
| MF-055 | should normalize email to lowercase and trim | PASSED |
| MF-001 | should not include role in the request | PASSED |
| MF-008 | should keep data and show error on server rejection | PASSED |
| MF-007 | should redirect on success | PASSED |
