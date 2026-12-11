/**
 * Gộp kết quả nhiều ảnh của CÙNG một giấy tờ (nhiều trang / hai mặt) thành một kết luận:
 * đúng mẫu chưa, đủ trang chưa, các ô đã điền đủ và đúng định dạng chưa. Hàm thuần.
 */

import { matchTemplate, pagesOnImage, type DocTemplate, type MatchResult, type QualityCheck, type Verdict } from "./docCheck";
import { checkFill, type FillReport } from "./fillCheck";

export interface ImageInput {
  text: string;
  quality: QualityCheck[];
}

export interface ImageReport {
  index: number;
  match: MatchResult;
  quality: QualityCheck[];
  pages: number[];
}

export interface DocReport {
  verdict: Verdict;
  message_vi: string;
  images: ImageReport[];
  pagesFound: number[];
  missingPages: number[];
  duplicatePages: number[];
  /** null khi chưa xét nội dung (sai mẫu / mẫu cũ / không nhận ra). */
  fill: FillReport | null;
  qualityIssues: number;
}

/** Mức nghiêm trọng: sai mẫu, mẫu cũ đứng đầu – phải đổi giấy trước khi xét nội dung. */
const SEVERITY: Verdict[] = ["mau_cu", "mau_khac", "khong_nhan_ra", "doc_thieu", "khop_mau"];

export function buildReport(inputs: ImageInput[], tpl: DocTemplate, family: DocTemplate[], today = new Date()): DocReport {
  const images: ImageReport[] = inputs.map((inp, index) => {
    const match = matchTemplate(inp.text, tpl, family);
    const pages = new Set(pagesOnImage(inp.text, tpl));
    if (match.page !== null && (match.verdict === "khop_mau" || match.verdict === "doc_thieu")) pages.add(match.page);
    if (match.verdict === "mau_khac" || match.verdict === "mau_cu") pages.clear();
    return { index, match, quality: inp.quality, pages: [...pages].sort((a, b) => a - b) };
  });

  const seen = new Map<number, number>();
  for (const im of images) for (const p of im.pages) seen.set(p, (seen.get(p) ?? 0) + 1);
  const pagesFound = [...seen.keys()].sort((a, b) => a - b);
  const missingPages = tpl.pages.filter((p) => p.required && !seen.has(p.page)).map((p) => p.page);
  const duplicatePages = [...seen.entries()].filter(([, n]) => n > 1).map(([p]) => p);
  const qualityIssues = images.filter((im) => im.quality.some((q) => !q.ok)).length;

  const worst = images.reduce<ImageReport | null>(
    (w, im) => (!w || SEVERITY.indexOf(im.match.verdict) < SEVERITY.indexOf(w.match.verdict) ? im : w),
    null,
  );
  const n = images.length;
  const which = (im: ImageReport) => (n > 1 ? `Ảnh ${im.index + 1}: ` : "");

  // Sai mẫu hoặc mẫu cũ ở bất kỳ ảnh nào → kết luận theo ảnh đó, chưa xét nội dung.
  if (worst && (worst.match.verdict === "mau_cu" || worst.match.verdict === "mau_khac")) {
    return {
      verdict: worst.match.verdict,
      message_vi: which(worst) + worst.match.message_vi,
      images, pagesFound, missingPages, duplicatePages, fill: null, qualityIssues,
    };
  }
  if (pagesFound.length === 0) {
    const v = images.some((im) => im.match.verdict === "doc_thieu") ? "doc_thieu" : "khong_nhan_ra";
    return {
      verdict: v,
      message_vi: worst ? which(worst) + worst.match.message_vi : "Chưa có ảnh.",
      images, pagesFound, missingPages, duplicatePages, fill: null, qualityIssues,
    };
  }

  // Xếp văn bản theo thứ tự trang để định vị các ô tuần tự như trên giấy.
  const ordered = [...images]
    .filter((im) => im.pages.length > 0)
    .sort((a, b) => (a.pages[0] ?? 99) - (b.pages[0] ?? 99));
  const text = ordered.map((im) => inputs[im.index]!.text).join("\n");
  const fill = tpl.entries.length > 0 ? checkFill(text, tpl.entries, pagesFound, today) : null;

  const unreadable = images.filter((im) => im.match.verdict === "doc_thieu" || im.match.verdict === "khong_nhan_ra");
  const verdict: Verdict = unreadable.length > 0 && worst ? worst.match.verdict : "khop_mau";
  const parts = [
    verdict === "khop_mau"
      ? `Khớp Mẫu số ${tpl.form_code}.`
      : `${which(worst!)}${worst!.match.message_vi}`,
  ];
  if (missingPages.length > 0) parts.push(`Thiếu ảnh trang ${missingPages.join(", ")}.`);
  return { verdict, message_vi: parts.join(" "), images, pagesFound, missingPages, duplicatePages, fill, qualityIssues };
}
