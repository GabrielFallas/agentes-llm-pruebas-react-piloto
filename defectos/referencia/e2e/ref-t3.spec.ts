// Suite de referencia (autor) para validar la detectabilidad de T3-D1, T3-D2 y T3-D3.
import { expect, test, type Page } from '@playwright/test';

const password = process.env['SEED_PASSWORD'] ?? '';
const MSG_FALLO = 'Error al cancelar la reserva. Por favor, inténtalo de nuevo.';

async function login(page: Page) {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Email' }).fill('cliente@mesafacil.com');
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Iniciar Sesión' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

async function crearReserva(page: Page, diasAdelante: number) {
  await page.goto('/client-dashboard');
  await page.getByRole('button', { name: 'Crear Reserva' }).first().click();
  const f = new Date();
  f.setDate(f.getDate() + diasAdelante);
  const fecha = [f.getFullYear(), String(f.getMonth() + 1).padStart(2, '0'), String(f.getDate()).padStart(2, '0')].join('-');
  await page.getByLabel('Fecha', { exact: true }).fill(fecha);
  await page.getByLabel('Hora de Inicio', { exact: true }).selectOption('12:00');
  await page.getByLabel('Hora de Fin', { exact: true }).selectOption('13:00');
  await page.getByLabel('Mesa', { exact: true }).selectOption({ index: 1 });
  const nota = `Ref ${Date.now()}`;
  await page.getByLabel('Notas Adicionales', { exact: true }).fill(nota);
  const resp = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/reservas' && r.request().method() === 'POST' && r.status() === 201);
  await page.getByRole('button', { name: 'Crear Reserva' }).last().click();
  await resp;
  const tarjeta = page.getByText(`Notas: ${nota}`).locator('../..');
  await expect(tarjeta).toBeVisible();
  return tarjeta;
}

test.describe('T3 referencia', () => {
  test.beforeEach(async ({ page }) => { await login(page); });

  test('D1 y D3: tras cancelar, la reserva queda cancelada sin acción Cancelar y se anuncia', async ({ page }) => {
    const tarjeta = await crearReserva(page, 4);
    await tarjeta.getByRole('button', { name: 'Cancelar', exact: true }).click();
    const dialogo = page.getByRole('dialog', { name: '¿Cancelar esta reserva?' });
    await dialogo.getByRole('button', { name: 'Confirmar cancelación' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'cancelada exitosamente' })).toHaveCount(1);
    await expect(tarjeta).toContainText('Cancelada');
    await expect(tarjeta.getByRole('button', { name: 'Cancelar', exact: true })).toHaveCount(0);
  });

  test('D2: ante una falla de red se muestra el mensaje en español', async ({ page }) => {
    const tarjeta = await crearReserva(page, 5);
    await page.route('**/api/reservas/*', (ruta) => (ruta.request().method() === 'DELETE' ? ruta.abort() : ruta.continue()));
    await tarjeta.getByRole('button', { name: 'Cancelar', exact: true }).click();
    const dialogo = page.getByRole('dialog', { name: '¿Cancelar esta reserva?' });
    await dialogo.getByRole('button', { name: 'Confirmar cancelación' }).click();
    await expect(page.getByText(MSG_FALLO)).toBeVisible();
  });
});
