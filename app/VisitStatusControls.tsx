"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { VisitStatus } from "@/lib/visit-status";

export default function VisitStatusControls({ id, name, status }: { id: number; name: string; status: VisitStatus }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  async function update(next: VisitStatus) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/itinerary/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itinerary_id: id, visit_status: next }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) setError(data.error ?? "저장하지 못했어요.");
      else {
        setOpen(false);
        startTransition(() => router.refresh());
      }
    } catch {
      setError("연결하지 못했어요. 다시 눌러 주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="w-full text-xs">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex min-h-[28px] items-center gap-1 rounded-md px-1.5 py-0.5 font-medium transition ${
          status === "completed"
            ? "bg-[#ecfdf5] px-2 text-[#0f766e]"
            : status === "skipped"
              ? "bg-[#f3f4f6] px-2 text-[#6b7280]"
              : "text-[#6b7280] hover:bg-[#f3f4f6] hover:text-[#111827]"
        }`}
      >
        {status === "planned"
          ? open ? "상태 닫기 ▴" : "방문 상태 변경 ▾"
          : status === "completed"
            ? "✓ 방문 완료 · 보호됨 ▾"
            : "건너뛴 일정 · 보호됨 ▾"}
      </button>

      {open && (
        <div role="group" aria-label={`${name} 방문 상태`} className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          {status === "planned" ? (
            <>
              <button
                type="button"
                disabled={busy || pending}
                onClick={() => void update("completed")}
                className="min-h-[34px] rounded-lg border border-[#a7f3d0] bg-white px-3 py-1.5 font-semibold text-[#0f766e] hover:bg-[#ecfdf5] disabled:opacity-50"
              >
                ✓ 방문 완료
              </button>
              <button
                type="button"
                disabled={busy || pending}
                onClick={() => void update("skipped")}
                className="min-h-[34px] rounded-lg border border-[#e5e8eb] bg-white px-3 py-1.5 font-medium text-[#4b5563] hover:bg-[#f9fafb] disabled:opacity-50"
              >
                건너뛰기
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={busy || pending}
                onClick={() => void update("planned")}
                className="min-h-[34px] rounded-lg border border-[#dbeafe] bg-white px-3 py-1.5 font-semibold text-[#0052ff] hover:bg-[#eef4ff] disabled:opacity-50"
              >
                남은 일정으로 되돌리기
              </button>
              <span className="text-[11px] text-[#6b7280]">완료·건너뛴 일정은 대체 제안에서 제외돼요.</span>
            </>
          )}
          {(busy || pending) && <span role="status" className="text-[#9ca3af]">저장 중…</span>}
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-xs text-[#c2410c]">{error}</p>}
    </div>
  );
}
