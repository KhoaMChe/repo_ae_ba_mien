"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { BackButton } from "@/components/ui";
import { api, vnd, viDate } from "@/lib/api";
import { shortName } from "@/lib/planText";
import type { Plan } from "@/lib/types";

const Box = () => <span aria-hidden="true" className="inline-block h-5 w-5 border-2 border-ink align-middle" />;

export default function PrintPage({ params }: { params: { id: string } }) {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [qr, setQr] = useState("");
  const [today, setToday] = useState("");

  useEffect(() => {
    api.getPlan(params.id).then((r) => setPlan(r.plan)).catch(() => setPlan(null));
    QRCode.toDataURL(`${window.location.origin}/ke-hoach/${params.id}`, { margin: 1, width: 240 })
      .then(setQr)
      .catch(() => setQr(""));
    setToday(new Date().toLocaleDateString("vi-VN"));
  }, [params.id]);

  if (!plan) return <p className="py-10 text-center">Đang tải phiếu…</p>;

  return (
    <div className="bg-white p-4 print:p-0 sm:p-8">
      <div className="no-print mb-6 grid grid-cols-2 gap-3">
        <BackButton />
        <button type="button" className="btn btn-primary" onClick={() => window.print()}>
          In phiếu
        </button>
      </div>

      <header className="mb-5 text-center">
        <h1 className="text-xl font-bold uppercase tracking-wide">Phiếu hướng dẫn chuẩn bị hồ sơ</h1>
        <p className="italic">(Thông tin tham khảo – không thay thế hướng dẫn của cơ quan tiếp nhận)</p>
      </header>

      <div className="mb-5 flex items-start justify-between gap-4">
        <table className="tbl max-w-md">
          <tbody>
            <tr>
              <th scope="row" className="w-32">Nhu cầu</th>
              <td>{plan.purpose_name}</td>
            </tr>
            <tr>
              <th scope="row">Ngày lập</th>
              <td>{today}</td>
            </tr>
            <tr>
              <th scope="row">Mã tra cứu</th>
              <td className="font-mono">{params.id}</td>
            </tr>
          </tbody>
        </table>
        {qr && (
          <figure className="shrink-0 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt="Mã QR mở lại kết quả tra cứu" width={112} height={112} />
            <figcaption className="text-sm">Quét để mở lại</figcaption>
          </figure>
        )}
      </div>

      <h2 className="mb-2 text-lg font-bold uppercase">I. Kết luận</h2>
      <table className="tbl mb-5">
        <thead>
          <tr>
            <th className="w-12">STT</th>
            <th>Thủ tục</th>
            <th className="w-40">Kết luận</th>
          </tr>
        </thead>
        <tbody>
          {[...plan.procedures_required, ...plan.procedures_skipped, ...plan.procedures_blocked].map((p, i) => (
            <tr key={p.code}>
              <td className="text-center">{i + 1}</td>
              <td>
                {shortName(p)} (mã {p.official_code ?? "đang xác minh"})
                {p.status !== "required" && <span className="block text-sm">{p.reason_vi}</span>}
              </td>
              <td>
                {p.status === "required" ? "Cần thực hiện" : p.status === "skipped" ? "Không cần thực hiện" : "Không thực hiện được"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {plan.procedures_required.map((p, k) => {
        const docs = plan.checklist.filter((c) => c.procedure_code === p.code);
        const steps = plan.counter_steps.filter((s) => s.procedure_code === p.code);
        return (
          <section key={p.code} className="mb-5 break-inside-avoid">
            <h2 className="mb-2 text-lg font-bold uppercase">
              {["II", "III", "IV", "V", "VI"][k] ?? k + 2}. {shortName(p)}
            </h2>
            <p className="mb-1 font-semibold">Hồ sơ mang theo (đánh dấu khi đã chuẩn bị):</p>
            <table className="tbl mb-3">
              <tbody>
                {docs.map((d) => (
                  <tr key={d.doc_id}>
                    <td className="w-10 text-center">
                      <Box />
                    </td>
                    <td>{d.name}</td>
                    <td className="w-48">{d.original_or_copy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mb-1 font-semibold">Trình tự tại nơi tiếp nhận:</p>
            <ol className="list-decimal pl-7">
              {steps.map((s, i) => (
                <li key={`${s.order}-${i}`}>{s.text_vi}</li>
              ))}
            </ol>
          </section>
        );
      })}

      <p className="mb-3">
        Tổng phí, lệ phí dự kiến: <strong>{vnd(plan.fees_estimate.total_vnd)}</strong>
        {plan.fees_estimate.has_unknown && " (chưa gồm khoản chưa xác định mức thu)"}.
      </p>
      <p className="border-t border-ink pt-2 italic">{plan.disclaimer}</p>
      <p className="text-sm">
        Nguồn: Cổng Dịch vụ công Quốc gia và văn bản quy phạm pháp luật, kiểm tra ngày{" "}
        {viDate(plan.data_checked_date)}. Phiên bản dữ liệu {plan.data_version}.
      </p>
    </div>
  );
}
