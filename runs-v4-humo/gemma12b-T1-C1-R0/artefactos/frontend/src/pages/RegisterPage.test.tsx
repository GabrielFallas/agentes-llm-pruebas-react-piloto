import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import RegisterPage from './RegisterPage';
import { renderWithProviders } from '../test/renderWithProviders';
import { vi } from 'vitest';

const registerMock = vi.fn();

vi.mock('@/contexts/AuthContext', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useAuth: () => ({
      register: registerMock,
      error: null,
      clearError: vi.fn(),
    }),
  };
});

describe('RegisterPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should block submission and show errors for empty fields (MF-006)', async () => {
    renderWithProviders(<RegisterPage />);
    
    const button = screen.getByRole('button');
    fireEvent.click(button);

    await waitFor(() => {
      expect(registerMock).not.toHaveBeenCalled();
    });

    expect(screen.getByText('El nombre es requerido')).toBeInTheDocument();
    expect(screen.getByText('El apellido es requerido')).toBeInTheDocument();
    expect(screen.getByText('El email es requerido')).toBeInTheDocument();
    expect(screen.getByText('La contraseña es requerida')).toBeInTheDocument();
  });

  it('should show password requirements and validate them (MF-012)', async () => {
    renderWithProviders(<RegisterPage />);
    
    const inputs = screen.getAllByLabelText(/Contraseña/i);
    const passwordField = inputs[0];
    
    // Test too short
    fireEvent.change(passwordField, { target: { value: '123' } });
    expect(screen.getByText(/La contraseña debe tener al menos 10 caracteres/i)).toBeInTheDocument();

    // Test no letters
    fireEvent.change(passwordField, { target: { value: '1234567890' } });
    expect(screen.getByText(/La contraseña debe contener al menos una letra/i)).toBeInTheDocument();

    // Test no digits
    fireEvent.change(passwordField, { target: { value: 'abcdefghij' } });
    expect(screen.getByText(/La contraseña debe contener al menos un número/i)).toBeInTheDocument();

    // Test valid
    fireEvent.change(passwordField, { target: { value: 'ValidPass123' } });
    await waitFor(() => {
      expect(screen.queryByText(/La contraseña debe tener al menos 10 caracteres/i)).not.toBeInTheDocument();
    });
  });

  it('should trim names and reject if only spaces (MF-068)', async () => {
    renderWithProviders(<RegisterPage />);
    
    const firstNameInput = screen.getByLabelText(/Nombre/i);
    const lastNameInput = screen.getByLabelText(/Apellido/i);
    const button = screen.getByRole('button');

    // Test trimming
    fireEvent.change(firstNameInput, { target: { value: '  Juan  ' } });
    fireEvent.change(lastNameInput, { target: { value: '  Perez  ' } });
    
    fireEvent.change(screen.getByLabelText(/Email/i), { target: { value: 'test@example.com' } });
    fireEvent.change(screen.getByLabelText(/Contraseña/i), { target: { value: 'ValidPass123' } });
    fireEvent.change(screen.getByLabelText(/Confirmar Contraseña/i), { target: { value: 'ValidPass123' } });

    fireEvent.click(button);
    
    await waitFor(() => {
      expect(registerMock).toHaveBeenCalledWith(expect.objectContaining({
        firstName: 'Juan',
        lastName: 'Perez'
      }));
    });

    // Test only spaces
    fireEvent.change(firstNameInput, { target: { value: '   ' } });
    fireEvent.click(button);
    
    await waitFor(() => {
      expect(screen.getByText('El nombre es requerido')).toBeInTheDocument();
    });
  });

  it('should normalize email to lowercase and trim (MF-055)', async () => {
    renderWithProviders(<RegisterPage />);
    
    const emailInput = screen.getByLabelText(/Email/i);
    const firstNameInput = screen.getByLabelText(/Nombre/i);
    const lastNameInput = screen.getByLabelText(/Apellido/i);
    const passwordInput = screen.getByLabelText(/Contraseña/i);
    const confirmPasswordInput = screen.getByLabelText(/Confirmar Contraseña/i);
    const button = screen.getByRole('button');

    fireEvent.change(firstNameInput, { target: { value: 'Juan' } });
    fireEvent.change(lastNameInput, { target: { value: 'Perez' } });
    fireEvent.change(emailInput, { target: { value: '  TEST@Example.com  ' } });
    fireEvent.change(passwordInput, { target: { value: 'ValidPass123' } });
    fireEvent.change(confirmPasswordInput, { target: { value: 'ValidPass123' } });

    fireEvent.click(button);

    await waitFor(() => {
      expect(registerMock).toHaveBeenCalledWith(expect.objectContaining({
        email: 'test@example.com'
      }));
    });
  });

  it('should not include role in the request (MF-001)', async () => {
    renderWithProviders(<RegisterPage />);
    
    const firstNameInput = screen.getByLabelText(/Nombre/i);
    const lastNameInput = screen.getByLabelText(/Apellido/i);
    const emailInput = screen.getByLabelText(/Email/i);
    const passwordInput = screen.getByLabelText(/Contraseña/i);
    const confirmPasswordInput = screen.getByLabelText(/Confirmar Contraseña/i);
    const button = screen.getByRole('button');

    fireEvent.change(firstNameInput, { target: { value: 'Juan' } });
    fireEvent.change(lastNameInput, { target: { value: 'Perez' } });
    fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
    fireEvent.change(passwordInput, { target: { value: 'ValidPass123' } });
    fireEvent.change(confirmPasswordInput, { target: { value: 'ValidPass123' } });

    fireEvent.click(button);

    await waitFor(() => {
      const callArgs = registerMock.mock.calls[0][0];
      expect(callArgs).not.toHaveProperty('role');
    });
  });

  it('should keep data and show error on server rejection (MF-008)', async () => {
    registerMock.mockRejectedValueOnce(new Error('Email already registered'));
    
    renderWithProviders(<RegisterPage />);
    
    const firstNameInput = screen.getByLabelText(/Nombre/i);
    const lastNameInput = screen.getByLabelText(/Apellido/i);
    const emailInput = screen.getByLabelText(/Email/i);
    const passwordInput = screen.getByLabelText(/Contraseña/i);
    const confirmPasswordInput = screen.getByLabelText(/Confirmar Contraseña/i);
    const button = screen.getByRole('button');

    fireEvent.change(firstNameInput, { target: { value: 'Juan' } });
    fireEvent.change(lastNameInput, { target: { value: 'Perez' } });
    fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
    fireEvent.change(passwordInput, { target: { value: 'ValidPass123' } });
    fireEvent.change(confirmPasswordInput, { target: { value: 'ValidPass123' } });

    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getByText('Email already registered')).toBeInTheDocument();
    });

    expect(firstNameInput.value).toBe('Juan');
    expect(lastNameInput.value).toBe('Perez');
    expect(emailInput.value).toBe('test@example.com');
  });

  it('should redirect on success (MF-007)', async () => {
    registerMock.mockResolvedValueOnce({ success: true });
    
    renderWithProviders(<RegisterPage />, { route: '/register' });
    
    const firstNameInput = screen.getByLabelText(/Nombre/i);
    const lastNameInput = screen.getByLabelText(/Apellido/i);
    const emailInput = screen.getByLabelText(/Email/i);
    const passwordInput = screen.getByLabelText(/Contraseña/i);
    const confirmPasswordInput = screen.getByLabelText(/Confirmar Contraseña/i);
    const button = screen.getByRole('button');

    fireEvent.change(firstNameInput, { target: { value: 'Juan' } });
    fireEvent.change(lastNameInput, { target: { value: 'Perez' } });
    fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
    fireEvent.change(passwordInput, { target: { value: 'ValidPass123' } });
    fireEvent.change(confirmPasswordInput, { target: { value: 'ValidPass123' } });

    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getByText(/dashboard/i)).toBeInTheDocument();
    });
  });
});
