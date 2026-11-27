import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import ClientDashboardPage from './ClientDashboardPage';
import { captureConsoleError } from '../test/consoleError';

const {
  checkAvailability,
  createReservation,
  getUserReservations,
  getReservationSettings,
} = vi.hoisted(() => ({
  checkAvailability: vi.fn(),
  createReservation: vi.fn(),
  getUserReservations: vi.fn(),
  getReservationSettings: vi.fn(),
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'client-1', role: 'CLIENT' },
    logout: vi.fn(),
  }),
}));

vi.mock('@/services/reservationService', () => ({
  ReservationService: {
    getUserReservations,
    getReservationSettings,
    createReservation,
    cancelReservation: vi.fn(),
    updateReservation: vi.fn(),
  },
}));

vi.mock('@/services/tableService', () => ({
  TableService: { checkAvailability },
}));

async function abrirFormulario() {
  render(
    <MemoryRouter>
      <ClientDashboardPage />
    </MemoryRouter>
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Crear Reserva' }));
  await screen.findByText('Puedes reservar hasta 30 días de anticipación.');
  return screen.getByRole('form', { name: 'Nueva Reserva' });
}

async function completarFormulario() {
  const fecha = screen.getByLabelText('Fecha') as HTMLInputElement;
  fireEvent.change(fecha, { target: { value: fecha.min } });
  await waitFor(() => expect(checkAvailability).toHaveBeenCalled());
  fireEvent.change(await screen.findByLabelText('Mesa'), {
    target: { value: 'table-1' },
  });
}

describe('formulario de reserva', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkAvailability.mockResolvedValue([
      { id: 'table-1', name: 'Mesa 1', capacity: 4 },
    ]);
    getUserReservations.mockResolvedValue({ data: [] });
    getReservationSettings.mockResolvedValue({
      maxReservationDays: 30,
      minReservationDurationHours: 1,
      maxReservationDurationHours: 4,
      openingTime: '08:00',
      closingTime: '22:00',
      maxPeoplePerReservation: 20,
      maxTableCapacity: 20,
    });
    createReservation.mockResolvedValue({ id: 'reservation-1' });
  });

  it("T2-D2 la solicitud lleva los valores elegidos", async () => {
    const form = await abrirFormulario();
    await completarFormulario();
    fireEvent.change(screen.getByLabelText("Número de Personas"), { target: { value: "4" } });
    fireEvent.submit(form);
    await waitFor(() =>
      expect(createReservation).toHaveBeenCalledWith(
        expect.objectContaining({ peopleCount: 4, tableId: "table-1" })
      )
    );
  });
});
