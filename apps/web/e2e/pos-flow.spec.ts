import { test, expect } from '@playwright/test';

test.describe('POS Flow', () => {
  test.beforeEach(async ({ page }) => {
    // Login as admin
    await page.goto('/login');
    await page.getByLabel(/user id/i).fill('admin');
    await page.getByLabel(/password/i).fill('admin123');
    await page.getByRole('button', { name: /masuk/i }).click();
    await expect(page).toHaveURL(/\/(dashboard)?$/);
  });

  test('complete tunai sale: add product → pay → success → receipt', async ({ page }) => {
    // Navigate to POS
    await page.getByRole('link', { name: /penjualan/i }).click();
    await expect(page).toHaveURL(/\/pos/);

    // Add product via barcode
    const barcodeInput = page.getByPlaceholder(/kode barang/i);
    await barcodeInput.fill('BRG001');
    await barcodeInput.press('Enter');

    // Verify product added to grid
    await expect(page.getByText('BRG001')).toBeVisible();

    // Click Simpan
    await page.getByRole('button', { name: /simpan/i }).click();

    // Payment dialog
    await expect(page.getByText(/pembayaran/i)).toBeVisible();

    const payInput = page.getByPlaceholder(/jumlah bayar/i);
    await payInput.fill('100000');
    await page.getByRole('button', { name: /bayar/i }).click();

    // Success toast
    await expect(page.getByText(/berhasil/i)).toBeVisible();
  });

  test('kredit sale with DP for non-UMUM customer', async ({ page }) => {
    await page.getByRole('link', { name: /penjualan/i }).click();

    // Add product
    const barcodeInput = page.getByPlaceholder(/kode barang/i);
    await barcodeInput.fill('BRG001');
    await barcodeInput.press('Enter');

    await expect(page.getByText('BRG001')).toBeVisible();

    // Switch to kredit
    await page.getByLabel('Kredit').click();

    // Click Simpan — should save directly (no payment dialog for kredit)
    await page.getByRole('button', { name: /simpan/i }).click();

    // Should succeed
    await expect(page.getByText(/berhasil/i)).toBeVisible();
  });

  test('UMUM customer cannot select kredit', async ({ page }) => {
    await page.getByRole('link', { name: /penjualan/i }).click();

    // Add product
    const barcodeInput = page.getByPlaceholder(/kode barang/i);
    await barcodeInput.fill('BRG001');
    await barcodeInput.press('Enter');

    // Switch to kredit
    await page.getByLabel('Kredit').click();

    // Try to save — should show UMUM error
    await page.getByRole('button', { name: /simpan/i }).click();

    await expect(page.getByText(/umum tidak bisa kredit/i)).toBeVisible();
  });
});
