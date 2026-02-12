import React from 'react';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PaymentType } from '@kompres/shared';
import { renderWithProviders } from '@/test/helpers';
import { usePosStore } from '@/hooks/use-pos-store';
import { PosFooter } from '../pos-footer';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

describe('PosFooter', () => {
  beforeEach(() => {
    usePosStore.getState().clear();
  });

  it('displays subtotal from store', () => {
    usePosStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Test',
      unit: 'PCS', sellPrice: 10000, costPrice: 8000, stockActual: 50,
    });
    renderWithProviders(<PosFooter />);
    expect(screen.getAllByText(/10\.000/).length).toBeGreaterThanOrEqual(1);
  });

  it('displays grand total', () => {
    usePosStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Test',
      unit: 'PCS', sellPrice: 100000, costPrice: 80000, stockActual: 50,
    });
    usePosStore.getState().setTaxRate(11);
    renderWithProviders(<PosFooter />);
    expect(screen.getByText(/111\.000/)).toBeInTheDocument();
  });

  it('renders payment type radio buttons', () => {
    renderWithProviders(<PosFooter />);
    expect(screen.getByLabelText('Tunai')).toBeInTheDocument();
    expect(screen.getByLabelText('Kredit')).toBeInTheDocument();
  });

  it('shows DP input when kredit is selected', async () => {
    const user = userEvent.setup();
    renderWithProviders(<PosFooter />);
    await user.click(screen.getByLabelText('Kredit'));
    expect(screen.getByPlaceholderText(/uang muka/i)).toBeInTheDocument();
  });

  // DEV-POS-04: DueDate input for kredit sales
  it('shows dueDate input when kredit is selected', async () => {
    const user = userEvent.setup();
    renderWithProviders(<PosFooter />);
    await user.click(screen.getByLabelText('Kredit'));

    const dueDateInput = screen.getByPlaceholderText(/jatuh tempo/i);
    expect(dueDateInput).toBeInTheDocument();
    expect(dueDateInput).toHaveAttribute('type', 'date');
  });

  it('renders Batal button', () => {
    renderWithProviders(<PosFooter />);
    expect(screen.getByRole('button', { name: /batal/i })).toBeInTheDocument();
  });

  it('renders header discount input', () => {
    renderWithProviders(<PosFooter />);
    expect(screen.getByText('Diskon Transaksi')).toBeInTheDocument();
  });

  it('applies header discount to grand total', () => {
    usePosStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Test',
      unit: 'PCS', sellPrice: 100000, costPrice: 80000, stockActual: 50,
    });
    usePosStore.getState().setHeaderDiscount(10);
    renderWithProviders(<PosFooter />);
    // 100000 - 10% = 90000
    expect(screen.getByText(/90\.000/)).toBeInTheDocument();
  });

  // P1-GAP-07: Points redemption
  it('shows points redemption section when customer has points', () => {
    renderWithProviders(<PosFooter customerPoints={5000} />);
    expect(screen.getByText('Tukar Poin')).toBeInTheDocument();
    expect(screen.getByText(/5\.000/)).toBeInTheDocument();
  });

  it('hides points redemption when customer has no points', () => {
    renderWithProviders(<PosFooter customerPoints={0} />);
    expect(screen.queryByText('Tukar Poin')).not.toBeInTheDocument();
  });

  it('deducts redeemed points from grand total', () => {
    usePosStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Test',
      unit: 'PCS', sellPrice: 100000, costPrice: 80000, stockActual: 50,
    });
    usePosStore.getState().setPointsRedeemed(10000);
    renderWithProviders(<PosFooter customerPoints={15000} />);
    // 100000 - 10000 = 90000
    expect(screen.getByText(/90\.000/)).toBeInTheDocument();
  });
});
