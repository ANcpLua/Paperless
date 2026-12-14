import { expect, test } from '@playwright/test';
import { aDocument, fakeApi } from '../support/fake-api-control';
import { openApp } from '../support/paperless-app';

test.beforeEach(() => fakeApi.reset());

test.describe('Search: SearchDocuments (GET /api/v1/documents/search)', () => {
  test.beforeEach(() =>
    fakeApi.seed(
      aDocument({ fileName: 'invoice-1.pdf', content: 'total amount' }),
      aDocument({ fileName: 'invoice-2.pdf', content: 'receipt' }),
      aDocument({ fileName: 'contract.pdf', content: 'agreement' }),
    ),
  );

  test('shows only the matching documents and how many were found', async ({ page }) => {
    await openApp(page);
    await expect(page.getByTestId('document-card')).toHaveCount(3);

    await page.getByTestId('search-input').fill('invoice');
    await page.getByTestId('search-btn').click();

    await expect(page.getByTestId('notifications')).toContainText('Found 2 result(s)');
    await expect(page.getByTestId('document-card')).toHaveCount(2);
  });

  test('says so when nothing matches', async ({ page }) => {
    await openApp(page);

    await page.getByTestId('search-input').fill('no-such-word');
    await page.getByTestId('search-btn').click();

    await expect(page.getByTestId('empty-state')).toContainText('No documents match your search');
  });

  test('lists all documents again after clearing the search', async ({ page }) => {
    await openApp(page);
    await page.getByTestId('search-input').fill('invoice');
    await page.getByTestId('search-btn').click();
    await expect(page.getByTestId('document-card')).toHaveCount(2);

    await page.getByTestId('clear-btn').click();

    await expect(page.getByTestId('document-card')).toHaveCount(3);
  });
});
