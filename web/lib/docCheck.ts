/**
 * Đối chiếu ảnh giấy tờ với mẫu chính thức – chạy hoàn toàn trên trình duyệt.
 *
 * Phạm vi: đối chiếu HÌNH THỨC (đúng mẫu, đúng phiên bản, đọc được các mục in sẵn, ảnh đạt chất lượng).
 * Phần kiểm tra ô đã điền (bỏ trống, sai định dạng, điền nhầm ô) ở `fillCheck.ts`.
 * Không xác minh nội dung kê khai đúng sự thật, không xác nhận giấy tờ hợp lệ.
 * Các hàm ở đây là hàm thuần, kiểm thử được bằng văn bản giả lập kết quả OCR.
 */

export interface TemplateField {
  item: number | null;
  label: string;
  page: number;
  unique: boolean;
}

export interface TemplatePage {
  page: number;
  image: string;
  markers: string[];
  required: boolean;
  content_vi: string;
}

export type EntryKind =
  | "text" | "name_upper" | "person_name" | "date" | "id_number" | "phone" | "email" | "address" | "number"
  | "gender" | "choice";

export interface FillEntry {
  id: string;
  item: number | null;
  anchor: string;
  page: number;
  kind: EntryKind;
  required: boolean;
  allow_slash: boolean;
  group: string | null;
  printed: string[];
  need_doc_type: boolean;
  min_age: number | null;
  filled_by: "nguoi_khai" | "co_so";
  hint_vi: string;
}

export interface PortalLink {
  code: string;
  name: string;
  url: string;
  checked_date: string;
  needs_verification: boolean;
  note: string | null;
}

export interface DocTemplate {
  id: string;
  name: string;
  form_code: string;
  title: string;
  when_used_vi: string;
  applies_to_docs: string[];
  procedure_codes: string[];
  effective_date: string;
  source: { type: string; ref: string; url: string | null; checked_date: string; needs_verification: boolean };
  auto_check: boolean;
  code_printed: boolean;
  pages: TemplatePage[];
  fields: TemplateField[];
  entries: FillEntry[];
  self_check_vi: string[];
  portal_links: PortalLink[];
  note_vi: string | null;
  needs_verification: boolean;
  obsolete_rules: { pattern: string; message_vi: string; source: { ref: string; url: string | null } }[];
  exclude_markers: string[];
  related_forms: { form_code: string; name: string }[];
  fill_notes_vi: string[];
  quality: {
    min_short_side_px: number;
    min_sharpness: number;
    max_glare_ratio: number;
    min_brightness: number;
    max_brightness: number;
  };
}

// ------------------------------------------------------------- văn bản ----

