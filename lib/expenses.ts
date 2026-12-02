import db from "@/lib/db";

export const EXPENSE_CATEGORIES = ["식비", "교통", "관광", "쇼핑", "숙박", "기타"] as const;
export type Expense = {
  expense_id: number; label: string; amount: number; currency: "KRW" | "JPY";
  category: string; spent_on: string | null; created_at: string; deleted_at: string | null;
};
export type ExpenseLedger = {
  entries: Expense[]; deleted: Expense[]; totals: { KRW: number; JPY: number }; budget: number | null;
};

export function getExpenseLedger(): ExpenseLedger {
  const all = db.prepare("SELECT expense_id,label,amount,currency,category,spent_on,created_at,deleted_at FROM expenses WHERE trip_id = 1 ORDER BY COALESCE(spent_on, substr(created_at,1,10)) DESC, expense_id DESC").all() as Expense[];
  const entries = all.filter((item) => !item.deleted_at);
  const totals = { KRW: 0, JPY: 0 };
  for (const item of entries) totals[item.currency] += item.amount;
  const trip = db.prepare("SELECT budget FROM trips WHERE trip_id = 1").get() as { budget: number | null } | undefined;
  return { entries, deleted: all.filter((item) => item.deleted_at), totals, budget: trip?.budget ?? null };
}

type Input = { label?: unknown; amount?: unknown; currency?: unknown; category?: unknown; spent_on?: unknown };

export function saveExpense(input: Input, options: { id?: number; sourceKey?: string; messageId?: number } = {}) {
  if (!db.prepare("SELECT 1 FROM trips WHERE trip_id=1").get()) return { ok: false, error: "먼저 여행을 만들어 주세요." };
  const label = typeof input.label === "string" ? input.label.trim() : "";
  const amount = input.amount;
  const currency = input.currency;
  const category = input.category ?? "기타";
  const date = input.spent_on === "" || input.spent_on == null ? null : input.spent_on;
  if (!label || label.length > 100) return { ok: false, error: "어디에 썼는지 100자 이내로 적어 주세요." };
  if (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount < 1 || amount > 1000000000) {
    return { ok: false, error: "금액은 1~1,000,000,000 사이의 정수로 적어 주세요." };
  }
  if (currency !== "KRW" && currency !== "JPY") return { ok: false, error: "원화(KRW) 또는 엔화(JPY)를 선택해 주세요." };
  if (!EXPENSE_CATEGORIES.some((c) => c === category)) return { ok: false, error: "지출 분류를 확인해 주세요." };
  if (date !== null && (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      Number.isNaN(Date.parse(`${date}T00:00:00Z`)) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date)) {
    return { ok: false, error: "날짜를 올바르게 입력해 주세요. 모르면 비워 둘 수 있어요." };
  }
  if (options.id !== undefined) {
    if (!Number.isInteger(options.id) || options.id < 1) return { ok: false, error: "지출 번호를 확인해 주세요." };
    const updated = db.prepare("UPDATE expenses SET label=?,amount=?,currency=?,category=?,spent_on=? WHERE trip_id=1 AND expense_id=? AND deleted_at IS NULL")
      .run(label, amount, currency, category, date, options.id);
    return updated.changes ? { ok: true, expense_id: options.id } : { ok: false, error: "수정할 지출 내역이 없어요." };
  }
  // 같은 채팅의 도구 재시도나 같은 폼의 재전송으로 중복 기록하지 않아요.
  const sourceKey = options.messageId !== undefined
    ? `chat:${options.messageId}:${JSON.stringify([label, amount, currency, category, date])}`
    : options.sourceKey ? `form:${options.sourceKey}` : null;
  if (sourceKey) {
    const existing = db.prepare("SELECT expense_id FROM expenses WHERE source_key=? AND trip_id=1").get(sourceKey) as { expense_id: number } | undefined;
    if (existing) return { ok: true, expense_id: existing.expense_id, already_recorded: true };
  }
  const saved = db.prepare("INSERT INTO expenses (trip_id,label,amount,currency,category,spent_on,source_key) VALUES (1,?,?,?,?,?,?)")
    .run(label, amount, currency, category, date, sourceKey);
  return { ok: true, expense_id: Number(saved.lastInsertRowid) };
}

export function setExpenseDeleted(id: number, deleted: boolean) {
  if (!Number.isInteger(id) || id < 1) return { ok: false, error: "지출 번호를 확인해 주세요." };
  const result = db.prepare("UPDATE expenses SET deleted_at = ? WHERE trip_id=1 AND expense_id=?")
    .run(deleted ? new Date().toISOString() : null, id);
  return result.changes ? { ok: true } : { ok: false, error: "해당 지출 내역이 없어요." };
}
