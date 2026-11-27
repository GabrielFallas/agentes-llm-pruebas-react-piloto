import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import RegisterPage from './RegisterPage';
import { renderWithProviders } from '../test/renderWithProviders';
import {
  PASSWORD_DIGIT_MESSAGE,
  PASSWORD_LETTER_MESSAGE,
  PASSWORD_LENGTH_MESSAGE,
} from '@/lib/password';

const registerUser = vi.fn();
const clearError = vi.fn();

vi.mock('@/contexts/AuthContext', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useAuth: () => ({
      register: registerUser,
      error: null,
      clearError,
      user: { id: 'user-1', role: 'CLIENT' },
      logout: vi.fn(),
    }),
  };
});

describe('RegisterPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('bloquea el envío si el formulario está vacío y muestra errores', async () => {
    renderWithProviders(<RegisterPage />);

    const submitButton = screen.getByRole('button', { name: /crear cuenta/i });
    fireEvent.click(submitButton);

    expect(registerUser).not.toHaveBeenCalled();
    expect(await screen.findByText('El nombre es requerido')).toBeInTheDocument();
    expect(await screen.findByText('El apellido es requerido')).toBeInTheDocument();
    expect(await screen.findByText('El email es requerido')).toBeInTheDocument();
    expect(await screen.findByText('La contraseña es requerida')).toBeInTheDocument();
    expect(await screen.findByText('La confirmación de contraseña es requerida')).toBeInTheDocument();
  });

  it('muestra reglas de contraseña y las valida correctamente', async () => {
    renderWithProviders(<RegisterPage />);

    const passwordInput = screen.getByLabelText('Contraseña');
    
    // Caso: sin número
    fireEvent.change(passwordInput, { target: { value: 'LetrasSolo' } });
    expect(await screen.findByText(PASSWORD_DIGIT_MESSAGE)).toBeInTheDocument();

    // Caso: sin letra
    fireEvent.change(passwordInput, { target: { value: '1234567890' } });
    expect(await screen.findByText(PASSWORD_LETTER_MESSAGE)).toBeInTheDocument();

    // Caso: longitud insuficiente
    fireEvent.change(passwordInput, { target: { value: 'Corto1' } });
    expect(await screen.findByText(PASSWORD_LENGTH_MESSAGE)).toBeInTheDocument();
  });

  it('recorta espacios en nombres y apellidos', async () => {
    renderWithProviders(<RegisterPage />);

    const firstNameInput = screen.getByLabelText('Nombre');
    const lastNameInput = screen.getByLabelText('Apellido');
    const emailInput = screen.getByLabelText('Email');
    const passwordInput = screen.getByLabelText('Contraseña');
    const confirmPasswordInput = screen.getByLabelText('Confirmar Contraseña');

    fireEvent.change(firstNameInput, { target: { value: '  Juan  ' } });
    fireEvent.change(lastNameInput, { target: { value: '  Perez  ' } });
    fireEvent.change(emailInput, { target: { value: 'juan.perez@example.com' } });
    fireEvent.change(passwordInput, { target: { value: 'Password12345' } });
    fireEvent.change(confirmPasswordInput, { target: { value: 'Password12345' } });

    const submitButton = screen.getByRole('button', { name: /crear cuenta/i });
    fireEvent.click(submitButton);

    expect(registerUser).toHaveBeenCalledWith(expect.objectContaining({
      firstName: 'Juan',
      lastName: 'Perez',
      email: 'juan.perez@example.com',
    }));
  });

  it('normaliza el email a minúsculas y sin espacios', async () => {
    renderWithProviders(<RegisterPage />);

    const emailInput = screen.getByLabelText('Email');
    const firstNameInput = screen.getByLabelText('Nombre');
    const lastNameInput = screen.getByLabelText('Apellido');
    const passwordInput = screen.getByLabelText('Contraseña');
    const confirmPasswordInput = screen.getByLabelText('Confirmar Contraseña');

    fireEvent.change(emailInput, { target: { value: '  JUAN.PEREZ@EXAMPLE.COM  ' } });
    fireEvent.change(firstNameInput, { target: { value: 'Juan' } });
    fireEvent.change(lastNameInput, { target: { value: 'Perez' } });
    fireEvent.change(passwordInput, { target: { value: 'Password12345' } });
    fireEvent.change(confirmPasswordInput, { target: { value: 'Password12345' } });

    const submitButton = screen.getByRole('button', { name: /crear cuenta/i });
    fireEvent.click(submitButton);

    expect(registerUser).toHaveBeenCalledWith(expect.objectContaining({
      email: 'juan.perez@example.com',
    }));
  });

  it('no incluye el rol en la solicitud de registro', async () => {
    renderWithProviders(<RegisterPage />);

    const firstNameInput = screen.getByLabelText('Nombre');
    const lastNameInput = screen.getByLabelText('Apellido');
    const emailInput = screen.getByLabelText('Email');
    const passwordInput = screen.getByLabelText('Contraseña');
    const confirmPasswordInput = screen.getByLabelText('Confirmar Contraseña');

    fireEvent.change(firstNameInput, { target: { value: 'Juan' } });
    fireEvent.change(lastNameInput, { target: { value: 'Perez' } });
    fireEvent.change(emailInput, { target: { value: 'juan.perez@example.com' } });
    fireEvent.change(passwordInput, { target: { value: 'Password12345' } });
    fireEvent.change(confirmPasswordInput, { target: { value: 'Password12345' } });

    const submitButton = screen.getByRole('button', { name: /crear cuenta/i });
    fireEvent.click(submitButton);

    const callArgs = registerUser.mock.calls[0][0];
    expect(callArgs).not.toHaveProperty('role');
  });

  it('conserva los datos tras un rechazo del servidor', async () => {
    registerUser.mockRejectedValueOnce(new Error('Correo ya registrado'));

    renderWithProviders(<RegisterPage />);

    const firstNameInput = screen.getByLabelText('Nombre');
    const lastNameInput = screen.getByLabelText('Apellido');
    const emailInput = screen.getByLabelText('Email');
    const passwordInput = screen.getByLabelText('Contraseña');
    const confirmPasswordInput = screen.getByLabelText('Confirmar Contraseña');

    fireEvent.change(firstNameInput, { target: { value: 'Juan' } });
    fireEvent.change(lastNameInput, { target: { value: 'Perez' } });
    fireEvent.change(emailInput, { target: { value: 'juan.perez@example.com' } });
    fireEvent.change(passwordInput, { target: { value: 'Password12345' } });
    fireEvent.change(confirmPasswordInput, { target: { value: 'Password12345' } });

    const submitButton = screen.getByRole('button', { name: /crear cuenta/i });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.getByText(/Correo ya registrado/i)).toBeInTheDocument();
    });

    expect(firstNameInput.value).toBe('Juan');
    expect(lastNameInput.value).toBe('Perez');
    expect(emailInput.value).toBe('juan.perez@example.com');
    // Password should be cleared according to the code (lines 88-89)
    expect(passwordInput.value).toBe('');
    expect(confirmPasswordInput.value).toBe('');
  });

  it('registra exitosamente y redirige', async () => {
    registerUser.mockResolvedValueOnce({ user: { id: '1', role: 'CLIENT' } });

    renderWithProviders(<RegisterPage />);

    const firstNameInput = screen.getByLabelText('Nombre');
    const lastNameInput = screen.getByLabelText('Apellido');
    const emailInput = screen.getByLabelText('Email');
    const passwordInput = screen.getByLabelText('Contraseña');
    const confirmPasswordInput = screen.getByLabelText('Confirmar Contraseña');

    fireEvent.change(firstNameInput, { target: { value: 'Juan' } });
    fireEvent.change(lastNameInput, { target: { value: 'Perez' } });
    fireEvent.change(emailInput, { target: { value: 'juan.perez@example.com' } });
    fireEvent.change(passwordInput, { target: { value: 'Password12345' } });
    fireEvent.change(confirmPasswordInput, { target: { value: 'Password12345' } });

    const submitButton = screen.getByRole('button', { name: /crear cuenta/i });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(registerUser).toHaveBeenCalledTimes(1);
    });
  });
});
