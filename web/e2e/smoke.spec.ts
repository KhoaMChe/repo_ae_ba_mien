import { expect, test } from "@playwright/test";

test("sao y bằng đại học: trang chủ → câu hỏi → kết quả → in phiếu", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Ông/Bà cần làm giấy tờ gì?").fill("sao y bằng đại học");
  await page.getByRole("button", { name: "Tra cứu", exact: true }).click();

  await expect(page.getByText("Nhu cầu được xác định")).toBeVisible();
  await expect(page.getByText("Sao y giấy tờ")).toBeVisible();

  // Chọn phương án đầu tiên có chữ "Không"/"Chưa" rồi bấm Tiếp tục, tới khi có kết quả.
  for (let i = 0; i < 5 && !page.url().includes("/ke-hoach/"); i++) {
    await page.getByRole("radio", { name: /^(Không|Chưa có)/ }).first().check();
    await page.getByRole("button", { name: "Tiếp tục" }).click();
    await page.waitForTimeout(400);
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
