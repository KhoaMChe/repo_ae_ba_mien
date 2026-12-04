import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const ROOT = path.resolve(__dirname, "..");
const PY = `"${
  process.platform === "win32" ? path.join(ROOT, ".venv", "Scripts", "python.exe") : path.join(ROOT, ".venv", "bin", "python")
}"`;

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  use: { baseURL: "http://localhost:3000", trace: "retain-on-failure" },
  projects: [{ name: "mobile-360", use: { ...devices["Pixel 5"], viewport: { width: 360, height: 780 } } }],
  webServer: [
    {
      command: `${PY} -m uvicorn api.main:app --port 8000`,
      cwd: ROOT,
      url: "http://localhost:8000/health",
      reuseExistingServer: true,
      env: { PLAN_DB: ":memory:", ADMIN_PASSWORD: "e2e-pass", PYTHONIOENCODING: "utf-8" },
    },
    { command: "npm run dev", url: "http://localhost:3000", reuseExistingServer: true, timeout: 120_000 },
  ],
});
