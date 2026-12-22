import { defineConfig, devices } from '@playwright/test';

const SERVER = 'http://localhost:8787';
/** Plays the built game in Chromium with software 3D, against a match server running on this machine. */
export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { viewport: { width: 1280, height: 720 } }, testMatch: /play/ },
  ],
  webServer: [
    { command: 'npx vite build --outDir dist-test && npx vite preview --outDir dist-test --port 4173', url: 'http://localhost:4173', env: { VITE_SERVER_URL: SERVER }, reuseExistingServer: false },
    { command: 'npm run server', port: 8787, env: { WRANGLER_SEND_METRICS: 'false' }, reuseExistingServer: true, timeout: 90_000 },
  ],
});
