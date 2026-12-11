/**
 * Kiểm tra các ô đã điền trên tờ khai – chạy hoàn toàn trên trình duyệt, trên văn bản OCR.
 *
 * Với từng ô khai báo trong mẫu (`entries`, data/templates/*.yaml): tìm nhãn in sẵn trên ảnh, lấy phần chữ
 * nằm sau nhãn (đến nhãn kế tiếp hoặc hết dòng), rồi xét:
 *   - bỏ trống ô bắt buộc / nhóm ô phải có ít nhất một ô;
 *   - sai định dạng theo loại ô (ngày tháng, số giấy tờ, số điện thoại, chữ in hoa…);
 *   - điền nhầm ô (vd ô họ tên toàn chữ số, ô ngày sinh không có ngày tháng).
 * Chỉ xét HÌNH THỨC. Không xác minh nội dung đúng sự thật, không xác nhận giấy tờ hợp lệ.
 * Ô đánh dấu (□) và chữ ký không đọc được bằng OCR → đưa vào danh sách "tự kiểm tra".
 * Hàm thuần – kiểm thử bằng văn bản giả lập kết quả OCR.
 */

import { fold, tokenEq, tokens, type FillEntry } from "./docCheck";

export type EntryStatus =
  | "dat" // đã điền, đúng định dạng
  | "de_trong" // ô không bắt buộc, để trống
  | "thieu" // ô bắt buộc chưa điền
  | "sai_dinh_dang"
  | "nham_o" // nội dung không phải loại thông tin của ô này
  | "luu_y" // có thể đúng, nên kiểm tra lại
  | "chua_doc_duoc" // có chữ nhưng không đọc rõ (thường là chữ viết tay)
  | "tu_kiem_tra" // ô đánh dấu – OCR không đọc được
  | "khong_thay_nhan" // không tìm thấy dòng in sẵn của ô này trên ảnh
  | "chua_chup"; // chưa có ảnh trang chứa ô này

export interface EntryResult {
  entry: FillEntry;
  status: EntryStatus;
  /** Nội dung đọc được (đã bỏ dấu chấm dẫn, chữ in sẵn) – để người dùng tự so. */
  value: string;
  message_vi: string;
}

export interface FillReport {
  results: EntryResult[];
  counts: Record<EntryStatus, number>;
  /** Số ô cần sửa: thiếu + sai định dạng + nhầm ô. */
  problems: number;
}

export const PROBLEM: EntryStatus[] = ["thieu", "sai_dinh_dang", "nham_o"];
export const REVIEW: EntryStatus[] = ["luu_y", "chua_doc_duoc", "khong_thay_nhan"];

// --------------------------------------------------------------- tách từ ----

interface Tok {
  f: string;
  s: number;
  e: number;
  line: number;
}

const WORD = /[\p{L}\p{N}]+/gu;

/** Từ trong văn bản kèm vị trí ký tự và số dòng (để cắt đúng phần người dùng điền). */
export function rawTokens(text: string): Tok[] {
  const out: Tok[] = [];
  let line = 0;
  let last = 0;
  for (const m of text.matchAll(WORD)) {
    const s = m.index ?? 0;
    for (let i = last; i < s; i++) if (text[i] === "\n") line++;
    last = s;
    const f = fold(m[0]).replace(/[\s/]/g, "");
    if (f) out.push({ f, s, e: s + m[0].length, line });
  }
  return out;
}

interface Hit {
  start: number;
  end: number;
  score: number;
  numbered: boolean;
}

/** Các vị trí nhãn xuất hiện (khớp có thứ tự, chịu lỗi OCR nhẹ – cùng cách chấm với docCheck.phraseScore). */
function anchorHits(toks: Tok[], anchor: string, item: number | null): Hit[] {
  const p = tokens(anchor);
  if (p.length === 0) return [];
  // Nhãn ngắn (1–2 từ) phải khớp đủ; nhãn dài cho phép thiếu 1/4 số từ.
  const need = p.length <= 2 ? 1 : 0.75;
  const maxWin = p.length * 2 + 2;
  const hits: Hit[] = [];
  for (let start = 0; start < toks.length; start++) {
    if (!tokenEq(toks[start]!.f, p[0]!) && !(p.length > 2 && tokenEq(toks[start]!.f, p[1]!))) continue;
    let k = 0;
    let matched = 0;
    let end = start;
    for (let i = start; i < Math.min(toks.length, start + maxWin) && k < p.length; i++) {
      for (let look = k; look < Math.min(p.length, k + 2); look++) {
        if (tokenEq(toks[i]!.f, p[look]!)) {
          matched++;
          k = look + 1;
          end = i;
          break;
        }
      }
    }
    const score = matched / p.length;
    const prev = toks[start - 1];
    const numbered = item !== null && prev !== undefined && prev.f === String(item) && prev.line === toks[start]!.line;
    // Có số thứ tự mục đứng trước: chấp nhận khớp lỏng hơn (OCR hay đọc sai 1 từ ngắn, vd "mẹ" → "m€").
    if (score < (numbered && p.length >= 2 ? Math.max(0.5, need - 0.25) : need)) continue;
    hits.push({ start, end, score, numbered });
  }
  return hits;
}

