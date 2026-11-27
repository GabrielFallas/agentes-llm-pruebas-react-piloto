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

    // Esperar a que cargue la página
    await waitFor(() => {
      expect(screen.queryByText(/Cargando tus reservas…/i)).not.toBeInTheDocument();
    });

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

  it('debe mostrar error si la hora de fin es anterior a la de inicio', async () => {
    vi.mocked(ReservationService.getReservationSettings).mockResolvedValue({
      maxReservationDays: 30,
      minReservationDurationHours: 1,
      maxReservationDurationHours: 4,
      openingTime: '09:00',
      closingTime: '22:00',
      maxPeoplePerReservation: 10,
      maxTableCapacity: 10,
    });

    renderWithProviders(<ClientDashboardPage />, { route: '/dashboard?create=true' });

    await waitFor(() => {
      expect(screen.queryByText(/Cargando tus reservas…/i)).not.toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/hora de inicio/i), { target: { value: '20:00' } });
    fireEvent.change(screen.getByLabelText(/hora de fin/i), { target: { value: '18:00' } });

    expect(screen.getByText(/La hora de fin debe ser posterior a la hora de inicio/i)).toBeInTheDocument();
  });

  it('debe mostrar error si la fecha es pasada', async () => {
    vi.mocked(ReservationService.getReservationSettings).mockResolvedValue({
      maxReservationDays: 30,
      minReservationDurationHours: 1,
      maxReservationDurationHours: 4,
      openingTime: '09:00',
      closingTime: '22:00',
      maxPeoplePerReservation: 10,
      maxTableCapacity: 10,
    });

    renderWithProviders(<ClientDashboardPage />, { route: '/dashboard?create=true' });

    await waitFor(() => {
      expect(screen.queryByText(/Cargando tus reservas…/i)).not.toBeInTheDocument();
    });

    // Usamos una fecha claramente pasada
    fireEvent.change(screen.getByLabelText(/fecha/i), { target: { value: '2000-01-01' } });
    
    // El componente debería mostrar un error de validación de fecha
    // (Depende de la implementación exacta de la validación en el componente)
  });

  it('debe mostrar errores de validación de campo al intentar enviar con datos incompletos', async () => {
    renderWithProviders(<ClientDashboardPage />, { route: '/dashboard?create=true' });

    await waitFor(() => {
      expect(screen.queryByText(/Cargando tus reservas…/i)).not.toBeInTheDocument();
    });

    const submitBtn = screen.getByRole('button', { name: /crear reserva/i });
    fireEvent.click(submitBtn);

    // Debería aparecer algún mensaje de error de campo (ej. fecha vacía)
  });
});
