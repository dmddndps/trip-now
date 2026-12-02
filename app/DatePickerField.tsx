"use client";

import { useEffect, useId, useRef, useState } from "react";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

function toIso(year: number, monthIndex: number, day: number) {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseIso(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  return { year: y, monthIndex: m - 1, day: d };
}

function formatKoreanDate(value: string) {
  const parsed = parseIso(value);
  if (!parsed) return "";
  const date = new Date(parsed.year, parsed.monthIndex, parsed.day);
  const weekday = WEEKDAYS[date.getDay()];
  return `${parsed.year}. ${String(parsed.monthIndex + 1).padStart(2, "0")}. ${String(parsed.day).padStart(2, "0")} (${weekday})`;
}

export default function DatePickerField({
  label,
  value,
  onChange,
  min,
  max,
  rangeStart,
  rangeEnd,
  required = false,
  disabled = false,
  placeholder = "날짜 선택",
  align = "left",
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  min?: string;
  max?: string;
  rangeStart?: string;
  rangeEnd?: string;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  align?: "left" | "right";
}) {
  const id = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);

  const initialAnchor = parseIso(value) ?? parseIso(min ?? "") ?? (() => {
    const now = new Date();
    return { year: now.getFullYear(), monthIndex: now.getMonth(), day: now.getDate() };
  })();

  const [viewYear, setViewYear] = useState(initialAnchor.year);
  const [viewMonth, setViewMonth] = useState(initialAnchor.monthIndex);

  function openPicker() {
    if (disabled) return;
    const anchor = parseIso(value) ?? parseIso(min ?? "");
    if (anchor) {
      setViewYear(anchor.year);
      setViewMonth(anchor.monthIndex);
    }
    const rect = containerRef.current?.getBoundingClientRect();
    setOpenUpward(Boolean(rect && window.innerHeight - rect.bottom < 310 && rect.top > 310));
    setOpen((prev) => !prev);
  }

  useEffect(() => {
    if (!open) return;
    function handleOutside(event: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  function shiftMonth(delta: number) {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  }

  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const today = (() => {
    const now = new Date();
    return toIso(now.getFullYear(), now.getMonth(), now.getDate());
  })();

  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <div ref={containerRef} className="relative min-w-0">
      <label htmlFor={id} className="block text-xs font-semibold text-[#374151]">
        {label}
      </label>
      {/* 기본 HTML required 검사를 유지하기 위한 숨김 입력 */}
      <input
        id={id}
        tabIndex={-1}
        aria-hidden="true"
        required={required}
        value={value}
        onChange={() => {}}
        className="pointer-events-none absolute bottom-0 left-0 h-0 w-full opacity-0"
      />
      <button
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={openPicker}
        className={`mt-1.5 flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-3 text-left text-[16px] transition disabled:opacity-50 sm:text-sm lg:mt-1 lg:py-2.5 ${
          open
            ? "border-[#0052ff] bg-white ring-2 ring-[#0052ff]/12"
            : "border-[#d1d5db] bg-white hover:border-[#9ca3af]"
        }`}
      >
        <span className={`truncate tabular-nums ${value ? "font-medium text-[#111827]" : "text-[#9ca3af]"}`}>
          {value ? formatKoreanDate(value) : placeholder}
        </span>
        <svg className="h-4 w-4 shrink-0 text-[#9ca3af]" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <rect x="3" y="4.5" width="14" height="12.5" rx="2.5" stroke="currentColor" strokeWidth="1.5" />
          <path d="M6.5 2.75V5.25M13.5 2.75V5.25M3 8.25H17" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>

      {open && (
        <>
        <div
          aria-hidden="true"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 bg-[#191f28]/30 backdrop-blur-[1px] sm:hidden"
        />
        <div
          role="dialog"
          aria-label={`${label} 달력`}
          className={`fixed inset-x-4 top-1/2 z-50 mx-auto w-[min(320px,calc(100vw-32px))] -translate-y-1/2 rounded-2xl border border-[#e5e8eb] bg-white p-4 shadow-[0_14px_40px_rgba(25,31,40,0.18)] sm:absolute sm:inset-x-auto sm:top-auto sm:mx-0 sm:w-[272px] sm:translate-y-0 sm:p-3 ${
            openUpward ? "sm:bottom-full sm:mb-1.5" : "sm:top-full sm:mt-1.5"
          } ${
            align === "right" ? "sm:right-0" : "sm:left-0"
          }`}
        >
          <div className="flex items-center justify-between gap-1 pb-2">
            <button
              type="button"
              aria-label="이전 달"
              onClick={() => shiftMonth(-1)}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-base font-bold text-[#4e5968] hover:bg-[#f2f4f6] active:bg-[#e5e8eb] sm:h-7 sm:w-7 sm:text-sm"
            >
              ‹
            </button>
            <span className="text-sm font-bold text-[#191f28]">
              {viewYear}년 {viewMonth + 1}월
            </span>
            <button
              type="button"
              aria-label="다음 달"
              onClick={() => shiftMonth(1)}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-base font-bold text-[#4e5968] hover:bg-[#f2f4f6] active:bg-[#e5e8eb] sm:h-7 sm:w-7 sm:text-sm"
            >
              ›
            </button>
          </div>

          <div className="grid grid-cols-7 gap-0.5 text-center text-[11px] font-semibold">
            {WEEKDAYS.map((dayName, idx) => (
              <span
                key={dayName}
                className={`py-0.5 ${idx === 0 ? "text-[#e03131]" : idx === 6 ? "text-[#2563eb]" : "text-[#8b95a1]"}`}
              >
                {dayName}
              </span>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1 text-center text-sm sm:mt-0.5 sm:gap-0.5 sm:text-xs">
            {cells.map((day, idx) => {
              if (day === null) return <span key={`empty-${idx}`} />;
              const iso = toIso(viewYear, viewMonth, day);
              const isDisabled = Boolean((min && iso < min) || (max && iso > max));
              const isSelected = value === iso;
              const isInRange = Boolean(rangeStart && rangeEnd && iso > rangeStart && iso < rangeEnd);
              const isEdge = iso === rangeStart || iso === rangeEnd;
              const isToday = iso === today;
              const col = idx % 7;
              return (
                <button
                  key={iso}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => {
                    onChange(iso);
                    setOpen(false);
                  }}
                  className={`flex h-10 w-full items-center justify-center rounded-xl font-medium tabular-nums transition active:scale-95 sm:h-8 sm:rounded-lg ${
                    isDisabled
                      ? "cursor-not-allowed text-[#d1d5db]"
                      : isSelected || isEdge
                        ? "bg-[#0052ff] font-bold text-white"
                        : isInRange
                          ? "bg-[#eef4ff] font-semibold text-[#0052ff]"
                          : isToday
                            ? "ring-1 ring-[#0052ff] text-[#0052ff] hover:bg-[#eef4ff]"
                            : col === 0
                              ? "text-[#dc2626] hover:bg-[#f3f4f6]"
                              : col === 6
                                ? "text-[#0052ff] hover:bg-[#f3f4f6]"
                                : "text-[#111827] hover:bg-[#f3f4f6]"
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 flex items-center justify-between border-t border-[#f2f4f6] pt-2 text-[11px]">
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                const t = toIso(now.getFullYear(), now.getMonth(), now.getDate());
                setViewYear(now.getFullYear());
                setViewMonth(now.getMonth());
                if ((!min || t >= min) && (!max || t <= max)) {
                  onChange(t);
                  setOpen(false);
                }
              }}
              className="font-semibold text-[#0052ff] hover:underline"
            >
              오늘로 이동
            </button>
            <div className="flex items-center gap-2">
              {!required && value && (
                <button
                  type="button"
                  onClick={() => {
                    onChange("");
                    setOpen(false);
                  }}
                  className="text-[#8b95a1] hover:text-[#4e5968]"
                >
                  지우기
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="min-h-[34px] px-2 font-medium text-[#6b7684] hover:text-[#191f28]"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
        </>
      )}
    </div>
  );
}
