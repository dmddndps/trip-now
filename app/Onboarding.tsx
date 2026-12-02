"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PlanItem, TripDraft } from "@/lib/trip-plan";
import TravelLeg from "./TravelLeg";
import PlaceLinks from "./PlaceLinks";
import DatePickerField from "./DatePickerField";

const STYLES = [
  { label: "맛집", value: "맛집 탐방", icon: "food" },
  { label: "휴식", value: "여유로운 휴식", icon: "rest" },
  { label: "관광", value: "관광 명소", icon: "sight" },
  { label: "쇼핑", value: "쇼핑", icon: "shop" },
  { label: "자연", value: "자연과 산책", icon: "nature" },
  { label: "가족", value: "가족 여행", icon: "family" },
] as const;

const videoTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

const FEATURES = [
  {
    num: "01",
    title: "맞춤 일정과 유튜브 초안",
    desc: "여행 조건이나 브이로그 링크로 날짜별 동선을 바로 잡아요.",
  },
  {
    num: "02",
    title: "비·돌발 상황 대안 비교와 복원",
    desc: "실내 후보를 직접 골라 일정에 반영하고, 날씨가 개면 원래대로 돌려요.",
  },
  {
    num: "03",
    title: "장소 사진, 길찾기, 여행 가계부",
    desc: "구글 지도 길찾기와 원화·엔화 지출 기록까지 한곳에 모았어요.",
  },
];

