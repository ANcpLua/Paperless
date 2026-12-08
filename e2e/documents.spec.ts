import { expect, type Page, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const MOCK_API_URL = `http://127.0.0.1:${process.env.MOCK_API_PORT ?? '5057'}`;
const samplePdf = readFileSync(resolve(import.meta.dirname, 'fixtures/sample.pdf'));

interface SeedDoc {
  id: string;
  fileName: string;
  status: string;
  createdAt: string;
  processedAt: string | null;
  content: string | null;
  summary: string | null;
  summaryGeneratedAt: string | null;
}

function doc(over: Partial<SeedDoc> = {}): SeedDoc {
  return {
    id: over.id ?? crypto.randomUUID(),
    fileName: over.fileName ?? 'mock.pdf',
    status: over.status ?? 'Completed',
    createdAt: over.createdAt ?? '2026-06-24T10:00:00Z',
    processedAt: over.processedAt ?? null,
    content: over.content ?? null,
    summary: over.summary ?? null,
    summaryGeneratedAt: over.summaryGeneratedAt ?? null,
  };
}

async function control(path: string, body: unknown = {}): Promise<void> {
  const res = await fetch(`${MOCK_API_URL}/__control/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`control ${path} failed: ${res.status}`);
}

async function openApp(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Paperless OCR System/ })).toBeVisible();
  // Wait for initial load spinner to finish so Blazor's InteractiveServer circuit is live too.
  await expect(page.locator('[data-testid="documents-container"] [role="status"]')).toHaveCount(0);
}

async function uploadPdf(page: Page, name: string): Promise<void> {
  await page.getByTestId('file-input').setInputFiles({
    name,
    mimeType: 'application/pdf',
    buffer: samplePdf,
  });
}

test.describe('Paperless UI — shared cross-frontend contract', () => {
  test.beforeEach(async () => {
    await control('reset');
  });

  test('renders shell: title, upload zone, search, hangfire link, refresh, theme toggle, empty state', async ({
    page,
  }) => {
    await openApp(page);
    await expect(page.getByTestId('upload-zone')).toBeVisible();
    await expect(page.getByTestId('search-input')).toBeVisible();
    await expect(page.getByTestId('search-btn')).toBeVisible();
    await expect(page.getByTestId('clear-btn')).toBeVisible();
    await expect(page.getByTestId('refresh-btn')).toBeVisible();
    await expect(page.getByTestId('theme-toggle')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Hangfire Dashboard' })).toHaveAttribute(
      'href',
      '/hangfire',
    );
    await expect(page.getByTestId('empty-state')).toContainText('No documents uploaded yet');
  });

  test('uploads a PDF: card appears with Pending badge and "Uploaded" toast', async ({ page }) => {
    await openApp(page);
    const name = `e2e-upload-${Date.now()}.pdf`;
    await uploadPdf(page, name);

    await expect(page.getByTestId('notifications')).toContainText(`Uploaded ${name}`);
    const card = page.getByTestId('document-card').filter({ hasText: name });
    await expect(card).toBeVisible();
    await expect(card.getByTestId('doc-status')).toContainText('Pending');
    await expect(card.locator('.spinner-border')).toBeVisible();
  });

  test('rejects a non-PDF with a warning toast and adds no card', async ({ page }) => {
    await openApp(page);
    await page.getByTestId('file-input').setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('not a pdf'),
    });
    await expect(page.getByTestId('notifications')).toContainText('notes.txt is not a PDF');
    await expect(page.getByTestId('document-card')).toHaveCount(0);
  });

  test('toggles theme, swaps sun/moon icon, and persists across reload', async ({ page }) => {
    await openApp(page);
    const html = page.locator('html');
    const icon = page.getByTestId('theme-toggle').locator('i');

    await expect(html).toHaveAttribute('data-bs-theme', 'light');
    await expect(icon).toHaveClass(/bi-moon/);

    await page.getByTestId('theme-toggle').click();
    await expect(html).toHaveAttribute('data-bs-theme', 'dark');
    await expect(icon).toHaveClass(/bi-sun/);

    await page.reload();
    await expect(html).toHaveAttribute('data-bs-theme', 'dark');
    await expect(page.getByTestId('theme-toggle').locator('i')).toHaveClass(/bi-sun/);

    await page.getByTestId('theme-toggle').click();
    await expect(html).toHaveAttribute('data-bs-theme', 'light');
  });

  test('deletes a document after accepting confirm and keeps it when cancelled', async ({
    page,
  }) => {
    await control('seed', { documents: [doc({ fileName: 'deletable.pdf' })] });
    await openApp(page);

    const card = page.getByTestId('document-card').filter({ hasText: 'deletable.pdf' });
    await expect(card).toBeVisible();

    // Wait for each dialog to be handled before clicking again so both synchronous window.confirm
    // (Angular/React) and SignalR-async JS.InvokeAsync("confirm") (Blazor) resolve without racing.
    const dismissed = new Promise<void>((resolve, reject) => {
      page.once('dialog', (d) => {
        d.dismiss().then(resolve, reject);
      });
    });
    await card.getByTestId('doc-delete').click();
    await dismissed;
    await expect(card).toBeVisible();

    const accepted = new Promise<void>((resolve, reject) => {
      page.once('dialog', (d) => {
        d.accept().then(resolve, reject);
      });
    });
    await card.getByTestId('doc-delete').click();
    await accepted;
    await expect(card).toHaveCount(0);
    await expect(page.getByTestId('notifications')).toContainText('Document deleted');
  });

  test('renders Completed badge + 500-char OCR preview, Pending spinner, Failed badge, and AI Summary', async ({
    page,
  }) => {
    const content = 'A'.repeat(500) + 'TAIL_MARKER_BEYOND_500';
    await control('seed', {
      documents: [
        doc({
          fileName: 'ocr.pdf',
          status: 'Completed',
          content,
          summary: 'This is the AI summary.',
        }),
        doc({ fileName: 'pending.pdf', status: 'Pending', content: 'hidden ocr text' }),
        doc({ fileName: 'failed.pdf', status: 'Failed' }),
      ],
    });
    await openApp(page);

    const completed = page.getByTestId('document-card').filter({ hasText: 'ocr.pdf' });
    await expect(completed.getByTestId('doc-status')).toHaveClass(/bg-success/);
    await expect(completed).toContainText('OCR Text Preview');
    await expect(completed).toContainText('…');
    await expect(completed).not.toContainText('TAIL_MARKER_BEYOND_500');
    await expect(completed.getByTestId('doc-summary')).toContainText('This is the AI summary.');

    const pending = page.getByTestId('document-card').filter({ hasText: 'pending.pdf' });
    await expect(pending.getByTestId('doc-status')).toHaveClass(/bg-warning/);
    await expect(pending.locator('.spinner-border')).toBeVisible();
    await expect(pending).not.toContainText('OCR Text Preview');

    const failed = page.getByTestId('document-card').filter({ hasText: 'failed.pdf' });
    await expect(failed.getByTestId('doc-status')).toHaveClass(/bg-danger/);
  });

  test('searches documents, displays "Found N result(s)", handles no-match empty state, and clears', async ({
    page,
  }) => {
    await control('seed', {
      documents: [
        doc({ fileName: 'invoice-1.pdf', content: 'total amount' }),
        doc({ fileName: 'invoice-2.pdf', content: 'receipt' }),
        doc({ fileName: 'contract.pdf', content: 'agreement' }),
      ],
    });
    await openApp(page);
    await expect(page.getByTestId('document-card')).toHaveCount(3);

    await page.getByTestId('search-input').fill('invoice');
    await page.getByTestId('search-btn').click();
    await expect(page.getByTestId('notifications')).toContainText('Found 2 result(s)');
    await expect(page.getByTestId('document-card')).toHaveCount(2);

    await page.getByTestId('search-input').fill('nomatch-xyz');
    await page.getByTestId('search-btn').click();
    await expect(page.getByTestId('empty-state')).toContainText('No documents match your search');

    await page.getByTestId('clear-btn').click();
    await expect(page.getByTestId('document-card')).toHaveCount(3);
  });

  test('surfaces load failure and upload ProblemDetails error toasts', async ({ page }) => {
    await control('faults', { loadStatus: 400 });
    await openApp(page);
    await expect(page.getByTestId('notifications')).toContainText('Failed to load documents');

    await control('faults', {
      loadStatus: null,
      uploadStatus: 400,
      uploadDetail: 'File exceeds limit',
    });
    await uploadPdf(page, 'huge.pdf');
    await expect(page.getByTestId('notifications')).toContainText('Failed: File exceeds limit');
  });

  test('receives live OCR and GenAI SSE updates and displays disconnect banner on stream failure', async ({
    page,
  }) => {
    const id = crypto.randomUUID();
    await control('seed', { documents: [doc({ id, fileName: 'live.pdf', status: 'Pending' })] });
    await openApp(page);

    const card = page.getByTestId('document-card').filter({ hasText: 'live.pdf' });
    await expect(card.getByTestId('doc-status')).toHaveClass(/bg-warning/);

    await control('seed', {
      documents: [doc({ id, fileName: 'live.pdf', status: 'Completed', content: 'Extracted text' })],
    });
    await control('sse', { stream: 'ocr', event: 'ocr-completed' });
    await expect(page.getByTestId('notifications')).toContainText('OCR completed');
    await expect(card.getByTestId('doc-status')).toHaveClass(/bg-success/);

    await control('seed', {
      documents: [
        doc({
          id,
          fileName: 'live.pdf',
          status: 'Completed',
          content: 'Extracted text',
          summary: 'Generated summary',
        }),
      ],
    });
    await control('sse', { stream: 'genai', event: 'genai-completed' });
    await expect(page.getByTestId('notifications')).toContainText('Summary generated');
    await expect(card.getByTestId('doc-summary')).toContainText('Generated summary');

    await control('faults', { ocrSseDown: true });
    await expect(page.getByTestId('sse-status')).toContainText('Live Updates Disconnected');
  });
});
