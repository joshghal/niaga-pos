import React from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/helpers';
import { LockScreen } from '../lock-screen';

describe('LockScreen', () => {
  const defaultProps = {
    uid: 'admin',
    onUnlock: jest.fn(),
  };

  beforeEach(() => {
    defaultProps.onUnlock.mockClear();
  });

  it('renders overlay with password input', () => {
    renderWithProviders(<LockScreen {...defaultProps} />);
    expect(screen.getByText(/layar terkunci/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
  });

  it('pre-fills uid (read-only)', () => {
    renderWithProviders(<LockScreen {...defaultProps} />);
    expect(screen.getByDisplayValue('admin')).toBeInTheDocument();
  });

  it('calls onUnlock with password on submit', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LockScreen {...defaultProps} />);

    await user.type(screen.getByLabelText(/password/i), 'secret123');
    await user.click(screen.getByRole('button', { name: /buka/i }));

    expect(defaultProps.onUnlock).toHaveBeenCalledWith('secret123');
  });

  it('shows error message when provided', () => {
    renderWithProviders(<LockScreen {...defaultProps} error="Password salah" />);
    expect(screen.getByText('Password salah')).toBeInTheDocument();
  });
});
