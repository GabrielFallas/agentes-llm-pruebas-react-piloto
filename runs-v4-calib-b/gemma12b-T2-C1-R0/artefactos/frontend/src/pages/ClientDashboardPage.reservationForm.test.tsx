import { renderWithProviders } from '@/test/renderWithProviders';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import ClientDashboardPage from '@/pages/ClientDashboardPage';
import { ReservationService } from '@/services/reservationService';
import { TableService } from '@/services/tableService';

vi.mock('@/services/reservationService');
vi.mock('@/services/tableService');

describe('ClientDashboardPage - Formulario de Reserva', () => {
  const mockSettings = {
    openingTime: '10:00',
    closingTime: '22:00',
    minReservationDurationHours: 1,
    maxReservationDurationHours: 4,
    maxPeoplePerReservation: 10,
    maxReservationDays: 7,
  };

  const mockTables = [
    { id: '1', name: 'Mesa 1', capacity: 4, isActive: true },
    { id: '2', name: 'Mesa 2', capacity: 2, isActive: true },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(ReservationService.getReservationSettings).mockResolvedValue(mockSettings);
    vi.mocked(TableService.getTables).mockResolvedValue({
      data: mockTables,
      pagination: { totalPages: 1, page: 1, total: 2, limit: 10 },
    });
    vi.mocked(ReservationService.getUserReservations).mockResolvedValue({
      data: [],
      pagination: { totalPages: 1, page: 1, total: 0, limit: 10 },
    });
  });

  it('debe mostrar el formulario de reserva cuando el parámetro "create" está presente', async () => {
    renderWithProviders(<ClientDashboardPage />, { route: '/dashboard?create=true' });

    await waitFor(() => {
      expect(screen.getByText(/Nueva Reserva/i)).toBeInTheDocument();
    });
  });

  it('debe validar que el formulario no se envía si está incompleto y mostrar errores', async () => {
    renderWithProviders(<ClientDashboardPage />, { route: '/dashboard?create=true' });

    await waitFor(() => {
      expect(screen.getByLabelText(/Mesa/i)).toBeInTheDocument();
    });

    const submitButton = screen.getByRole('button', { name: /Confirmar reserva/i });
    fireEvent.click(submitButton);

    expect(ReservationService.createReservation).not.toHaveBeenCalled();
  });

  it('debe mostrar error si la hora de fin es igual o anterior a la de inicio', async () => {
    renderWithProviders(<ClientDashboardPage />, { route: '/dashboard?create=true' });

    await waitFor(() => {
      const startTimeInput = screen.getByLabelText(/Hora de inicio/i);
      const endTimeInput = screen.getByLabelText(/Hora de fin/i);
      
      fireEvent.change(startTimeInput, { target: { value: '15:00' } });
      fireEvent.change(endTimeInput, { target: { value: '14:00' } });
      
      fireEvent.click(screen.getByRole('button', { name: /Confirmar reserva/i }));

      expect(screen.getByText(/La hora de fin debe ser posterior a la hora de inicio/i)).toBeInTheDocument();
    });
  });

  it('debe enviar una solicitud exitosa y mostrar mensaje de éxito', async () => {
    const mockReservation = {
      id: '123',
      date: '2024-12-31',
      startTime: '19:00',
      endTime: '21:00',
      peopleCount: 2,
      notes: '',
      status: 'PENDING',
      tableId: '1',
    };

    vi.mocked(ReservationService.createReservation).mockResolvedValue(mockReservation);

    renderWithProviders(<ClientDashboardPage />, { route: '/dashboard?create=true' });

    await waitFor(() => {
      expect(screen.getByLabelText(/Fecha/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Fecha/i), { target: { value: '2024-12-31' } });
    fireEvent.change(screen.getByLabelText(/Hora de inicio/i), { target: { value: '19:00' } });
    fireEvent.change(screen.getByLabelText(/Hora de fin/i), { target: { value: '21:00' } });

    const submitButton = screen.getByRole('button', { name: /Confirmar reserva/i });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.getByText(/Reserva confirmada con éxito/i)).toBeInTheDocument();
    });
  });
});
