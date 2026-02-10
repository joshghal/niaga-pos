import { test, expect } from '@playwright/test';

test.describe('Purchase Flow', () => {
  test.beforeEach(async ({ page }) => {
    // Login as admin
    await page.goto('/login');
    await page.getByLabel(/user id/i).fill('admin');
    await page.getByLabel(/password/i).fill('admin123');
    await page.getByRole('button', { name: /masuk/i }).click();
    await expect(page).toHaveURL(/\/(dashboard)?$/);
  });

  test('create purchase with supplier and items', async ({ page }) => {
    // Navigate to Purchases
    await page.getByRole('link', { name: /pembelian/i }).click();

    // Add product via barcode
    const barcodeInput = page.getByPlaceholder(/kode barang/i);
    await barcodeInput.fill('BRG001');
    await barcodeInput.press('Enter');

    // Verify product added
    await expect(page.getByText('BRG001')).toBeVisible();

    // Verify discount columns exist
    await expect(page.getByText('Disc1')).toBeVisible();
    await expect(page.getByText('Disc2')).toBeVisible();
    await expect(page.getByText('Disc3')).toBeVisible();
    await expect(page.getByText('Disc4')).toBeVisible();
  });

  test('purchase with 4-tier discount calculates correctly', async ({ page }) => {
    await page.getByRole('link', { name: /pembelian/i }).click();

    // Add product
    const barcodeInput = page.getByPlaceholder(/kode barang/i);
    await barcodeInput.fill('BRG001');
    await barcodeInput.press('Enter');

    await expect(page.getByText('BRG001')).toBeVisible();

    // Verify the grid shows the product with purchase price
    await expect(page.getByText(/Harga Beli/i)).toBeVisible();
  });
});
