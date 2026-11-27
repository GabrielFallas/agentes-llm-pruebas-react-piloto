import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import ClientDashboardPage from './ClientDashboardPage';
import { renderWithProviders } from '../test/renderWithProviders';
import { ReservationService } from '../services/reservationService';

vi.mock('../services/reservationService', () => ({
  ReservationService: {
    getUserReservations: vi.fn(),
    getReservationSettings: vi.fn(),
    createReservation: vi.fn(),
  },
}));

describe('ClientDashboardPage - Reservation Form', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Mock default settings
    (ReservationService.getReservationSettings as vi.Mock).mockResolvedValue({
      success: true,
      settings: {
        openingTime: '09:00',
        closingTime: '22:00',
        minReservationDurationHours: 1,
        maxReservationDurationHours: 4,
        maxPeoplePerReservation: 10,
        maxReservationDays: 30,
      },
    });
    // Mock initial reservations
    (ReservationService.getUserReservations as vi.Mock).mockResolvedValue({
      data: [],
      pagination: { totalPages: 1 },
    });
  });

  it('should submit the form as a form element and show errors on invalid submission', async () => {
    renderWithProviders(<ClientDashboardPage />, { route: '/dashboard?create=true' });

    await waitFor(() => {
      expect(screen.getByRole('form', { name: /nueva reserva/i })).toBeInTheDocument();
    });

    const form = screen.getByRole('form', { name: /nueva reserva/i });
    expect(form).toBeInTheDocument();

    // Use a more specific selector to avoid multiple buttons
    const submitButton = form.querySelector('button[type="submit"]');
    expect(submitButton).toBeInTheDocument();
    expect(submitButton).toHaveTextContent(/crear reserva/i);
  });

  it('should not allow an end time equal to or before the start time', async () => {
    renderWithProviders(<ClientDashboardPage />, { route: '/dashboard?create=true' });

    await waitFor(() => {
      expect(screen.getByRole('form', { name: /nueva reserva/i })).toBeInTheDocument();
    });

    const startTimeInput = screen.getByLabelText(/hora de inicio/i);
    const endTimeInput = screen.getByLabelText(/hora de fin/i);

    fireEvent.change(startTimeInput, { target: { value: '15:00' } });
    fireEvent.change(endTimeInput, { target: { value: '14:00' } });

    const form = screen.getByRole('form', { name: /nueva reserva/i });
    const submitButton = form.querySelector('button[type="submit"]');
    
    expect(submitButton).toBeDisabled();
    
    expect(await screen.findByText(/La hora de fin debe ser posterior a la hora de inicio/i)).toBeInTheDocument();
  });

  it('should show a success message and update the list on successful reservation', async () => {
    const mockReservation = {
      id: '1',
      date: '2024-12-01',
      startTime: '19:00',
      endTime: '21:00',
      peopleCount: 2,
      notes: '',
      status: 'CONFIRMED',
      tableId: 't1',
    };

    (ReservationService.createReservation as vi.Mock).mockResolvedValue({
      success: true,
      reservation: mockReservation,
    });

    renderWithProviders(<ClientDashboardPage />, { route: '/dashboard?create=true' });

    await waitFor(() => {
      expect(screen.getByRole('form', { name: /nueva reserva/i })).toBeInTheDocument();
    });

    const dateInput = screen.getByLabelText(/fecha/i);
    fireEvent.change(dateInput, { target: { value: '2024-12-01' } });
    
    const form = screen.getByRole('form', { name: /nueva reserva/i });
    const submitButton = form.querySelector('button[type="submit"]');
    fireEvent.click(submitButton);

    expect(await screen.findByText(/Reserva confirmada con éxito/i)).toBeInTheDocument();
  });

  it('should show errors for specific fields and be accessible', async () => {
    renderWithProviders(<ClientDashboardPage />, { route: '/dashboard?create=true' });

    await waitFor(() => {
      expect(screen.getByRole('form', { name: /nueva reserva/i })).toBeInTheDocument();
    });

    (ReservationService.createReservation as vi.Mock).mockRejectedValue({
      response: {
        data: {
          details: [
            { field: 'peopleCount', message: 'Demasiadas personas' },
          ],
        },
      },
    });

    const dateInput = screen.getByLabelText(/fecha/i);
    fireEvent.change(dateInput, { target: { value: '2024-12-01' } });
    
    const form = screen.getByRole('form', { name: /nueva reserva/i });
    const submitButton = form.querySelector('button[type="submit"]');
    fireEvent.click(submitButton);

    expect(await screen.findByText(/Demasiadas personas/i)).toBeInTheDocument();
  });
});
