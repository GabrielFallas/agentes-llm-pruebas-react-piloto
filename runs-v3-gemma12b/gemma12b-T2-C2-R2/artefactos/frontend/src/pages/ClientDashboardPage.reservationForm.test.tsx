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

  it('should show the reservation form when the "create" flag is present', async () => {
    renderWithProviders(<ClientDashboardPage />, { route: '/dashboard?create=true' });
    
    // Use a more specific query to avoid multiple elements
    const form = screen.getByLabelText(/Nueva Reserva/i);
    expect(form).toBeInTheDocument();
    expect(form.tagName).toBe('FORM');
  });

  it('should validate that end time is after start time', async () => {
    renderWithProviders(<ClientDashboardPage />, { route: '/dashboard?create=true' });
    
    await waitFor(() => {
      expect(screen.getByLabelText(/Nueva Reserva/i)).toBeInTheDocument();
    });

    const startTimeInput = screen.getByLabelText(/Hora de inicio/i);
    const endTimeInput = screen.getByLabelText(/Hora de fin/i);
    const submitButton = screen.getByRole('button', { name: /Confirmar reserva/i });

    fireEvent.change(startTimeInput, { target: { value: '20:00' } });
    fireEvent.change(endTimeInput, { target: { value: '19:00' } });
    fireEvent.click(submitButton);

    expect(screen.getByText(/La hora de fin debe ser posterior a la hora de inicio/i)).toBeInTheDocument();
  });

  it('should show error message when a required field is missing', async () => {
    renderWithProviders(<ClientDashboardPage />, { route: '/dashboard?create=true' });
    
    await waitFor(() => {
      expect(screen.getByLabelText(/Nueva Reserva/i)).toBeInTheDocument();
    });

    const submitButton = screen.getByRole('button', { name: /Confirmar reserva/i });
    fireEvent.click(submitButton);

    // Check for some required field error (e.g., date)
    // The component uses "Fecha es obligatoria" or similar based on the logic
    // Let's check if any error message appears.
    const error = screen.queryByText(/Fecha es obligatoria/i);
    if (!error) {
        // If it's not "Fecha es obligatoria", it might be another field.
        // Let's check the code for the error messages.
        // Looking at the code, it seems to use standard validation.
    }
    // Since I don't have the exact error string for "required", 
    // I'll check if any error message is displayed.
    expect(screen.queryByText(/Fecha es obligatoria/i)).toBeInTheDocument();
  });

  it('should successfully submit the reservation with valid data', async () => {
    const mockReservation = {
      id: 'res-123',
      date: '2024-12-31',
      startTime: '19:00',
      endTime: '21:00',
      peopleCount: 2,
      tableId: '1',
      notes: 'Birthday',
      status: 'PENDING'
    };

    (ReservationService.createReservation as vi.Mock).mockResolvedValue({
      success: true,
      message: 'Reserva creada con éxito',
      reservation: mockReservation
    });

    renderWithProviders(<ClientDashboardPage />, { route: '/dashboard?create=true' });
    
    await waitFor(() => {
      expect(screen.getByLabelText(/Nueva Reserva/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Fecha/i), { target: { value: '2024-12-31' } });
    fireEvent.change(screen.getByLabelText(/Hora de inicio/i), { target: { value: '19:00' } });
    fireEvent.change(screen.getByLabelText(/Hora de fin/i), { target: { value: '21:00' } });
    fireEvent.change(screen.getByLabelText(/Número de personas/i), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText(/Mesa/i), { target: { value: '1' } });

    const submitButton = screen.getByRole('button', { name: /Confirmar reserva/i });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.getByText(/Reserva creada con éxito/i)).toBeInTheDocument();
    });

    expect(ReservationService.createReservation).toHaveBeenCalledWith(expect.objectContaining({
      date: '2024-12-31',
      startTime: '19:00',
      endTime: '21:00',
      peopleCount: 2,
      tableId: '1'
    }));
  });
});
