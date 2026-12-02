import db from "@/lib/db";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import TravelLeg from "./TravelLeg";
import ChatPanel from "./ChatPanel";
import MobileWorkspace from "./MobileWorkspace";
import Onboarding from "./Onboarding";
import ExpenseBook from "./ExpenseBook";
import { getExpenseLedger } from "@/lib/expenses";
import ProposalCard from "./ProposalCard";
import PendingEditsCard from "./PendingEditsCard";
import ActionBanner from "./ActionBanner";
import WeatherProactiveBanner from "./WeatherProactiveBanner";
import { listPendingEdits } from "@/lib/edits";
import PlaceDetails from "./PlaceDetails";
import VisitStatusControls from "./VisitStatusControls";
import type { VisitStatus } from "@/lib/visit-status";
import { getPlaceInfo } from "@/lib/place-info";
import type { PendingItem } from "./ProposalCard";

type Trip = {
  destination: string;
  start_date: string;
  end_date: string;
  budget: number | null;
  travelers: number;
  plan_source: string;
  source_url: string | null;
};

type Item = {
  itinerary_id: number;
  date: string;
  start_time: string;
  place_name: string;
  place_category: string;
  is_outdoor: number;
  schedule_status: string;
  visit_status: VisitStatus;
  source_seconds: number | null;
  source_evidence: string | null;
  time_origin: string;
  travel_from: string | null;
  travel_minutes: number | null;
  travel_to: string | null;
};

type RawPending = Omit<PendingItem, "day_number" | "prev_place" | "next_place">;

function formatDate(d: string) {
  const [, m, day] = d.split("-");
  return `${Number(m)}/${Number(day)}`;
}

function formatLongDate(d: string) {
  const date = new Date(d + "T00:00:00");
  return date.toLocaleDateString("ko-KR", {
    month: "long",
    day: "numeric",
    weekday: "long",
  });
}

