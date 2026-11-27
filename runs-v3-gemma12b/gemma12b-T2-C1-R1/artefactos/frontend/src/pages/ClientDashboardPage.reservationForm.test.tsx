import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { renderWithProviders } from '@/test/renderWithProviders';
import ClientDashboardPage from './ClientDashboardPage';
import { ReservationService } from '@/services/reservationService';

vi.mock('@/services/reservationService', () => ({
  ReservationService: {
    createReservation: vi.fn(),
    getUserReservations: vi.fn(),
    getReservationSettings: vi.fn(),
    cancelReservation: vi.fn(),
  },
}));

vi.mock('@/services/tableService', () => ({
  TableService: {
    getTables: vi.fn(),
    checkAvailability: vi.fn(),
  },
}));

describe('ClientDashboardPage - Formulario de Reserva', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    
    // Mock settings
    (ReservationService.getReservationSettings as any).mockResolvedValue({
      openingTime: '18:00',
      closingTime: '23:00',
      minReservationDurationHours: 1,
      maxReservationDurationHours: 3,
      maxReservationDays: 30,
      maxPeoplePerReservation: 10,
    });

    // Mock initial reservations
    (ReservationService.getUserReservations as any).mockResolvedValue({
      data: [],
      pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
    });
  });

  it('debe mostrar el botón "Crear Reserva" y abrir el formulario', async () => {
    renderWithProviders(<ClientDashboardPage />);
    
    // El botón "Crear Reserva" está en la lista de reservas (o en el botón de acción)
    // Según el código, hay un botón "Crear Reserva" que activa showCreateForm
    const createBtn = screen.getByRole('button', { name: /crear reserva/i });
    expect(createBtn).toBeInTheDocument();

    fireEvent.click(createBtn);

    // Verificar que el título "Nueva Reserva" aparece
    await waitFor(() => {
      expect(screen.getByText('Nueva Reserva')).toBeInTheDocument();
    });
  });

  it('debe enviar el formulario correctamente con datos válidos', async () => {
    (ReservationService.createReservation as any).mockResolvedValue({
      success: true,
      message: 'Reserva creada exitosamente',
      reservation: { id: '1', date: '2023-10-10', startTime: '19:00', endTime: '20:00', table: { id: 't1', capacity: 4 }, peopleCount: 2, notes: '' },
    });

    renderWithProviders(<ClientDashboardPage />);

    // Abrir formulario
    fireEvent.click(screen.getByRole('button', { name: /crear reserva/i }));

    // Llenar datos
    fireEvent.change(screen.getByLabelText(/fecha/i), { target: { value: '2023-10-10' } });
    fireEvent.change(screen.getByLabelText(/número de personas/i), { target: { value: '4' } });
    fireEvent.change(screen.getByLabelText(/hora de inicio/i), { target: { value: '19:00' } });
    fireEvent.change(screen.getByLabelText(/hora de fin/i), { target: { value: '20:00' } });
    
    // Seleccionar una mesa (esto es difícil de testear sin saber cómo se renderiza el selector de mesas)
    // Pero el botón de envío debería estar habilitado si los datos son válidos
    const submitBtn = screen.getByRole('button', { name: /crear reserva/i });
    expect(submitBtn).not.toBeDisabled();

    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(ReservationService.createReservation).toHaveBeenCalled();
    });

    expect(screen.getByText('Reserva creada exitosamente')).toBeInTheDocument();
  });

  it('no debe enviar el formulario si el intervalo de tiempo es inválido', async () => {
    renderWithProviders(<ClientDashboardPage />);

    // Abrir formulario
    fireEvent.click(screen.getByRole('button', { name: /crear reserva/i }));

    // Llenar datos con hora de fin anterior a la de inicio
    fireEvent.change(screen.getByLabelText(/hora de inicio/i), { target: { value: '20:00' } });
    fireEvent.change(screen.getByLabelText(/hora de fin/i), { target: { value: '19:00' } });

    const submitBtn = screen.getByRole('button', { name: /crear reserva/i });
    
    // El botón debería estar deshabilitado por la validación de tiempo
    expect(submitBtn).toBeDisabled();

    fireEvent.click(submitBtn);

    // No debería llamar al servicio
    await waitFor(() => {
      expect(ReservationService.createReservation).not.toHaveBeenCalled();
    });
  });

  it('debe mostrar error si el servidor rechaza la fecha', async () => {
    const errorMsg = 'Fecha no permitida';
    (ReservationService.createReservation as any).mockRejectedValue({
      success: false,
      message: errorMsg,
    });

    renderWithProviders(<ClientDashboardPage />);

    // Abrir formulario
    fireEvent.click(screen.getByRole('button', { name: /crear reserva/i }));
    
    fireEvent.change(screen.getByLabelText(/fecha/i), { target: { value: '2020-01-01' } });
    fireEvent.change(screen.getByLabelText(/hora de inicio/i), { target: { value: '19:00' } });
    fireEvent.change(screen.getByLabelText(/hora de fin/i), { target: { value: '20:00' } });
    
    const submitBtn = screen.getByRole('button', { name: /crear reserva/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText(errorMsg)).toBeInTheDocument();
    });
  });
});
