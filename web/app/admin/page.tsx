"use client";

import { useState } from "react";
import { viDate } from "@/lib/api";

interface ProcRow {
  code: string;
  official_name: string;
  version: string;
  effective_date: string;
  checked_date: string;
  approved_by: string | null;
  needs_verification: boolean;
  data_conflict: boolean;
}

interface Summary {
  data_version: string;
  procedures: ProcRow[];
  validation: { ok: boolean; errors: string[]; warnings: string[]; needs_verification: string[] } | null;
}

interface EvalOut {
  total: number;
  passed: number;
  failed: number;
  data_version: string;
  results: { id: string; description: string; passed: boolean; diffs: string[] }[];
}

export default function AdminPage() {
  const [pw, setPw] = useState("");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [evalOut, setEvalOut] = useState<EvalOut | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const login = async () => {
    setErr(null);
    const res = await fetch("/backend/admin/summary", { headers: { "X-Admin-Password": pw } });
    if (!res.ok) {
      setErr(res.status === 401 ? "Sai mật khẩu." : "Máy chủ chưa cấu hình ADMIN_PASSWORD.");
      return;
    }
    setSummary((await res.json()) as Summary);
  };

  const runEval = async () => {
    setRunning(true);
    const res = await fetch("/backend/eval/run");
    setEvalOut((await res.json()) as EvalOut);
    setRunning(false);
  };

  if (!summary)
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void login();
        }}
      >
        <h1 className="mb-4 text-xl">Quản trị nội dung</h1>
        <label htmlFor="pw" className="mb-2 block font-semibold">
          Mật khẩu
        </label>
        <input
          id="pw"
          type="password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          className="mb-3 min-h-tap w-full rounded border border-ink2 px-4"
        />
        <button className="btn btn-primary w-full" type="submit">
          Đăng nhập
        </button>
        {err && <p className="mt-3 text-stop-ink">{err}</p>}
      </form>
    );

  return (
    <div className="-mx-4 max-w-none sm:mx-0">
      <h1 className="mb-1 px-4 sm:px-0">Quản trị nội dung</h1>
      <p className="src mb-4 px-4 sm:px-0">
        Dữ liệu {summary.data_version}. Chế độ chỉ đọc – sửa dữ liệu qua YAML + git, rồi chạy bộ kiểm thử.
      </p>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-base">
          <thead>
            <tr className="bg-page text-left">
              <th className="border p-2">Mã</th>
              <th className="border p-2">Thủ tục</th>
              <th className="border p-2">Phiên bản</th>
              <th className="border p-2">Hiệu lực</th>
              <th className="border p-2">Kiểm tra</th>
              <th className="border p-2">Người duyệt</th>
              <th className="border p-2">Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {summary.procedures.map((p) => (
              <tr key={p.code}>
                <td className="border p-2 font-mono">{p.code}</td>
                <td className="border p-2">{p.official_name.slice(0, 60)}</td>
                <td className="border p-2">{p.version}</td>
                <td className="border p-2">{viDate(p.effective_date)}</td>
                <td className="border p-2">{viDate(p.checked_date)}</td>
                <td className="border p-2">{p.approved_by ?? "—"}</td>
                <td className="border p-2">
                  {p.needs_verification && <span className="block text-warn-ink">cần xác minh</span>}
                  {p.data_conflict && <span className="block text-stop-ink">dữ liệu Cổng vênh</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {summary.validation && (
        <details className="panel mt-4 p-4">
          <summary className="cursor-pointer font-semibold">
            Kiểm tra dữ liệu: {summary.validation.ok ? "OK" : "CÓ LỖI"} · {summary.validation.needs_verification.length}{" "}
            mục cần xác minh
          </summary>
          <ul className="mt-2 list-disc pl-6 text-base">
            {summary.validation.errors.map((e) => (
              <li key={e} className="text-stop-ink">
                {e}
              </li>
            ))}
            {summary.validation.needs_verification.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </details>
      )}

      <button type="button" className="btn btn-primary mt-6 w-full" onClick={() => void runEval()} disabled={running}>
        {running ? "Đang chạy…" : "Chạy bộ kiểm thử"}
      </button>

      {evalOut && (
        <div className="mt-4">
          <p className={`mb-3 text-2xl font-bold ${evalOut.failed ? "text-stop-ink" : "text-ok-ink"}`} data-testid="eval-score">
            {evalOut.passed}/{evalOut.total} PASS
          </p>
          <table className="w-full border-collapse text-base">
            <tbody>
              {evalOut.results.map((r) => (
                <tr key={r.id}>
                  <td className={`border p-2 font-bold ${r.passed ? "text-ok-ink" : "text-stop-ink"}`}>
                    {r.passed ? "PASS" : "FAIL"}
                  </td>
                  <td className="border p-2 font-mono">{r.id}</td>
                  <td className="border p-2">
                    {r.description}
                    {r.diffs.map((d) => (
                      <span key={d} className="block text-stop-ink">
                        {d}
                      </span>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
