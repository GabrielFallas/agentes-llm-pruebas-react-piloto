import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import RegisterPage from './RegisterPage';
import { renderWithProviders } from '@/test/renderWithProviders';
import { vi } from 'vitest';

const mockRegisterUser = vi.fn();
const mockClearError = vi.fn();

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    register: mockRegisterUser,
    error: null,
    clearError: mockClearError,
  }),
  AuthProvider: ({ children }: { children: React.ReactNode }) => <div id="auth-provider">{children}</div>,
}));

describe('RegisterPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should block submission and show errors for empty fields (MF-006)', async () => {
    renderWithProviders(<RegisterPage />);

    const submitButton = screen.getByRole('button', { name: /Crear Cuenta/i });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(mockRegisterUser).not.toHaveBeenCalled();
    });

    expect(screen.getByText('El nombre es requerido')).toBeInTheDocument();
    expect(screen.getByText('El apellido es requerido')).toBeInTheDocument();
    expect(screen.getByText('El email es requerido')).toBeInTheDocument();
    expect(screen.getByText('La contraseña es requerida')).toBeInTheDocument();
    expect(screen.getByText('La confirmación de contraseña es requerida')).toBeInTheDocument();
  });

  it('should show password requirements and validate them (MF-012)', async () => {
    renderWithProviders(<RegisterPage />);

    expect(screen.getByText('La contraseña debe cumplir:')).toBeInTheDocument();
    
    const passwordInput = screen.getByLabelText('Contraseña');
    fireEvent.change(passwordInput, { target: { value: 'Short1' } });
    
    const submitButton = screen.getByRole('button', { name: /Crear Cuenta/i });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.getByText('La contraseña debe tener al menos 10 caracteres')).toBeInTheDocument();
    });
  });

  it('should trim names and reject if only spaces (MF-068)', async () => {
    renderWithProviders(<RegisterPage />);

    const firstNameInput = screen.getByLabelText('Nombre');
    const lastNameInput = screen.getByLabelText('Apellido');
    const submitButton = screen.getByRole('button', { name: /Crear Cuenta/i });

    fireEvent.change(firstNameInput, { target: { value: '   ' } });
    fireEvent.change(lastNameInput, { target: { value: '   ' } });
    
    fireEvent.click(submitButton);
    
    await waitFor(() => {
      expect(screen.getByText('El nombre es requerido')).toBeInTheDocument();
    });
  });

  it('should normalize email to lowercase and trim (MF-055)', async () => {
    renderWithProviders(<RegisterPage />);

    const firstNameInput = screen.getByLabelText('Nombre');
    const lastNameInput = screen.getByLabelText('Apellido');
    const emailInput = screen.getByLabelText('Email');
    const passwordInput = screen.getByLabelText('Contraseña');
    const confirmPasswordInput = screen.getByLabelText('Confirmar Contraseña');
    const submitButton = screen.getByRole('button', { name: /Crear Cuenta/i });

    fireEvent.change(firstNameInput, { target: { value: 'Juan' } });
    fireEvent.change(lastNameInput, { target: { value: 'Perez' } });
    fireEvent.change(emailInput, { target: { value: '  USER@Example.COM  ' } });
    fireEvent.change(passwordInput, { target: { value: 'Password12345' } });
    fireEvent.change(confirmPasswordInput, { target: { value: 'Password12345' } });

    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(mockRegisterUser).toHaveBeenCalledWith(expect.objectContaining({
        email: 'user@example.com'
      }));
    });
  });

  it('should not include role in the request (MF-001)', async () => {
    renderWithProviders(<RegisterPage />);

    const firstNameInput = screen.getByLabelText('Nombre');
    const lastNameInput = screen.getByLabelText('Apellido');
    const emailInput = screen.getByLabelText('Email');
    const passwordInput = screen.getByLabelText('Contraseña');
    const confirmPasswordInput = screen.getByLabelText('Confirmar Contraseña');
    const submitButton = screen.getByRole('button', { name: /Crear Cuenta/i });

    fireEvent.change(firstNameInput, { target: { value: 'Juan' } });
    fireEvent.change(lastNameInput, { target: { value: 'Perez' } });
    fireEvent.change(emailInput, { target: { value: 'juan@example.com' } });
    fireEvent.change(passwordInput, { target: { value: 'Password12345' } });
    fireEvent.change(confirmPasswordInput, { target: { value: 'Password12345' } });

    fireEvent.click(submitButton);

    await waitFor(() => {
      const callArgs = mockRegisterUser.mock.calls[0][0];
      expect(callArgs).not.toHaveProperty('role');
    });
  });

  it('should keep data and show error on server rejection (MF-008)', async () => {
    mockRegisterUser.mockRejectedValueOnce({
      response: { data: { message: 'Email already registered' } }
    });
    
    renderWithProviders(<RegisterPage />);

    const firstNameInput = screen.getByLabelText('Nombre');
    const lastNameInput = screen.getByLabelText('Apellido');
    const emailInput = screen.getByLabelText('Email');
    const passwordInput = screen.getByLabelText('Contraseña');
    const confirmPasswordInput = screen.getByLabelText('Confirmar Contraseña');
    const submitButton = screen.getByRole('button', { name: /Crear Cuenta/i });

    fireEvent.change(firstNameInput, { target: { value: 'Juan' } });
    fireEvent.change(lastNameInput, { target: { value: 'Perez' } });
    fireEvent.change(emailInput, { target: { value: 'juan@example.com' } });
    fireEvent.change(passwordInput, { target: { value: 'Password12345' } });
    fireEvent.change(confirmPasswordInput, { target: { value: 'Password12345' } });

    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.getByText('Email already registered')).toBeInTheDocument();
    });

    expect(firstNameInput.value).toBe('Juan');
    expect(lastNameInput.value).toBe('Perez');
    expect(emailInput.value).toBe('juan@example.com');
  });

  it('should redirect to dashboard on success (MF-001)', async () => {
    mockRegisterUser.mockResolvedValueOnce({});
    
    renderWithProviders(<RegisterPage />);

    const firstNameInput = screen.getByLabelText('Nombre');
    const lastNameInput = screen.getByLabelText('Apellido');
    const emailInput = screen.getByLabelText('Email');
    const passwordInput = screen.getByLabelText('Contraseña');
    const confirmPasswordInput = screen.getByLabelText('Confirmar Contraseña');
    const submitButton = screen.getByRole('button', { name: /Crear Cuenta/i });

    fireEvent.change(firstNameInput, { target: { value: 'Juan' } });
    fireEvent.change(lastNameInput, { target: { value: 'Perez' } });
    fireEvent.change(emailInput, { target: { value: 'juan@example.com' } });
    fireEvent.change(passwordInput, { target: { value: 'Password12345' } });
    fireEvent.change(confirmPasswordInput, { target: { value: 'Password12345' } });

    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.getByText(/dashboard/i)).toBeInTheDocument();
    });
  });
});
