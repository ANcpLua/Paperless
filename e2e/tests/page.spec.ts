import { expect, test } from '@playwright/test';
import { fakeApi } from '../support/fake-api-control';
import { openApp } from '../support/paperless-app';

test.beforeEach(() => fakeApi.reset());

test.describe('Page', () => {
  test('shows the upload zone, the search bar, the refresh button and the theme toggle', async ({ page }) => {
    await openApp(page);

    await expect(page.getByTestId('upload-zone')).toBeVisible();
    await expect(page.getByTestId('search-input')).toBeVisible();
    await expect(page.getByTestId('search-btn')).toBeVisible();
    await expect(page.getByTestId('clear-btn')).toBeVisible();
    await expect(page.getByTestId('refresh-btn')).toBeVisible();
    await expect(page.getByTestId('theme-toggle')).toBeVisible();
  });

  test('links to the Hangfire dashboard of the backend', async ({ page }) => {
    await openApp(page);

    await expect(page.getByRole('link', { name: 'Hangfire Dashboard' })).toHaveAttribute('href', '/hangfire');
  });

  test('switches between light and dark theme and keeps the choice after a reload', async ({ page }) => {
    await openApp(page);
    const html = page.locator('html');
    const icon = () => page.getByTestId('theme-toggle').locator('i');

    await expect(html).toHaveAttribute('data-bs-theme', 'light');
    await expect(icon()).toHaveClass(/bi-moon/);

    await page.getByTestId('theme-toggle').click();
    await expect(html).toHaveAttribute('data-bs-theme', 'dark');
    await expect(icon()).toHaveClass(/bi-sun/);

    await page.reload();
    await expect(html).toHaveAttribute('data-bs-theme', 'dark');
    await expect(icon()).toHaveClass(/bi-sun/);

    await page.getByTestId('theme-toggle').click();
    await expect(html).toHaveAttribute('data-bs-theme', 'light');
  });
});
