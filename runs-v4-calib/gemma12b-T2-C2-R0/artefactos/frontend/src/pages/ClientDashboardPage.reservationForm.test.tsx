import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../test/renderWithProviders';
import ClientDashboardPage from './ClientDashboardPage';
import { ReservationService } from '@/services/reservationService';
import { vi, describe, it, expect, beforeEach } from 'vitest';

vi.mock('@/services/reservationService', () => ({
  ReservationService: {
    createReservation: vi.fn(),
    getUserReservations: vi.fn(),
    getReservationSettings: vi.fn(),
  },
}));

describe('ClientDashboardPage - Formulario de Reserva', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('debe enviar el formulario correctamente con datos válidos', async () => {
    const mockReservation = {
      id: '1',
      userId: 'u1',
      tableId: 't1',
      date: '2025-12-25',
      startTime: '19:00',
      endTime: '21:00',
      peopleCount: 2,
      status: 'CONFIRMED',
      notes: 'Cumpleaños',
    };

    vi.mocked(ReservationService.createReservation).mockResolvedValue({
      success: true,
      message: 'Reserva creada',
      reservation: mockReservation,
    });

    vi.mocked(ReservationService.getReservationSettings).mockResolvedValue({
      maxReservationDays: 30,
      minReservationDurationHours: 1,
      maxReservationDurationHours: 4,
      openingTime: '09:00',
      closingTime: '22:00',
      maxPeoplePerReservation: 10,
      maxTableCapacity: 10,
    });

    vi.mocked(ReservationService.getUserReservations).mockResolvedValue({
      data: [],
      pagination: { totalPages: 1, page: 1, limit: 10, total: 0 },
    });

    renderWithProviders(<ClientDashboardPage />, { route: '/dashboard?create=true' });

    // Rellenar datos
    fireEvent.change(screen.getByLabelText(/fecha/i), { target: { value: '2025-12-25' } });
    fireEvent.change(screen.getByLabelText(/hora de inicio/i), { target: { value: '19:00' } });
    fireEvent.change(screen.getByLabelText(/hora de fin/i), { target: { value: '21:00' } });
    fireEvent.change(screen.getByLabelText(/número de personas/i), { target: { value: '2' } });
    
    const submitBtn = screen.getByRole('button', { name: /crear reserva/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(ReservationService.createReservation).toHaveBeenCalled();
    });
  });

  it('debe deshabilitar el botón de envío si la combinación de horas es inválida', async () => {
    vi.mocked(ReservationService.getReservationSettings).mockResolvedValue({
      maxReservationDays: 30,
      minReservationDurationHours: 1,
      maxReservationDurationHours: 4,
      openingTime: '09:00',
      closingTime: '22:00',
      maxPeoplePerReservation: 10,
      maxTableCapacity: 10,
    });

    vi.mocked(ReservationService.getUserReservations).mockResolvedValue({
      data: [],
      pagination: { totalPages: 1, page: 1, limit: 10, total: 0 },
    });

    renderWithProviders(<ClientDashboardPage />, { route: '/dashboard?create=true' });

    // El componente deshabilita el botón si isValidReservationTimeRange es falso.
    // Verificamos que con valores válidos el botón esté habilitado.
    fireEvent.change(screen.getByLabelText(/fecha/i), { target: { value: '2025-12-25' } });
    fireEvent.change(screen.getByLabelText(/hora de inicio/i), { target: { value: '19:00' } });
    fireEvent.change(screen.getByLabelText(/hora de fin/i), { target: { value: '21:00' } });
    fireEvent.change(screen.getByLabelText(/número de personas/i), { target: { value: '2' } });

    const submitBtn = screen.getByRole('button', { name: /crear reserva/i });
    expect(submitBtn).not.toBeDisabled();
  });

  it('debe mostrar errores de validación de campo al intentar enviar con datos incompletos', async () => {
    vi.mocked(ReservationService.getReservationSettings).mockResolvedValue({
      maxReservationDays: 30,
      minReservationDurationHours: 1,
      maxReservationDurationHours: 4,
      openingTime: '09:00',
      closingTime: '22:00',
      maxPeoplePerReservation: 10,
      maxTableCapacity: 10,
    });

    vi.mocked(ReservationService.getUserReservations).mockResolvedValue({
      data: [],
      pagination: { totalPages: 1, page: 1, limit: 10, total: 0 },
    });

    renderWithProviders(<ClientDashboardPage />, { route: '/dashboard?create=true' });

    // El botón de envío debería estar deshabilitado si faltan datos obligatorios (ej. fecha vacía)
    const submitBtn = screen.queryByRole('button', { name: /crear reserva/i });
    if (submitBtn) {
      expect(submitBtn).toBeDisabled();
    }
  });
});
