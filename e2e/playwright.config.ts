import { defineConfig } from '@playwright/test';

const MOCK_API_PORT = process.env.MOCK_API_PORT ?? '5057';
const MOCK_API_URL = `http://127.0.0.1:${MOCK_API_PORT}`;

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    channel: 'chrome',
    headless: true,
    actionTimeout: 10_000,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'angular',
      use: { baseURL: 'http://127.0.0.1:4200' },
    },
    {
      name: 'react',
      use: { baseURL: 'http://127.0.0.1:5173' },
    },
    {
      name: 'blazor',
      use: { baseURL: 'http://127.0.0.1:5200' },
    },
  ],
  webServer: [
    {
      command: 'bun run mock-api.ts',
      url: `${MOCK_API_URL}/health`,
      reuseExistingServer: false,
      timeout: 30_000,
      env: { ...process.env, MOCK_API_PORT },
    },
    {
      command: 'bunx --bun ng serve --host 127.0.0.1 --port 4200 --proxy-config proxy.conf.json',
      cwd: '../PaperlessUI.Angular',
      url: 'http://127.0.0.1:4200',
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: 'bunx --bun vite --host 127.0.0.1 --port 5173 --strictPort',
      cwd: '../PaperlessUI.React',
      url: 'http://127.0.0.1:5173',
      reuseExistingServer: false,
      timeout: 60_000,
      env: { ...process.env, VITE_API_URL: MOCK_API_URL },
    },
    {
      command:
        'dotnet run --project ../PaperlessUI.Blazor/PaperlessUI.Blazor.csproj --no-launch-profile',
      url: 'http://127.0.0.1:5200',
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        ...process.env,
        ASPNETCORE_URLS: 'http://127.0.0.1:5200',
        ASPNETCORE_ENVIRONMENT: 'Development',
        Paperless__ApiBaseUrl: MOCK_API_URL,
      },
    },
  ],
});
