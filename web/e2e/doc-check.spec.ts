import { expect, test } from "@playwright/test";
import path from "node:path";
import { detectFormCode, fold, matchTemplate, phraseScore, type DocTemplate } from "../lib/docCheck";

// ---------------------------------------------------------------- hàm thuần ----
// Văn bản giả lập kết quả OCR, dựng từ chính dữ liệu mẫu (API /templates) + lỗi nhận dạng thường gặp.

async function loadTemplates(request: import("@playwright/test").APIRequestContext): Promise<DocTemplate[]> {
  const r = await request.get("http://localhost:8000/templates");
  expect(r.ok()).toBeTruthy();
  return (await r.json()) as DocTemplate[];
}

function pageText(t: DocTemplate, page: number, opts: { code?: string; drop?: number } = {}): string {
  const p = t.pages.find((x) => x.page === page)!;
  const labels = t.fields.filter((f) => f.page === page).map((f) => `${f.item ?? ""}. ${f.label}: ..........`);
  const kept = labels.slice(0, labels.length - (opts.drop ?? 0));
  return [`Mẫu số ${opts.code ?? t.form_code}`, ...p.markers, ...kept].join("\n");
}

/** Mô phỏng lỗi OCR: mất dấu và nhầm một số ký tự. */
function noisy(s: string): string {
  return s.replace(/ố/g, "ő").replace(/ị/g, "i").replace(/Q/g, "O").replace(/ê/g, "e");
}

