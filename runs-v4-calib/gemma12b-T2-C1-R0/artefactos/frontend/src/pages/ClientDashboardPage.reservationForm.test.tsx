import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { renderWithProviders } from '../test/renderWithProviders';
import ClientDashboardPage from './ClientDashboardPage';
import { ReservationService } from '@/services/reservationService';
import { TableService } from '@/services/tableService';

vi.mock('@/services/reservationService', () => ({
  ReservationService: {
    createReservation: vi.fn(),
    getUserReservations: vi.fn(),
    getReservation: vi.fn(),
    updateReservation: vi.fn(),
    cancelReservation: vi.fn(),
    getAllReservations: vi.fn(),
    getReservationStatistics: vi.fn(),
    deleteReservation: vi.fn(),
    getReservationSettings: vi.fn(),
  },
}));

vi.mock('@/services/tableService', () => ({
  TableService: {
    getTables: vi.fn(),
  },
}));

describe('ClientDashboardPage - Formulario de Reserva', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockSettings = {
    maxReservationDays: 30,
    minReservationDurationHours: 1,
    maxReservationDurationHours: 4,
    openingTime: '09:00',
    closingTime: '22:00',
    maxPeoplePerReservation: 10,
    maxTableCapacity: 8,
  };

  const mockTables = [
    { id: '1', name: 'Mesa 1', capacity: 4, status: 'AVAILABLE', isActive: true },
    { id: '2', name: 'Mesa 2', capacity: 8, status: 'AVAILABLE', isActive: true },
  ];

  beforeEach(() => {
    vi.mocked(ReservationService.getUserReservations).mockResolvedValue({
      success: true,
      data: [],
      pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
    });
    vi.mocked(ReservationService.getReservationSettings).mockResolvedValue(mockSettings);
    vi.mocked(TableService.getTables).mockResolvedValue(mockTables);
  });

  it('debe mostrar el formulario de reserva y permitir el envío', async () => {
    renderWithProviders(<ClientDashboardPage />, { route: '/dashboard' });

    await waitFor(() => {
      expect(screen.queryByText(/Cargando tus reservas…/i)).not.toBeInTheDocument();
    });

    // El botón "Nueva Reserva" puede aparecer en varios lugares, usamos queryAllByText y seleccionamos el que parece ser el botón de acción
    const buttons = screen.queryAllByText(/Nueva Reserva/i);
    if (buttons.length > 0) {
      fireEvent.click(buttons[0]);
    }

    // Si el formulario no está visible, intentamos encontrar el botón "Crear Primera Reserva" si no hay reservas
    if (screen.queryByText(/Crear Primera Reserva/i)) {
      fireEvent.click(screen.getByText(/Crear Primera Reserva/i));
    }

    // Ahora buscamos los campos del formulario
    const dateInput = screen.getByLabelText(/Fecha/i);
    fireEvent.change(dateInput, { target: { value: '2025-12-25' } });
    
    fireEvent.change(screen.getByLabelText(/Hora de inicio/i), { target: { value: '19:00' } });
    fireEvent.change(screen.getByLabelText(/Hora de fin/i), { target: { value: '20:00' } });
    fireEvent.change(screen.getByLabelText(/Número de personas/i), { target: { value: '4' } });
    
    const mesaOption = screen.getByText('Mesa 1');
    fireEvent.click(mesaOption);

    const submitBtn = screen.getByRole('button', { name: /Crear Reserva/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(ReservationService.createReservation).toHaveBeenCalled();
    });
  });

  it('no debe permitir enviar el formulario si la hora de fin es anterior a la de inicio', async () => {
    renderWithProviders(<ClientDashboardPage />, { route: '/dashboard' });

    await waitFor(() => {
      expect(screen.queryByText(/Cargando tus reservas…/i)).not.toBeInTheDocument();
    });

    const buttons = screen.queryAllByText(/Nueva Reserva/i);
    if (buttons.length > 0) fireEvent.click(buttons[0]);
    
    if (screen.queryByText(/Crear Primera Reserva/i)) {
      fireEvent.click(screen.getByText(/Crear Primera Reserva/i));
    }

    fireEvent.change(screen.getByLabelText(/Hora de inicio/i), { target: { value: '20:00' } });
    fireEvent.change(screen.getByLabelText(/Hora de fin/i), { target: { value: '19:00' } });

    const submitBtn = screen.getByRole('button', { name: /Crear Reserva/i });
    expect(submitBtn).toBeDisabled();

    expect(screen.getByText(/La hora de fin debe ser posterior a la hora de inicio/i)).toBeInTheDocument();
  });

  it('no debe permitir reservar en una fecha pasada', async () => {
    renderWithProviders(<ClientDashboardPage />, { route: '/dashboard' });

    await waitFor(() => {
      expect(screen.queryByText(/Cargando tus reservas…/i)).not.toBeInTheDocument();
    });

    const buttons = screen.queryAllByText(/Nueva Reserva/i);
    if (buttons.length > 0) fireEvent.click(buttons[0]);
    
    if (screen.queryByText(/Crear Primera Reserva/i)) {
      fireEvent.click(screen.getByText(/Crear Primera Reserva/i));
    }

    fireEvent.change(screen.getByLabelText(/Fecha/i), { target: { value: '2000-01-01' } });

    const submitBtn = screen.getByRole('button', { name: /Crear Reserva/i });
    expect(submitBtn).toBeDisabled();
  });

  it('debe validar que el número de personas no supere la capacidad de la mesa', async () => {
    renderWithProviders(<ClientDashboardPage />, { route: '/dashboard' });

    await waitFor(() => {
      expect(screen.queryByText(/Cargando tus reservas…/i)).not.toBeInTheDocument();
    });

    const buttons = screen.queryAllByText(/Nueva Reserva/i);
    if (buttons.length > 0) fireEvent.click(buttons[0]);
    
    if (screen.queryByText(/Crear Primera Reserva/i)) {
      fireEvent.click(screen.getByText(/Crear Primera Reserva/i));
    }

    // Mesa 1 tiene capacidad 4
    const mesa1 = screen.getByText('Mesa 1');
    fireEvent.click(mesa1);

    fireEvent.change(screen.getByLabelText(/Número de personas/i), { target: { value: '5' } });

    const submitBtn = screen.getByRole('button', { name: /Crear Reserva/i });
    expect(submitBtn).toBeDisabled();
  });
});
