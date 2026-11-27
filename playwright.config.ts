import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const ONLINE_PORT = 4174;
const online = Boolean(process.env.ONLINE_E2E);

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
    viewport: { width: 1280, height: 720 },
  },
  webServer: online
    ? { command: `npx vite preview --outDir dist-online --port ${ONLINE_PORT} --strictPort`, port: ONLINE_PORT, reuseExistingServer: true, timeout: 60_000 }
    : { command: `npx vite preview --port ${PORT} --strictPort`, port: PORT, reuseExistingServer: true, timeout: 60_000 },
  projects: online
    ? [{ name: 'online', use: { browserName: 'chromium', baseURL: `http://localhost:${ONLINE_PORT}` }, testMatch: /online\.spec\.ts/ }]
    : [
        { name: 'desktop', use: { browserName: 'chromium' }, testIgnore: /(mobile|online)\.spec\.ts/ },
        { name: 'mobile', use: { ...devices['Pixel 7'], browserName: 'chromium' }, testMatch: /mobile\.spec\.ts/ },
      ],
});
