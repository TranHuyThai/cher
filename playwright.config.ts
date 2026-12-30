import { defineConfig } from "@playwright/test";
export default defineConfig({
  webServer: {
    command: "npm run dev",
    url: "http://localhost:1420",
    reuseExistingServer: true,
  },
  use: {
    baseURL: "http://localhost:1420",
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
});
