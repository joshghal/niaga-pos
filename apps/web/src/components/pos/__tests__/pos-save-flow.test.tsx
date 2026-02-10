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

describe('POS Save Flow', () => {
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

  it('rejects save when cart is empty', async () => {
    const user = userEvent.setup();
    renderWithProviders(<PosSaveButton />);

    await user.click(screen.getByRole('button', { name: /simpan/i }));

    await waitFor(() => {
      expect(screen.getByText(/keranjang kosong/i)).toBeInTheDocument();
    });
  });

  it('rejects kredit for UMUM customer', async () => {
    usePosStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Test',
      unit: 'PCS', sellPrice: 10000, costPrice: 8000, stockActual: 50,
    });
    usePosStore.getState().setPaymentType(PaymentType.KREDIT);
    usePosStore.getState().setCustomerId('umum-id');

    const user = userEvent.setup();
    // Pass isUmum prop
    renderWithProviders(<PosSaveButton isUmum />);

    await user.click(screen.getByRole('button', { name: /simpan/i }));

    await waitFor(() => {
      expect(screen.getByText(/umum tidak bisa kredit/i)).toBeInTheDocument();
    });
  });

  it('opens payment dialog for tunai', async () => {
    usePosStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Test',
      unit: 'PCS', sellPrice: 10000, costPrice: 8000, stockActual: 50,
    });
    usePosStore.getState().setCustomerId('c1');

    const user = userEvent.setup();
    renderWithProviders(<PosSaveButton />);

    await user.click(screen.getByRole('button', { name: /simpan/i }));

    // Tunai opens payment dialog
    await waitFor(() => {
      expect(screen.getByText(/pembayaran/i)).toBeInTheDocument();
    });
  });

  it('clears cart after successful tunai save', async () => {
    server.use(
      http.post(`${API_URL}/api/sales`, () => {
        return HttpResponse.json({
          message: 'Success',
          data: { id: 's1', invoiceNumber: 'INV-001' },
        }, { status: 201 });
      })
    );

    usePosStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Test',
      unit: 'PCS', sellPrice: 10000, costPrice: 8000, stockActual: 50,
    });
    usePosStore.getState().setCustomerId('c1');

    const user = userEvent.setup();
    renderWithProviders(<PosSaveButton />);

    // Click Simpan → opens payment dialog
    await user.click(screen.getByRole('button', { name: /simpan/i }));

    // Fill payment amount >= grand total
    const payInput = await screen.findByPlaceholderText(/jumlah bayar/i);
    await user.type(payInput, '10000');

    // Click Bayar to confirm
    await user.click(screen.getByRole('button', { name: /bayar/i }));

    // Cart should be cleared
    await waitFor(() => {
      expect(usePosStore.getState().items).toHaveLength(0);
    });
  });

  it('directly saves for kredit (no payment dialog)', async () => {
    server.use(
      http.post(`${API_URL}/api/sales`, () => {
        return HttpResponse.json({
          message: 'Success',
          data: { id: 's2', invoiceNumber: 'INV-002' },
        }, { status: 201 });
      })
    );

    usePosStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Test',
      unit: 'PCS', sellPrice: 10000, costPrice: 8000, stockActual: 50,
    });
    usePosStore.getState().setCustomerId('c1');
    usePosStore.getState().setPaymentType(PaymentType.KREDIT);

    const user = userEvent.setup();
    renderWithProviders(<PosSaveButton />);

    await user.click(screen.getByRole('button', { name: /simpan/i }));

    // Kredit skips payment dialog, saves directly → clears cart
    await waitFor(() => {
      expect(usePosStore.getState().items).toHaveLength(0);
    });
  });

  it('omits sellPrice for tunai sales', async () => {
    let capturedPayload: any = null;
    server.use(
      http.post(`${API_URL}/api/sales`, async ({ request }) => {
        capturedPayload = await request.json();
        return HttpResponse.json({
          message: 'Success',
          data: { id: 's3', invoiceNumber: 'INV-003' },
        }, { status: 201 });
      })
    );

    usePosStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Test',
      unit: 'PCS', sellPrice: 10000, costPrice: 8000, stockActual: 50,
    });
    usePosStore.getState().setCustomerId('c1');
    // Default is TUNAI

    const user = userEvent.setup();
    renderWithProviders(<PosSaveButton />);

    await user.click(screen.getByRole('button', { name: /simpan/i }));
    const payInput = await screen.findByPlaceholderText(/jumlah bayar/i);
    await user.type(payInput, '10000');
    await user.click(screen.getByRole('button', { name: /bayar/i }));

    await waitFor(() => {
      expect(capturedPayload).not.toBeNull();
    });

    // For tunai, sellPrice should be omitted so backend PriceResolver activates
    const itemPayload = capturedPayload.items[0];
    expect(itemPayload.sellPrice).toBeUndefined();
    // Backend expects 'quantity' not 'qty'
    expect(itemPayload.quantity).toBe(1);
    expect(itemPayload.qty).toBeUndefined();
    // Backend expects 'discountPct' not 'discount'
    expect(itemPayload.discountPct).toBe(0);
    expect(itemPayload.discount).toBeUndefined();
  });

  it('sends sellPrice for kredit sales', async () => {
    let capturedPayload: any = null;
    server.use(
      http.post(`${API_URL}/api/sales`, async ({ request }) => {
        capturedPayload = await request.json();
        return HttpResponse.json({
          message: 'Success',
          data: { id: 's4', invoiceNumber: 'INV-004' },
        }, { status: 201 });
      })
    );

    usePosStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Test',
      unit: 'PCS', sellPrice: 10000, costPrice: 8000, stockActual: 50,
    });
    usePosStore.getState().setCustomerId('c1');
    usePosStore.getState().setPaymentType(PaymentType.KREDIT);

    const user = userEvent.setup();
    renderWithProviders(<PosSaveButton />);

    await user.click(screen.getByRole('button', { name: /simpan/i }));

    await waitFor(() => {
      expect(capturedPayload).not.toBeNull();
    });

    // For kredit, sellPrice MUST be sent for DP validation
    const itemPayload = capturedPayload.items[0];
    expect(itemPayload.sellPrice).toBe(10000);
    // Backend expects 'quantity' not 'qty'
    expect(itemPayload.quantity).toBe(1);
    // Backend expects 'discountPct' not 'discount'
    expect(itemPayload.discountPct).toBe(0);
  });

  it('shows receipt dialog after successful tunai save', async () => {
    server.use(
      http.post(`${API_URL}/api/sales`, () => {
        return HttpResponse.json({
          message: 'Success',
          data: { id: 's5', invoiceNumber: 'INV-005' },
        }, { status: 201 });
      })
    );

    usePosStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Indomie Goreng',
      unit: 'DUS', sellPrice: 95000, costPrice: 85000, stockActual: 100,
    });
    usePosStore.getState().setCustomerId('c1');

    const user = userEvent.setup();
    renderWithProviders(<PosSaveButton />);

    await user.click(screen.getByRole('button', { name: /simpan/i }));
    const payInput = await screen.findByPlaceholderText(/jumlah bayar/i);
    await user.type(payInput, '100000');
    await user.click(screen.getByRole('button', { name: /bayar/i }));

    await waitFor(() => {
      expect(screen.getByText('Struk Penjualan')).toBeInTheDocument();
    });
  });

  it('receipt contains invoice number from API response', async () => {
    server.use(
      http.post(`${API_URL}/api/sales`, () => {
        return HttpResponse.json({
          message: 'Success',
          data: { id: 's6', invoiceNumber: 'INV-006' },
        }, { status: 201 });
      })
    );

    usePosStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Indomie Goreng',
      unit: 'DUS', sellPrice: 95000, costPrice: 85000, stockActual: 100,
    });
    usePosStore.getState().setCustomerId('c1');
    usePosStore.getState().setPaymentType(PaymentType.KREDIT);

    const user = userEvent.setup();
    renderWithProviders(<PosSaveButton />);

    await user.click(screen.getByRole('button', { name: /simpan/i }));

    await waitFor(() => {
      expect(screen.getByText(/INV-006/)).toBeInTheDocument();
    });
  });

  it('rejects kredit when exceeding credit limit', async () => {
    usePosStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Test',
      unit: 'PCS', sellPrice: 10000000, costPrice: 8000000, stockActual: 50,
    });
    usePosStore.getState().setCustomerId('c1');
    usePosStore.getState().setPaymentType(PaymentType.KREDIT);

    const user = userEvent.setup();
    renderWithProviders(
      <PosSaveButton creditLimit={5000000} outstandingAr={3000000} />
    );

    await user.click(screen.getByRole('button', { name: /simpan/i }));

    await waitFor(() => {
      expect(screen.getByText(/melebihi limit kredit/i)).toBeInTheDocument();
    });
  });

  it('sends dueDate for kredit sales', async () => {
    let capturedPayload: any = null;
    server.use(
      http.post(`${API_URL}/api/sales`, async ({ request }) => {
        capturedPayload = await request.json();
        return HttpResponse.json({
          message: 'Success',
          data: { id: 's7', invoiceNumber: 'INV-007' },
        }, { status: 201 });
      })
    );

    usePosStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Test',
      unit: 'PCS', sellPrice: 10000, costPrice: 8000, stockActual: 50,
    });
    usePosStore.getState().setCustomerId('c1');
    usePosStore.getState().setPaymentType(PaymentType.KREDIT);
    usePosStore.getState().setDueDate('2026-03-10');

    const user = userEvent.setup();
    renderWithProviders(<PosSaveButton />);

    await user.click(screen.getByRole('button', { name: /simpan/i }));

    await waitFor(() => {
      expect(capturedPayload).not.toBeNull();
    });

    expect(capturedPayload.dueDate).toBe('2026-03-10');
  });

  it('sends totalPaid for tunai sales', async () => {
    let capturedPayload: any = null;
    server.use(
      http.post(`${API_URL}/api/sales`, async ({ request }) => {
        capturedPayload = await request.json();
        return HttpResponse.json({
          message: 'Success',
          data: { id: 's8', invoiceNumber: 'INV-008' },
        }, { status: 201 });
      })
    );

    usePosStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Test',
      unit: 'PCS', sellPrice: 10000, costPrice: 8000, stockActual: 50,
    });
    usePosStore.getState().setCustomerId('c1');

    const user = userEvent.setup();
    renderWithProviders(<PosSaveButton />);

    await user.click(screen.getByRole('button', { name: /simpan/i }));
    const payInput = await screen.findByPlaceholderText(/jumlah bayar/i);
    await user.type(payInput, '15000');
    await user.click(screen.getByRole('button', { name: /bayar/i }));

    await waitFor(() => {
      expect(capturedPayload).not.toBeNull();
    });

    expect(capturedPayload.totalPaid).toBe(15000);
  });

  // DEV-POS-02: Payment dialog should open for all non-kredit payment types
  it('opens payment dialog for credit_card payment', async () => {
    usePosStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Test',
      unit: 'PCS', sellPrice: 10000, costPrice: 8000, stockActual: 50,
    });
    usePosStore.getState().setCustomerId('c1');
    usePosStore.getState().setPaymentType(PaymentType.CREDIT_CARD);
    usePosStore.getState().setCardNumber('1234567890'); // Set card number to pass validation

    const user = userEvent.setup();
    renderWithProviders(<PosSaveButton />);

    await user.click(screen.getByRole('button', { name: /simpan/i }));

    // Should open payment dialog for CC
    await waitFor(() => {
      expect(screen.getByText(/pembayaran/i)).toBeInTheDocument();
    });
  });

  it('opens payment dialog for transfer payment', async () => {
    usePosStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Test',
      unit: 'PCS', sellPrice: 10000, costPrice: 8000, stockActual: 50,
    });
    usePosStore.getState().setCustomerId('c1');
    usePosStore.getState().setPaymentType(PaymentType.TRANSFER);

    const user = userEvent.setup();
    renderWithProviders(<PosSaveButton />);

    await user.click(screen.getByRole('button', { name: /simpan/i }));

    // Should open payment dialog for Transfer
    await waitFor(() => {
      expect(screen.getByText(/pembayaran/i)).toBeInTheDocument();
    });
  });

  // DEV-CARD-01: Card number validation for CC/DC
  it('rejects CC save when card number is empty', async () => {
    usePosStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Test',
      unit: 'PCS', sellPrice: 10000, costPrice: 8000, stockActual: 50,
    });
    usePosStore.getState().setCustomerId('c1');
    usePosStore.getState().setPaymentType(PaymentType.CREDIT_CARD);
    usePosStore.getState().setCardNumber('');

    const user = userEvent.setup();
    renderWithProviders(<PosSaveButton />);

    await user.click(screen.getByRole('button', { name: /simpan/i }));

    // Should show error before opening payment dialog
    await waitFor(() => {
      expect(screen.getByText(/nomor kartu wajib diisi/i)).toBeInTheDocument();
    });
  });

  it('rejects DC save when card number is empty', async () => {
    usePosStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Test',
      unit: 'PCS', sellPrice: 10000, costPrice: 8000, stockActual: 50,
    });
    usePosStore.getState().setCustomerId('c1');
    usePosStore.getState().setPaymentType(PaymentType.DEBIT_CARD);
    usePosStore.getState().setCardNumber('');

    const user = userEvent.setup();
    renderWithProviders(<PosSaveButton />);

    await user.click(screen.getByRole('button', { name: /simpan/i }));

    await waitFor(() => {
      expect(screen.getByText(/nomor kartu wajib diisi/i)).toBeInTheDocument();
    });
  });

  it('fetches company name from settings for receipt', async () => {
    server.use(
      http.get(`${API_URL}/api/settings/company`, () => {
        return HttpResponse.json({
          message: 'OK',
          data: { company_name: 'Toko Sejahtera', company_address: 'Jl. Merdeka 10' },
        });
      }),
      http.post(`${API_URL}/api/sales`, () => {
        return HttpResponse.json({
          message: 'Success',
          data: { id: 's9', invoiceNumber: 'INV-009' },
        }, { status: 201 });
      })
    );

    usePosStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Indomie Goreng',
      unit: 'DUS', sellPrice: 95000, costPrice: 85000, stockActual: 100,
    });
    usePosStore.getState().setCustomerId('c1');
    usePosStore.getState().setPaymentType(PaymentType.KREDIT);

    const user = userEvent.setup();
    renderWithProviders(<PosSaveButton />);

    await user.click(screen.getByRole('button', { name: /simpan/i }));

    // Receipt should show fetched company name, not hardcoded 'POS GROSIR 6.0'
    await waitFor(() => {
      expect(screen.getByText('Toko Sejahtera')).toBeInTheDocument();
    });
  });

  it('disables save button during save', async () => {
    server.use(
      http.post(`${API_URL}/api/sales`, async () => {
        // Add delay to simulate network request
        await new Promise(resolve => setTimeout(resolve, 100));
        return HttpResponse.json({
          message: 'Success',
          data: { id: 's10', invoiceNumber: 'INV-010' },
        }, { status: 201 });
      })
    );

    usePosStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Test',
      unit: 'PCS', sellPrice: 10000, costPrice: 8000, stockActual: 50,
    });
    usePosStore.getState().setCustomerId('c1');
    usePosStore.getState().setPaymentType(PaymentType.KREDIT);

    const user = userEvent.setup();
    renderWithProviders(<PosSaveButton />);

    const saveButton = screen.getByRole('button', { name: /simpan/i });
    await user.click(saveButton);

    // Button should show "Menyimpan..." and be disabled during save
    await waitFor(() => {
      expect(screen.getByText('Menyimpan...')).toBeInTheDocument();
    });
    expect(saveButton).toBeDisabled();

    // After save completes, button should be enabled again
    await waitFor(() => {
      expect(screen.queryByText('Menyimpan...')).not.toBeInTheDocument();
    });
  });
});
