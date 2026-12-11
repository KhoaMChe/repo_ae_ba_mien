/**
 * Xóa dòng chấm dẫn ("……", "-----", "____") trên ảnh tờ khai trước khi OCR.
 *
 * Vì sao: tesseract đọc dòng chấm dẫn thành chữ rác ("nnnennen sen nen"), làm ô trống trông như đã điền và
 * đôi khi nuốt mất cả dòng nhãn. Chấm dẫn = các chấm nhỏ cùng cỡ, nằm THẲNG HÀNG, cách đều – khác dấu chấm
 * của chữ tiếng Việt (ị, ạ) vốn đứng riêng lẻ. Kẻ ngang dài, mảnh cũng được xóa.
 * Hàm thuần trên dữ liệu điểm ảnh (RGBA), chạy trên trình duyệt; ảnh không rời thiết bị.
 */

export interface LeaderStats {
  dots: number;
  rules: number;
  charHeight: number;
}

function otsu(hist: Uint32Array, n: number): number {
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i]!;
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let thr = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]!;
    if (wB === 0) continue;
    const wF = n - wB;
    if (wF === 0) break;
    sumB += t * hist[t]!;
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) {
      best = between;
      thr = t;
    }
  }
  return thr + 1; // điểm tối: gray <= ngưỡng Otsu
}

/** Sửa trực tiếp `data` (tô trắng chấm dẫn). Trả về thống kê để kiểm thử. */
export function removeLeaders(data: Uint8ClampedArray, width: number, height: number): LeaderStats {
  const n = width * height;
  const gray = new Uint8Array(n);
  const hist = new Uint32Array(256);
  for (let i = 0; i < n; i++) {
    const g = (0.299 * data[i * 4]! + 0.587 * data[i * 4 + 1]! + 0.114 * data[i * 4 + 2]!) | 0;
    gray[i] = g;
    hist[g]!++;
  }
  const thr = otsu(hist, n);
  const label = new Int32Array(n).fill(-1);
  const stack = new Int32Array(n);
  const boxes: { x0: number; y0: number; x1: number; y1: number; area: number }[] = [];

  // Gắn nhãn thành phần liên thông (8 hướng) của điểm tối.
  for (let start = 0; start < n; start++) {
    if (label[start] !== -1 || gray[start]! >= thr) continue;
    const id = boxes.length;
    const b = { x0: width, y0: height, x1: 0, y1: 0, area: 0 };
    let sp = 0;
    stack[sp++] = start;
    label[start] = id;
    while (sp > 0) {
      const p = stack[--sp]!;
      const x = p % width;
      const y = (p - x) / width;
      b.area++;
      if (x < b.x0) b.x0 = x;
      if (x > b.x1) b.x1 = x;
      if (y < b.y0) b.y0 = y;
      if (y > b.y1) b.y1 = y;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= height) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= width) continue;
          const q = yy * width + xx;
          if (label[q] === -1 && gray[q]! < thr) {
            label[q] = id;
            stack[sp++] = q;
          }
        }
      }
    }
    boxes.push(b);
  }

  // Chiều cao chữ điển hình: trung vị chiều cao các thành phần cỡ chữ.
  const heights = boxes.map((b) => b.y1 - b.y0 + 1).filter((h) => h >= 6 && h <= Math.max(40, height / 20)).sort((a, b) => a - b);
  const charHeight = heights.length ? heights[heights.length >> 1]! : 20;
  const dotMax = Math.max(3, Math.round(charHeight * 0.35));

  const erase = new Uint8Array(boxes.length);
  // Chấm nhỏ: gom theo hàng, xóa khi có ≥ 2 chấm cùng cỡ thẳng hàng ở gần (≥ 3 chấm liền).
  const dots = boxes
    .map((b, i) => ({ i, cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1 }))
    .filter((d) => d.w <= dotMax && d.h <= dotMax);
  const rows = new Map<number, typeof dots>();
  for (const d of dots) {
    const k = Math.round(d.cy / dotMax);
    rows.set(k, [...(rows.get(k) ?? []), d]);
  }
  const near = charHeight * 1.2;
  for (const d of dots) {
    const k = Math.round(d.cy / dotMax);
    let count = 0;
    for (const kk of [k - 1, k, k + 1]) {
      for (const o of rows.get(kk) ?? []) {
        if (o.i === d.i) continue;
        if (Math.abs(o.cy - d.cy) <= dotMax * 0.6 && Math.abs(o.cx - d.cx) <= near) count++;
      }
    }
    if (count >= 2) erase[d.i] = 1;
  }
  // Kẻ ngang dài, mảnh (gạch dưới, "_____", "------" liền nét).
  let rules = 0;
  boxes.forEach((b, i) => {
    const w = b.x1 - b.x0 + 1;
    const h = b.y1 - b.y0 + 1;
    if (h <= dotMax && w >= charHeight * 2.5) {
      erase[i] = 1;
      rules++;
    }
  });

  let removed = 0;
  for (let p = 0; p < n; p++) {
    const id = label[p]!;
    if (id >= 0 && erase[id]) {
      data[p * 4] = data[p * 4 + 1] = data[p * 4 + 2] = 255;
      removed++;
    }
  }
  void removed;
  return { dots: erase.reduce((a, v) => a + v, 0) - rules, rules, charHeight };
}
