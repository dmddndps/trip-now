"use client";

import { useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Expense, ExpenseLedger } from "@/lib/expenses";
import DatePickerField from "./DatePickerField";

const CATEGORIES = ["식비", "교통", "관광", "쇼핑", "숙박", "기타"];
const EMPTY = { label: "", amount: "", currency: "JPY", category: "식비", spent_on: "" };
const money = (amount: number, currency: string) => `${amount.toLocaleString("ko-KR")}${currency === "JPY" ? "엔" : "원"}`;

export default function ExpenseBook({ ledger, destination }: { ledger: ExpenseLedger; destination: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const requestId = useRef<string | null>(null);
  const titleId = useId();
  const router = useRouter();
  const emptyDraft = { ...EMPTY, currency: /일본|후쿠오카|마[쓰츠]야마|가고시마|나고야|도쿄|오사카|교토|삿포로|오키나와|구마모토|나가사키|다카마쓰|유후인|벳푸|fukuoka|matsuyama|kagoshima|nagoya|tokyo|osaka|kyoto|sapporo|japan|福岡|松山|鹿児島|名古屋|東京|大阪/i.test(destination) ? "JPY" : "KRW" };
  const [draft, setDraft] = useState(emptyDraft);
  const [formOpen, setFormOpen] = useState(ledger.entries.length === 0);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const disabled = busy || pending;

  function reset() { setFormOpen(false); setDraft(emptyDraft); setEditingId(null); requestId.current = null; }
  function change(field: keyof typeof EMPTY, value: string) {
    requestId.current = null;
    setDraft((previous) => ({ ...previous, [field]: value }));
  }
  async function mutate(body: Record<string, unknown>) {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/expenses", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok || !result.ok) { setError(result.error ?? "저장하지 못했어요."); return false; }
      startTransition(() => router.refresh());
      return true;
    } catch { setError("서버에 연결하지 못했어요. 다시 눌러 주세요."); return false; }
    finally { setBusy(false); }
  }
  async function save(event: React.FormEvent) {
    event.preventDefault();
    requestId.current ??=
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    if (await mutate({ action: editingId ? "update" : "add", expense_id: editingId, ...draft, amount: Number(draft.amount), request_id: requestId.current })) {
      setNotice(editingId ? "지출 내역을 수정했어요." : "지출을 기록했어요."); reset();
    }
  }
  function edit(item: Expense) {
    setFormOpen(true);
    setEditingId(item.expense_id);
    setDraft({ label: item.label, amount: String(item.amount), currency: item.currency, category: item.category, spent_on: item.spent_on ?? "" });
    requestId.current = null; setError(""); setNotice("");
    dialog.current?.scrollTo({ top: 0, behavior: "smooth" });
  }

  const summary = [ledger.totals.KRW ? money(ledger.totals.KRW, "KRW") : "", ledger.totals.JPY ? money(ledger.totals.JPY, "JPY") : ""].filter(Boolean).join(" · ");
  const hasBudget = ledger.budget !== null && ledger.budget > 0;
  const isOverBudget = hasBudget && ledger.totals.KRW > ledger.budget!;
  const isNearBudget = hasBudget && !isOverBudget && ledger.totals.KRW >= ledger.budget! * 0.8;
  const budgetPct = hasBudget ? Math.min(100, Math.round((ledger.totals.KRW / ledger.budget!) * 100)) : 0;
  const fieldClass = "mt-1 w-full rounded-xl border border-[#d1d5db] bg-white px-3 py-2.5 text-[16px] text-[#111827] outline-none focus:border-[#0052ff] focus:ring-2 focus:ring-[#0052ff]/12 sm:text-sm";
  return (
    <>
      <button
        type="button"
        onClick={() => { dialog.current?.showModal(); startTransition(() => router.refresh()); }}
        className={`inline-flex min-h-[36px] items-center rounded-lg border px-3 py-1.5 text-xs font-semibold transition sm:text-[13px] ${
          isOverBudget
            ? "border-[#fecaca] bg-[#fef2f2] text-[#dc2626] hover:bg-[#fee2e2]"
            : isNearBudget
              ? "border-[#fde68a] bg-[#fffbeb] text-[#b45309] hover:bg-[#fef3c7]"
              : "border-[#dbeafe] bg-[#eef4ff] text-[#0052ff] hover:bg-[#dbeafe] active:bg-[#bfdbfe]"
        }`}
        aria-haspopup="dialog"
      >
        여행 가계부
        {summary && <span className="ml-2 hidden text-xs tabular-nums sm:inline">{summary}</span>}
        {isOverBudget && <span className="ml-1.5 rounded bg-[#dc2626] px-1.5 py-0.5 text-[10px] font-bold text-white">예산 초과</span>}
      </button>
      <dialog ref={dialog} aria-labelledby={titleId} onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }} className="fixed inset-0 m-auto max-h-[88dvh] w-[calc(100%_-_24px)] max-w-xl overflow-y-auto rounded-2xl border border-[#e5e8eb] bg-white p-5 text-[#111827] shadow-2xl backdrop:bg-[#111827]/35 backdrop:backdrop-blur-sm sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div><p className="text-xs font-semibold text-[#0052ff]">여행 중 쓴 돈, 한곳에</p><h2 id={titleId} className="mt-1 text-2xl font-extrabold tracking-tight">여행 가계부</h2></div>
          <button type="button" aria-label="가계부 닫기" onClick={() => dialog.current?.close()} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#e5e8eb] bg-white text-base text-[#4b5563] hover:bg-[#f9fafb]">✕</button>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className={`rounded-xl border p-4 ${isOverBudget ? "border-[#fecaca] bg-[#fef2f2]" : "border-[#dbeafe] bg-[#f8fbff]"}`}>
            <p className="text-xs text-[#6b7280]">원화 지출</p>
            <p className={`mt-1 text-xl font-extrabold tabular-nums ${isOverBudget ? "text-[#dc2626]" : "text-[#0052ff]"}`}>{money(ledger.totals.KRW, "KRW")}</p>
          </div>
          <div className="rounded-xl border border-[#e5e8eb] bg-[#f9fafb] p-4"><p className="text-xs text-[#6b7280]">엔화 지출</p><p className="mt-1 text-xl font-extrabold tabular-nums text-[#111827]">{money(ledger.totals.JPY, "JPY")}</p></div>
        </div>
        {hasBudget ? (
          <div className={`mt-3 rounded-xl border p-3.5 ${isOverBudget ? "border-[#fecaca] bg-[#fef2f2]" : isNearBudget ? "border-[#fde68a] bg-[#fffbeb]" : "border-[#e5e8eb] bg-[#f9fafb]"}`}>
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className={isOverBudget ? "text-[#b91c1c]" : isNearBudget ? "text-[#b45309]" : "text-[#374151]"}>
                {isOverBudget
                  ? `원화 예산 ${money(ledger.totals.KRW - ledger.budget!, "KRW")} 초과`
                  : `원화 예산 잔액 ${money(ledger.budget! - ledger.totals.KRW, "KRW")}`}
              </span>
              <span className="tabular-nums text-[#6b7280]">{money(ledger.totals.KRW, "KRW")} / {money(ledger.budget!, "KRW")}</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#e5e7eb]">
              <div
                className={`h-full rounded-full transition-all ${isOverBudget ? "bg-[#dc2626]" : isNearBudget ? "bg-[#d97706]" : "bg-[#0052ff]"}`}
                style={{ width: `${budgetPct}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] text-[#6b7684]">원화·엔화는 따로 합산해요. 엔화 지출은 원화 예산 잔액에 포함하지 않아요.</p>
          </div>
        ) : (
          <p className="mt-3 text-xs leading-5 text-[#6b7684]">예산 제한 없음<br />원화·엔화는 따로 합산해요. 엔화 지출은 원화 예산 잔액에 포함하지 않아요.</p>
        )}

        <div className="mt-5 rounded-2xl border border-[#e5e8eb] bg-[#f9fafb] p-4">
          <button
            type="button"
            aria-expanded={formOpen}
            onClick={() => setFormOpen((prev) => !prev)}
            className="flex min-h-[36px] w-full items-center justify-between text-left text-sm font-bold text-[#191f28]"
          >
            <span>{editingId ? "지출 수정" : "+ 직접 기록하기"}</span>
            <span className="text-xs font-normal text-[#8b95a1]">{formOpen ? "접기 ▴" : "펼치기 ▾"}</span>
          </button>
          {formOpen && (
          <form onSubmit={save}>
          <fieldset disabled={disabled} className="mt-3 grid min-w-0 grid-cols-2 gap-3">
            <label className="col-span-2 text-xs text-[#6b7684]">사용처 · 내용<input required maxLength={100} value={draft.label} onChange={(e) => change("label", e.target.value)} className={fieldClass} placeholder="예: 점심 식사" /></label>
            <label className="text-xs text-[#6b7684]">금액<input required type="number" min="1" max="1000000000" step="1" inputMode="numeric" value={draft.amount} onChange={(e) => change("amount", e.target.value)} className={fieldClass} placeholder="12000" /></label>
            <label className="text-xs text-[#6b7684]">통화<select value={draft.currency} onChange={(e) => change("currency", e.target.value)} className={fieldClass}><option value="JPY">엔 (JPY)</option><option value="KRW">원 (KRW)</option></select></label>
            <label className="text-xs text-[#6b7684]">분류<select value={draft.category} onChange={(e) => change("category", e.target.value)} className={fieldClass}>{CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select></label>
            <DatePickerField
              label="날짜 (선택)"
              disabled={disabled}
              value={draft.spent_on}
              placeholder="날짜 미지정"
              align="right"
              onChange={(next) => change("spent_on", next)}
            />
          </fieldset>
          <div className="mt-3 flex gap-2"><button type="submit" disabled={disabled} className="min-h-[44px] flex-1 rounded-xl bg-[#0052ff] py-2.5 text-sm font-bold text-white hover:bg-[#0040cc] disabled:opacity-50">{disabled ? "저장 중…" : editingId ? "수정 저장" : "지출 기록"}</button>{editingId && <button type="button" disabled={disabled} onClick={reset} className="min-h-[44px] rounded-xl border border-[#d1d5db] bg-white px-4 text-sm text-[#374151]">취소</button>}</div>
          </form>
          )}
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-[#c2410c]">{error}</p>}
        {notice && <p role="status" className="mt-3 text-sm text-[#0f766e]">{notice}</p>}
        <p className="mt-4 rounded-xl border border-[#e5e8eb] bg-[#f9fafb] p-3 text-xs leading-5 text-[#4b5563]">
          채팅으로도 기록할 수 있어요.<br />
          {emptyDraft.currency === "JPY" ? "“점심으로 1,200엔 썼어”" : "“점심으로 12,000원 썼어”"}<br />
          금액과 통화(원·엔)를 함께 말해 주세요. 날짜를 말하지 않으면 ‘날짜 미지정’으로 저장해요.
        </p>
        <div className="mt-6 flex items-center justify-between"><h3 className="font-bold">지출 내역</h3><span className="text-xs text-[#9ca3af]">{ledger.entries.length}건</span></div>
        {ledger.entries.length === 0 ? <p className="py-8 text-center text-sm text-[#9ca3af]">아직 기록한 지출이 없어요.</p> : <ul className="mt-2 divide-y divide-[#f3f4f6]">{ledger.entries.map((item) => <li key={item.expense_id} className="py-3">
          <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="break-words text-sm font-semibold">{item.label}</p><p className="mt-1 text-xs text-[#9ca3af]">{item.spent_on ?? "날짜 미지정"} · {item.category}</p></div><span className="shrink-0 text-sm font-bold tabular-nums">{money(item.amount, item.currency)}</span></div>
          <div className="mt-2 flex justify-end gap-3 text-xs"><button type="button" disabled={disabled} onClick={() => edit(item)} className="font-medium text-[#0052ff] disabled:opacity-50">수정</button><button type="button" disabled={disabled} onClick={async () => { if (await mutate({ action: "delete", expense_id: item.expense_id })) { if (editingId === item.expense_id) reset(); setNotice("삭제한 내역에서 다시 복원할 수 있어요."); } }} className="text-[#9ca3af] disabled:opacity-50">삭제</button></div>
        </li>)}</ul>}
        {ledger.deleted.length > 0 && <details className="mt-5 border-t border-[#e5e8eb] pt-4 text-xs text-[#6b7684]"><summary className="cursor-pointer">삭제한 내역 ({ledger.deleted.length})</summary><ul className="mt-2 space-y-3">{ledger.deleted.map((item) => <li key={item.expense_id} className="flex items-center justify-between gap-3"><span className="break-words">{item.label} · {money(item.amount, item.currency)}</span><button type="button" disabled={disabled} onClick={async () => { if (await mutate({ action: "restore", expense_id: item.expense_id })) setNotice("지출 내역을 복원했어요."); }} className="shrink-0 font-semibold text-[#3182f6] disabled:opacity-50">복원</button></li>)}</ul></details>}
      </dialog>
    </>
  );
}
