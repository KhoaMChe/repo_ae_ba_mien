import { expect, test } from "@playwright/test";
import path from "node:path";
import { detectFormCode, fold, matchTemplate, phraseScore, type DocTemplate } from "../lib/docCheck";
import { buildReport } from "../lib/docReport";
import { checkFill, isNoise, parseDate } from "../lib/fillCheck";
import { removeLeaders } from "../lib/leaders";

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
    // OCR đọc "/" thành dấu gạch phân số hoặc gạch ngang
    expect(detectFormCode("Mẫu số 03⁄2013-TT-LLTP.")).toBe("03/2013/TT-LLTP");
    expect(detectFormCode("Mẫu số 02⁄2026⁄LLTP")).toBe("02/2026/LLTP");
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

  test("mẫu cũ: OCR đọc lệch ký hiệu (⁄, -, LITP) vẫn nhận ra là mẫu cũ", async ({ request }) => {
    const ts = await loadTemplates(request);
    const t02 = ts.find((t) => t.form_code === "02/2026/LLTP")!;
    for (const code of ["03⁄2013-TT-LLTP", "03/2013/TT-LITP", "03/2013/TT-L1TP"]) {
      const text = pageText(t02, 1).replace("Mẫu số 02/2026/LLTP", `Mẫu số ${code}`);
      expect(matchTemplate(text, t02, ts).verdict, code).toBe("mau_cu");
    }
    expect(matchTemplate(pageText(t02, 1), t02, ts).verdict).toBe("khop_mau");
  });

  test("giấy tờ khác hẳn → không nhận ra", async ({ request }) => {
    const ts = await loadTemplates(request);
    const t02 = ts.find((t) => t.form_code === "02/2026/LLTP")!;
    const r = matchTemplate("BẰNG TỐT NGHIỆP ĐẠI HỌC Hiệu trưởng Trường Đại học cấp bằng cử nhân", t02, ts);
    expect(r.verdict).toBe("khong_nhan_ra");
  });
});

// ------------------------------------------------------ kiểm tra nội dung điền ----
// Văn bản giả lập OCR của tờ khai đã điền (giữ nguyên bố cục dòng như trên mẫu).

const TODAY = new Date(2026, 11, 11);

function lltp02Text(over: Record<string, string> = {}): string {
  const v = (k: string, d: string) => over[k] ?? d;
  return [
    "Mẫu số 02/2026/LLTP",
    "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM",
    "TỜ KHAI YÊU CẦU CẤP PHIẾU LÝ LỊCH TƯ PHÁP",
    `Kính gửi: ${v("kinh_gui", "Công an tỉnh Đồng Nai")} ..............1`,
    `1. Họ và tên: ${v("ho_ten", "NGUYỄN VĂN AN")} ..................`,
    `2. Tên gọi khác (nếu có): .............. 3. Giới tính: ${v("gioi_tinh", "Nam")} ......`,
    `4. Ngày, tháng, năm sinh: ${v("ngay_sinh", "15/08/1995")} ..........`,
    `5. Nơi đăng ký khai sinh: ${v("noi_dk_ks", "UBND xã Tân Hạnh, tỉnh Đồng Nai")} ....`,
    `6. Quốc tịch: ${v("quoc_tich", "Việt Nam")} ........ 7. Dân tộc: ${v("dan_toc", "Kinh")} .....`,
    `8. Nơi thường trú: ${v("thuong_tru", "Số 12 Lê Lợi, phường Trấn Biên, tỉnh Đồng Nai")} ....`,
    `9. Nơi tạm trú: ${v("tam_tru", "//")} ..........`,
    `10. Nơi ở hiện nay: ${v("noi_o", "Số 12 Lê Lợi, phường Trấn Biên, tỉnh Đồng Nai")} ....`,
    `11. CCCD/ CC/ Chứng nhận căn cước/ Hộ chiếu ${v("loai", "Căn cước")} ........`,
    `Số: ${v("so", "075095001234")} ..............`,
    `Cấp ngày ${v("cap_ngay", "12 ..... tháng 05 ...... năm 2024")} ......Nơi cấp: ${v("noi_cap", "Bộ Công an")} ......`,
    `12. Họ tên cha: ${v("cha", "Nguyễn Văn Bình")} ..........`,
    `13. Họ tên mẹ: ${v("me", "Trần Thị Cúc")} ...........`,
    `14. Họ tên vợ/chồng: ${v("vo_chong", "//")} ...........`,
    `15. Số điện thoại: ${v("dt", "0912345678")} ........ E-mail: ${v("email", "")} ..........`,
    "16. Yêu cầu cấp Phiếu lý lịch tư pháp Số 1 Số 2",
    "17. Yêu cầu xác nhận về nội dung cấm đảm nhiệm chức vụ, thành lập, quản lý doanh",
    "18. Hình thức, phương thức nhận kết quả:",
    "Địa chỉ nhận kết quả: ...................",
    `19. Số lượng Phiếu lý lịch tư pháp yêu cầu cấp ${v("so_luong", "01")} ........ phiếu.`,
    "Tôi xin cam đoan những lời khai trên là đúng sự thật và chịu hoàn toàn trách nhiệm về lời khai",
    "Người khai",
  ].join("\n");
}