/** Chữ thường, bỏ dấu, đ→d, mọi ký tự không phải chữ/số thành khoảng trắng. */
export function fold(text: string): string {
  return text
    .replace(/[⁄∕／]/g, "/") // OCR hay đọc "/" thành dấu gạch phân số "⁄"
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokens(text: string): string[] {
  return fold(text).replace(/\//g, " ").split(" ").filter(Boolean);
}

/** Khoảng cách sửa ≤ 1 (chịu lỗi OCR nhẹ) với từ ≥ 4 ký tự; từ ngắn phải khớp đúng. */
export function tokenEq(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length < 4 || b.length < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/**
 * Mức độ một cụm từ xuất hiện trong văn bản (0..1): tỷ lệ từ của cụm khớp theo đúng thứ tự trong một
 * cửa sổ liên tiếp dài tối đa gấp đôi cụm. Dùng cho tiêu đề, nhãn mục, dấu hiệu nhận dạng trang.
 */
export function phraseScore(textTokens: string[], phrase: string): number {
  const p = tokens(phrase);
  if (p.length === 0) return 0;
  const maxWin = p.length * 2 + 2;
  let best = 0;
  for (let start = 0; start < textTokens.length; start++) {
    if (!tokenEq(textTokens[start]!, p[0]!) && !(p.length > 1 && tokenEq(textTokens[start]!, p[1]!))) continue;
    let k = 0;
    let matched = 0;
    for (let i = start; i < Math.min(textTokens.length, start + maxWin) && k < p.length; i++) {
      for (let look = k; look < Math.min(p.length, k + 2); look++) {
        if (tokenEq(textTokens[i]!, p[look]!)) {
          matched++;
          k = look + 1;
          break;
        }
      }
    }
    best = Math.max(best, matched / p.length);
    if (best === 1) break;
  }
  return best;
}

/** Hai ký hiệu mẫu chỉ lệch ≤ 1 ký tự (thường do OCR đọc nhầm, vd 2026 → 2024). */
export function codesClose(a: string, b: string): boolean {
  const x = fold(a).replace(/\s/g, "");
  const y = fold(b).replace(/\s/g, "");
  if (x === y) return true;
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i] && ++diff > 1) return false;
  return true;
}

const FORM_CODE = /mau so\s*([0-9o]{1,2})\s*[/\s]\s*([0-9]{4})\s*[/\s]\s*(tt\s+)?([a-z]{3,})/;

/** Ký hiệu mẫu in trên giấy, ví dụ "02/2026/LLTP", hoặc null nếu không đọc được. */
export function detectFormCode(ocrText: string): string | null {
  const m = fold(ocrText).match(FORM_CODE);
  if (!m) return null;
  const num = m[1]!.replace(/o/g, "0").padStart(2, "0");
  return `${num}/${m[2]}/${m[3] ? "TT-" : ""}${m[4]!.toUpperCase()}`;
}

// ------------------------------------------------------------ đối chiếu ----

export type Verdict = "khop_mau" | "mau_khac" | "mau_cu" | "doc_thieu" | "khong_nhan_ra";

export interface FieldResult {
  field: TemplateField;
  score: number;
  found: boolean;
  /** Đọc được cả số thứ tự in trước nhãn (vd "21. Họ tên vợ/chồng") – bằng chứng mạnh về đúng mẫu/trang. */
  numbered: boolean;
}

export interface MatchResult {
  verdict: Verdict;
  note_vi: string | null;
  expected: DocTemplate;
  detected: DocTemplate | null;
  detectedCode: string | null;
  page: number | null;
  markerScore: number;
  fields: FieldResult[];
  foundCount: number;
  foreignCount: number;
  obsoleteMessage: string | null;
  obsoleteSourceRef: string | null;
  message_vi: string;
}

const FIELD_FOUND = 0.75;
const PAGE_RECOGNISED = 0.6;
const ENOUGH_FIELDS = 0.6;
const FOREIGN_LIMIT = 3;
const MARGIN = 0.15;

/** Số thứ tự mục đứng ngay trước (≤ 2 từ) từ đầu tiên của nhãn. */
function numberedAt(textTokens: string[], item: number, label: string): boolean {
  const first = tokens(label)[0];
  if (!first) return false;
  const num = String(item);
  for (let i = 0; i < textTokens.length - 1; i++) {
    if (textTokens[i] !== num) continue;
    for (let k = 1; k <= 2 && i + k < textTokens.length; k++) if (tokenEq(textTokens[i + k]!, first)) return true;
  }
  return false;
}

function fieldResult(textTokens: string[], f: TemplateField): FieldResult {
  const score = phraseScore(textTokens, f.label);
  const found = score >= FIELD_FOUND;
  return { field: f, score, found, numbered: found && f.item !== null && numberedAt(textTokens, f.item, f.label) };
}

interface PageScore {
  tpl: DocTemplate;
  page: number;
  marker: number;
  fields: FieldResult[];
  found: number;
  numbered: number;
  unique: number;
  codeMatch: boolean;
  excluded: boolean;
  foreign: number;
  total: number;
}

function key(f: TemplateField): string {
  return `${f.item ?? ""}|${fold(f.label)}`;
}

/**
 * Chấm mọi (mẫu, trang) trong nhóm: trang nào "giải thích" được nội dung ảnh tốt nhất.
 * foreign = số mục đánh số của trang/mẫu KHÁC đọc được trên ảnh mà trang này không có.
 */
function scorePages(
  textTokens: string[],
  folded: string,
  pool: DocTemplate[],
  codeOwnerId: string | null,
): PageScore[] {
  const allFields = pool.flatMap((t) => t.fields.map((f) => ({ t, f, r: fieldResult(textTokens, f) })));
  const out: PageScore[] = [];
  for (const t of pool) {
    const excluded = t.exclude_markers.some((m) => phraseScore(textTokens, m) >= 0.9);
    for (const p of t.pages) {
      const marker = p.markers.reduce((a, m) => a + phraseScore(textTokens, m), 0) / Math.max(p.markers.length, 1);
      const fields = allFields.filter((x) => x.t.id === t.id && x.f.page === p.page).map((x) => x.r);
      const own = new Set(fields.map((x) => key(x.field)));
      const foreign = new Set(
        allFields.filter((x) => x.r.numbered && !own.has(key(x.f))).map((x) => key(x.f)),
      ).size;
      const found = fields.filter((x) => x.found).length;
      const numbered = fields.filter((x) => x.numbered).length;
      // Mục đặc trưng chỉ tính khi đọc được cả số thứ tự (tránh nhãn trùng giữa các trang khi OCR mất số).
      const unique = fields.filter((x) => x.field.unique && (x.numbered || x.field.item === null) && x.found).length;
      const n = Math.max(fields.length, 1);
      const codeMatch = codeOwnerId === t.id;
      const total =
        0.4 * marker + 0.3 * (found / n) + 0.3 * (numbered / n) + (codeMatch ? 0.5 : 0) + 0.15 * unique -
        0.1 * foreign - (excluded ? 1 : 0);
      out.push({ tpl: t, page: p.page, marker, fields, found, numbered, unique, codeMatch, excluded, foreign, total });
    }
  }
  void folded;
  return out.sort((a, b) => b.total - a.total);
}

function relatedName(expected: DocTemplate, code: string): string | null {
  const r = expected.related_forms.find((x) => fold(x.form_code) === fold(code));
  return r ? r.name : null;
}

/**
 * Đối chiếu văn bản OCR với mẫu người dùng cần (`expected`), xét cả các mẫu cùng nhóm (`candidates`),
 * danh mục biểu mẫu cùng văn bản (`related_forms`) và quy tắc mẫu cũ đã hết hiệu lực.
 */
export function matchTemplate(ocrText: string, expected: DocTemplate, candidates: DocTemplate[]): MatchResult {
  const textTokens = tokens(ocrText);
  const folded = fold(ocrText);
  const code = detectFormCode(ocrText);
  const pool = [expected, ...candidates.filter((c) => c.id !== expected.id)];

  // Ký hiệu đọc được trùng KHÍT một mẫu trong danh mục ban hành → đó là mẫu đó, không phải đọc nhầm.
  const exactPool = code ? pool.find((t) => fold(t.form_code) === fold(code)) : undefined;
  const exactRelated = code && !exactPool ? relatedName(expected, code) : null;
  // Chỉ coi là OCR đọc nhầm khi không trùng khít mẫu nào và lệch ≤ 1 ký tự với đúng MỘT mẫu trong nhóm.
  const closeOwners = code && !exactPool && !exactRelated ? pool.filter((t) => codesClose(t.form_code, code)) : [];
  const codeOwnerId = exactPool?.id ?? (closeOwners.length === 1 ? closeOwners[0]!.id : null);

  const pages = scorePages(textTokens, folded, pool, codeOwnerId);
  const best = pages[0]!;
  const mine = pages.find((p) => p.tpl.id === expected.id)!;

  const obsolete = expected.obsolete_rules.find((r) => new RegExp(r.pattern).test(folded)) ?? null;
  const misread = code !== null && codeOwnerId !== null && !exactPool;
  const view = (p: PageScore) => ({
    page: p.page,
    markerScore: p.marker,
    fields: p.fields,
    foundCount: p.found,
    foreignCount: p.foreign,
  });
  const base = {
    expected,
    note_vi:
      code === null && !expected.code_printed
        ? null
        : code === null
        ? `Không đọc được ký hiệu mẫu. Ông/Bà kiểm tra góc trên bên phải tờ khai có ghi “Mẫu số ${expected.form_code}”.`
        : misread
          ? `Ký hiệu mẫu đọc được là “${code}”, gần với ký hiệu hợp lệ; có thể do ảnh chưa rõ. Ông/Bà kiểm tra lại góc trên bên phải tờ khai.`
          : null,
    detectedCode: code,
    obsoleteMessage: obsolete?.message_vi ?? null,
    obsoleteSourceRef: obsolete?.source.ref ?? null,
  };

  if (obsolete) {
    return { ...base, ...view(mine), verdict: "mau_cu", detected: null, message_vi: obsolete.message_vi };
  }

  if (exactRelated && code) {
    return {
      ...base,
      ...view(mine),
      verdict: "mau_khac",
      detected: null,
      message_vi: `Giấy tờ ghi “Mẫu số ${code}” – ${exactRelated}, không phải Mẫu số ${expected.form_code}.`,
    };
  }

  if (best.marker < PAGE_RECOGNISED && mine.marker < PAGE_RECOGNISED) {
    return {
      ...base,
      ...view(mine),
      page: null,
      verdict: "khong_nhan_ra",
      detected: null,
      message_vi: `Không nhận ra đây là ${expected.name}. Kiểm tra lại giấy tờ hoặc chụp lại rõ hơn, đủ cả trang.`,
    };
  }

  if (mine.excluded) {
    return {
      ...base,
      ...view(mine),
      verdict: "mau_khac",
      detected: null,
      message_vi: `Tiêu đề trên ảnh có cụm “${expected.exclude_markers.join(", ")}” – đây là mẫu khác, không phải Mẫu số ${expected.form_code}.`,
    };
  }

  // Ký hiệu khác hẳn mọi mẫu đã biết và nội dung cũng không khớp.
  if (code && codeOwnerId === null && mine.found / Math.max(mine.fields.length, 1) < ENOUGH_FIELDS) {
    return {
      ...base,
      ...view(mine),
      verdict: "mau_khac",
      detected: null,
      message_vi: `Giấy tờ ghi ký hiệu “Mẫu số ${code}”, không phải Mẫu số ${expected.form_code} theo quy định hiện hành.`,
    };
  }

  // Chỉ gọi tên "mẫu khác" khi chính trang của mẫu đó được nhận ra chắc chắn (đủ dấu hiệu trang + đủ mục);
  // ảnh kém thì không đổ cho người dùng là cầm nhầm mẫu.
  const bestConfident =
    best.marker >= PAGE_RECOGNISED && best.found / Math.max(best.fields.length, 1) >= ENOUGH_FIELDS;
  if (
    best.tpl.id !== expected.id &&
    (best.codeMatch ||
      (bestConfident &&
        (best.unique > mine.unique || best.total > mine.total + MARGIN || mine.foreign >= FOREIGN_LIMIT)))
  ) {
    return {
      ...base,
      ...view(best),
      verdict: "mau_khac",
      detected: best.tpl,
      message_vi: `Đây là Mẫu số ${best.tpl.form_code} (${best.tpl.when_used_vi.replace(/\.$/, "")}), không phải Mẫu số ${expected.form_code}.`,
    };
  }

  if (mine.foreign >= FOREIGN_LIMIT) {
    return {
      ...base,
      ...view(mine),
      verdict: "mau_khac",
      detected: null,
      message_vi: `Ảnh có ${mine.foreign} mục không thuộc trang ${mine.page} của Mẫu số ${expected.form_code} – có thể là mẫu khác hoặc trang khác.`,
    };
  }

  const coverage = mine.found / Math.max(mine.fields.length, 1);
  if (coverage < ENOUGH_FIELDS) {
    return {
      ...base,
      ...view(mine),
      verdict: "doc_thieu",
      detected: expected,
      message_vi: `Nhận ra trang ${mine.page} của Mẫu số ${expected.form_code} nhưng chỉ đọc được ${mine.found}/${mine.fields.length} mục in sẵn. Ảnh có thể bị cắt, mờ hoặc lóa – vui lòng chụp lại.`,
    };
  }
  return {
    ...base,
    ...view(mine),
    verdict: "khop_mau",
    detected: expected,
    message_vi: `Khớp Mẫu số ${expected.form_code}, trang ${mine.page}: đọc được ${mine.found}/${mine.fields.length} mục in sẵn.`,
  };
}

/** Các trang của mẫu có dấu hiệu nhận dạng trên ảnh (giấy in 2 mặt / A3 có thể chứa nhiều trang). */
export function pagesOnImage(ocrText: string, t: DocTemplate): number[] {
  const textTokens = tokens(ocrText);
  return t.pages
    .filter((p) => p.markers.reduce((a, m) => a + phraseScore(textTokens, m), 0) / Math.max(p.markers.length, 1) >= PAGE_RECOGNISED)
    .map((p) => p.page);
}

// ------------------------------------------------------- chất lượng ảnh ----

export interface QualityCheck {
  id: "kich_thuoc" | "do_net" | "loa_sang" | "do_sang";
  label_vi: string;
  ok: boolean;
  value: string;
  raw: number;
  advice_vi: string;
}

/** Đo chất lượng ảnh từ dữ liệu điểm ảnh (RGBA). Ngưỡng lấy từ mẫu (dữ liệu), không viết cứng. */
export function assessQuality(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  originalShortSide: number,
  t: DocTemplate["quality"],
): QualityCheck[] {
  const n = width * height;
  const gray = new Float32Array(n);
  const hist = new Uint32Array(256);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const y = 0.299 * data[i * 4]! + 0.587 * data[i * 4 + 1]! + 0.114 * data[i * 4 + 2]!;
    gray[i] = y;
    sum += y;
    hist[Math.min(255, Math.round(y))]!++;
  }
  const mean = sum / n;
  let acc = 0;
  let median = 0;
  for (let v = 0; v < 256; v++) {
    acc += hist[v]!;
    if (acc >= n / 2) {
      median = v;
      break;
    }
  }
  // Lóa = điểm ảnh cháy sáng (≥ 252) khi nền giấy (trung vị) không phải trắng tuyệt đối.
  // Ảnh scan nền trắng đồng đều (trung vị ≥ 245) không bị coi là lóa.
  let glare = 0;
  if (median < 245) for (let v = 252; v < 256; v++) glare += hist[v]!;
  // Độ nét: phương sai Laplacian.
  let lapSum = 0;
  let lapSq = 0;
  let cnt = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const v = 4 * gray[i]! - gray[i - 1]! - gray[i + 1]! - gray[i - width]! - gray[i + width]!;
      lapSum += v;
      lapSq += v * v;
      cnt++;
    }
  }
  const lapMean = lapSum / Math.max(cnt, 1);
  const sharpness = lapSq / Math.max(cnt, 1) - lapMean * lapMean;
  const glareRatio = glare / n;
  return [
    {
      id: "kich_thuoc",
      label_vi: "Độ phân giải",
      ok: originalShortSide >= t.min_short_side_px,
      value: `cạnh ngắn ${originalShortSide}px`,
      raw: originalShortSide,
      advice_vi: `Cần tối thiểu ${t.min_short_side_px}px. Chụp gần hơn để tờ giấy chiếm gần hết khung hình.`,
    },
    {
      id: "do_net",
      label_vi: "Độ nét",
      ok: sharpness >= t.min_sharpness,
      value: sharpness.toFixed(0),
      raw: sharpness,
      advice_vi: "Ảnh bị mờ. Giữ chắc điện thoại, chạm vào màn hình để lấy nét rồi chụp lại.",
    },
    {
      id: "loa_sang",
      label_vi: "Lóa sáng",
      ok: glareRatio <= t.max_glare_ratio,
      value: `${(glareRatio * 100).toFixed(1)}% điểm ảnh cháy sáng`,
      raw: glareRatio,
      advice_vi: "Ảnh bị lóa. Tránh đèn chiếu thẳng, nghiêng nhẹ điện thoại hoặc chụp nơi ánh sáng dịu.",
    },
    {
      id: "do_sang",
      label_vi: "Độ sáng",
      ok: mean >= t.min_brightness && mean <= t.max_brightness,
      value: mean.toFixed(0),
      raw: mean,
      advice_vi: mean < t.min_brightness ? "Ảnh quá tối. Chụp nơi đủ sáng." : "Ảnh quá sáng. Giảm ánh sáng hoặc tắt đèn flash.",
    },
  ];
}
