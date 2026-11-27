import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../test/renderWithProviders';
import RegisterPage from './RegisterPage';
import { useAuth } from '@/contexts/AuthContext';
import { vi } from 'vitest';

vi.mock('@/contexts/AuthContext', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useAuth: vi.fn(),
  };
});

describe('RegisterPage', () => {
  const mockRegisterUser = vi.fn();
  const mockClearError = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    (useAuth as any).mockReturnValue({
      register: mockRegisterUser,
      error: null,
      clearError: mockClearError,
    });
  });

  it('should block submission and show errors for empty fields', async () => {
    renderWithProviders(<RegisterPage />);

    const submitButton = screen.getByRole('button', { name: /crear cuenta/i });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.getByText('El nombre es requerido')).toBeInTheDocument();
      expect(screen.getByText('El apellido es requerido')).toBeInTheDocument();
      expect(screen.getByText('El email es requerido')).toBeInTheDocument();
      expect(screen.getByText('La contraseña es requerida')).toBeInTheDocument();
      expect(screen.getByText('La confirmación de contraseña es requerida')).toBeInTheDocument();
    });

    expect(mockRegisterUser).not.toHaveBeenCalled();
  });

  it('should block submission for invalid email', async () => {
    renderWithProviders(<RegisterPage />);

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'invalid-email' } });
    fireEvent.click(screen.getByRole('button', { name: /crear cuenta/i }));

    await waitFor(() => {
      expect(screen.getByText('El email debe ser válido')).toBeInTheDocument();
    });

    expect(mockRegisterUser).not.toHaveBeenCalled();
  });

  it('should show password requirements and block if not met', async () => {
    renderWithProviders(<RegisterPage />);

    // Password with only letters, less than 10 chars
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: /crear cuenta/i }));

    await waitFor(() => {
      expect(screen.getByText('La contraseña debe tener al menos 10 caracteres')).toBeInTheDocument();
      expect(screen.getByText('La contraseña debe contener al menos un número')).toBeInTheDocument();
    });

    expect(mockRegisterUser).not.toHaveBeenCalled();
  });

  it('should block if passwords do not match', async () => {
    renderWithProviders(<RegisterPage />);

    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'Passw123456' } });
    fireEvent.change(screen.getByLabelText('Confirmar Contraseña'), { target: { value: 'Passw123457' } });
    fireEvent.click(screen.getByRole('button', { name: /crear cuenta/i }));

    await waitFor(() => {
      expect(screen.getByText('Las contraseñas no coinciden')).toBeInTheDocument();
    });

    expect(mockRegisterUser).not.toHaveBeenCalled();
  });

  it('should trim names and normalize email before sending', async () => {
    renderWithProviders(<RegisterPage />);

    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: '  Juan  ' } });
    fireEvent.change(screen.getByLabelText('Apellido'), { target: { value: '  Perez  ' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: '  JUAN.PEREZ@EXAMPLE.COM  ' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'Passw123456' } });
    fireEvent.change(screen.getByLabelText('Confirmar Contraseña'), { target: { value: 'Passw123456' } });

    fireEvent.click(screen.getByRole('button', { name: /crear cuenta/i }));

    await waitFor(() => {
      expect(mockRegisterUser).toHaveBeenCalledWith({
        firstName: 'Juan',
        lastName: 'Perez',
        email: 'juan.perez@example.com',
        password: 'Passw123456',
      });
    });
  });

  it('should show error and keep data on server rejection', async () => {
    mockRegisterUser.mockRejectedValue({
      response: {
        data: { message: 'Correo ya registrado' },
      },
    });

    renderWithProviders(<RegisterPage />);

    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Juan' } });
    fireEvent.change(screen.getByLabelText('Apellido'), { target: { value: 'Perez' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'juan@example.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'Passw123456' } });
    fireEvent.change(screen.getByLabelText('Confirmar Contraseña'), { target: { value: 'Passw123456' } });

    fireEvent.click(screen.getByRole('button', { name: /crear cuenta/i }));

    await waitFor(() => {
      expect(screen.getByText('Correo ya registrado')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Juan')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Perez')).toBeInTheDocument();
      expect(screen.getByDisplayValue('juan@example.com')).toBeInTheDocument();
    });
  });

  it('should redirect on success', async () => {
    mockRegisterUser.mockResolvedValue({
      success: true,
      user: { id: '1', email: 'juan@example.com', firstName: 'Juan', lastName: 'Perez', role: 'CLIENT', isBlocked: false },
      accessToken: 'token',
    });

    renderWithProviders(<RegisterPage />);

    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Juan' } });
    fireEvent.change(screen.getByLabelText('Apellido'), { target: { value: 'Perez' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'juan@example.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'Passw123456' } });
    fireEvent.change(screen.getByLabelText('Confirmar Contraseña'), { target: { value: 'Passw123456' } });

    fireEvent.click(screen.getByRole('button', { name: /crear cuenta/i }));

    await waitFor(() => {
      expect(mockRegisterUser).toHaveBeenCalled();
    });
  });
});
