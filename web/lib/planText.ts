import { vnd } from "./api";
import type { Plan, ProcedureOutcome } from "./types";

export function shortName(p: ProcedureOutcome): string {
  return p.folk_name ? `${p.folk_name[0]?.toUpperCase()}${p.folk_name.slice(1)}` : p.official_name;
}

export function overviewText(plan: Plan): string {
  const parts = [`Kế hoạch: ${plan.purpose_name}.`];
  if (plan.procedures_required.length)
    parts.push(`Cần làm: ${plan.procedures_required.map(shortName).join(", ")}.`);
  for (const p of plan.procedures_skipped) parts.push(`Không cần làm ${shortName(p)}. ${p.reason_vi}`);
  for (const p of plan.procedures_blocked) parts.push(`Không làm được ${shortName(p)}. ${p.reason_vi}`);
  parts.push(`Phí dự kiến ${vnd(plan.fees_estimate.total_vnd)}.`);
  return parts.join(" ");
}

export function procedureText(plan: Plan, p: ProcedureOutcome): string {
  const docs = plan.checklist.filter((c) => c.procedure_code === p.code);
  const steps = plan.counter_steps.filter((s) => s.procedure_code === p.code);
  const fees = plan.fees_estimate.items.filter((f) => f.procedure_code === p.code);
  return [
    `${shortName(p)}.`,
    `Mang theo: ${docs.map((d) => `${d.name}, ${d.original_or_copy}`).join(". ")}.`,
    `Tại quầy: ${steps.map((s, i) => `Bước ${i + 1}. ${s.text_vi}`).join(" ")}`,
    fees.length ? `Phí: ${fees.map((f) => f.label_vi).join(". ")}.` : "",
  ].join(" ");
}
