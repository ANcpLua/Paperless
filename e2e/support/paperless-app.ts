// Steps every test shares: open the UI under test and pick files in its upload zone.

import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const samplePdf = readFileSync(resolve(import.meta.dirname, '../fixtures/sample.pdf'));

/** Opens the UI and waits until the first document list has loaded. */
export async function openApp(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Paperless OCR System/ })).toBeVisible();
  // The loading spinner is gone once GetDocuments has answered (and Blazor's circuit is live).
  await expect(page.getByTestId('documents-container').getByRole('status')).toHaveCount(0);
}

export async function choosePdf(page: Page, fileName: string): Promise<void> {
  await page.getByTestId('file-input').setInputFiles({
    name: fileName,
    mimeType: 'application/pdf',
    buffer: samplePdf,
  });
}

export async function chooseTextFile(page: Page, fileName: string): Promise<void> {
  await page.getByTestId('file-input').setInputFiles({
    name: fileName,
    mimeType: 'text/plain',
    buffer: Buffer.from('not a pdf'),
  });
}

/** A document card, found by its file name. */
export const documentCard = (page: Page, fileName: string) =>
  page.getByTestId('document-card').filter({ hasText: fileName });
