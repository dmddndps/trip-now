"use client";

import { useEffect, useState } from "react";

export function switchMobileTab(tab: "chat" | "itinerary") {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<"chat" | "itinerary">("tripnow:tab", { detail: tab }));
}

export default function MobileWorkspace({
  chat,
  itinerary,
  pendingCount,
}: {
  chat: React.ReactNode;
  itinerary: React.ReactNode;
  pendingCount: number;
}) {
  const [tab, setTab] = useState<"chat" | "itinerary">(pendingCount > 0 ? "itinerary" : "chat");

  useEffect(() => {
    function onSwitch(event: Event) {
      const next = (event as CustomEvent<"chat" | "itinerary">).detail;
      if (next === "chat" || next === "itinerary") {
        setTab(next);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    }
    window.addEventListener("tripnow:tab", onSwitch);
    return () => window.removeEventListener("tripnow:tab", onSwitch);
  }, []);

  return (
    <>
      {/* 모바일 전용 상단 탭: 채팅과 일정을 스크롤 충돌 없이 한 번의 터치로 전환 */}
      <div className="sticky top-0 z-20 border-b border-[#e5e8eb] bg-[#f7f8fa]/95 px-3 py-2 backdrop-blur-md lg:hidden">
        <div role="tablist" aria-label="화면 전환" className="mx-auto grid max-w-6xl grid-cols-2 gap-1 rounded-xl border border-[#e5e8eb] bg-white p-1">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "chat"}
            onClick={() => setTab("chat")}
            className={`min-h-[40px] rounded-lg px-3 py-2 text-sm font-bold transition ${
              tab === "chat" ? "bg-[#0052ff] text-white" : "text-[#4b5563] active:bg-[#f3f4f6]"
            }`}
          >
            AI 채팅
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "itinerary"}
            onClick={() => setTab("itinerary")}
            className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-bold transition ${
              tab === "itinerary" ? "bg-[#0052ff] text-white" : "text-[#4b5563] active:bg-[#f3f4f6]"
            }`}
          >
            <span>여행 일정</span>
            {pendingCount > 0 && (
              <span
                className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold ${
                  tab === "itinerary" ? "bg-white/20 text-white" : "bg-[#fef3c7] text-[#b45309]"
                }`}
              >
                제안 {pendingCount}
              </span>
            )}
          </button>
        </div>
      </div>

      <main className="mx-auto grid max-w-6xl gap-4 p-3 pb-8 sm:gap-5 sm:p-5 lg:grid-cols-2">
        <div className={tab === "chat" ? "block" : "hidden lg:block"}>{chat}</div>
        <div className={tab === "itinerary" ? "block" : "hidden lg:block"}>{itinerary}</div>
      </main>
    </>
  );
}
