"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PlanView } from "@/components/PlanView";
import { Notice } from "@/components/ui";
import { api } from "@/lib/api";
import type { Plan } from "@/lib/types";

export default function PlanPage({ params }: { params: { id: string } }) {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    api
      .getPlan(params.id)
      .then((r) => setPlan(r.plan))
      .catch(() => setError(true));
  }, [params.id]);

  if (error)
    return (
      <div className="grid gap-4">
        <Notice tone="stop" title="Không tìm thấy kết quả tra cứu">
          Kết quả chỉ được lưu trong 7 ngày. Ông/Bà vui lòng tra cứu lại.
        </Notice>
        <Link href="/" className="btn btn-primary">
          Tra cứu lại
        </Link>
      </div>
    );
  if (!plan)
    return (
      <p role="status" className="py-10 text-center">
        Đang tải kết quả…
      </p>
    );
  return <PlanView plan={plan} planId={params.id} />;
}
