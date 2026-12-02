"use client";

import { useRef, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { switchMobileTab } from "./MobileWorkspace";

type Msg = { role: "user" | "ai"; text: string; proposal?: boolean };

const JAPAN_RE = /일본|후쿠오카|마[쓰츠]야마|가고시마|나고야|도쿄|오사카|교토|삿포로|오키나와|구마모토|나가사키|다카마쓰|유후인|벳푸|fukuoka|matsuyama|kagoshima|nagoya|tokyo|osaka|kyoto|sapporo|japan|福岡|松山|鹿児島|名古屋|東京|大阪/i;

export default function ChatPanel({
  initialMessages,
  destination = "",
  hasChangedItems = false,
  hasPendingProposals = false,
}: {
  initialMessages: Msg[];
  destination?: string;
  hasChangedItems?: boolean;
  hasPendingProposals?: boolean;
}) {
  const router = useRouter();
  const [messages, setMessages] = useState<Msg[]>(
    initialMessages.length
      ? initialMessages
      : [{ role: "ai", text: "안녕하세요! 여행 일정이나 비·날씨 같은 돌발 상황을 편하게 말씀해 주세요." }]
  );
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const sendRef = useRef<(preset?: string) => Promise<void>>(async () => {});

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    function onWeatherPrompt(event: Event) {
      const prompt = (event as CustomEvent<string>).detail;
      if (typeof prompt === "string" && prompt.trim()) {
        void sendRef.current(prompt);
      }
    }
    window.addEventListener("tripnow:send-chat", onWeatherPrompt);
    return () => window.removeEventListener("tripnow:send-chat", onWeatherPrompt);
  }, []);

  const expenseSample = JAPAN_RE.test(destination) ? "점심으로 1,200엔 썼어" : "점심으로 12,000원 썼어";
  const quickPrompts = hasChangedItems
    ? [
        "비가 안 온대. 원래대로 돌려줘",
        "둘째 날 비가 온대",
        expenseSample,
      ]
    : [
        "첫째 날 비가 온대",
        "둘째 날 비가 온대",
        expenseSample,
      ];

  async function send(preset?: string) {
    const text = (preset ?? input).trim();
    if (!text || loading) return;
    if (!preset) setInput("");
    setMessages((m) => [...m, { role: "user", text }]);
    setLoading(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });
      const data = await res.json();
      setMessages((m) => [...m, { role: "ai", text: data.reply, proposal: data.proposal }]);
      if (data.changed) router.refresh();
    } catch {
      if (!preset) setInput(text);
      setMessages((m) => [...m, { role: "ai", text: "서버에 연결하지 못했어요. 입력한 메시지는 아래에 남겨 두었으니 다시 보내 주세요." }]);
    } finally {
      setLoading(false);
      window.dispatchEvent(new CustomEvent("tripnow:chat-done"));
    }
  }
  sendRef.current = send;

  return (
    <section className="flex h-[calc(100dvh-180px)] min-h-[380px] flex-col overflow-hidden rounded-2xl border border-[#e5e8eb] bg-white shadow-[0_1px_2px_rgba(17,24,39,0.03)] lg:h-[calc(100vh-104px)]">
      <div className="border-b border-[#e5e8eb] px-5 py-4 sm:px-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold tracking-tight text-[#111827] sm:text-xl">무슨 일이 생겼나요?</h2>
          {hasPendingProposals && (
            <button
              type="button"
              onClick={() => switchMobileTab("itinerary")}
              className="min-h-[34px] rounded-lg bg-[#eef4ff] px-3 py-1.5 text-xs font-bold text-[#0052ff] transition active:bg-[#dbeafe] lg:hidden"
            >
              제안 보기 →
            </button>
          )}
        </div>
        <p className="mt-1 text-xs leading-5 text-[#6b7280] sm:text-[13px]">
          비 소식이나 일정 변경을 말하면 비교할 수 있는 대안을 준비해요. 수락해야 일정이 바뀌어요.
        </p>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
        {messages.map((m, i) => (
          <div
            key={i}
            className={
              m.role === "user"
                ? "ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-tr-sm bg-[#0052ff] px-4 py-2.5 text-[14.5px] leading-6 text-white"
                : "w-fit max-w-[92%] whitespace-pre-wrap rounded-2xl rounded-tl-sm bg-[#f3f4f6] px-4 py-2.5 text-[14.5px] leading-6 text-[#111827]"
            }
          >
            {m.text}
            {m.proposal && (
              <button
                type="button"
                onClick={() => {
                  switchMobileTab("itinerary");
                  document.getElementById("trip-itinerary")?.scrollIntoView({ behavior: "smooth" });
                }}
                className="mt-2.5 flex min-h-[38px] items-center rounded-lg border border-[#dbeafe] bg-white px-3 py-1.5 text-xs font-bold text-[#0052ff] transition hover:bg-[#eef4ff] active:scale-[0.98]"
              >
                제안 카드에서 확인하기 →
              </button>
            )}
          </div>
        ))}
        {loading && (
          <div role="status" className="flex w-fit items-center gap-2 rounded-2xl rounded-tl-sm bg-[#f3f4f6] px-4 py-2.5 text-sm text-[#4b5563]">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#0052ff]" />
            일정과 대체 후보를 확인하고 있어요…
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-[#e5e8eb] bg-white px-4 pb-4 pt-3">
        <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
          <span className="mr-0.5 text-[11px] font-semibold text-[#9ca3af]">빠른 요청</span>
          {quickPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={loading}
              onClick={() => void send(prompt)}
              className="min-h-[34px] rounded-lg border border-[#e5e8eb] bg-white px-2.5 py-1 text-xs font-medium text-[#374151] transition hover:border-[#0052ff] hover:text-[#0052ff] active:bg-[#eef4ff] disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) void send();
            }}
            className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[#d1d5db] bg-white px-3.5 py-2.5 text-[16px] text-[#111827] outline-none placeholder:text-[#9ca3af] focus:border-[#0052ff] focus:ring-2 focus:ring-[#0052ff]/12 sm:text-sm"
            placeholder="예: 첫째 날 비가 온대 / 원래대로 돌려줘"
          />
          <button
            type="button"
            onClick={() => void send()}
            disabled={loading || !input.trim()}
            className="min-h-[44px] shrink-0 rounded-xl bg-[#0052ff] px-4 text-sm font-bold text-white transition hover:bg-[#0040cc] active:scale-[0.98] disabled:opacity-40"
          >
            전송
          </button>
        </div>
      </div>
    </section>
  );
}
