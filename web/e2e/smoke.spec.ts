import { expect, test } from "@playwright/test";

test("sao y bằng đại học: trang chủ → câu hỏi → kết quả → in phiếu", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Ông/Bà cần làm giấy tờ gì?").fill("sao y bằng đại học");
  await page.getByRole("button", { name: "Tra cứu", exact: true }).click();

  await expect(page.getByText("Nhu cầu:")).toBeVisible();
  await expect(page.getByText("Sao y giấy tờ")).toBeVisible();
  // Không còn nút "Tiếp tục": bấm đáp án là sang câu tiếp theo.
  await expect(page.getByRole("button", { name: "Tiếp tục" })).toHaveCount(0);

  for (let i = 0; i < 6 && !page.url().includes("/ke-hoach/"); i++) {
    const step = await page.getByText(/^Câu hỏi \d+\/\d+$/).textContent().catch(() => null);
    await page.getByRole("button", { name: /^(Không|Chưa có)/ }).first().click();
    await page.waitForFunction(
      (prev) => location.pathname.includes("/ke-hoach/") || document.body.innerText.match(/Câu hỏi \d+\/\d+/)?.[0] !== prev,
      step?.trim() ?? null,
    );
  }

  await expect(page).toHaveURL(/\/ke-hoach\//);
  await expect(page.getByRole("heading", { name: "Kết quả tra cứu" })).toBeVisible();
  await expect(page.getByText(/Thông tin để tham khảo, cập nhật ngày/)).toBeVisible();

  await page.getByRole("button", { name: "Tiếp theo" }).click();
  await expect(page.getByText("Thành phần hồ sơ", { exact: true })).toBeVisible();
  await expect(page.getByText("2.000815", { exact: true }).first()).toBeVisible();

  await page.getByRole("link", { name: "In phiếu hướng dẫn" }).click();
  await expect(page.getByRole("heading", { name: /phiếu hướng dẫn chuẩn bị hồ sơ/i })).toBeVisible();
  await expect(page.getByAltText("Mã QR mở lại kết quả tra cứu")).toBeVisible();
});

test("quản trị chạy bộ kiểm thử – tất cả đạt", async ({ page }) => {
  await page.goto("/admin");
  await page.getByLabel("Mật khẩu").fill(process.env.E2E_ADMIN_PASSWORD ?? "e2e-pass");
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await page.getByRole("button", { name: "Chạy bộ kiểm thử" }).click();
  await expect(page.getByTestId("eval-score")).toHaveText(/(\d+)\/\1 PASS/);
});

test("câu hỏi: quay lại câu trước giữ đúng câu, chọn lại được", async ({ page }) => {
  await page.goto("/tro-ly?purpose=sao_y_giay_to");
  await expect(page.getByText(/^Câu hỏi 1\/\d+$/)).toBeVisible();
  const first = await page.locator("h1").textContent();
  await page.getByTestId("opt-unknown").click();
  await expect(page.locator("h1")).not.toHaveText(first ?? "", { timeout: 10_000 });
  await page.getByRole("button", { name: "Quay lại câu trước" }).click();
  await expect(page.locator("h1")).toHaveText(first ?? "");
});

test("đối chiếu: chọn giấy tờ từ danh sách 5 loại, giấy chưa có mẫu gốc có đường dẫn vpcp", async ({ page }) => {
  await page.goto("/doi-chieu");
  await expect(page.locator("[data-testid^='chon-']")).toHaveCount(5);
  await page.getByTestId("chon-TPL_CT01").click();
  await expect(page).toHaveURL(/mau=TPL_CT01/);
  const link = page.getByTestId("portal-links").getByRole("link").first();
  await expect(link).toHaveAttribute("href", /^https:\/\/vpcp\.dichvucong\.gov\.vn\/.*ma_thu_tuc=1\.010041$/);
  await expect(page.getByTestId("doc-input")).toHaveCount(0);
  await page.getByRole("button", { name: "Chọn giấy tờ khác" }).click();
  await page.getByTestId("chon-TPL_LLTP_02_2026").click();
  await expect(page.getByTestId("page-list").locator("li")).toHaveCount(2);
});

test("chọn nhu cầu từ danh sách (câu không nhận ra) → sang câu hỏi đầu tiên", async ({ page }) => {
  await page.goto("/tro-ly?q=abcxyz");
  await page.getByText("Nộp hồ sơ xin việc / nhập học").click();
  await expect(page).toHaveURL(/purpose=xin_viec_nhap_hoc/);
  await expect(page.getByText("Câu hỏi 1/")).toBeVisible();
  await expect(page.getByTestId("opt-unknown")).toBeEnabled();
});
