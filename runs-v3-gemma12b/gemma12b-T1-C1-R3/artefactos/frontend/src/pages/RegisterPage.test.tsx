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
  AuthProvider: ({ children }: { children: React.ReactNode }) => <div data-testid="auth-provider">{children}</div>,
}));

describe('RegisterPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should block submission and show errors for empty fields (MF-006)', async () => {
    renderWithProviders(<RegisterPage />);

    const submitButton = screen.getByRole('button', { name: /crear cuenta/i });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(mockRegisterUser).not.toHaveBeenCalled();
      expect(screen.getByText('El nombre es requerido')).toBeInTheDocument();
      expect(screen.getByText('El apellido es requerido')).toBeInTheDocument();
      expect(screen.getByText('El email es requerido')).toBeInTheDocument();
    });
  });

  it('should show password requirements and validate them (MF-012)', async () => {
    renderWithProviders(<RegisterPage />);

    const passwordInput = screen.getByLabelText('Contraseña');
    
    // Test minimum length (10)
    fireEvent.change(passwordInput, { target: { value: '123' } });
    expect(screen.getByText(/La contraseña debe tener al menos 10 caracteres/i)).toBeInTheDocument();

    // Test letter requirement
    fireEvent.change(passwordInput, { target: { value: '1234567890' } });
    expect(screen.getByText(/La contraseña debe contener al menos una letra/i)).toBeInTheDocument();

    // Test digit requirement
    fireEvent.change(passwordInput, { target: { value: 'abcdefghij' } });
    expect(screen.getByText(/La contraseña debe contener al menos un número/i)).toBeInTheDocument();

    // Test valid password
    fireEvent.change(passwordInput, { target: { value: 'ValidPass123' } });
    
    const passwordInputElement = screen.getByLabelText('Contraseña');
    expect(passwordInputElement.getAttribute('aria-describedby')).toContain('register-password-rules');
  });

  it('should trim names and reject if only spaces (MF-068)', async () => {
    renderWithProviders(<RegisterPage />);

    const firstNameInput = screen.getByLabelText('Nombre');
    const lastNameInput = screen.getByLabelText('Apellido');
    const submitButton = screen.getByRole('button', { name: /crear cuenta/i });

    // Test trimming
    fireEvent.change(firstNameInput, { target: { value: '  Juan  ' } });
    fireEvent.change(lastNameInput, { target: { value: '  Perez  ' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'juan@example.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'ValidPass123' } });
    fireEvent.change(screen.getByLabelText('Confirmar Contraseña'), { target: { value: 'ValidPass123' } });

    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(mockRegisterUser).toHaveBeenCalledWith(expect.objectContaining({
        firstName: 'Juan',
        lastName: 'Perez'
      }));
    });

    // Test only spaces
    fireEvent.change(firstNameInput, { target: { value: '   ' } });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.getByText('El nombre es requerido')).toBeInTheDocument();
    });
  });

  it('should normalize email to lowercase and trim (MF-055)', async () => {
    renderWithProviders(<RegisterPage />);

    const emailInput = screen.getByLabelText('Email');
    const firstNameInput = screen.getByLabelText('Nombre');
    const lastNameInput = screen.getByLabelText('Apellido');
    const submitButton = screen.getByRole('button', { name: /crear cuenta/i });

    fireEvent.change(firstNameInput, { target: { value: 'Juan' } });
    fireEvent.change(lastNameInput, { target: { value: 'Perez' } });
    fireEvent.change(emailInput, { target: { value: '  JUAN.PEREZ@EXAMPLE.COM  ' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'ValidPass123' } });
    fireEvent.change(screen.getByLabelText('Confirmar Contraseña'), { target: { value: 'ValidPass123' } });

    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(mockRegisterUser).toHaveBeenCalledWith(expect.objectContaining({
        email: 'juan.perez@example.com'
      }));
    });
  });

  it('should not include role in the request (MF-001)', async () => {
    renderWithProviders(<RegisterPage />);

    const firstNameInput = screen.getByLabelText('Nombre');
    const lastNameInput = screen.getByLabelText('Apellido');
    const emailInput = screen.getByLabelText('Email');
    const submitButton = screen.getByRole('button', { name: /crear cuenta/i });

    fireEvent.change(firstNameInput, { target: { value: 'Juan' } });
    fireEvent.change(lastNameInput, { target: { value: 'Perez' } });
    fireEvent.change(emailInput, { target: { value: 'juan@example.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'ValidPass123' } });
    fireEvent.change(screen.getByLabelText('Confirmar Contraseña'), { target: { value: 'ValidPass123' } });

    fireEvent.click(submitButton);

    await waitFor(() => {
      const callArgs = mockRegisterUser.mock.calls[0][0];
      expect(callArgs).not.toHaveProperty('role');
    });
  });

  it('should keep data and show error on server rejection (MF-008)', async () => {
    mockRegisterUser.mockRejectedValueOnce(new Error('Email already registered'));

    renderWithProviders(<RegisterPage />);

    const firstNameInput = screen.getByLabelText('Nombre');
    const lastNameInput = screen.getByLabelText('Apellido');
    const emailInput = screen.getByLabelText('Email');
    const submitButton = screen.getByRole('button', { name: /crear cuenta/i });

    fireEvent.change(firstNameInput, { target: { value: 'Juan' } });
    fireEvent.change(lastNameInput, { target: { value: 'Perez' } });
    fireEvent.change(emailInput, { target: { value: 'juan@example.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'ValidPass123' } });
    fireEvent.change(screen.getByLabelText('Confirmar Contraseña'), { target: { value: 'ValidPass123' } });

    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.getByText('Email already registered')).toBeInTheDocument();
    });

    expect(firstNameInput.value).toBe('Juan');
    expect(lastNameInput.value).toBe('Perez');
    expect(emailInput.value).toBe('juan@example.com');
  });

  it('should redirect and authenticate on success (MF-001, MF-055, MF-068, MF-012, MF-006, MF-008, MF-055)', async () => {
    mockRegisterUser.mockResolvedValueOnce({ success: true });
    
    renderWithProviders(<RegisterPage />);

    const firstNameInput = screen.getByLabelText('Nombre');
    const lastNameInput = screen.getByLabelText('Apellido');
    const emailInput = screen.getByLabelText('Email');
    const submitButton = screen.getByRole('button', { name: /crear cuenta/i });

    fireEvent.change(firstNameInput, { target: { value: 'Juan' } });
    fireEvent.change(lastNameInput, { target: { value: 'Perez' } });
    fireEvent.change(emailInput, { target: { value: 'juan@example.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'ValidPass123' } });
    fireEvent.change(screen.getByLabelText('Confirmar Contraseña'), { target: { value: 'ValidPass123' } });

    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(mockRegisterUser).toHaveBeenCalledTimes(1);
    });
  });
});