interface Located {
  entry: FillEntry;
  hit: Hit | null;
}

/**
 * Định vị nhãn của các ô theo thứ tự in trên mẫu. Ưu tiên chỗ có số thứ tự mục đứng trước; ô không đánh số
 * (vd "Số:", "Nơi cấp:") phải nằm trong 3 dòng sau ô trước đó để tránh bắt nhầm chữ trùng ở chỗ khác.
 */
function locate(toks: Tok[], entries: FillEntry[]): Located[] {
  const used = new Set<number>();
  const out: Located[] = [];
  let cursor = 0;
  let lastLine = -1;
  for (const entry of entries) {
    const hits = anchorHits(toks, entry.anchor, entry.item).filter((h) => !used.has(h.start));
    const after = hits.filter((h) => h.start >= cursor);
    let hit: Hit | undefined;
    if (entry.item !== null) {
      hit = after.find((h) => h.numbered) ?? hits.find((h) => h.numbered) ?? after.find((h) => h.score === 1);
    } else {
      // Nhãn ngắn (1–2 từ, vd "Số", "Nơi cấp") dễ trùng chữ ở chỗ khác → phải nằm gần ô trước; nhãn dài thì không.
      const short = tokens(entry.anchor).length <= 2;
      hit = after.find((h) => !short || lastLine < 0 || toks[h.start]!.line - lastLine <= 3);
    }
    if (hit) {
      used.add(hit.start);
      cursor = hit.end + 1;
      lastLine = toks[hit.end]!.line;
    }
    out.push({ entry, hit: hit ?? null });
  }
  return out;
}

/** Phần chữ người dùng điền sau nhãn: tới nhãn kế tiếp (kể cả số thứ tự của nó) hoặc hết dòng. */
function valueSpan(text: string, toks: Tok[], loc: Located, all: Located[]): string {
  const hit = loc.hit!;
  const from = toks[hit.end]!.e;
  const lineEnd = text.indexOf("\n", from);
  let to = lineEnd < 0 ? text.length : lineEnd;
  for (const other of all) {
    if (!other.hit || other === loc) continue;
    let s = other.hit.start;
    if (other.hit.numbered) s -= 1; // bỏ cả số thứ tự mục kế tiếp
    const c = toks[s]!.s;
    if (c >= from && c < to) to = c;
  }
  return text.slice(from, to);
}

