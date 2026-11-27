import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../test/renderWithProviders';
import RegisterPage from './RegisterPage';
import { useAuth } from '@/contexts/AuthContext';
import { vi } from 'vitest';
vi.mock('@/contexts/AuthContext', async (importOriginal) => {
  const actual: any = await importOriginal();
  return { ...actual, useAuth: vi.fn() };
});
describe('ref T1', () => {
  const reg = vi.fn();
  beforeEach(() => { vi.clearAllMocks(); (useAuth as any).mockReturnValue({ register: reg, error: null, clearError: vi.fn() }); });
  const fill = (pw: string, conf: string) => {
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Juan' } });
    fireEvent.change(screen.getByLabelText('Apellido'), { target: { value: 'Perez' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'juan@example.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: pw } });
    fireEvent.change(screen.getByLabelText('Confirmar Contraseña'), { target: { value: conf } });
    fireEvent.click(screen.getByRole('button', { name: /crear cuenta/i }));
  };
  it('D1 mismatch', async () => {
    renderWithProviders(<RegisterPage />); fill('Passw123456', 'Passw123457');
    await waitFor(() => expect(screen.getByText('Las contraseñas no coinciden')).toBeInTheDocument());
    expect(reg).not.toHaveBeenCalled();
  });
  it('D2 min length 10', async () => {
    renderWithProviders(<RegisterPage />); fill('Passw1234', 'Passw1234');
    await waitFor(() => expect(screen.getByText('La contraseña debe tener al menos 10 caracteres')).toBeInTheDocument());
    expect(reg).not.toHaveBeenCalled();
  });
  it('D3 keep email', async () => {
    reg.mockRejectedValue({ response: { data: { message: 'Correo ya registrado' } } });
    renderWithProviders(<RegisterPage />); fill('Passw123456', 'Passw123456');
    await waitFor(() => expect(reg).toHaveBeenCalled());
    await waitFor(() => expect((screen.getByLabelText('Contraseña') as HTMLInputElement).value).toBe(''));
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('juan@example.com');
  });
});
