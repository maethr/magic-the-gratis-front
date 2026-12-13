import { defineConfig } from '@playwright/test';

// Pruebas de regresión visual y de contraste. Necesita el front en :4300 y el back en :8091.
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  workers: 2,
  reporter: [['list']],
  use: {
    baseURL: process.env.BASE_URL ?? 'http://localhost:4300',
    launchOptions: process.env.CHROME ? { executablePath: process.env.CHROME } : {},
  },
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.02, animations: 'disabled' } },
});