function StyleIcon({ kind }: { kind: (typeof STYLES)[number]["icon"] }) {
  if (kind === "food") {
    return (
      <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="M6.5 3.5v6m0 0a2 2 0 0 1-2-2v-4m2 6a2 2 0 0 0 2-2v-4m-2 6v7M14 3.5v13m0-13c1.6 1 2 2.8 2 5h-2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (kind === "rest") {
    return (
      <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="M3 14.5V8.5m0 3.5h14v2.5m0-2.5v-1.5a2 2 0 0 0-2-2H8.5v3.5M6 9.5a1.25 1.25 0 1 0 0-2.5 1.25 1.25 0 0 0 0 2.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (kind === "sight") {
    return (
      <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="M3.5 7.5a2 2 0 0 1 2-2h1.3l1-1.5h4.4l1 1.5h1.3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-7Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        <circle cx="10" cy="11" r="2.5" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    );
  }
  if (kind === "shop") {
    return (
      <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="M5 7h10l-1 9.5H6L5 7Zm2.5 0V5.8a2.5 2.5 0 0 1 5 0V7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (kind === "nature") {
    return (
      <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="M10 3.5 5.5 11h9L10 3.5Zm0 7.5v5.5M7 13.5h6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="7.5" cy="7" r="2.2" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="13.5" cy="8" r="1.8" stroke="currentColor" strokeWidth="1.5" />
      <path d="M3.5 15.5c.4-2.2 2-3.5 4-3.5s3.6 1.3 4 3.5m1-3c1.5.2 2.8 1.2 3.2 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export default function Onboarding({ replacing = false }: { replacing?: boolean }) {
  const router = useRouter();
  const titleId = useId();
  const submitting = useRef(false);
  const [mode, setMode] = useState<"ai" | "youtube">("ai");
  const [form, setForm] = useState({ destination: "", start_date: "", end_date: "", travelers: "2", budget: "", preferences: "", youtube_url: "", transcript: "", video_schedule: "fit" });
  const [unlimited, setUnlimited] = useState(false);
  const [draft, setDraft] = useState<TripDraft | null>(null);
  const [replaceConfirmed, setReplaceConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [busyAction, setBusyAction] = useState<"generate" | "example" | "confirm" | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const disabled = busy || pending;
  const fieldClass = "mt-1.5 w-full min-w-0 rounded-xl border border-[#d1d5db] bg-white px-3 py-3 text-[16px] text-[#111827] outline-none transition placeholder:text-[#9ca3af] hover:border-[#9ca3af] focus:border-[#0052ff] focus:ring-2 focus:ring-[#0052ff]/12 sm:text-sm lg:mt-1 lg:py-2.5";
  const iconFieldClass = "w-full min-w-0 rounded-xl border border-[#d1d5db] bg-white py-3 pl-9 pr-3 text-[16px] text-[#111827] outline-none transition placeholder:text-[#9ca3af] hover:border-[#9ca3af] focus:border-[#0052ff] focus:ring-2 focus:ring-[#0052ff]/12 sm:text-sm lg:py-2.5";

  useEffect(() => {
    if (!busy) {
      setElapsed(0);
      return;
    }
    const timer = setInterval(() => setElapsed((prev) => prev + 1), 1000);
    return () => clearInterval(timer);
  }, [busy]);

  function change(field: keyof typeof form, value: string) { setForm((previous) => ({ ...previous, [field]: value })); }
  async function request(body: Record<string, unknown>, actionType: "generate" | "example" | "confirm") {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setBusyAction(actionType);
    setError("");
    try {
      const response = await fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, replace_existing: replacing }),
        signal: AbortSignal.timeout(85000),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) { setError(data.error ?? "여행을 만들지 못했어요."); return; }
      if (data.draft) { setDraft(data.draft); setReplaceConfirmed(false); }
      else if (replacing) window.location.replace("/");
      else startTransition(() => router.refresh());
    } catch (err) {
      const timedOut = err instanceof Error && /timeout|abort/i.test(err.name);
      setError(timedOut && mode === "youtube"
        ? "영상 분석 대기 시간이 초과됐어요. 입력한 조건과 영상 주소는 유지했어요. 잠시 후 다시 시도하거나 자막·장소 메모로 가져와 주세요."
        : "응답이 늦거나 연결이 끊겼어요. 입력한 조건은 유지했으니 잠시 후 다시 시도해 주세요.");
    } finally {
      submitting.current = false;
      setBusy(false);
      setBusyAction(null);
    }
  }

  // 미리보기에서 날짜별로 일정을 묶어 보여줘요
  const groupedPreview: { day: number; date: string; items: PlanItem[] }[] = [];
  if (draft) {
    for (const item of draft.plan.items) {
      const existing = groupedPreview.find((g) => g.day === item.day && g.date === item.date);
      if (existing) existing.items.push(item);
      else groupedPreview.push({ day: item.day, date: item.date, items: [item] });
    }
  }

  const progressStage =
    mode === "youtube"
      ? elapsed < 6
        ? "1/3 · 유튜브 영상과 여행 조건을 확인하고 있어요"
        : elapsed < 18
          ? "2/3 · 영상 속 실제 장소와 방문 순서를 정리하고 있어요"
          : "3/3 · 선택한 여행 기간에 맞춰 일정을 배치하고 있어요 (조금만 더 기다려 주세요)"
      : elapsed < 5
        ? "1/2 · 여행지·취향·기간에 맞는 구체적인 장소를 고르고 있어요"
        : "2/2 · 동선과 이동 여유를 확인해 초안을 정리하고 있어요";

  return (
    <main className="min-h-screen bg-[#f7f8fa] pb-10 text-[#111827] lg:flex lg:flex-col lg:pb-0">
      {/* 상단 화이트 바 */}
      <header className="sticky top-0 z-20 shrink-0 border-b border-[#e5e8eb] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-8">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[17px] font-extrabold tracking-tight" translate="no">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/tripnow-icon.png" alt="" className="h-6 w-auto mix-blend-multiply sm:h-[26px]" />
              <span>
                <span className="text-[#111827]">Trip</span>
                <span className="text-[#0052ff]">Now</span>
              </span>
            </span>
          </div>
          {replacing && (
            <Link
              href="/"
              className="inline-flex min-h-[36px] items-center rounded-lg border border-[#e5e8eb] bg-white px-3 py-1.5 text-xs font-semibold text-[#374151] transition hover:bg-[#f9fafb] sm:text-sm"
            >
              ← 현재 여행으로 돌아가기
            </Link>
          )}
        </div>
      </header>

      {!draft ? (
        <div className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-5 sm:px-8 lg:py-4">
          <div className="grid w-full items-center gap-7 lg:grid-cols-12 lg:gap-12">
            {/* 왼쪽(모바일에서는 입력 카드 위쪽): 헤드라인 + 비 대응 비주얼 + 핵심 기능 3줄 */}
            <div className="lg:col-span-6">
              <p className="text-xs font-semibold tracking-tight text-[#0052ff] sm:text-[13px]">
                실시간 일정 대응 여행 비서
              </p>
              <h2 className="mt-2 text-[28px] font-extrabold leading-[1.2] tracking-[-0.03em] text-[#111827] sm:text-[36px] lg:text-[38px]">
                상황이 바뀌어도,
                <br />
                <span className="text-[#0052ff]">여행은 계속되어야 하니까.</span>
              </h2>
              <p className="mt-2.5 text-[13px] leading-5 text-[#4b5563] sm:text-[15px] sm:leading-6">
                비가 와도, 계획이 달라져도. 지금 일정에 맞는 대안을 함께 찾아요.
              </p>

              {/* 예정된 야외 산책 → 새롭게 찾은 실내 전시 비주얼 비교 */}
              <div className="relative mt-5 pt-3.5">
                <div className="pointer-events-none absolute left-1/2 top-0 z-10 -translate-x-1/2">
                  <div className="relative flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#e5e8eb] bg-white px-3.5 py-1 text-xs font-bold text-[#111827] shadow-[0_2px_8px_rgba(17,24,39,0.08)]">
                    <svg className="h-3.5 w-3.5 text-[#0052ff]" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path d="M7 15a4 4 0 0 1-.8-7.92A5.5 5.5 0 0 1 17 8.5a3.5 3.5 0 0 1 .5 6.96" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                      <path d="M9 17.5 8 20m4-2.5L11 20m4-2.5L14 20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                    </svg>
                    <span>내일 비가 온대요</span>
                  </div>
                </div>

                <div className="relative grid grid-cols-2 gap-3">
                  <figure className="flex flex-col">
                    <div className="overflow-hidden rounded-xl border border-black/8 bg-[#e5e7eb]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src="/hero-outdoor-rain.jpg"
                        alt="비 오는 야외 정원 산책 풍경"
                        className="aspect-[4/3] w-full object-cover"
                      />
                    </div>
                    <figcaption className="mt-2 text-center text-xs font-medium text-[#6b7280]">
                      예정된 야외 산책
                    </figcaption>
                  </figure>

                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute left-1/2 top-[42%] z-10 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#dbeafe] bg-white text-[#0052ff] shadow-[0_2px_10px_rgba(17,24,39,0.12)] sm:h-9 sm:w-9"
                  >
                    <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none">
                      <path d="M4.5 10h11m0 0-4-4m4 4-4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>

                  <figure className="flex flex-col">
                    <div className="overflow-hidden rounded-xl border border-black/8 bg-[#e5e7eb]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src="/hero-indoor-museum.jpg"
                        alt="쾌적한 실내 미술관 전시 공간"
                        className="aspect-[4/3] w-full object-cover"
                      />
                    </div>
                    <figcaption className="mt-2 text-center text-xs font-semibold text-[#111827]">
                      새롭게 찾은 실내 전시
                    </figcaption>
                  </figure>
                </div>

                <p className="mt-2.5 flex items-center justify-center gap-1.5 text-xs font-semibold text-[#0052ff] lg:justify-start">
                  <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <path d="m4.5 10.5 3.5 3.5 7.5-8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span>대안 비교 → 직접 선택 → 일정 반영</span>
                </p>
              </div>

              {/* 핵심 기능 3줄: 군더더기 없는 에디토리얼 헤어라인 리스트 */}
              <ul className="mt-4 divide-y divide-[#e5e8eb] border-y border-[#e5e8eb]">
                {FEATURES.map((feat) => (
                  <li key={feat.num} className="flex items-baseline gap-3 py-2.5">
                    <span className="shrink-0 text-xs font-bold tabular-nums text-[#0052ff]">
                      {feat.num}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold leading-snug text-[#111827]">{feat.title}</p>
                      <p className="mt-0.5 text-xs leading-4 text-[#6b7280]">{feat.desc}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            {/* 오른쪽(모바일에서는 아래): 여행 조건 입력 카드 */}
            <section
              aria-labelledby={titleId}
              className="rounded-2xl border border-[#e5e8eb] bg-white p-5 shadow-[0_1px_3px_rgba(17,24,39,0.04)] sm:p-6 lg:col-span-6"
            >
              <p className="text-xs font-semibold text-[#0052ff]">나의 여행 시작하기</p>
              <h1 id={titleId} className="mt-1 text-xl font-extrabold leading-tight tracking-tight text-[#111827] sm:text-2xl">
                어디로 떠나고 싶으세요?
              </h1>
              <p className="mt-1 text-xs leading-5 text-[#6b7684]">
                여행 조건을 알려주면 첫 일정을 만들어 드려요.
              </p>

              {/* 탭 전환 */}
              <div role="tablist" aria-label="일정 생성 방식" className="mt-3.5 grid grid-cols-2 gap-1 rounded-xl bg-[#f3f4f6] p-1">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "ai"}
                  disabled={disabled}
                  onClick={() => { setMode("ai"); setError(""); }}
                  className={`min-h-[38px] rounded-lg py-2 text-xs font-bold transition sm:text-[13px] lg:min-h-[34px] lg:py-1.5 ${
                    mode === "ai"
                      ? "bg-white text-[#111827] shadow-[0_1px_2px_rgba(0,0,0,0.06)] ring-1 ring-black/5"
                      : "text-[#6b7280] hover:text-[#111827]"
                  }`}
                >
                  AI 맞춤 일정
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "youtube"}
                  disabled={disabled}
                  onClick={() => { setMode("youtube"); setError(""); }}
                  className={`min-h-[38px] rounded-lg py-2 text-xs font-bold transition sm:text-[13px] lg:min-h-[34px] lg:py-1.5 ${
                    mode === "youtube"
                      ? "bg-white text-[#111827] shadow-[0_1px_2px_rgba(0,0,0,0.06)] ring-1 ring-black/5"
                      : "text-[#6b7280] hover:text-[#111827]"
                  }`}
                >
                  유튜브에서 가져오기
                </button>
              </div>

              <form
                className="mt-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  void request({ action: "generate", ...form, mode, travelers: Number(form.travelers), budget: unlimited ? null : Number(form.budget) }, "generate");
                }}
              >
                <fieldset disabled={disabled} className="grid min-w-0 grid-cols-2 gap-3">
                  {mode === "youtube" && (
                    <div className="col-span-2 rounded-xl border border-[#dbeafe] bg-[#f8fbff] p-3.5">
                      <label className="text-xs font-bold text-[#0052ff]">
                        유튜브 영상 주소
                        <input required type="url" value={form.youtube_url} onChange={(event) => change("youtube_url", event.target.value)} className={fieldClass} placeholder="https://www.youtube.com/watch?v=…" />
                      </label>
                      <label className="mt-2.5 block text-xs font-semibold text-[#4b5563]">
                        일정 배치 방식
                        <select value={form.video_schedule} onChange={(event) => change("video_schedule", event.target.value)} className={fieldClass}>
                          <option value="fit">내 여행 기간에 맞추기 (기본 추천)</option>
                          <option value="original">영상 일정 그대로</option>
                        </select>
                      </label>
                      <p className="mt-1.5 text-[11px] leading-4 text-[#6b7280]">
                        {form.video_schedule === "fit"
                          ? "영상 속 장소와 순서를 입력한 기간에 나눠 배치해요. 영상에 없는 장소는 넣지 않아요."
                          : "영상 원문의 일차 구분을 그대로 유지해요."}
                      </p>
                      <details className="mt-2 text-xs text-[#4b5563]">
                        <summary className="cursor-pointer font-semibold text-[#0052ff]">자막·장소 메모로 가져오기 (직접 분석이 안 될 때)</summary>
                        <label className="mt-2 block">
                          영상 자막 또는 장소가 나온 메모
                          <textarea rows={3} maxLength={20000} value={form.transcript} onChange={(event) => change("transcript", event.target.value)} className={fieldClass} placeholder="영상에서 확인한 장소와 방문 순서가 포함된 자막·메모를 붙여 넣어 주세요." />
                        </label>
                      </details>
                    </div>
                  )}

                  {/* 여행지 */}
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-[#374151]">
                      여행지
                      <div className="relative mt-1">
                        <svg className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9ca3af]" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                          <path d="M10 17.5s5.5-4.8 5.5-9.2a5.5 5.5 0 1 0-11 0c0 4.4 5.5 9.2 5.5 9.2Z" stroke="currentColor" strokeWidth="1.5" />
                          <circle cx="10" cy="8.3" r="1.8" stroke="currentColor" strokeWidth="1.5" />
                        </svg>
                        <input
                          autoComplete="off"
                          required
                          maxLength={80}
                          value={form.destination}
                          onChange={(event) => change("destination", event.target.value)}
                          className={iconFieldClass}
                          placeholder="예: 안양, 부산, 마쓰야마, 오사카"
                        />
                      </div>
                    </label>
                  </div>

                  {/* 출발일 / 마지막 날 */}
                  <DatePickerField
                    label="출발일"
                    required
                    disabled={disabled}
                    value={form.start_date}
                    rangeStart={form.start_date || undefined}
                    rangeEnd={form.end_date || undefined}
                    placeholder="출발일 선택"
                    align="left"
                    onChange={(next) => {
                      const maxEnd = new Date(Date.parse(`${next}T00:00:00Z`) + 13 * 86400000).toISOString().slice(0, 10);
                      setForm((previous) => ({
                        ...previous,
                        start_date: next,
                        end_date: previous.end_date && (previous.end_date < next || previous.end_date > maxEnd) ? next : previous.end_date,
                      }));
                    }}
                  />
                  <DatePickerField
                    label="마지막 날"
                    required
                    disabled={disabled}
                    value={form.end_date}
                    min={form.start_date || undefined}
                    max={form.start_date ? new Date(Date.parse(`${form.start_date}T00:00:00Z`) + 13 * 86400000).toISOString().slice(0, 10) : undefined}
                    rangeStart={form.start_date || undefined}
                    rangeEnd={form.end_date || undefined}
                    placeholder="마지막 날 선택"
                    align="right"
                    onChange={(next) => change("end_date", next)}
                  />

                  {/* 인원 / 전체 예산 */}
                  <label className="text-xs font-semibold text-[#374151]">
                    인원 (명)
                    <div className="relative mt-1">
                      <svg className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9ca3af]" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                        <circle cx="8" cy="7" r="2.5" stroke="currentColor" strokeWidth="1.5" />
                        <path d="M3.5 16c.5-2.6 2.2-4 4.5-4s4 1.4 4.5 4M14 9a2 2 0 1 0 0-4m2.5 11c-.3-1.8-1.3-3-2.8-3.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                      </svg>
                      <input required type="number" min="1" max="50" step="1" value={form.travelers} onChange={(event) => change("travelers", event.target.value)} className={iconFieldClass} />
                    </div>
                  </label>
                  <label className="text-xs font-semibold text-[#374151]">
                    전체 예산 (원)
                    <div className="relative mt-1">
                      <svg className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9ca3af]" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                        <rect x="2.75" y="5" width="14.5" height="10" rx="2" stroke="currentColor" strokeWidth="1.5" />
                        <path d="M13 10h2.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                      </svg>
                      <input
                        required={!unlimited}
                        disabled={unlimited}
                        type="number"
                        min="1"
                        max="1000000000"
                        step="1"
                        value={form.budget}
                        onChange={(event) => change("budget", event.target.value)}
                        className={`${iconFieldClass} disabled:bg-[#f9fafb] disabled:opacity-50`}
                        placeholder="예: 600000"
                      />
                    </div>
                  </label>
                  <label className="col-span-2 -mt-0.5 flex min-h-[28px] cursor-pointer items-center gap-2 text-xs text-[#6b7280]">
                    <input type="checkbox" checked={unlimited} onChange={(event) => setUnlimited(event.target.checked)} className="h-4 w-4 rounded accent-[#0052ff]" />
                    예산은 아직 정하지 않았어요
                  </label>

                  {/* 어떤 여행을 좋아하세요? */}
                  <div className="col-span-2">
                    <p className="text-xs font-semibold text-[#374151]">어떤 여행을 좋아하세요?</p>
                    <div className="mt-1.5 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                      {STYLES.map((style) => {
                        const active = form.preferences.includes(style.value);
                        return (
                          <button
                            key={style.value}
                            type="button"
                            onClick={() =>
                              change(
                                "preferences",
                                active
                                  ? form.preferences
                                  : `${form.preferences}${form.preferences ? ", " : ""}${style.value}`
                              )
                            }
                            className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition active:scale-[0.98] lg:min-h-[32px] ${
                              active
                                ? "border-[#0052ff] bg-[#eef4ff] text-[#0052ff]"
                                : "border-[#e5e8eb] bg-white text-[#4b5563] hover:border-[#d1d5db] hover:bg-[#f9fafb]"
                            }`}
                          >
                            <StyleIcon kind={style.icon} />
                            <span>{style.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="relative mt-2">
                      <svg className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#9ca3af] lg:top-2.5" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                        <path d="M13.5 3.5 16.5 6.5 7 16H4v-3l9.5-9.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                      </svg>
                      <textarea
                        required
                        maxLength={1500}
                        rows={2}
                        value={form.preferences}
                        onChange={(event) => change("preferences", event.target.value)}
                        className={`${iconFieldClass} resize-none lg:h-[46px]`}
                        placeholder="원하는 여행을 자유롭게 적어 주세요"
                      />
                    </div>
                  </div>

                  {busy && busyAction === "generate" && (
                    <div role="status" className="col-span-2 rounded-xl border border-[#dbeafe] bg-[#f8fbff] p-3.5">
                      <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#0052ff]">
                        <span className="flex items-center gap-2">
                          <span className="h-2 w-2 animate-pulse rounded-full bg-[#0052ff]" />
                          {progressStage}
                        </span>
                        <span className="tabular-nums text-[#6b7280]">{elapsed}초 경과</span>
                      </div>
                      <p className="mt-1 text-[11px] leading-4 text-[#6b7280]">
                        {mode === "youtube"
                          ? "영상 길이에 따라 최대 1분 정도 걸릴 수 있어요. 실패해도 입력한 조건과 영상 주소는 유지돼요."
                          : "실패해도 입력한 여행 조건은 사라지지 않아요."}
                      </p>
                    </div>
                  )}

                  <button
                    type="submit"
                    className="col-span-2 mt-0.5 flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#0052ff] py-3 text-sm font-bold text-white transition hover:bg-[#0040cc] active:scale-[0.99] disabled:opacity-50 lg:min-h-[44px] lg:py-2.5"
                  >
                    <span>
                      {disabled
                        ? mode === "youtube"
                          ? "영상 속 일정을 정리하고 있어요…"
                          : "여행 초안을 만들고 있어요…"
                        : mode === "youtube"
                          ? "영상 속 여행 가져오기 →"
                          : "나에게 맞는 여행 만들기 →"}
                    </span>
                  </button>
                </fieldset>
              </form>

              {/* 마쓰야마 예시 여행 체험 링크 */}
              <div className="mt-2.5 text-center">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => void request({ action: "example" }, "example")}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-3 py-1 text-xs font-semibold text-[#0052ff] transition hover:bg-[#eef4ff] disabled:opacity-50"
                >
                  <span>먼저 둘러볼까요? 마쓰야마 예시 여행 체험 →</span>
                </button>
                <p className="text-[11px] leading-4 text-[#9ca3af]">
                  추천 일정은 저장 전 미리보기에서 확인할 수 있어요 · 최대 14일
                </p>
              </div>

              {error && (
                <div role="alert" className="mt-3 rounded-xl border border-[#fed7aa] bg-[#fff7ed] p-3.5 text-sm leading-6 text-[#9a3412]">
                  <p className="font-semibold">{error}</p>
                  <p className="mt-1 text-xs text-[#c2410c]">입력한 여행 조건은 그대로 유지했어요.</p>
                </div>
              )}
            </section>
          </div>
        </div>
      ) : (
        <section aria-labelledby={titleId} className="mx-auto mt-6 max-w-3xl rounded-2xl border border-[#e5e8eb] bg-white p-6 shadow-[0_1px_3px_rgba(17,24,39,0.04)] sm:mt-8 sm:p-8">
          <p className="text-xs font-semibold text-[#0052ff]">여행 초안 미리보기</p>
          <h1 id={titleId} className="mt-2 text-2xl font-extrabold leading-tight tracking-tight text-[#111827] sm:text-3xl">
            이렇게 여행해 볼까요?
          </h1>
          <p className="mt-1.5 text-sm leading-6 text-[#6b7280]">
            날짜별 장소와 구성을 확인한 뒤 마음에 들면 일정으로 저장하세요.
          </p>

          <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[#4b5563]">
            <span className="font-bold text-[#111827]">{draft.input.destination}</span>
            <span className="text-[#d1d5db]">|</span>
            <span>{draft.input.start_date} ~ {draft.input.end_date}</span>
            <span className="text-[#d1d5db]">|</span>
            <span>{draft.input.travelers}명</span>
            <span className="text-[#d1d5db]">|</span>
            <span>{draft.input.budget === null ? "예산 미정" : `전체 ${draft.input.budget.toLocaleString("ko-KR")}원`}</span>
            <span className="text-[#d1d5db]">|</span>
            <span>총 {draft.plan.items.length}곳</span>
          </p>

          {groupedPreview.length > 1 && (
            <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
              {groupedPreview.map((group) => (
                <span key={group.day} className="rounded-md bg-[#f3f4f6] px-2.5 py-1 font-semibold text-[#374151]">
                  {group.day}일차 {group.items.length}곳
                </span>
              ))}
            </div>
          )}

          <p className="mt-4 text-sm leading-6 text-[#374151]">{draft.plan.summary}</p>
          <div className="mt-4 rounded-xl border border-[#e5e8eb] bg-[#f9fafb] p-3.5 text-xs leading-5 text-[#4b5563]">
            {draft.plan.source === "demo"
              ? "마쓰야마 체험용 일정이에요."
              : draft.plan.source === "ai"
                ? "이동 여유를 고려한 AI 추천 초안이에요. 이동시간은 추정치이며 실제 경로와 운영시간은 지도에서 확인해 주세요."
                : draft.plan.source === "transcript"
                  ? "붙여 넣은 자막·메모에서 가져온 초안이에요. 영상을 직접 분석한 결과가 아니에요."
                  : draft.input.video_schedule !== "original"
                    ? "영상 속 장소를 내 여행 기간에 맞춰 재배치한 초안이에요. 원본 영상의 일차·시각과 다를 수 있어요."
                    : "영상에서 추출한 초안이에요. 영상의 원본 시점과 장소를 확인해 주세요."}{" "}
            {(draft.plan.source === "youtube" || draft.plan.source === "transcript") && "‘추천 시각’은 영상에 없어 AI가 배치한 시각이에요."}
          </div>

          <div className="mt-6 space-y-6">
            {groupedPreview.map((group) => (
              <div key={group.day}>
                <div className="mb-2.5 flex items-baseline justify-between border-b border-[#e5e8eb] pb-2">
                  <h2 className="text-base font-bold text-[#111827]">
                    <span className="mr-2 text-[#0052ff]">{group.day}일차</span>
                    {group.date}
                  </h2>
                  <span className="text-xs text-[#6b7280]">{group.items.length}곳</span>
                </div>
                <div className="space-y-2.5">
                  {group.items.map((item, idx) => (
                    <div key={`${item.day}-${item.start_time}-${idx}`}>
                      <TravelLeg previous={group.items[idx - 1]} next={item} destination={draft.input.destination} />
                      <article className="rounded-xl border border-[#e5e8eb] bg-white p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-bold tabular-nums text-[#0052ff]">
                            {item.start_time}{" "}
                            <span className="font-normal text-[#9ca3af]">{item.time_origin === "video" ? "원문 언급 시각" : "추천 시각"}</span>
                          </p>
                          <p className="text-xs text-[#6b7280]">
                            <span className={item.is_outdoor ? "font-semibold text-[#b45309]" : "font-medium text-[#4b5563]"}>
                              {item.is_outdoor ? "야외" : "실내"}
                            </span>
                            <span className="mx-1.5 text-[#d1d5db]">·</span>
                            <span>{item.category}</span>
                          </p>
                        </div>
                        <h3 className="mt-1.5 text-base font-bold text-[#111827]">{item.place_name}</h3>
                        <div className="mt-3">
                          <PlaceLinks name={item.place_name} destination={draft.input.destination} />
                        </div>
                        {item.evidence && <p className="mt-2.5 text-xs leading-5 text-[#6b7280]">확인 근거: {item.evidence}</p>}
                        {item.source_seconds >= 0 && (
                          <a href={`${draft.plan.source_url}&t=${item.source_seconds}s`} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs font-semibold text-[#0052ff] hover:underline">
                            영상 {videoTime(item.source_seconds)}에서 확인 ↗
                          </a>
                        )}
                      </article>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {draft.plan.notes.length > 0 && (
            <ul className="mt-5 space-y-1.5 rounded-xl border border-[#e5e8eb] bg-[#f9fafb] p-4 text-xs leading-5 text-[#6b7280]">
              {draft.plan.notes.map((note, index) => <li key={index}>· {note}</li>)}
            </ul>
          )}

          {replacing && (
            <label className="mt-5 flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#fde68a] bg-[#fffbeb] p-3.5 text-sm text-[#78350f]">
              <input className="mt-1 h-4 w-4 accent-[#0052ff]" type="checkbox" checked={replaceConfirmed} onChange={(event) => setReplaceConfirmed(event.target.checked)} />
              <span>이전 여행의 일정·채팅·가계부는 보관하고, 이 초안으로 새 여행을 시작할게요.</span>
            </label>
          )}

          <div className="sticky bottom-0 mt-5 flex gap-3 border-t border-[#f3f4f6] bg-white/95 py-3 backdrop-blur">
            <button type="button" disabled={disabled} onClick={() => { setDraft(null); setError(""); }} className="min-h-[46px] rounded-xl border border-[#e5e8eb] bg-white px-4 py-2.5 text-sm font-semibold text-[#374151] hover:bg-[#f9fafb]">
              조건 다시 입력
            </button>
            <button
              type="button"
              disabled={disabled || (replacing && !replaceConfirmed)}
              onClick={() => void request({ action: "confirm", draft_id: draft.draft_id }, "confirm")}
              className="min-h-[46px] flex-1 rounded-xl bg-[#0052ff] py-2.5 text-sm font-bold text-white transition hover:bg-[#0040cc] disabled:opacity-40"
            >
              {disabled ? "저장하고 있어요…" : "이 일정으로 여행 시작"}
            </button>
          </div>

          {error && (
            <div role="alert" className="mt-4 rounded-xl border border-[#fed7aa] bg-[#fff7ed] p-4 text-sm leading-6 text-[#9a3412]">
              <p className="font-semibold">{error}</p>
              <p className="mt-1 text-xs text-[#c2410c]">입력한 여행 조건은 그대로 유지했어요.</p>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
