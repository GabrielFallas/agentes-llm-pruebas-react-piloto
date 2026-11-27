import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import ClientDashboardPage from './ClientDashboardPage';
import { renderWithProviders } from '@/test/renderWithProviders';
import { ReservationService } from '@/services/reservationService';
import { TableService } from '@/services/tableService';

vi.mock('@/services/reservationService');
vi.mock('@/services/tableService');

describe('ClientDashboardPage - Reservation Form', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Mock initial data
    (ReservationService.getUserReservations as vi.Mock).mockResolvedValue({
      data: [],
      pagination: { totalPages: 1 }
    });
    (ReservationService.getReservationSettings as vi.Mock).mockResolvedValue({
      success: true,
      settings: {
        openingTime: '08:00',
        closingTime: '22:00',
        minReservationDurationHours: 1,
        maxReservationDurationHours: 4,
        maxReservationDays: 30,
        maxPeoplePerReservation: 10,
      }
    });
    (TableService.getTables as vi.Mock).mockResolvedValue({
      success: true,
      data: [
        { id: '1', name: 'Mesa 1', capacity: 4 },
        { id: '2', name: 'Mesa 2', capacity: 2 },
      ]
    });
  });

  it('should show the reservation form when "create" flag is present', async () => {
    renderWithProviders(<ClientDashboardPage />, { route: '/dashboard?create=true' });
    
    await waitFor(() => {
      const titles = screen.getAllByText(/Nueva Reserva/i);
      expect(titles.length).toBeGreaterThan(0);
    });
  });

  it('should validate that end time is after start time', async () => {
    renderWithProviders(<ClientDashboardPage />, { route: '/dashboard?create=true' });
    
    await waitFor(() => {
      expect(screen.getAllByText(/Nueva Reserva/i).length).toBeGreaterThan(0);
    });

    const startTimeInput = screen.getByLabelText(/Hora de inicio/i);
    const endTimeInput = screen.getByLabelText(/Hora de fin/i);

    fireEvent.change(startTimeInput, { target: { value: '20:00' } });
    fireEvent.change(endTimeInput, { target: { value: '19:00' } });

    const form = screen.getByRole('form', { name: /Nueva Reserva/i });
    fireEvent.submit(form);

    // The error message is "La hora de fin debe ser posterior a la hora de inicio"
    // It is shown in a div with class "bg-red-50"
    expect(await screen.findByText(/La hora de fin debe ser posterior a la hora de inicio/i)).toBeInTheDocument();
  });

  it('should show error message when date is in the past', async () => {
    const mockDate = new Date('2023-01-01T12:00:00Z');
    vi.useFakeTimers();
    vi.setSystemTime(mockDate);

    renderWithProviders(<ClientDashboardPage />, { route: '/dashboard?create=true' });
    
    await waitFor(() => {
      expect(screen.getAllByText(/Nueva Reserva/i).length).toBeGreaterThan(0);
    });

    const dateInput = screen.getByLabelText(/Fecha/i);
    fireEvent.change(dateInput, { target: { value: '2022-12-31' } });

    const form = screen.getByRole('form', { name: /Nueva Reserva/i });
    fireEvent.submit(form);

    // Since we don't have a real server, we expect the component to show an error.
    // The spec says "the interface shows the message from the server".
    // In our mock, we can simulate a server error if we want, but let's see what happens.
    // If it doesn't show anything, we might need to mock the server response.
    
    await waitFor(() => {
      const error = screen.queryByRole('alert');
      expect(error).toBeInTheDocument();
    });

    vi.useRealTimers();
  });

  it('should successfully create a reservation with valid data', async () => {
    const mockReservation = {
      id: 'res-123',
      date: '2024-12-01',
      startTime: '19:00',
      endTime: '21:00',
      peopleCount: 2,
      tableId: '1',
      notes: 'Birthday',
      status: 'CONFIRMED'
    };

    (ReservationService.createReservation as vi.Mock).mockResolvedValue(mockReservation);

    renderWithProviders(<ClientDashboardPage />, { route: '/dashboard?create=true' });
    
    await waitFor(() => {
      expect(screen.getAllByText(/Nueva Reserva/i).length).toBeGreaterThan(0);
    });

    fireEvent.change(screen.getByLabelText(/Fecha/i), { target: { value: '2024-12-01' } });
    fireEvent.change(screen.getByLabelText(/Hora de inicio/i), { target: { value: '19:00' } });
    fireEvent.change(screen.getByLabelText(/Hora de fin/i), { target: { value: '21:00' } });
    fireEvent.change(screen.getByLabelText(/Número de personas/i), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText(/Mesa/i), { target: { value: '1' } });

    const form = screen.getByRole('form', { name: /Nueva Reserva/i });
    fireEvent.submit(form);

    await waitFor(() => {
      expect(screen.getByText(/Reserva confirmada con éxito/i)).toBeInTheDocument();
    });

    expect(ReservationService.createReservation).toHaveBeenCalledWith(expect.objectContaining({
      date: '2024-12-01',
      startTime: '19:00',
      endTime: '21:00',
      peopleCount: 2,
      tableId: '1'
    }));
  });
});