test.describe("đối chiếu mẫu – hàm thuần", () => {
  test("đọc ký hiệu mẫu", () => {
    expect(detectFormCode("Mẫu số 02/2026/LLTP (Tờ khai dùng cho cá nhân)")).toBe("02/2026/LLTP");
    expect(detectFormCode("Mẫu  số  O3 / 2026 / LLTP")).toBe("03/2026/LLTP");
    expect(detectFormCode("Mẫu số 03/2013/TT-LLTP")).toBe("03/2013/TT-LLTP");
    expect(detectFormCode("không có ký hiệu")).toBeNull();
  });

  test("so khớp cụm từ chịu lỗi OCR nhẹ", () => {
    const toks = fold("4. Ngay, thang, nam sinh: ....... 6. Quőc tich: ...").split(" ");
    expect(phraseScore(toks, "Ngày, tháng, năm sinh")).toBe(1);
    expect(phraseScore(toks, "Quốc tịch")).toBe(1);
    expect(phraseScore(toks, "Họ tên vợ/chồng")).toBeLessThan(0.5);
  });

  test("tờ khai mẫu 02 đúng → khớp mẫu", async ({ request }) => {
    const ts = await loadTemplates(request);
    const t02 = ts.find((t) => t.form_code === "02/2026/LLTP")!;
    const r = matchTemplate(noisy(pageText(t02, 1)), t02, ts);
    expect(r.verdict).toBe("khop_mau");
    expect(r.page).toBe(1);
    expect(r.foundCount).toBe(r.fields.length);
  });

  test("trang 2 mẫu 02 được nhận đúng trang", async ({ request }) => {
    const ts = await loadTemplates(request);
    const t02 = ts.find((t) => t.form_code === "02/2026/LLTP")!;
    const r = matchTemplate(pageText(t02, 2), t02, ts);
    expect(r.verdict).toBe("khop_mau");
    expect(r.page).toBe(2);
  });

  test("cần mẫu 02 nhưng chụp mẫu 03 → không đúng mẫu, chỉ rõ mẫu 03", async ({ request }) => {
    const ts = await loadTemplates(request);
    const t02 = ts.find((t) => t.form_code === "02/2026/LLTP")!;
    const t03 = ts.find((t) => t.form_code === "03/2026/LLTP")!;
    const r = matchTemplate(pageText(t03, 1), t02, ts);
    expect(r.verdict).toBe("mau_khac");
    expect(r.detected?.id).toBe(t03.id);
    // Không đọc được ký hiệu mẫu vẫn phân biệt được nhờ các mục chỉ có ở mẫu 03.
    const r2 = matchTemplate(pageText(t03, 1).replace(/Mẫu số .*\n/, ""), t02, ts);
    expect(r2.verdict).toBe("mau_khac");
  });

  test("mẫu cũ …/TT-LLTP → báo hết hiệu lực kèm căn cứ", async ({ request }) => {
    const ts = await loadTemplates(request);
    const t02 = ts.find((t) => t.form_code === "02/2026/LLTP")!;
    const r = matchTemplate(pageText(t02, 1, { code: "03/2013/TT-LLTP" }), t02, ts);
    expect(r.verdict).toBe("mau_cu");
    expect(r.obsoleteSourceRef).toContain("Thông tư 101/2026/TT-BCA");
  });

  test("OCR đọc nhầm năm trong ký hiệu (2026 → 2024) nhưng đủ mục → vẫn đúng mẫu, kèm lưu ý", async ({ request }) => {
    // Hồi quy: lỗi thật phát hiện khi thử ảnh chụp mờ.
    const ts = await loadTemplates(request);
    const t02 = ts.find((t) => t.form_code === "02/2026/LLTP")!;
    const r = matchTemplate(pageText(t02, 1, { code: "02/2024/LLTP" }), t02, ts);
    expect(r.verdict).toBe("khop_mau");
    expect(r.note_vi).toContain("02/2024/LLTP");
  });

  test("ký hiệu khác hẳn và nội dung không khớp → không đúng mẫu", async ({ request }) => {
    const ts = await loadTemplates(request);
    const t02 = ts.find((t) => t.form_code === "02/2026/LLTP")!;
    const p1 = t02.pages[0]!;
    const r = matchTemplate(["Mẫu số 13/2026/LLTP", ...p1.markers, "PHIẾU XIN LỖI VÀ ĐỀ NGHỊ GIA HẠN"].join(" "), t02, ts);
    expect(r.verdict).toBe("mau_khac");
  });

  test("ảnh bị cắt, chỉ đọc được vài mục → đề nghị chụp lại", async ({ request }) => {
    const ts = await loadTemplates(request);
    const t02 = ts.find((t) => t.form_code === "02/2026/LLTP")!;
    const r = matchTemplate(pageText(t02, 1, { drop: 14 }), t02, ts);
    expect(r.verdict).toBe("doc_thieu");
  });

  // Hồi quy – lỗi phát hiện bởi bộ kiểm thử độ ổn định 50 ảnh (D06, D07, F06).
  test("D06: cần mẫu 02, chụp trang 2 mẫu 03 → không đúng mẫu", async ({ request }) => {
    const ts = await loadTemplates(request);
    const t02 = ts.find((t) => t.form_code === "02/2026/LLTP")!;
    const t03 = ts.find((t) => t.form_code === "03/2026/LLTP")!;
    const r = matchTemplate(pageText(t03, 2).replace(/Mẫu số .*\n/, ""), t02, ts);
    expect(r.verdict).toBe("mau_khac");
    expect(r.detected?.id).toBe(t03.id);
  });

  test("D07: cần mẫu 03, chụp trang 2 mẫu 02 → không đúng mẫu", async ({ request }) => {
    const ts = await loadTemplates(request);
    const t02 = ts.find((t) => t.form_code === "02/2026/LLTP")!;
    const t03 = ts.find((t) => t.form_code === "03/2026/LLTP")!;
    const r = matchTemplate(pageText(t02, 2).replace(/Mẫu số .*\n/, ""), t03, ts);
    expect(r.verdict).toBe("mau_khac");
    expect(r.detected?.id).toBe(t02.id);
  });

  test("F06: ký hiệu 04/2026/LLTP (có trong danh mục) → gọi đúng tên mẫu khác, không coi là đọc nhầm", async ({ request }) => {
    const ts = await loadTemplates(request);
    const t02 = ts.find((t) => t.form_code === "02/2026/LLTP")!;
    const r = matchTemplate(pageText(t02, 1, { code: "04/2026/LLTP" }), t02, ts);
    expect(r.verdict).toBe("mau_khac");
    expect(r.message_vi).toContain("điện tử tương tác");
  });

  test("tiêu đề có cụm ĐIỆN TỬ TƯƠNG TÁC, không đọc được ký hiệu → không đúng mẫu", async ({ request }) => {
    const ts = await loadTemplates(request);
    const t02 = ts.find((t) => t.form_code === "02/2026/LLTP")!;
    const text = pageText(t02, 1)
      .replace(/Mẫu số .*\n/, "")
      .replace("TỜ KHAI YÊU CẦU CẤP PHIẾU LÝ LỊCH TƯ PHÁP", "TỜ KHAI YÊU CẦU CẤP PHIẾU LÝ LỊCH TƯ PHÁP ĐIỆN TỬ TƯƠNG TÁC");
    expect(matchTemplate(text, t02, ts).verdict).toBe("mau_khac");
  });

  test("trang 2 mẫu 02 chụp đúng → vẫn đúng mẫu (không bị trang 2 mẫu 03 lấn)", async ({ request }) => {
    const ts = await loadTemplates(request);
    const t02 = ts.find((t) => t.form_code === "02/2026/LLTP")!;
    const r = matchTemplate(pageText(t02, 2).replace(/Mẫu số .*\n/, ""), t02, ts);
    expect(r.verdict).toBe("khop_mau");
    expect(r.page).toBe(2);
  });

  // Hồi quy – bộ giữ lại (B05, C03): ảnh kém mất số thứ tự mục → không được đổ là "mẫu 03".
  test("mẫu 02 OCR mất số thứ tự, chỉ đọc được phần nhãn trùng với trang 2 mẫu 03 → không gọi là mẫu 03", async ({ request }) => {
    const ts = await loadTemplates(request);
    const t02 = ts.find((t) => t.form_code === "02/2026/LLTP")!;
    const p1 = t02.pages.find((p) => p.page === 1)!;
    const text = [
      ...p1.markers,
      "Họ tên vợ/chồng: ....",
      "Yêu cầu cấp Phiếu lý lịch tư pháp Số 1 Số 2",
      "Yêu cầu xác nhận về nội dung cấm đảm nhiệm chức vụ",
      "Hình thức, phương thức nhận kết quả",
    ].join(" ");
    const r = matchTemplate(text, t02, ts);
    expect(r.verdict).not.toBe("mau_khac");
    expect(r.verdict).not.toBe("khop_mau");
  });

  test("giấy tờ khác hẳn → không nhận ra", async ({ request }) => {
    const ts = await loadTemplates(request);
    const t02 = ts.find((t) => t.form_code === "02/2026/LLTP")!;
    const r = matchTemplate("BẰNG TỐT NGHIỆP ĐẠI HỌC Hiệu trưởng Trường Đại học cấp bằng cử nhân", t02, ts);
    expect(r.verdict).toBe("khong_nhan_ra");
  });
});

