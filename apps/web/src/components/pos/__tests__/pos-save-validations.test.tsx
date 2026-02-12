import React from 'react';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/msw/server';
import { PaymentType } from '@kompres/shared';
import { renderWithProviders } from '@/test/helpers';
import { usePosStore } from '@/hooks/use-pos-store';
import { useAuthStore } from '@/hooks/use-auth';
import { UserRole } from '@kompres/shared';
import { PosSaveButton } from '../pos-save-button';

const API_URL = 'http://localhost:3001';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

function addTestItem(overrides: Partial<Parameters<typeof usePosStore.getState>['0']> = {}) {
  usePosStore.getState().addItem({
    productId: 'p1',
    code: 'BRG001',
    name: 'Test Item',
    unit: 'PCS',
    sellPrice: 10000,
    costPrice: 8000,
    stockActual: 50,
    ...overrides,
  } as any);
}

describe('POS Save Validations (Phase 13 Batch 2)', () => {
  beforeEach(() => {
    usePosStore.getState().clear();
    useAuthStore.getState().setAuth({
      user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
      accessToken: 'test-token',
    });
  });

  afterEach(() => {
    act(() => {
      useAuthStore.getState().logout();
    });
  });

  // Fix 16: Credit limit subtracts DP
  it('allows kredit when DP brings exposure under credit limit', async () => {
    addTestItem({ sellPrice: 5000000, costPrice: 4000000 });
    usePosStore.getState().setCustomerId('c1');
    usePosStore.getState().setPaymentType(PaymentType.KREDIT);
    usePosStore.getState().setDownPayment(3000000);

    server.use(
      http.post(`${API_URL}/api/sales`, () => {
        return HttpResponse.json({
          message: 'Success',
          data: { id: 's1', invoiceNumber: 'INV-100' },
        }, { status: 201 });
      })
    );

    const user = userEvent.setup();
    // grandTotal=5M, dp=3M, OA=1M → exposure = (5M-3M)+1M = 3M < 4M limit → should pass
    renderWithProviders(
      <PosSaveButton creditLimit={4000000} outstandingAr={1000000} />
    );

    await user.click(screen.getByRole('button', { name: /simpan/i }));

    // Should NOT show credit limit error (kredit saves directly)
    await waitFor(() => {
      expect(screen.queryByText(/melebihi limit kredit/i)).not.toBeInTheDocument();
    });
  });

  it('rejects kredit when exposure after DP still exceeds limit', async () => {
    addTestItem({ sellPrice: 5000000, costPrice: 4000000 });
    usePosStore.getState().setCustomerId('c1');
    usePosStore.getState().setPaymentType(PaymentType.KREDIT);
    usePosStore.getState().setDownPayment(500000);

    const user = userEvent.setup();
    // grandTotal=5M, dp=500K, OA=2M → exposure = (5M-500K)+2M = 6.5M > 4M limit
    renderWithProviders(
      <PosSaveButton creditLimit={4000000} outstandingAr={2000000} />
    );

    await user.click(screen.getByRole('button', { name: /simpan/i }));

    await waitFor(() => {
      expect(screen.getByText(/melebihi limit kredit/i)).toBeInTheDocument();
    });
  });

  // Fix 17: DP >= total rejection
  it('rejects kredit when DP >= grandTotal', async () => {
    addTestItem();
    usePosStore.getState().setCustomerId('c1');
    usePosStore.getState().setPaymentType(PaymentType.KREDIT);
    usePosStore.getState().setDownPayment(10000); // DP equals grandTotal

    const user = userEvent.setup();
    renderWithProviders(<PosSaveButton />);

    await user.click(screen.getByRole('button', { name: /simpan/i }));

    await waitFor(() => {
      expect(screen.getByText(/dp tidak boleh >= total/i)).toBeInTheDocument();
    });
  });

  // Fix 18: Card number format validation
  it('rejects card payment with non-numeric card number', async () => {
    addTestItem();
    usePosStore.getState().setCustomerId('c1');
    usePosStore.getState().setPaymentType(PaymentType.CREDIT_CARD);
    usePosStore.getState().setCardNumber('abc');

    const user = userEvent.setup();
    renderWithProviders(<PosSaveButton />);

    await user.click(screen.getByRole('button', { name: /simpan/i }));

    await waitFor(() => {
      expect(screen.getByText(/format nomor kartu tidak valid/i)).toBeInTheDocument();
    });
  });

  it('rejects card payment with too-short card number', async () => {
    addTestItem();
    usePosStore.getState().setCustomerId('c1');
    usePosStore.getState().setPaymentType(PaymentType.DEBIT_CARD);
    usePosStore.getState().setCardNumber('123'); // only 3 digits

    const user = userEvent.setup();
    renderWithProviders(<PosSaveButton />);

    await user.click(screen.getByRole('button', { name: /simpan/i }));

    await waitFor(() => {
      expect(screen.getByText(/format nomor kartu tidak valid/i)).toBeInTheDocument();
    });
  });

  it('accepts card payment with valid 4+ digit number', async () => {
    addTestItem();
    usePosStore.getState().setCustomerId('c1');
    usePosStore.getState().setPaymentType(PaymentType.CREDIT_CARD);
    usePosStore.getState().setCardNumber('1234');

    const user = userEvent.setup();
    renderWithProviders(<PosSaveButton />);

    await user.click(screen.getByRole('button', { name: /simpan/i }));

    // Should open payment dialog (no validation error)
    await waitFor(() => {
      expect(screen.getByText(/pembayaran/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/format nomor kartu/i)).not.toBeInTheDocument();
  });

  // Fix 19: Default kredit due date
  it('auto-sets dueDate to today+30 when kredit and no dueDate', async () => {
    let capturedPayload: any = null;
    server.use(
      http.post(`${API_URL}/api/sales`, async ({ request }) => {
        capturedPayload = await request.json();
        return HttpResponse.json({
          message: 'Success',
          data: { id: 's2', invoiceNumber: 'INV-101' },
        }, { status: 201 });
      })
    );

    addTestItem();
    usePosStore.getState().setCustomerId('c1');
    usePosStore.getState().setPaymentType(PaymentType.KREDIT);
    // Don't set dueDate — should auto-fill

    const user = userEvent.setup();
    renderWithProviders(<PosSaveButton />);

    await user.click(screen.getByRole('button', { name: /simpan/i }));

    await waitFor(() => {
      expect(capturedPayload).not.toBeNull();
    });

    // dueDate should be ~30 days from now
    expect(capturedPayload.dueDate).toBeTruthy();
    const due = new Date(capturedPayload.dueDate);
    const now = new Date();
    const diffDays = Math.round((due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    expect(diffDays).toBeGreaterThanOrEqual(29);
    expect(diffDays).toBeLessThanOrEqual(31);
  });
});

describe('Notes Truncation (Fix 14b)', () => {
  it('truncates POS notes to 100 chars', () => {
    usePosStore.getState().clear();
    const longNote = 'A'.repeat(150);
    usePosStore.getState().setNotes(longNote);
    expect(usePosStore.getState().notes.length).toBe(100);
  });
});
