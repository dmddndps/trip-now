"use client";

import { useEffect, useState } from "react";

type ToastPayload = {
  message: string;
  tone?: "blue" | "green";
};

export function showActionToast(message: string, tone: "blue" | "green" = "blue") {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<ToastPayload>("tripnow:toast", { detail: { message, tone } }));
}

export default function ActionBanner() {
  const [toast, setToast] = useState<ToastPayload | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    function onToast(event: Event) {
      const detail = (event as CustomEvent<ToastPayload>).detail;
      if (!detail?.message) return;
      setToast(detail);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setToast(null), 5000);
    }
    window.addEventListener("tripnow:toast", onToast);
    return () => {
      window.removeEventListener("tripnow:toast", onToast);
      if (timer) clearTimeout(timer);
    };
  }, []);

  if (!toast) return null;

  const isGreen = toast.tone === "green";
  return (
    <div
      role="status"
      aria-live="polite"
      className={`mb-5 flex items-center justify-between gap-3 rounded-xl border border-l-[3px] px-4 py-3 text-sm font-semibold ${
        isGreen
          ? "border-[#a7f3d0] border-l-[#0f766e] bg-[#f8fdfb] text-[#0f766e]"
          : "border-[#dbeafe] border-l-[#0052ff] bg-[#f8fbff] text-[#0052ff]"
      }`}
    >
      <span>✓ {toast.message}</span>
      <button
        type="button"
        aria-label="알림 닫기"
        onClick={() => setToast(null)}
        className="shrink-0 rounded-full px-2 py-0.5 text-xs opacity-70 hover:opacity-100"
      >
        ✕
      </button>
    </div>
  );
}
