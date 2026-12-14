import { expect, test } from '@playwright/test';
import { aDocument, aGenAiEvent, anOcrEvent, fakeApi } from '../support/fake-api-control';
import { documentCard, openApp } from '../support/paperless-app';

test.beforeEach(() => fakeApi.reset());

test.describe('Live updates: Server-Sent Events from /api/v1/ocr-results and /api/v1/events/genai', () => {
  test('reloads the list when the OCR worker reports a finished document', async ({ page }) => {
    const id = crypto.randomUUID();
    await fakeApi.seed(aDocument({ id, fileName: 'live.pdf', status: 'Pending' }));
    await openApp(page);
    await expect(documentCard(page, 'live.pdf').getByTestId('doc-status')).toHaveClass(/bg-warning/);

    await fakeApi.seed(aDocument({ id, fileName: 'live.pdf', status: 'Completed', content: 'Extracted text' }));
    await fakeApi.sendOcrEvent('ocr-completed', anOcrEvent({ jobId: id, status: 'Completed', text: 'Extracted text' }));

    await expect(page.getByTestId('notifications')).toContainText('OCR completed');
    await expect(documentCard(page, 'live.pdf').getByTestId('doc-status')).toHaveClass(/bg-success/);
  });

  test('reloads the list when the AI summary is ready', async ({ page }) => {
    const id = crypto.randomUUID();
    await fakeApi.seed(aDocument({ id, fileName: 'live.pdf', content: 'Extracted text' }));
    await openApp(page);

    await fakeApi.seed(
      aDocument({ id, fileName: 'live.pdf', content: 'Extracted text', summary: 'Generated summary' }),
    );
    await fakeApi.sendGenAiEvent(
      'genai-completed',
      aGenAiEvent({ documentId: id, summary: 'Generated summary' }),
    );

    await expect(page.getByTestId('notifications')).toContainText('Summary generated');
    await expect(documentCard(page, 'live.pdf').getByTestId('doc-summary')).toContainText('Generated summary');
  });

  test('shows a banner when the event stream drops', async ({ page }) => {
    await openApp(page);

    await fakeApi.fail({ ocrEventsDown: true });

    await expect(page.getByTestId('sse-status')).toContainText('Live Updates Disconnected');
  });
});
