import React from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/helpers';
import { PosPaymentDialog } from '../pos-payment-dialog';

describe('PosPaymentDialog', () => {
  const defaultProps = {
    open: true,
    onOpenChange: jest.fn(),
    grandTotal: 150000,
    onConfirm: jest.fn(),
  };

  beforeEach(() => {
    defaultProps.onConfirm.mockClear();
    defaultProps.onOpenChange.mockClear();
  });

  it('displays grand total prominently', () => {
    renderWithProviders(<PosPaymentDialog {...defaultProps} />);
    expect(screen.getByText(/150\.000/)).toBeInTheDocument();
  });

  it('has "Jumlah Bayar" input', () => {
    renderWithProviders(<PosPaymentDialog {...defaultProps} />);
    expect(screen.getByPlaceholderText(/jumlah bayar/i)).toBeInTheDocument();
  });

  it('calculates change: bayar - total', async () => {
    const user = userEvent.setup();
    renderWithProviders(<PosPaymentDialog {...defaultProps} />);

    const input = screen.getByPlaceholderText(/jumlah bayar/i);
    await user.clear(input);
    await user.type(input, '200000');

    await waitFor(() => {
      expect(screen.getByText(/kembalian/i)).toBeInTheDocument();
    });
  });

  it('disables confirm when bayar < total', () => {
    renderWithProviders(<PosPaymentDialog {...defaultProps} />);
    expect(screen.getByRole('button', { name: /bayar/i })).toBeDisabled();
  });

  it('enables confirm when bayar >= total', async () => {
    const user = userEvent.setup();
    renderWithProviders(<PosPaymentDialog {...defaultProps} />);

    await user.type(screen.getByPlaceholderText(/jumlah bayar/i), '150000');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /bayar/i })).toBeEnabled();
    });
  });

  it('calls onConfirm with amount on confirm', async () => {
    const user = userEvent.setup();
    renderWithProviders(<PosPaymentDialog {...defaultProps} />);

    await user.type(screen.getByPlaceholderText(/jumlah bayar/i), '200000');
    await user.click(screen.getByRole('button', { name: /bayar/i }));

    expect(defaultProps.onConfirm).toHaveBeenCalledWith(200000);
  });

  it('resets amount when dialog reopens', async () => {
    const user = userEvent.setup();
    const props = { ...defaultProps, open: true };
    const { rerender } = renderWithProviders(<PosPaymentDialog {...props} />);

    // Type an amount
    const input = screen.getByPlaceholderText(/jumlah bayar/i);
    await user.type(input, '200000');
    expect(input).toHaveValue(200000);

    // Close dialog
    rerender(<PosPaymentDialog {...props} open={false} />);

    // Reopen dialog
    rerender(<PosPaymentDialog {...props} open={true} />);

    // Amount should be reset
    await waitFor(() => {
      expect(screen.getByPlaceholderText(/jumlah bayar/i)).toHaveValue(null);
    });
  });
});
