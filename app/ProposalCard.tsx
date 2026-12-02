"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getPlaceInfo } from "@/lib/place-info";
import { travelTime } from "@/lib/travel-time";
import PlaceLinks from "./PlaceLinks";
import PlaceDetails from "./PlaceDetails";
import { showActionToast } from "./ActionBanner";

export type PendingItem = {
  proposal_id: number;
  itinerary_id: number;
  date: string;
  day_number: number;
  start_time: string;
  old_place: string;
  old_category: string | null;
  old_is_outdoor: number | null;
  new_place: string;
  new_category: string | null;
  new_is_outdoor: number | null;
  reason: string | null;
  restore_of: number | null;
  options_json: string | null;
  source?: string | null;
  prev_place?: string | null;
  next_place?: string | null;
};

function optionsFor(item: PendingItem): string[] {
  if (!item.options_json || item.restore_of !== null) return [item.new_place];
  try {
    const names: unknown = JSON.parse(item.options_json);
    if (Array.isArray(names) && names.length && names.every((name) => typeof name === "string")) return names;
  } catch { /* 예전 제안은 기존 장소 하나로 보여줘요. */ }
  return [item.new_place];
}

export default function ProposalCard({ items, destination }: { items: PendingItem[]; destination: string }) {
  const router = useRouter();
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const ready = items.every((item) => item.restore_of !== null || !item.options_json || optionsFor(item).includes(selections[String(item.proposal_id)]));
  const restoring = items.every((item) => item.restore_of !== null);
  const hasOutdoorTarget = items.some((item) => item.old_is_outdoor === 1);
  const isAiReference = !restoring && items.some((item) => item.source === "ai_reference");

  async function act(action: "accept" | "reject") {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/proposals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, selections, proposal_ids: items.map((item) => item.proposal_id) }),
      });
      const data = await res.json();
      if (!data.ok) setError(data.error ?? "처리하지 못했어요.");
      else {
        if (data.skipped > 0) setNotice("이후 수정되었거나 방문 완료·예약된 일정은 적용하지 않았어요.");
        if (action === "accept" && data.applied > 0) {
          if (restoring) {
            const names = items.map((it) => it.new_place).join(", ");
            showActionToast(`원래 일정 ‘${names}’으로 복원되었어요.`, "green");
          } else {
            const chosen = items.map((it) => selections[String(it.proposal_id)] ?? it.new_place).join(", ");
            showActionToast(`‘${chosen}’으로 일정이 변경되었어요.`, "blue");
          }
        } else if (action === "reject") {
          showActionToast("기존 일정을 그대로 유지했어요.", "blue");
        }
        router.refresh();
      }
    } catch {
      setError("서버에 연결하지 못했어요. 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className={`mb-6 rounded-2xl border bg-white ${
        restoring
          ? "border-[#a7f3d0] border-t-[3px] border-t-[#0f766e]"
          : isAiReference
            ? "border-[#fde68a] border-t-[3px] border-t-[#d97706]"
            : "border-[#dbeafe] border-t-[3px] border-t-[#0052ff]"
      }`}
    >
      <div className="border-b border-[#e5e8eb] px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`text-xs font-bold ${
              restoring ? "text-[#0f766e]" : isAiReference ? "text-[#b45309]" : "text-[#0052ff]"
            }`}
          >
            {restoring
              ? "원래 일정 복원 제안"
              : isAiReference
                ? "AI 참고 제안 · 미검증 (지도 확인 필수)"
                : "검증된 후보 비교 · 직접 선택"}
          </span>
          <span className="text-[11px] font-medium text-[#6b7280]">
            수락 전에는 일정이 바뀌지 않아요
          </span>
        </div>
        <h3 className="mt-1.5 text-base font-extrabold tracking-tight text-[#111827] sm:text-lg">
          {restoring
            ? "원래 일정으로 되돌릴까요?"
            : hasOutdoorTarget
              ? "실내 대체 후보를 비교하고 골라 주세요"
              : "대체 후보를 비교하고 골라 주세요"}
        </h3>
        <p className="mt-1 text-xs leading-5 text-[#6b7280]">
          {restoring
            ? "수락하면 원래 장소와 실내·야외 구분이 복원돼요."
            : isAiReference
              ? "이 도시는 검증 카탈로그 미등록 지역이라 AI가 참고 후보를 골랐어요. 수락 전 구글 지도에서 실제 영업 여부와 리뷰를 꼭 확인해 주세요."
              : "구글 지도에서 사진·리뷰와 영업 여부를 확인한 뒤 마음에 드는 후보를 선택해 주세요."}
        </p>
      </div>

      <div className="space-y-4 p-4 sm:p-5">
        {items.map((item) => {
          const options = optionsFor(item);
          const restoringItem = item.restore_of !== null;
          return (
            <section key={item.proposal_id} className="rounded-xl border border-[#e5e8eb] bg-[#f9fafb] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold tabular-nums text-[#0052ff]">
                  {item.day_number}일차 · {item.date.slice(5).replace("-", "/")} · {item.start_time} <span className="font-normal text-[#9ca3af]">(시간 유지)</span>
                </p>
                {(item.prev_place || item.next_place) && (
                  <p className="text-[11px] text-[#6b7280]">
                    {item.prev_place ? `이전: ${item.prev_place}` : ""}
                    {item.prev_place && item.next_place ? " → " : ""}
                    {item.next_place ? `다음: ${item.next_place}` : ""}
                  </p>
                )}
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-[#e5e8eb] bg-white px-3 py-2 text-sm">
                <span className="text-xs font-medium text-[#6b7280]">{restoringItem ? "현재 대체 일정" : "바꿀 일정"}</span>
                <span className="font-bold text-[#111827]">{item.old_place}</span>
                {item.old_is_outdoor !== null && (
                  <span className={`text-xs font-semibold ${item.old_is_outdoor === 1 ? "text-[#b45309]" : "text-[#4b5563]"}`}>
                    · {item.old_is_outdoor === 1 ? "야외" : "실내"}
                  </span>
                )}
                {item.old_category && <span className="text-xs text-[#6b7280]">· {item.old_category}</span>}
              </div>

              {item.reason && <p className="mt-2 text-xs leading-5 text-[#4b5563]">사유: {item.reason}</p>}

              <fieldset className="mt-3 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2" disabled={busy}>
                <legend className="sr-only">{item.old_place}의 {restoringItem ? "복원 장소" : "대체 장소 선택"}</legend>
                {options.map((name, index) => {
                  const info = getPlaceInfo(name, destination);
                  const selected = selections[String(item.proposal_id)] === name;
                  const nextLeg = item.next_place ? travelTime({ place_name: name, date: item.date }, { place_name: item.next_place, date: item.date }) : null;
                  const prevLeg = item.prev_place ? travelTime({ place_name: item.prev_place, date: item.date }, { place_name: name, date: item.date }) : null;
                  return (
                    <div
                      key={name}
                      className={`flex min-w-0 flex-col rounded-xl border p-3.5 transition ${
                        restoringItem
                          ? "border-[#a7f3d0] bg-[#f8fdfb]"
                          : selected
                            ? "border-[#0052ff] bg-[#f8fbff] ring-2 ring-[#0052ff]/12"
                            : "border-[#e5e8eb] bg-white hover:border-[#cbd5e1]"
                      }`}
                    >
                      <div className="mb-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px]">
                        <span className={`font-bold ${restoringItem ? "text-[#0f766e]" : selected ? "text-[#0052ff]" : "text-[#4b5563]"}`}>
                          {restoringItem ? "복원할 원래 장소" : `후보 ${index + 1}`}
                        </span>
                        <span className="text-[#d1d5db]">·</span>
                        <span className={restoringItem && item.new_is_outdoor === 1 ? "font-semibold text-[#b45309]" : "font-medium text-[#4b5563]"}>
                          {restoringItem ? (item.new_is_outdoor === 1 ? "야외" : "실내") : "실내"}
                        </span>
                        {info.area && <span className="text-[#6b7280]">· {info.area}</span>}
                        {info.category && <span className="text-[#9ca3af]">· {info.category}</span>}
                      </div>

                      <PlaceDetails name={name} destination={destination} />

                      {info.fits && (
                        <p className="mt-1.5 text-[11px] font-medium text-[#0052ff]">맞는 취향: {info.fits}</p>
                      )}
                      <p className="mt-1.5 flex-1 text-xs leading-5 text-[#4b5563]">{info.note}</p>

                      {(prevLeg || nextLeg) && (
                        <p className="mt-2 rounded-lg border border-[#e5e8eb] bg-[#f9fafb] px-2.5 py-1.5 text-[11px] text-[#4b5563]">
                          {prevLeg && `이전 ‘${item.prev_place}’에서 ${prevLeg.label} 약 ${prevLeg.minutes}분`}
                          {prevLeg && nextLeg && " · "}
                          {nextLeg && `다음 ‘${item.next_place}’까지 ${nextLeg.label} 약 ${nextLeg.minutes}분`}
                        </p>
                      )}

                      <div className="mt-3">
                        <PlaceLinks name={name} destination={destination} />
                      </div>

                      {!restoringItem && item.options_json && (
                        <button
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          disabled={busy}
                          onClick={() => setSelections((previous) => ({ ...previous, [item.proposal_id]: name }))}
                          className={`mt-3 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition active:scale-[0.98] disabled:opacity-50 ${
                            selected
                              ? "bg-[#0052ff] text-white"
                              : "border border-[#d1d5db] bg-white text-[#374151] hover:border-[#0052ff] hover:text-[#0052ff]"
                          }`}
                        >
                          {selected ? "✓ 이 장소 선택됨" : "이 장소 선택하기"}
                        </button>
                      )}
                    </div>
                  );
                })}
              </fieldset>
              {options.length < 2 && !restoringItem && <p className="mt-2 text-xs text-[#9ca3af]">현재 등록된 후보 중 조건에 맞는 장소가 한 곳만 있어요.</p>}
            </section>
          );
        })}

        <p className="text-[11px] leading-5 text-[#6b7280]">
          {restoring
            ? "변경 전 저장해 둔 원래 일정 정보로 복원해요. 실제 영업시간과 이동 경로는 구글 지도에서 확인해 주세요."
            : isAiReference
              ? "검증 카탈로그 미등록 도시의 AI 참고 제안이에요. 폐업·휴무·위치 오류를 막기 위해 수락 전 구글 지도 링크에서 실제 장소와 리뷰를 반드시 확인해 주세요."
              : "가짜·폐업 장소 추천을 막기 위해 직접 검증한 후보(기존 일정 중복·확인된 휴관 제외)만 비교해요. 최신 사진·리뷰와 영업시간은 구글 지도에서 확인해 주세요."}
        </p>

        {error && <p role="alert" className="rounded-lg bg-[#fff7ed] px-3.5 py-2.5 text-xs font-medium text-[#b45309]">{error}</p>}
        {notice && <p role="status" className="rounded-lg border border-[#e5e8eb] bg-[#f9fafb] px-3.5 py-2.5 text-xs text-[#4b5563]">{notice}</p>}

        <div className="sticky bottom-0 flex gap-2.5 border-t border-[#f3f4f6] bg-white pt-3">
          <button
            onClick={() => act("accept")}
            disabled={busy || !ready}
            className={`flex-1 rounded-xl px-4 py-3 text-sm font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-40 ${
              restoring ? "bg-[#0f766e] hover:bg-[#0d5f59]" : "bg-[#0052ff] hover:bg-[#0040cc]"
            }`}
          >
            {busy ? "일정에 반영하는 중…" : restoring ? "수락하고 원래대로 복원" : "선택한 장소로 일정 변경"}
          </button>
          <button
            onClick={() => act("reject")}
            disabled={busy}
            className="rounded-xl border border-[#d1d5db] bg-white px-4 py-3 text-sm font-semibold text-[#374151] transition hover:bg-[#f9fafb] disabled:opacity-50"
          >
            일정 유지
          </button>
        </div>
        {!ready && <p className="text-center text-xs font-medium text-[#0052ff]">위 후보 중 하나를 선택하면 변경 버튼이 열려요.</p>}
      </div>
    </div>
  );
}
