import type { IntentResult, Plan, PlanResponse, PurposeInfo } from "./types";

const BASE = "/backend";

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`${res.status}: ${detail}`);
  }
  const type = res.headers.get("content-type") ?? "";
  return (type.includes("application/json") ? res.json() : res.text()) as Promise<T>;
}

export const api = {
  intent: (text: string) => call<IntentResult>("/intent", { method: "POST", body: JSON.stringify({ text }) }),
  plan: (purpose_id: string, answers: Record<string, string | number>, asked: string[]) =>
    call<PlanResponse>("/plan", { method: "POST", body: JSON.stringify({ purpose_id, answers, asked }) }),
  getPlan: (id: string) => call<{ id: string; plan: Plan }>(`/plan/${encodeURIComponent(id)}`),
  shareText: (id: string) => call<string>(`/plan/${encodeURIComponent(id)}/share-text`),
  purposes: () => call<PurposeInfo[]>("/purposes"),
};

export function vnd(n: number): string {
  return n.toLocaleString("vi-VN") + "đ";
}

export function viDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}