// ------------------------------------------------------- OCR thật trên trình duyệt ----
// Dùng chính ảnh trang mẫu chính thức làm "ảnh chụp" (trường hợp lý tưởng). Cần mạng lần đầu để
// tải bộ nhận dạng tiếng Việt.

const MAU = path.resolve(__dirname, "..", "public", "mau");

test.describe("đối chiếu mẫu – OCR thật", () => {
  test.setTimeout(240_000);

  test("chụp đúng Mẫu 02 → Đúng mẫu", async ({ page }) => {
    await page.goto("/doi-chieu?mau=TPL_LLTP_02_2026");
    await page.getByTestId("doc-input").setInputFiles(path.join(MAU, "lltp-02-2026-trang-1.png"));
    await expect(page.getByTestId("doc-verdict")).toBeVisible({ timeout: 200_000 });
    await expect(page.getByTestId("doc-verdict")).toHaveText("Đúng mẫu");
  });

  test("cần Mẫu 02 nhưng chụp Mẫu 03 → Không đúng mẫu", async ({ page }) => {
    await page.goto("/doi-chieu?mau=TPL_LLTP_02_2026");
    await page.getByTestId("doc-input").setInputFiles(path.join(MAU, "lltp-03-2026-trang-1.png"));
    await expect(page.getByTestId("doc-verdict")).toBeVisible({ timeout: 200_000 });
    await expect(page.getByTestId("doc-verdict")).toHaveText("Không đúng mẫu");
    await expect(page.getByTestId("doc-message")).toContainText("03/2026/LLTP");
  });
});
