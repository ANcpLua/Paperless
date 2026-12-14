import { expect, test } from '@playwright/test';
import { fakeApi } from '../support/fake-api-control';
import { chooseTextFile, choosePdf, documentCard, openApp } from '../support/paperless-app';

test.beforeEach(() => fakeApi.reset());

test.describe('Upload: UploadDocument (POST /api/v1/documents)', () => {
  test('adds the uploaded PDF as a pending document and confirms the upload', async ({ page }) => {
    await openApp(page);

    await choosePdf(page, 'contract.pdf');

    await expect(page.getByTestId('notifications')).toContainText('Uploaded contract.pdf');
    const card = documentCard(page, 'contract.pdf');
    await expect(card.getByTestId('doc-status')).toContainText('Pending');
    await expect(card.locator('.spinner-border')).toBeVisible();
  });

  test('refuses a file that is not a PDF before it reaches the API', async ({ page }) => {
    await openApp(page);

    await chooseTextFile(page, 'notes.txt');

    await expect(page.getByTestId('notifications')).toContainText('notes.txt is not a PDF');
    await expect(page.getByTestId('document-card')).toHaveCount(0);
  });

  test('shows the reason the API gives when it rejects an upload', async ({ page }) => {
    await fakeApi.fail({ uploadStatus: 400, uploadDetail: 'File exceeds limit' });
    await openApp(page);

    await choosePdf(page, 'huge.pdf');

    await expect(page.getByTestId('notifications')).toContainText('Failed: File exceeds limit');
  });
});