function dayNumber(startDate: string, targetDate: string) {
  return Math.round((Date.parse(`${targetDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86400000) + 1;
}

function formatBudget(budget: number | null) {
  if (budget == null) return "예산 미정";
  if (budget >= 10000 && budget % 10000 === 0) return `${(budget / 10000).toLocaleString("ko-KR")}만 원`;
  return `${budget.toLocaleString("ko-KR")}원`;
}

type SearchParams = Promise<{ new?: string | string[] }>;

export default function Home({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense
      fallback={<div className="p-10 text-[#8b95a1]">여행 일정을 불러오는 중…</div>}
    >
      <HomeContent searchParams={searchParams} />
    </Suspense>
  );
}

async function HomeContent({ searchParams }: { searchParams: SearchParams }) {
  await connection(); // 요청이 올 때마다 DB를 새로 읽어요

  const trip = db.prepare("SELECT * FROM trips WHERE trip_id = 1").get() as Trip | undefined;
  if (!trip || (await searchParams).new === "1") return <Onboarding replacing={!!trip} />;

  const messages = (db.prepare("SELECT role, content FROM messages WHERE trip_id=1 ORDER BY message_id DESC LIMIT 50").all() as { role: string; content: string }[])
    .reverse().map((row) => ({ role: row.role === "user" ? "user" as const : "ai" as const, text: row.content }));

  const items = db
    .prepare("SELECT * FROM itinerary WHERE trip_id = 1 ORDER BY date, start_time")
    .all() as Item[];

  const days: Record<string, Item[]> = {};
  for (const it of items) {
    (days[it.date] ||= []).push(it);
  }
  const dateKeys = Object.keys(days).sort();

  // 수락 대기 중인 변경 제안 + 앞뒤 일정 맥락 계산
  const rawPending = db
    .prepare(
      `SELECT p.proposal_id, p.itinerary_id, i.date, i.start_time, p.old_place, p.old_category, p.old_is_outdoor,
              p.new_place, p.new_category, p.new_is_outdoor, p.reason, p.restore_of, p.options_json,
              COALESCE(p.source, 'curated') AS source
       FROM proposals p JOIN itinerary i ON i.itinerary_id = p.itinerary_id
       WHERE p.trip_id = 1 AND p.status = 'pending'
       ORDER BY i.date, i.start_time`
    )
    .all() as RawPending[];

  const pending: PendingItem[] = rawPending.map((p) => {
    const sameDay = (days[p.date] ?? []).filter((stop) => stop.visit_status !== "skipped");
    const pos = sameDay.findIndex((stop) => stop.itinerary_id === p.itinerary_id);
    return {
      ...p,
      day_number: dayNumber(trip.start_date, p.date),
      prev_place: pos > 0 ? sameDay[pos - 1].place_name : null,
      next_place: pos >= 0 && pos < sameDay.length - 1 ? sameDay[pos + 1].place_name : null,
    };
  });

  // 수락된 변경의 최초 이전 장소 (여러 번 바뀌어도 원래 장소 기준 표시)
  const accepted = db
    .prepare(
      "SELECT itinerary_id, old_place FROM proposals WHERE trip_id = 1 AND status = 'accepted' AND restore_of IS NULL ORDER BY proposal_id ASC"
    )
    .all() as { itinerary_id: number; old_place: string }[];
  const oldPlaceOf: Record<number, string> = {};
  for (const a of accepted) oldPlaceOf[a.itinerary_id] ??= a.old_place;

  const hasChangedItems = items.some((it) => it.schedule_status === "changed" && it.visit_status === "planned");
  const pendingEdits = listPendingEdits();

  const budgetText = formatBudget(trip.budget);

  return (
    <div className="min-h-screen bg-[#f7f8fa] text-[#111827]">
      <header className="border-b border-[#e5e8eb] bg-white/95 backdrop-blur-md lg:sticky lg:top-0 lg:z-20">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2.5 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[17px] font-extrabold tracking-tight" translate="no">
              <Link href="/" aria-label="TripNow 홈" className="inline-flex items-center gap-1.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/tripnow-icon.png" alt="" className="h-6 w-auto mix-blend-multiply sm:h-[26px]" />
                <span>
                  <span className="text-[#111827]">Trip</span>
                  <span className="text-[#0052ff]">Now</span>
                </span>
              </Link>
            </h1>
            <span className="h-3.5 w-px bg-[#e5e8eb]" aria-hidden="true" />
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs" translate="no">
              <span className="font-bold text-[#111827] sm:text-sm">{trip.destination}</span>
              <span className="text-[#6b7280] tabular-nums">
                {formatDate(trip.start_date)}–{formatDate(trip.end_date)}
              </span>
              <span className="hidden text-[#9ca3af] md:inline">·</span>
              <span className="hidden text-[#6b7280] md:inline">
                {trip.travelers}명 · {budgetText}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs sm:text-[13px]" translate="no">
            <Link
              href="/?new=1"
              className="inline-flex min-h-[36px] items-center rounded-lg border border-[#e5e8eb] bg-white px-3 py-1.5 font-semibold text-[#374151] transition hover:bg-[#f9fafb] active:bg-[#f3f4f6]"
            >
              새 여행
            </Link>
            <ExpenseBook ledger={getExpenseLedger()} destination={trip.destination} />
          </div>
        </div>
      </header>

      <MobileWorkspace
        pendingCount={pending.length + pendingEdits.length}
        chat={
          <ChatPanel
            key={`${trip.destination}-${trip.start_date}-${trip.end_date}`}
            initialMessages={messages}
            destination={trip.destination}
            hasChangedItems={hasChangedItems}
            hasPendingProposals={pending.length > 0 || pendingEdits.length > 0}
          />
        }
        itinerary={
          <section
            id="trip-itinerary"
            className="rounded-2xl border border-[#e5e8eb] bg-white p-4 shadow-[0_1px_2px_rgba(17,24,39,0.03)] sm:p-6 lg:h-[calc(100vh-104px)] lg:overflow-y-auto"
          >
          <ActionBanner />
          {pending.length > 0 && (
            <ProposalCard
              key={pending.map((p) => p.proposal_id).join(",")}
              items={pending}
              destination={trip.destination}
            />
          )}
          {pendingEdits.length > 0 && <PendingEditsCard edits={pendingEdits} />}
          <WeatherProactiveBanner
            tripKey={`${trip.destination}-${trip.start_date}-${trip.end_date}`}
            itineraryVersion={items.map((it) => `${it.itinerary_id}:${it.place_name}:${it.is_outdoor}:${it.visit_status}`).join("|")}
            hasPendingProposals={pending.length > 0 || pendingEdits.length > 0}
          />

          {hasChangedItems && pending.length === 0 && (
            <div className="mb-5 rounded-xl border border-[#fde68a] border-l-[3px] border-l-[#d97706] bg-[#fffbeb]/70 px-3.5 py-2.5 text-xs leading-5 text-[#92400e]">
              <strong className="font-semibold">대체 일정이 반영된 항목이 있어요.</strong>{" "}
              날씨가 개면 채팅에서 “비가 안 온대. 원래대로 돌려줘”라고 말해 원래 일정으로 복원할 수 있어요.
            </div>
          )}

          {dateKeys.length === 0 && (
            <p className="text-sm text-[#6b7280]">
              등록된 일정이 없어요. 왼쪽 채팅에서 일정을 추가해 보세요.
            </p>
          )}
          {dateKeys.map((date, idx) => {
            const plannedCount = days[date].filter((item) => item.visit_status === "planned").length;
            const completedCount = days[date].filter((item) => item.visit_status === "completed").length;
            const skippedCount = days[date].filter((item) => item.visit_status === "skipped").length;
            return (
            <div key={date} className={idx > 0 ? "mt-8 border-t border-[#e5e8eb] pt-7" : ""}>
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#0052ff]">
                    {dayNumber(trip.start_date, date)}일차
                  </p>
                  <h2 className="mt-0.5 text-lg font-extrabold tracking-tight text-[#111827] sm:text-xl">
                    {formatLongDate(date)}
                  </h2>
                </div>
                <p className="text-xs text-[#6b7280] tabular-nums" aria-label="일정 진행 현황">
                  <span>남은 <strong className="font-semibold text-[#111827]">{plannedCount}</strong></span>
                  <span className="mx-1.5 text-[#d1d5db]">·</span>
                  <span>완료 <strong className="font-semibold text-[#0f766e]">{completedCount}</strong></span>
                  {skippedCount > 0 && (
                    <>
                      <span className="mx-1.5 text-[#d1d5db]">·</span>
                      <span>건너뜀 {skippedCount}</span>
                    </>
                  )}
                </p>
              </div>
              {idx === 0 && (
                <p className="mt-1.5 text-xs leading-5 text-[#6b7280]">
                  {trip.plan_source === "demo"
                    ? "마쓰야마 체험 일정이에요."
                    : trip.plan_source === "youtube"
                      ? "유튜브 영상에서 시작한 여행이에요. 수정한 일정은 원본과 다를 수 있어요."
                      : trip.plan_source === "transcript"
                        ? "붙여 넣은 자막·메모에서 가져온 일정이에요."
                        : "AI가 제안한 일정이에요. 실제 운영시간과 경로는 지도에서 확인해 주세요."}{" "}
                  이동시간은 참고용 추정치예요.
                </p>
              )}
              <ul className="mt-4 space-y-2">
                {days[date].map((s, index, stops) => {
                  const previous = stops.slice(0, index).findLast((stop) => stop.visit_status !== "skipped");
                  const changed = s.schedule_status === "changed" && s.visit_status === "planned";
                  const oldPlace = oldPlaceOf[s.itinerary_id];
                  const { directionsUrl } = getPlaceInfo(s.place_name, trip.destination);
                  return (
                    <li key={s.itinerary_id}>
                      {s.visit_status !== "skipped" && (
                        <TravelLeg previous={previous} next={s} destination={trip.destination} itineraryId={s.itinerary_id} />
                      )}
                      <div
                        className={`rounded-xl border px-4 py-3.5 transition ${
                          s.visit_status === "completed"
                            ? "border-[#d1fae5] border-l-[3px] border-l-[#0f766e] bg-[#f8fdfb]"
                            : s.visit_status === "skipped"
                              ? "border-[#e5e8eb] bg-[#f9fafb] opacity-65"
                              : changed
                                ? "border-[#fde68a] border-l-[3px] border-l-[#d97706] bg-[#fffdf7]"
                                : "border-[#e5e8eb] bg-white hover:border-[#d1d5db]"
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <span className="w-11 shrink-0 pt-1 text-[13px] font-bold tabular-nums text-[#6b7280]">
                            {s.start_time}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <PlaceDetails name={s.place_name} destination={trip.destination} />
                              {directionsUrl && (
                                <a
                                  href={directionsUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`${s.place_name}까지 내 위치에서 길찾기 (새 탭)`}
                                  title="구글 지도에서 현재 위치부터 길찾기"
                                  className="inline-flex min-h-[30px] shrink-0 items-center rounded-lg border border-[#e5e8eb] bg-white px-2.5 py-1 text-xs font-semibold text-[#0052ff] transition hover:border-[#bfdbfe] hover:bg-[#eef4ff] focus-visible:outline-2 focus-visible:outline-[#0052ff]"
                                >
                                  길찾기 ↗
                                </a>
                              )}
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#6b7280]">
                              <span className={s.is_outdoor === 1 ? "font-semibold text-[#b45309]" : "font-medium text-[#4b5563]"}>
                                {s.is_outdoor === 1 ? "야외" : "실내"}
                              </span>
                              <span className="text-[#d1d5db]">·</span>
                              <span>{s.place_category}</span>
                              {changed && (
                                <>
                                  <span className="text-[#d1d5db]">·</span>
                                  <span className="font-semibold text-[#b45309]">대체 일정 반영됨</span>
                                </>
                              )}
                            </div>

                            {changed && oldPlace && (
                              <p className="mt-1 text-xs text-[#6b7280]">
                                <span className="mr-1.5 font-medium text-[#92400e]">변경 전</span>
                                <span className="line-through">{oldPlace}</span>
                              </p>
                            )}
                            {(trip.plan_source === "youtube" || trip.plan_source === "transcript") && s.time_origin === "suggested" && (
                              <span className="mt-1 block text-[11px] text-[#9ca3af]">AI 추천 시각</span>
                            )}
                            {trip.source_url && s.source_seconds !== null && (
                              <a
                                href={`${trip.source_url}&t=${s.source_seconds}s`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-1 inline-block text-xs font-medium text-[#0052ff] hover:underline"
                              >
                                영상 {Math.floor(s.source_seconds / 60)}:{String(s.source_seconds % 60).padStart(2, "0")}에서 확인 ↗
                              </a>
                            )}

                            <div className="mt-2 pt-2 border-t border-[#f3f4f6]">
                              <VisitStatusControls id={s.itinerary_id} name={s.place_name} status={s.visit_status} />
                            </div>
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          );})}
        </section>
        }
      />
    </div>
  );
}
