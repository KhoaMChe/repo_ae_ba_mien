/**
 * Kiểm thử tính năng kiểm tra NỘI DUNG ĐIỀN trên ảnh tờ khai đã điền (nhiều trang), chạy đúng quy trình thật
 * trên trình duyệt: thêm nhiều ảnh → OCR → đối chiếu mẫu → kiểm tra từng ô.
 *
 * Sinh ảnh trước:  python research/scripts/gen_fill_bench.py   (→ data/.cache/fill_bench/)
 * Chạy:            npx playwright test e2e/fill-bench.spec.ts --workers=2
 * Kết quả từng ca: data/.cache/fill_bench/results/<id>.json → python research/scripts/summarize_fill_bench.py
 */
import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

interface FillCase {
  id: string;
  desc: string;
  template: string;
  files: string[];
  verdict: string[];
  expect: Record<string, string[]>;
  missing: string;
  problems: string;
}

const DIR = path.resolve(__dirname, "..", "..", "data", ".cache", "fill_bench");
const CASES: FillCase[] = fs.existsSync(path.join(DIR, "cases.json"))
  ? (JSON.parse(fs.readFileSync(path.join(DIR, "cases.json"), "utf-8")) as FillCase[])
  : [];
const RESULTS = path.join(DIR, "results");

test.describe("kiểm tra nội dung điền (ảnh tờ khai đã điền)", () => {
  test.skip(CASES.length === 0, "Chưa sinh bộ ảnh – chạy research/scripts/gen_fill_bench.py");
  test.setTimeout(400_000);
  test.beforeAll(() => fs.mkdirSync(RESULTS, { recursive: true }));

  for (const c of CASES) {
    test(`${c.id} – ${c.desc}`, async ({ page }) => {
      const t0 = Date.now();
      await page.goto(`/doi-chieu?mau=${c.template}&debug=1`);
      await page.getByTestId("doc-input").setInputFiles(c.files.map((f) => path.join(DIR, f)));
      const run = page.getByTestId("doc-run");
      await expect(run).toBeEnabled({ timeout: 60_000 });
      await run.click();
      const v = page.getByTestId("doc-verdict");
      await expect(v).toBeVisible({ timeout: 380_000 });
      const verdict = (await v.getAttribute("data-verdict")) ?? "";
      const missing = (await page.getByTestId("doc-pages").getAttribute("data-missing")) ?? "";
      const problems = (await page.getByTestId("fill-summary").getAttribute("data-problems")) ?? "";
      const statuses: Record<string, string> = {};
      for (const el of await page.locator("[data-testid^='entry-']").all()) {
        const id = ((await el.getAttribute("data-testid")) ?? "").replace("entry-", "");
        statuses[id] = (await el.getAttribute("data-status")) ?? "";
      }
      const ocr: string[] = [];
      for (let i = 0; i < c.files.length; i++) ocr.push((await page.getByTestId(`ocr-text-${i}`).textContent()) ?? "");
      const wrong = Object.entries(c.expect)
        .filter(([id, ok]) => !ok.includes(statuses[id] ?? "(không có)"))
        .map(([id, ok]) => `${id}: ${statuses[id] ?? "(không có)"} (mong đợi ${ok.join("/")})`);
      const scored = !c.id.startsWith("H");
      const pass =
        c.verdict.includes(verdict) && wrong.length === 0 && (c.missing === "" || missing === c.missing) &&
        (c.problems === "" || problems === c.problems);
      fs.writeFileSync(
        path.join(RESULTS, `${c.id}.json`),
        JSON.stringify({ ...c, got_verdict: verdict, got_missing: missing, got_problems: problems, statuses, wrong,
          pass, scored, ms: Date.now() - t0, ocr }) + "\n",
      );
      if (!scored) return;
      expect(c.verdict, `${c.id}: kết luận ${verdict}`).toContain(verdict);
      expect(wrong, `${c.id}: trạng thái ô sai`).toEqual([]);
      if (c.missing !== "") expect(missing).toBe(c.missing);
      if (c.problems !== "") expect(problems, `${c.id}: số mục cần sửa; ${JSON.stringify(statuses)}`).toBe(c.problems);
    });
  }
});
