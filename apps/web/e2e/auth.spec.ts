import { test, expect } from '@playwright/test';

test.describe('Authentication', () => {
  test('login with valid credentials redirects to dashboard', async ({ page }) => {
    await page.goto('/login');

    await page.getByLabel(/user id/i).fill('admin');
    await page.getByLabel(/password/i).fill('admin123');
    await page.getByRole('button', { name: /masuk/i }).click();

    await expect(page).toHaveURL(/\/(dashboard)?$/);
    await expect(page.getByText(/POS Grosir/i)).toBeVisible();
  });

  test('login with invalid credentials shows error', async ({ page }) => {
    await page.goto('/login');

    await page.getByLabel(/user id/i).fill('wrong');
    await page.getByLabel(/password/i).fill('wrong');
    await page.getByRole('button', { name: /masuk/i }).click();

    await expect(page.getByText(/invalid|salah|gagal/i)).toBeVisible();
  });

  test('logout returns to login page', async ({ page }) => {
    // Login first
    await page.goto('/login');
    await page.getByLabel(/user id/i).fill('admin');
    await page.getByLabel(/password/i).fill('admin123');
    await page.getByRole('button', { name: /masuk/i }).click();

    await expect(page).toHaveURL(/\/(dashboard)?$/);

    // Logout
    await page.getByRole('button', { name: /keluar/i }).click();

    await expect(page).toHaveURL(/\/login/);
  });
});
