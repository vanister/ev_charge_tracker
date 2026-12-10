import { defineConfig, devices } from '@playwright/test';

const BASE_URL = 'http://localhost:5173';

export default defineConfig({
  testDir: 'e2e',
  use: { baseURL: BASE_URL },
  webServer: { command: 'npm run dev', url: BASE_URL, reuseExistingServer: true },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // The cloud container ships its own Chromium instead of the one Playwright downloads
        launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH }
      }
    }
  ]
});
