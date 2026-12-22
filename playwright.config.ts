import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 35000,
  use: { baseURL: "http://localhost:4174" },
  webServer: {
    command: "node server.ts --production --no-dotenv",
    env: {
      PORT: "4174",
      GITHUB_CLIENT_ID: "",
      GITHUB_CLIENT_SECRET: "",
      PUBLIC_GITHUB_TOKEN: "",
      APP_ORIGIN: "http://localhost:4174",
    },
    url: "http://localhost:4174",
    reuseExistingServer: true,
  },
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "webkit", use: { browserName: "webkit" } },
    { name: "firefox", use: { browserName: "firefox" } },
  ],
});
