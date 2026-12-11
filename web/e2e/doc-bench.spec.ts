/**
 * Kiểm thử độ ổn định tính năng đối chiếu giấy tờ: ~50 ảnh mô phỏng chụp điện thoại, chạy qua đúng
 * quy trình thật trên trình duyệt (chất lượng ảnh → OCR → đối chiếu mẫu).
 *
 * Sinh ảnh trước:  python research/scripts/gen_doc_bench.py   (→ data/.cache/doc_bench/)
 * Chạy:            npx playwright test e2e/doc-bench.spec.ts --workers=2
 * Kết quả từng ca: data/.cache/doc_bench/results/<id>.json → tổng hợp bằng
 *                  python research/scripts/summarize_doc_bench.py
 */
import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

interface BenchCase {
  id: string;
  group: string;
  desc: string;
  file: string;
  template: string;
  accept: string[];
  quality_fail: string[];
}

const DIR = path.resolve(__dirname, "..", "..", "data", ".cache", process.env.BENCH_DIR ?? "doc_bench");
const CASES: BenchCase[] = fs.existsSync(path.join(DIR, "cases.json"))
  ? (JSON.parse(fs.readFileSync(path.join(DIR, "cases.json"), "utf-8")) as BenchCase[])
  : [];
const RESULTS = path.join(DIR, "results");

test.describe("độ ổn định đối chiếu giấy tờ (ảnh mô phỏng)", () => {
  test.skip(CASES.length === 0, "Chưa sinh bộ ảnh – chạy research/scripts/gen_doc_bench.py");
  test.setTimeout(240_000);

  test.beforeAll(() => {
    fs.mkdirSync(RESULTS, { recursive: true });
  });

  for (const c of CASES) {
    test(`${c.id} – ${c.desc}`, async ({ page }) => {
      const t0 = Date.now();
      await page.goto(`/doi-chieu?mau=${c.template}`);
      await page.getByTestId("doc-input").setInputFiles(path.join(DIR, c.file));
      await expect(page.getByTestId("doc-run")).toBeEnabled({ timeout: 60_000 });
      await page.getByTestId("doc-run").click();
      const v = page.getByTestId("doc-verdict");
      await expect(v).toBeVisible({ timeout: 200_000 });
      const verdict = (await v.getAttribute("data-verdict")) ?? "";
      const found = (await v.getAttribute("data-found")) ?? "";
      const code = (await v.getAttribute("data-code")) ?? "";
      const message = await page.getByTestId("doc-message").innerText();
      const quality: Record<string, boolean> = {};
      for (const id of ["kich_thuoc", "do_net", "loa_sang", "do_sang"]) {
        quality[id] = (await page.getByTestId(`q-${id}`).getAttribute("data-ok")) === "1";
      }
      const verdictOk = c.accept.includes(verdict);
      const qualityMissed = c.quality_fail.filter((q) => quality[q]);
      fs.writeFileSync(
        path.join(RESULTS, `${c.id}.json`),
        JSON.stringify({
          id: c.id, group: c.group, desc: c.desc, template: c.template, accept: c.accept, verdict, found, code,
          message, quality, quality_expected_fail: c.quality_fail, quality_missed: qualityMissed,
          pass: verdictOk && qualityMissed.length === 0, ms: Date.now() - t0,
        }) + "\n",
      );
      expect(c.accept, `${c.id}: kết luận "${verdict}" (đọc ${found}, ký hiệu "${code}") – ${message}`).toContain(verdict);
      expect(qualityMissed, `${c.id}: chất lượng ảnh lẽ ra phải bị gắn cờ`).toEqual([]);
    });
  }
});
