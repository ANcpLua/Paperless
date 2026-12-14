import { expect, test } from '@playwright/test';
import { aDocument, fakeApi } from '../support/fake-api-control';
import { documentCard, openApp } from '../support/paperless-app';

test.beforeEach(() => fakeApi.reset());

test.describe('Delete: DeleteDocument (DELETE /api/v1/documents/{id})', () => {
  test('keeps the document when the confirmation is cancelled', async ({ page }) => {
    await fakeApi.seed(aDocument({ fileName: 'keep-me.pdf' }));
    await openApp(page);

    page.once('dialog', (dialog) => dialog.dismiss());
    await documentCard(page, 'keep-me.pdf').getByTestId('doc-delete').click();

    await expect(documentCard(page, 'keep-me.pdf')).toBeVisible();
  });

  test('deletes the document after the confirmation is accepted', async ({ page }) => {
    await fakeApi.seed(aDocument({ fileName: 'delete-me.pdf' }));
    await openApp(page);

    page.once('dialog', (dialog) => dialog.accept());
    await documentCard(page, 'delete-me.pdf').getByTestId('doc-delete').click();

    await expect(documentCard(page, 'delete-me.pdf')).toHaveCount(0);
    await expect(page.getByTestId('notifications')).toContainText('Document deleted');
  });
});
