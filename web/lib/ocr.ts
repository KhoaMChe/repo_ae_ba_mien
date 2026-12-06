"use client";

/**
 * Nhận dạng chữ tiếng Việt ngay trên trình duyệt (tesseract.js, WebAssembly).
 * Ảnh KHÔNG được gửi đi đâu: chỉ tải về bộ nhận dạng và dữ liệu ngôn ngữ "vie" (lần đầu, được trình
 * duyệt lưu đệm). Thư viện được nạp động để không làm chậm các trang khác.
 */

export interface PreparedImage {
  canvas: HTMLCanvasElement;
  originalWidth: number;
  originalHeight: number;
}

/** Đọc file ảnh, xoay theo EXIF, thu về cạnh dài tối đa `maxSide` để xử lý nhanh. */
export async function prepareImage(file: File, maxSide = 2000): Promise<PreparedImage> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Trình duyệt không hỗ trợ xử lý ảnh");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const out = { canvas, originalWidth: bitmap.width, originalHeight: bitmap.height };
  bitmap.close();
  return out;
}

/** Bản thu nhỏ (cạnh dài ~800px) để đo chất lượng nhanh. */
export function downscale(src: HTMLCanvasElement, maxSide = 800): ImageData {
  const scale = Math.min(1, maxSide / Math.max(src.width, src.height));
  const c = document.createElement("canvas");
  c.width = Math.round(src.width * scale);
  c.height = Math.round(src.height * scale);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return ctx.getImageData(0, 0, c.width, c.height);
}

export async function recognize(canvas: HTMLCanvasElement, onProgress?: (p: number) => void): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("vie", 1, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status === "recognizing text") onProgress?.(m.progress);
    },
  });
  try {
    const { data } = await worker.recognize(canvas);
    return data.text;
  } finally {
    await worker.terminate();
  }
}
