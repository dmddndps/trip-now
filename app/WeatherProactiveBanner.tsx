"use client";

import { useEffect, useState } from "react";
import type { DayWeather } from "@/lib/weather";

type WeatherAlert = {
  date: string;
  dayNumber: number;
  weather: DayWeather;
  outdoorStops: string[];
};

type WeatherResponse = {
  ok: boolean;
  source?: string;
  locationLabel?: string;
  days: Record<string, DayWeather>;
  alerts: WeatherAlert[];
  outOfRange: boolean;
};

export function triggerChatFromWeather(message: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<string>("tripnow:send-chat", { detail: message }));
}

function WeatherGlyph({ code, alertKind, className = "h-3.5 w-3.5 shrink-0" }: { code?: number; alertKind?: string | null; className?: string }) {
  if (alertKind === "snow" || (code !== undefined && ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)))) {
    return (
      <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="M10 3v14M4.5 6.5l11 7M15.5 6.5l-11 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (alertKind === "rain" || (code !== undefined && ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95))) {
    return (
      <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="M5.5 12.5a3.2 3.2 0 0 1-.6-6.34 4.5 4.5 0 0 1 8.6 1.04 2.8 2.8 0 0 1 .4 5.3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M7.5 14.5 6.7 17m3.3-2.5-.8 2.5m3.3-2.5-.8 2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (code === 0 || code === 1) {
    return (
      <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <circle cx="10" cy="10" r="3.2" stroke="currentColor" strokeWidth="1.5" />
        <path d="M10 3v1.8M10 15.2V17M3 10h1.8M15.2 10H17M5.1 5.1l1.2 1.2M13.7 13.7l1.2 1.2M14.9 5.1l-1.2 1.2M6.3 13.7l-1.2 1.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M6 14.5h8.2a2.8 2.8 0 0 0 .3-5.58 4.4 4.4 0 0 0-8.46-1.14A3.1 3.1 0 0 0 6 14.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

export default function WeatherProactiveBanner({
  tripKey,
  itineraryVersion,
  hasPendingProposals,
}: {
  tripKey: string;
  itineraryVersion: string;
  hasPendingProposals: boolean;
}) {
  const [data, setData] = useState<WeatherResponse | null>(null);
  const [requestingDay, setRequestingDay] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/weather", { cache: "no-store" })
      .then((res) => res.json())
      .then((json: WeatherResponse) => {
        if (active && json?.ok) setData(json);
      })
      .catch(() => {
        // 기상 서버 연결 실패 시 조용히 숨겨 기존 일정 기능을 방해하지 않아요.
      });
    return () => {
      active = false;
    };
  }, [tripKey, itineraryVersion]);

  useEffect(() => {
    function onDone() {
      setRequestingDay(null);
    }
    window.addEventListener("tripnow:chat-done", onDone);
    return () => window.removeEventListener("tripnow:chat-done", onDone);
  }, []);

  if (!data) return null;

  const dayEntries = Object.values(data.days).sort((a, b) => a.date.localeCompare(b.date));

  if (data.outOfRange) {
    return (
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e5e8eb] bg-[#f9fafb] px-3.5 py-2.5 text-xs text-[#6b7280]">
        <span className="inline-flex items-center gap-1.5">
          <WeatherGlyph code={2} className="h-4 w-4 text-[#6b7280]" />
          <span>
            자동 기상 예보는 오늘부터 <strong className="font-semibold text-[#111827]">16일 이내 여행</strong>부터 표시돼요.
          </span>
        </span>
        <span className="text-[11px] text-[#9ca3af]">채팅에 “첫째 날 비가 온대”로 바로 테스트 가능</span>
      </div>
    );
  }

  if (!dayEntries.length) return null;

  return (
    <div className="mb-5 space-y-2.5">
      {/* 실제 날짜별 기상 예보 요약 바 */}
      <div className="rounded-xl border border-[#e5e8eb] bg-[#f9fafb] p-3">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <p className="text-xs font-bold text-[#111827]">
            {data.locationLabel} 기상 예보
          </p>
          <span className="text-[11px] text-[#9ca3af]">Open-Meteo 실예보</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {dayEntries.map((d) => {
            const [, m, day] = d.date.split("-");
            return (
              <span
                key={d.date}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                  d.outdoorAlert
                    ? "border-[#fed7aa] bg-[#fff7ed] text-[#9a3412]"
                    : "border-[#e5e8eb] bg-white text-[#374151]"
                }`}
              >
                <span className="font-semibold tabular-nums">{Number(m)}/{Number(day)}</span>
                <WeatherGlyph code={d.code} alertKind={d.alertKind} className={d.outdoorAlert ? "h-3.5 w-3.5 text-[#c2410c]" : "h-3.5 w-3.5 text-[#6b7280]"} />
                <span>{d.label}</span>
                <span className="tabular-nums text-[#6b7280]">
                  {d.tempMin}°/{d.tempMax}°
                </span>
                {d.precipProb > 0 && (
                  <span className={`tabular-nums font-semibold ${d.outdoorAlert ? "text-[#c2410c]" : "text-[#0052ff]"}`}>
                    {d.precipProb}%
                  </span>
                )}
              </span>
            );
          })}
        </div>
      </div>

      {/* 비·눈 예보 + 남은 야외 일정이 있을 때만 앱이 먼저 제안하는 카드 */}
      {!hasPendingProposals && data.alerts.length > 0 && (
        <div className="rounded-xl border border-[#dbeafe] border-l-[3px] border-l-[#0052ff] bg-white p-4">
          {data.alerts.map((alert) => {
            const [, m, day] = alert.date.split("-");
            const isSnow = alert.weather.alertKind === "snow";
            const busy = requestingDay === alert.dayNumber;
            return (
              <div key={alert.date} className="not-first:mt-3.5 not-first:border-t not-first:border-[#e5e8eb] not-first:pt-3.5">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#0052ff]">
                  <span className="inline-flex items-center gap-1">
                    <WeatherGlyph code={alert.weather.code} alertKind={alert.weather.alertKind} />
                    <span>기상 예보 알림</span>
                  </span>
                  <span className="text-[#d1d5db]">|</span>
                  <span className="text-[#4b5563]">
                    {alert.dayNumber}일차 ({Number(m)}/{Number(day)}) · {alert.weather.label}
                    {alert.weather.precipProb > 0 ? ` · 강수확률 ${alert.weather.precipProb}%` : ""}
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-bold text-[#111827]">
                  야외 일정 ‘{alert.outdoorStops.join("’, ‘")}’의 실내 대안을 먼저 찾아볼까요?
                </p>
                <p className="mt-1 text-xs leading-5 text-[#6b7280]">
                  {isSnow ? "눈" : "비"} 예보가 있어요. 버튼을 누르면 실내 후보 비교 카드를 준비해요. 수락 전에는 일정이 바뀌지 않아요.
                </p>
                <button
                  type="button"
                  disabled={requestingDay !== null}
                  onClick={() => {
                    setRequestingDay(alert.dayNumber);
                    triggerChatFromWeather(
                      `${alert.dayNumber}일차에 실제 ${isSnow ? "눈" : "비"} 예보(강수확률 ${alert.weather.precipProb}%)가 있어서 야외 일정 대체 장소를 제안해줘`
                    );
                  }}
                  className="mt-3 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#0052ff] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#0040cc] active:scale-[0.99] disabled:opacity-50"
                >
                  {busy ? "실내 대체 후보를 찾고 있어요…" : `${alert.dayNumber}일차 실내 대체 장소 추천받기 →`}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
