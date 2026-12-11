// Lấy vị trí từng từ (bbox) trên ảnh mẫu bằng tesseract.js – dùng để sinh ảnh tờ khai đã điền cho kiểm thử.
// Chạy: node web/scripts/ocr_boxes.mjs <ảnh.png>... → in JSON {file: [{text, x0, y0, x1, y1, line}]}
// Chạy 2 chế độ phân đoạn (tự động, khối văn bản đồng nhất) và gộp – một số dòng có chấm dẫn bị bỏ sót ở
// chế độ này nhưng đọc được ở chế độ kia.
import { createWorker } from "tesseract.js";

const worker = await createWorker("vie");
const out = {};
for (const f of process.argv.slice(2)) {
  const runs = [];
  for (const psm of [process.env.PSM ?? "3", "6", "4"]) {
    await worker.setParameters({ tessedit_pageseg_mode: psm });
    const { data } = await worker.recognize(f, {}, { blocks: true });
    const lines = [];
    for (const b of data.blocks ?? [])
      for (const p of b.paragraphs)
        for (const l of p.lines) lines.push({ bbox: l.bbox, words: l.words.map((w) => ({ text: w.text, ...w.bbox })) });
    runs.push(lines);
  }
  out[f] = runs;
}
await worker.terminate();
console.log(JSON.stringify(out));
