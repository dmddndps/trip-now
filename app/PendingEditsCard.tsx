"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { PendingEdit } from "@/lib/edits";
import { showActionToast } from "./ActionBanner";

function describeEdit(edit: PendingEdit): { badge: string; title: string; detail: string } {
  let changes: Record<string, unknown> = {};
  let before: Record<string, unknown> | null = null;
  try { changes = JSON.parse(edit.changes_json) as Record<string, unknown>; } catch {}
  try { before = edit.before_json ? JSON.parse(edit.before_json) as Record<string, unknown> : null; } catch {}

  if (edit.kind === "add_itinerary_item") {
    return {
      badge: "일정 추가 제안",
      title: `${String(changes.date ?? "")} ${String(changes.start_time ?? "")} · ${String(changes.place_name ?? "")}`,
      detail: `${String(changes.place_category ?? "관광")} · ${changes.is_outdoor ? "야외" : "실내"}`,
    };
  }
  if (edit.kind === "delete_itinerary_item") {
    return {
      badge: "일정 삭제 제안",
      title: `${String(before?.place_name ?? "선택한 일정")} 삭제`,
      detail: `${String(before?.date ?? "")} ${String(before?.start_time ?? "")} 일정을 목록에서 제거해요.`,
    };
  }
  if (edit.kind === "update_trip_info") {
    const parts: string[] = [];
    if (changes.travelers !== undefined) parts.push(`인원 ${changes.travelers}명`);
    if (changes.budget === null) parts.push("예산 미정");
    else if (typeof changes.budget === "number") parts.push(`예산 ${changes.budget.toLocaleString("ko-KR")}원`);
    if (changes.preferences !== undefined) parts.push(`취향: ${String(changes.preferences)}`);
    return {
      badge: "여행 정보 수정 제안",
      title: parts.join(" · ") || "여행 조건 변경",
      detail: "수락하면 상단 여행 정보에 반영돼요.",
    };
  }
  const fields: string[] = [];
  if (changes.date !== undefined) fields.push(`날짜 → ${String(changes.date)}`);
  if (changes.start_time !== undefined) fields.push(`시간 → ${String(changes.start_time)}`);
  if (changes.place_name !== undefined) fields.push(`장소 → ${String(changes.place_name)}`);
  if (changes.place_category !== undefined) fields.push(`분류 → ${String(changes.place_category)}`);
  if (changes.is_outdoor !== undefined) fields.push(changes.is_outdoor ? "야외" : "실내");
  return {
    badge: "일정 수정 제안",
    title: `${String(before?.place_name ?? "기존 일정")} 변경`,
    detail: fields.join(" · "),
  };
}

export default function PendingEditsCard({ edits }: { edits: PendingEdit[] }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState("");

  async function resolve(editId: number, action: "accept" | "reject") {
    setBusyId(editId);
    setError("");
    try {
      const res = await fetch("/api/edits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ edit_id: editId, action }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) setError(data.error ?? "변경 제안을 처리하지 못했어요.");
      else {
        showActionToast(action === "accept" ? "요청하신 변경이 일정에 반영되었어요." : "변경 제안을 취소했어요.", action === "accept" ? "green" : "blue");
        router.refresh();
      }
    } catch {
      setError("서버에 연결하지 못했어요. 다시 시도해 주세요.");
    } finally {
      setBusyId(null);
    }
  }

  if (!edits.length) return null;

  return (
    <div className="mb-6 rounded-2xl border border-[#dbeafe] border-t-[3px] border-t-[#0052ff] bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-[#0052ff]">
          일정·여행 정보 변경 검토 ({edits.length}건)
        </span>
        <span className="text-[11px] font-medium text-[#6b7280]">
          수락 전에는 바뀌지 않아요
        </span>
      </div>
      <div className="mt-3 space-y-2.5">
        {edits.map((edit) => {
          const info = describeEdit(edit);
          const busy = busyId === edit.edit_id;
          return (
            <div key={edit.edit_id} className="rounded-xl border border-[#e5e8eb] bg-[#f9fafb] p-3.5">
              <p className="text-[11px] font-bold text-[#0052ff]">{info.badge}</p>
              <p className="mt-1 text-sm font-bold text-[#111827]">{info.title}</p>
              <p className="mt-1 text-xs leading-5 text-[#6b7280]">{info.detail}</p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void resolve(edit.edit_id, "accept")}
                  className="flex-1 rounded-lg bg-[#0052ff] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#0040cc] disabled:opacity-50"
                >
                  {busy ? "반영 중…" : "수락하고 반영"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void resolve(edit.edit_id, "reject")}
                  className="rounded-lg border border-[#d1d5db] bg-white px-4 py-2 text-xs font-semibold text-[#374151] hover:bg-[#f3f4f6] disabled:opacity-50"
                >
                  취소
                </button>
              </div>
            </div>
          );
        })}
      </div>
      {error && <p role="alert" className="mt-3 rounded-lg bg-[#fff7ed] px-3 py-2 text-xs text-[#b45309]">{error}</p>}
    </div>
  );
}