/** Bỏ chữ in sẵn trong vùng điền (vd “tháng”, “năm”, “(nếu có)”), chấm dẫn, chú thích (1). */
function clean(raw: string, printed: string[]): string {
  let s = raw;
  if (printed.length > 0) {
    const toks = rawTokens(s);
    const cut: [number, number][] = [];
    for (const ph of printed) {
      const p = tokens(ph);
      for (let i = 0; i + p.length <= toks.length; i++) {
        if (p.every((w, k) => tokenEq(toks[i + k]!.f, w) || toks[i + k]!.f === w)) {
          cut.push([toks[i]!.s, toks[i + p.length - 1]!.e]);
        }
      }
    }
    cut.sort((a, b) => b[0] - a[0]);
    for (const [a, b] of cut) s = s.slice(0, a) + " " + s.slice(b);
  }
  return s
    .replace(/\(\s*\d{1,2}\s*\)/g, " ")
    .replace(/[.…_·•,;:'"“”‘’|\-–—=~*]{2,}/g, " ")
    .replace(/[()[\]{}|]/g, " ")
    .split(/\s+/)
    .filter((w) => !isNoise(w))
    .join(" ")
    .replace(/^[\s:;,.\-–—'"“”‘’]+|[\s:;,.\-–—'"“”‘’]+$/g, "")
    .trim();
}

const NOISE_WORDS = new Set(["nen", "sen", "net", "ne", "se", "ve", "eh", "ren", "nnt", "tnt", "ee", "nh", "tt", "ng", "kg"]);

/**
 * Chữ rác do OCR đọc chấm dẫn/nét gạch (vd "nnnennen", "sen nen", "ttPP", "GG"). Chữ tiếng Việt có âm tiết
 * ≤ 7 chữ cái, có nguyên âm, không lặp 3 chữ cái liền nhau. Từ có chữ số hoặc @ (số, ngày, email) giữ nguyên.
 */
export function isNoise(word: string): boolean {
  const w = word.replace(/^[^\p{L}\p{N}/@]+|[^\p{L}\p{N}/@]+$/gu, "");
  if (!w) return true;
  if (/[\p{N}@]/u.test(w) || w === "//" || /^\/+$/.test(w)) return false;
  const letters = w.replace(/[^\p{L}]/gu, "");
  if (letters.length === 0) return true;
  const plain = fold(letters);
  const hasMark = plain !== letters.toLowerCase();
  if (letters.length === 1) return !/^[A-ZĐ]$/.test(letters) || false;
  if (/(\p{L})/iu.test(letters)) return true;
  if (/\p{Ll}\p{Lu}/u.test(letters)) return true;
  if (!hasMark && letters.length >= 8) return true;
  if (!/[aeiouy]/.test(plain)) {
    const upper = letters === letters.toUpperCase();
    return !(upper && letters.length >= 2 && letters.length <= 5 && new Set(letters).size > 1);
  }
  return !hasMark && NOISE_WORDS.has(plain);
}

const ALNUM = /[\p{L}\p{N}]/gu;
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

// ------------------------------------------------------------ định dạng ----

const DATE_NUM = /(\d{1,2})[\s/\-.…]{1,6}(\d{1,2})[\s/\-.…]{1,6}(\d{4})/;
const DATE_WORD = /(\d{1,2}) thang (\d{1,2}) nam (\d{4})/;

export function parseDate(raw: string): { d: number; m: number; y: number } | null {
  const m = raw.match(DATE_NUM) ?? fold(raw).match(DATE_WORD);
  if (!m) return null;
  return { d: Number(m[1]), m: Number(m[2]), y: Number(m[3]) };
}

function validDate(d: number, m: number, y: number): boolean {
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function ageOn(d: number, m: number, y: number, today: Date): number {
  let age = today.getFullYear() - y;
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age--;
  return age;
}

const DOC_TYPE_WORDS = ["cccd", "can cuoc", "chung nhan can cuoc", "ho chieu", "cmnd", "chung minh", "dinh danh", "cc"];

type Verdict = { status: EntryStatus; message_vi: string };
const ok = (message_vi = "Đã điền."): Verdict => ({ status: "dat", message_vi });

/** Xét nội dung một ô đã có chữ theo loại ô. `raw` còn giữ chữ in sẵn (cần cho ngày “… tháng … năm …”). */
function judge(e: FillEntry, value: string, raw: string, today: Date): Verdict {
  const digits = value.replace(/\D/g, "");
  const letters = [...value].filter((ch) => /\p{L}/u.test(ch));
  const hasDate = parseDate(raw) !== null;
  // Chuỗi số bị OCR đọc lẫn chữ (vd "0912…" → "go12…"): không kết luận sai, chỉ đề nghị kiểm tra lại.
  const mixed = digits.length >= 6 && value.split(/\s+/).some((w) => /\p{L}/u.test(w) && /\p{N}/u.test(w) && !/^[A-Z]\d{7}$/.test(w));
  switch (e.kind) {
    case "name_upper":
    case "person_name": {
      if (digits.length >= 4 || hasDate)
        return { status: "nham_o", message_vi: "Ô họ tên có chữ số hoặc ngày tháng – có thể đã điền nhầm ô." };
      if (letters.length < 2) return { status: "chua_doc_duoc", message_vi: "Chưa đọc rõ họ tên." };
      if (e.kind === "name_upper") {
        const lower = letters.filter((ch) => ch !== ch.toUpperCase()).length;
        if (lower / letters.length > 0.3) return { status: "sai_dinh_dang", message_vi: "Chưa viết bằng chữ in hoa." };
        if (letters.length >= 6 && value === value.normalize("NFD").replace(/[̀-ͯ]/g, "") && !/[ĐđƠơƯư]/.test(value))
          return { status: "luu_y", message_vi: "Chưa thấy dấu tiếng Việt – nếu tên có dấu thì ghi đủ dấu." };
      }
      return ok();
    }
    case "date": {
      const d = parseDate(raw);
      if (!d) {
        if (/^\D*\d{4}\D*$/.test(value) || digits.length < 4)
          return { status: "sai_dinh_dang", message_vi: "Chưa ghi đủ ngày, tháng, năm (ví dụ 05/03/1990)." };
        if (digits.length > 0)
          return { status: "luu_y", message_vi: "Chưa đọc rõ ngày tháng năm – Ông/Bà kiểm tra lại đã ghi đủ ngày, tháng, năm." };
        return { status: "nham_o", message_vi: "Ô này cần ghi ngày tháng năm nhưng không thấy chữ số – có thể điền nhầm ô." };
      }
      if (!validDate(d.d, d.m, d.y) || d.y < 1900)
        return { status: "sai_dinh_dang", message_vi: `Ngày “${d.d}/${d.m}/${d.y}” không có thật – kiểm tra lại.` };
      if (new Date(d.y, d.m - 1, d.d) > today)
        return { status: "sai_dinh_dang", message_vi: `Ngày “${d.d}/${d.m}/${d.y}” ở tương lai – kiểm tra lại.` };
      if (e.min_age !== null && ageOn(d.d, d.m, d.y, today) < e.min_age)
        return {
          status: "sai_dinh_dang",
          message_vi: `Theo ngày sinh đã ghi, người khám chưa đủ ${e.min_age} tuổi – mẫu này chỉ dùng cho người từ đủ ${e.min_age} tuổi trở lên.`,
        };
      return ok();
    }
    case "id_number": {
      if (/\b[A-Z]\d{7}\b/.test(value)) return ok("Đã điền (số hộ chiếu).");
      if (digits.length === 12) return ok();
      if (digits.length === 9)
        return {
          status: "luu_y",
          message_vi: "Số có 9 chữ số là số Chứng minh nhân dân cũ. Nên ghi số định danh cá nhân 12 số in trên thẻ căn cước/CCCD.",
        };
      if (digits.length === 0) return { status: "nham_o", message_vi: "Ô số giấy tờ không có chữ số – có thể điền nhầm ô." };
      if (mixed) return { status: "luu_y", message_vi: "Chưa đọc rõ số giấy tờ (chữ số lẫn ký tự) – Ông/Bà kiểm tra lại." };
      return { status: "sai_dinh_dang", message_vi: `Số giấy tờ đọc được có ${digits.length} chữ số; số định danh cá nhân có 12 chữ số.` };
    }
    case "phone": {
      if (/^(0\d{9}|84\d{9})$/.test(digits)) return ok();
      if (digits.length === 0) return { status: "nham_o", message_vi: "Ô số điện thoại không có chữ số – có thể điền nhầm ô." };
      if (mixed) return { status: "luu_y", message_vi: "Chưa đọc rõ số điện thoại (chữ số lẫn ký tự) – Ông/Bà kiểm tra lại." };
      return { status: "sai_dinh_dang", message_vi: `Số điện thoại đọc được có ${digits.length} chữ số; số di động có 10 chữ số, bắt đầu bằng 0.` };
    }
    case "email":
      return /\S+@\S+\.\S+/.test(value)
        ? ok()
        : { status: "luu_y", message_vi: "Địa chỉ email chưa đúng dạng (thiếu @ hoặc tên miền) – kiểm tra lại." };
    case "address": {
      if (letters.length === 0) return { status: "nham_o", message_vi: "Ô địa chỉ chỉ có chữ số – có thể điền nhầm ô." };
      if (hasDate) return { status: "nham_o", message_vi: "Ô địa chỉ có ngày tháng – có thể điền nhầm ô." };
      if (value.split(/\s+/).filter((w) => /\p{L}{2,}/u.test(w)).length < 3)
        return { status: "luu_y", message_vi: "Địa chỉ ngắn – ghi rõ số nhà/thôn, phường/xã, tỉnh/thành." };
      return ok();
    }
    case "number":
      return digits.length > 0 || /\b(mot|hai|ba|bon|nam)\b/.test(fold(value))
        ? ok()
        : { status: "sai_dinh_dang", message_vi: "Chưa ghi số lượng bằng chữ số." };
    case "gender":
      return /\b(nam|nu)\b/.test(fold(value)) ? ok() : { status: "nham_o", message_vi: "Ô giới tính ghi “Nam” hoặc “Nữ”." };
    case "text":
    default: {
      if (e.need_doc_type) {
        const f = ` ${fold(value)} `;
        if (!DOC_TYPE_WORDS.some((w) => f.includes(` ${w} `)))
          return digits.length >= 6
            ? { status: "sai_dinh_dang", message_vi: "Dòng này cần ghi loại giấy tờ (vd “Căn cước”); số giấy tờ ghi ở dòng “Số:”." }
            : { status: "luu_y", message_vi: "Chưa thấy tên loại giấy tờ (Căn cước/CCCD/Hộ chiếu…) – ghi rõ loại giấy tờ." };
      }
      return ok();
    }
  }
}

// ------------------------------------------------------------ tổng hợp ----

/**
 * Kiểm tra các ô đã điền.
 * @param text văn bản OCR của mọi ảnh, đã xếp theo thứ tự trang
 * @param pagesPresent các trang có trong ảnh người dùng gửi (ô ở trang khác → "chưa chụp")
 */
export function checkFill(text: string, entries: FillEntry[], pagesPresent: number[], today = new Date()): FillReport {
  const toks = rawTokens(text);
  const located = locate(toks, entries);
  const results: EntryResult[] = located.map((loc) => {
    const e = loc.entry;
    const base = { entry: e, value: "" };
    if (!pagesPresent.includes(e.page))
      return { ...base, status: "chua_chup", message_vi: `Chưa có ảnh trang ${e.page}.` };
    if (e.kind === "choice")
      return { ...base, status: "tu_kiem_tra", message_vi: e.hint_vi || "Ô đánh dấu – Ông/Bà tự kiểm tra." };
    if (!loc.hit && !e.required && !e.group)
      return { ...base, status: "de_trong", message_vi: "Không thấy trên ảnh (mục không bắt buộc)." };
    if (!loc.hit)
      return {
        ...base,
        status: "khong_thay_nhan",
        message_vi: "Không tìm thấy dòng này trên ảnh – ảnh có thể bị cắt, mờ hoặc lóa ở vị trí này.",
      };
    const raw = valueSpan(text, toks, loc, located);
    const value = clean(raw, e.printed);
    const n = count(value, ALNUM);
    if (e.allow_slash && /^\/{1,3}$/.test(value.replace(/\s/g, "")))
      return { ...base, value, status: "dat", message_vi: "Ghi “//” (không có thông tin)." };
    // OCR hay đọc “//” thành "l/", "L=", "|1"… → không kết luận bỏ trống, đề nghị kiểm tra lại.
    const compactRaw = value.replace(/\s/g, "");
    if (e.allow_slash && compactRaw.length > 0 && compactRaw.length <= 4 && /^[/\|lLI1!,.=\-]+$/.test(compactRaw))
      return { ...base, value, status: "luu_y", message_vi: "Có ký hiệu giống “//” nhưng chưa đọc rõ – Ông/Bà kiểm tra lại." };
    if (n <= 1) {
      if (e.required)
        return {
          ...base,
          value,
          status: "thieu",
          message_vi:
            e.filled_by === "co_so"
              ? "Cơ sở cấp giấy chưa ghi mục này – đề nghị nơi cấp bổ sung."
              : e.allow_slash
                ? "Chưa điền. Không có thông tin thì ghi “//”, không để trống."
                : "Chưa điền.",
        };
      return { ...base, value, status: "de_trong", message_vi: "Để trống (không bắt buộc)." };
    }
    const compact = value.replace(/\s/g, "");
    const short = e.kind === "number" || e.kind === "gender";
    if ((!short && n < 3) || n / Math.max(compact.length, 1) < 0.5)
      return {
        ...base,
        value,
        status: "chua_doc_duoc",
        message_vi: "Có chữ nhưng chưa đọc rõ (thường là chữ viết tay) – Ông/Bà tự kiểm tra ô này.",
      };
    return { ...base, value, ...judge(e, value, raw, today) };
  });

  // Nhóm ô: phải điền ít nhất một ô (vd nơi thường trú / tạm trú / nơi ở hiện nay).
  const groups = new Map<string, EntryResult[]>();
  for (const r of results) if (r.entry.group) groups.set(r.entry.group, [...(groups.get(r.entry.group) ?? []), r]);
  for (const rs of groups.values()) {
    const checked = rs.filter((r) => r.status !== "chua_chup" && r.status !== "khong_thay_nhan");
    if (checked.length === rs.length && rs.every((r) => r.status === "de_trong")) {
      const names = rs.map((r) => `${r.entry.item ? `mục ${r.entry.item} ` : ""}“${r.entry.anchor}”`).join(", ");
      rs[0]!.status = "thieu";
      rs[0]!.message_vi = `Phải ghi ít nhất một trong các mục: ${names}.`;
    }
  }

  const counts = Object.fromEntries(
    (["dat", "de_trong", "thieu", "sai_dinh_dang", "nham_o", "luu_y", "chua_doc_duoc", "tu_kiem_tra", "khong_thay_nhan", "chua_chup"] as EntryStatus[]).map(
      (s) => [s, results.filter((r) => r.status === s).length],
    ),
  ) as Record<EntryStatus, number>;
  return { results, counts, problems: PROBLEM.reduce((a, s) => a + counts[s], 0) };
}
