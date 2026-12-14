import { expect, test } from '@playwright/test';
import { aDocument, fakeApi } from '../support/fake-api-control';
import { documentCard, openApp } from '../support/paperless-app';

test.beforeEach(() => fakeApi.reset());

test.describe('Document list: GetDocuments (GET /api/v1/documents)', () => {
  test('says so when no document has been uploaded yet', async ({ page }) => {
    await openApp(page);

    await expect(page.getByTestId('empty-state')).toContainText('No documents uploaded yet');
  });

  test('shows a completed document with its OCR text cut at 500 characters and its AI summary', async ({ page }) => {
    await fakeApi.seed(
      aDocument({
        fileName: 'invoice.pdf',
        status: 'Completed',
        content: `${'A'.repeat(500)}TEXT_AFTER_500_CHARACTERS`,
        summary: 'An invoice for office chairs.',
      }),
    );
    await openApp(page);

    const card = documentCard(page, 'invoice.pdf');
    await expect(card.getByTestId('doc-status')).toHaveClass(/bg-success/);
    await expect(card).toContainText('OCR Text Preview');
    await expect(card).toContainText('…');
    await expect(card).not.toContainText('TEXT_AFTER_500_CHARACTERS');
    await expect(card.getByTestId('doc-summary')).toContainText('An invoice for office chairs.');
  });

  test('shows a pending document with a spinner and without OCR text', async ({ page }) => {
    await fakeApi.seed(aDocument({ fileName: 'scan.pdf', status: 'Pending', content: 'not shown yet' }));
    await openApp(page);

    const card = documentCard(page, 'scan.pdf');
    await expect(card.getByTestId('doc-status')).toHaveClass(/bg-warning/);
    await expect(card.locator('.spinner-border')).toBeVisible();
    await expect(card).not.toContainText('OCR Text Preview');
  });

  test('shows a failed document in red', async ({ page }) => {
    await fakeApi.seed(aDocument({ fileName: 'broken.pdf', status: 'Failed' }));
    await openApp(page);

    await expect(documentCard(page, 'broken.pdf').getByTestId('doc-status')).toHaveClass(/bg-danger/);
  });

  test('reports an error when the API refuses to list the documents', async ({ page }) => {
    // A 400, not a 500: Blazor's HttpClient retries a 500 with backoff, which is wanted but slow.
    await fakeApi.fail({ loadStatus: 400 });
    await openApp(page);

    await expect(page.getByTestId('notifications')).toContainText('Failed to load documents');
  });
});