test.describe("kiểm tra nội dung điền – hàm thuần", () => {
  async function t02(request: import("@playwright/test").APIRequestContext) {
    const ts = await loadTemplates(request);
    return { ts, t: ts.find((t) => t.id === "TPL_LLTP_02_2026")! };
  }
  const status = (r: ReturnType<typeof checkFill>, id: string) => r.results.find((x) => x.entry.id === id)?.status;

  test("đọc ngày tháng nhiều cách viết", () => {
    expect(parseDate("15/08/1995")).toEqual({ d: 15, m: 8, y: 1995 });
    expect(parseDate("12 ..... tháng 05 ...... năm 2024")).toEqual({ d: 12, m: 5, y: 2024 });
    expect(parseDate("15-8-1995")).toEqual({ d: 15, m: 8, y: 1995 });
    expect(parseDate("1995")).toBeNull();
  });

  test("tờ khai điền đúng → không có mục cần sửa", async ({ request }) => {
    const { t } = await t02(request);
    const r = checkFill(lltp02Text(), t.entries, [1, 2], TODAY);
    expect(r.problems, JSON.stringify(r.results.filter((x) => x.status !== "dat").map((x) => [x.entry.id, x.status, x.value]))).toBe(0);
    expect(status(r, "ho_ten")).toBe("dat");
    expect(status(r, "ngay_cap")).toBe("dat");
    expect(status(r, "cha")).toBe("dat");
    expect(status(r, "vo_chong")).toBe("dat");
    expect(status(r, "yeu_cau_phieu")).toBe("tu_kiem_tra");
    expect(status(r, "email")).toBe("de_trong");
  });

  test("tờ khai trắng → báo thiếu đúng các mục bắt buộc, mục không bắt buộc không bị báo", async ({ request }) => {
    const { t } = await t02(request);
    const empty = Object.fromEntries(
      ["kinh_gui", "ho_ten", "gioi_tinh", "ngay_sinh", "noi_dk_ks", "quoc_tich", "dan_toc", "thuong_tru", "tam_tru",
        "noi_o", "loai", "so", "noi_cap", "cha", "me", "vo_chong", "dt", "so_luong"].map((k) => [k, ""]),
    );
    const r = checkFill(lltp02Text({ ...empty, cap_ngay: "..... tháng ...... năm ......" }), t.entries, [1, 2], TODAY);
    for (const id of ["kinh_gui", "ho_ten", "ngay_sinh", "loai_giay_to", "so_giay_to", "ngay_cap", "cha", "so_luong"])
      expect(status(r, id), id).toBe("thieu");
    expect(status(r, "thuong_tru")).toBe("thieu"); // nhóm nơi ở: phải có ít nhất một
    expect(status(r, "tam_tru")).toBe("de_trong");
    expect(status(r, "dien_thoai")).toBe("de_trong");
    expect(status(r, "ten_khac")).toBe("de_trong");
  });

  test("lỗi hay gặp: chữ thường, thiếu ngày, CMND 9 số, điện thoại thiếu số, nhầm ô", async ({ request }) => {
    const { t } = await t02(request);
    const r = checkFill(
      lltp02Text({ ho_ten: "Nguyễn Văn An", ngay_sinh: "1995", so: "271234567", dt: "091234567", cha: "0912345678",
        noi_dk_ks: "15/08/1995", loai: "075095001234", gioi_tinh: "Kinh" }),
      t.entries, [1, 2], TODAY,
    );
    expect(status(r, "ho_ten")).toBe("sai_dinh_dang");
    expect(status(r, "ngay_sinh")).toBe("sai_dinh_dang");
    expect(status(r, "so_giay_to")).toBe("luu_y");
    expect(status(r, "dien_thoai")).toBe("sai_dinh_dang");
    expect(status(r, "cha")).toBe("nham_o");
    expect(status(r, "noi_dk_ks")).toBe("nham_o");
    expect(status(r, "loai_giay_to")).toBe("sai_dinh_dang");
    expect(status(r, "gioi_tinh")).toBe("nham_o");
  });

  test("ngày không có thật / ở tương lai bị báo", async ({ request }) => {
    const { t } = await t02(request);
    expect(status(checkFill(lltp02Text({ ngay_sinh: "31/02/1995" }), t.entries, [1, 2], TODAY), "ngay_sinh")).toBe("sai_dinh_dang");
    expect(status(checkFill(lltp02Text({ ngay_sinh: "01/01/2030" }), t.entries, [1, 2], TODAY), "ngay_sinh")).toBe("sai_dinh_dang");
  });

  test("không ghi “//” cho họ tên vợ/chồng → nhắc theo ghi chú trên mẫu", async ({ request }) => {
    const { t } = await t02(request);
    const r = checkFill(lltp02Text({ vo_chong: "" }), t.entries, [1, 2], TODAY);
    const x = r.results.find((y) => y.entry.id === "vo_chong")!;
    expect(x.status).toBe("thieu");
    expect(x.message_vi).toContain("//");
  });

  test("chưa chụp trang 2 → mục trang 2 là 'chưa chụp', không tính lỗi", async ({ request }) => {
    const { t } = await t02(request);
    const r = checkFill(lltp02Text(), t.entries, [1], TODAY);
    expect(status(r, "so_luong")).toBe("chua_chup");
    expect(r.problems).toBe(0);
  });

  test("gộp nhiều ảnh: thứ tự ảnh bất kỳ, báo thiếu trang", async ({ request }) => {
    const { ts, t } = await t02(request);
    const lines = lltp02Text().split("\n");
    const cut = lines.findIndex((l) => l.startsWith("19."));
    const p1 = lines.slice(0, cut).join("\n");
    const p2 = lines.slice(cut).join("\n");
    const q = [{ id: "do_net", label_vi: "", ok: true, value: "", raw: 0, advice_vi: "" }] as never;
    const both = buildReport([{ text: p2, quality: q }, { text: p1, quality: q }], t, ts, TODAY);
    expect(both.verdict).toBe("khop_mau");
    expect(both.missingPages).toEqual([]);
    expect(both.fill?.problems).toBe(0);
    const one = buildReport([{ text: p1, quality: q }], t, ts, TODAY);
    expect(one.missingPages).toEqual([2]);
  });

  test("lọc chữ rác OCR đọc từ chấm dẫn, giữ chữ thật", () => {
    for (const w of ["nnnennnenn", "sen", "nen", "ttPP", "GG", "eeesnesnn", "rrrrnrr", "HH", "Gnnesnrnesnnennes"])
      expect(isNoise(w), w).toBe(true);
    for (const w of ["NGUYỄN", "Nam", "Kinh", "Việt", "UBND", "CCCD", "0912345678", "//", "an@example.com", "Bộ", "A"])
      expect(isNoise(w), w).toBe(false);
  });

  test("xóa dòng chấm dẫn, giữ chữ và dấu chấm đứng riêng", () => {
    const W = 400;
    const H = 120;
    const data = new Uint8ClampedArray(W * H * 4).fill(255);
    const ink = (x0: number, y0: number, w: number, h: number) => {
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) data.fill(0, (y * W + x) * 4, (y * W + x) * 4 + 3);
    };
    for (let i = 0; i < 12; i++) ink(10 + i * 18, 20, 14, 24); // "chữ" cao 24px
    for (let i = 0; i < 15; i++) ink(10 + i * 12, 80, 4, 4); // dòng chấm dẫn
    ink(300, 80, 4, 4); // dấu chấm đứng riêng (vd dấu nặng)
    removeLeaders(data, W, H);
    const dark = (x: number, y: number) => data[(y * W + x) * 4]! < 128;
    expect(dark(12, 30)).toBe(true);
    expect(dark(11, 81)).toBe(false);
    expect(dark(11 + 7 * 12, 81)).toBe(false);
    expect(dark(301, 81)).toBe(true);
  });

  test("giấy khám sức khỏe: người chưa đủ 18 tuổi dùng Mẫu 03 bị báo", async ({ request }) => {
    const ts = await loadTemplates(request);
    const t = ts.find((x) => x.id === "TPL_GKSK_03_2026")!;
    const text = [
      "GIẤY KHÁM SỨC KHỎE VÀ KHÁM SỨC KHỎE ĐỊNH KỲ DÙNG CHO NGƯỜI TỪ ĐỦ 18 TUỔI TRỞ LÊN",
      "1. Họ và tên (viết chữ in hoa): NGUYỄN VĂN AN",
      "3. Ngày tháng năm sinh: 20/03/2010 ........ (Tuổi: 16 .......)",
    ].join("\n");
    const r = checkFill(text, t.entries, [1], TODAY);
    expect(status(r, "ngay_sinh")).toBe("sai_dinh_dang");
    expect(status(r, "ho_ten")).toBe("dat");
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
    await page.getByTestId("doc-run").click();
    await expect(page.getByTestId("doc-verdict")).toBeVisible({ timeout: 200_000 });
    await expect(page.getByTestId("doc-verdict")).toHaveText("Đúng mẫu");
  });

  test("cần Mẫu 02 nhưng chụp Mẫu 03 → Không đúng mẫu", async ({ page }) => {
    await page.goto("/doi-chieu?mau=TPL_LLTP_02_2026");
    await page.getByTestId("doc-input").setInputFiles(path.join(MAU, "lltp-03-2026-trang-1.png"));
    await page.getByTestId("doc-run").click();
    await expect(page.getByTestId("doc-verdict")).toBeVisible({ timeout: 200_000 });
    await expect(page.getByTestId("doc-verdict")).toHaveText("Không đúng mẫu");
    await expect(page.getByTestId("doc-message")).toContainText("03/2026/LLTP");
  });
});
