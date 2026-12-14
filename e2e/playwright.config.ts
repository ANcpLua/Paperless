import { defineConfig } from '@playwright/test';

const FAKE_API_PORT = process.env.FAKE_API_PORT ?? '5057';
const FAKE_API_URL = `http://127.0.0.1:${FAKE_API_PORT}`;

export default defineConfig({
  testDir: './tests',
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
    {
      name: 'vanilla',
      use: { baseURL: 'http://127.0.0.1:5023' },
    },
  ],
  webServer: [
    {
      command: 'bun run fake-api.ts',
      url: `${FAKE_API_URL}/health`,
      reuseExistingServer: false,
      timeout: 30_000,
      env: { ...process.env, FAKE_API_PORT },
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
      env: { ...process.env, VITE_API_URL: FAKE_API_URL },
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
        Paperless__ApiBaseUrl: FAKE_API_URL,
      },
    },
    {
      command:
        'dotnet run --project ../PaperlessUI.Vanilla/PaperlessUI.Vanilla.csproj --no-launch-profile',
      url: 'http://127.0.0.1:5023',
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        ...process.env,
        ASPNETCORE_URLS: 'http://127.0.0.1:5023',
        ASPNETCORE_ENVIRONMENT: 'Development',
        ReverseProxy__Clusters__backend__Destinations__rest__Address: FAKE_API_URL,
      },
    },
  ],
});
