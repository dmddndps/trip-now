import { connection } from "next/server";
import { getExpenseLedger, saveExpense, setExpenseDeleted } from "@/lib/expenses";

export async function GET() {
  await connection();
  return Response.json(getExpenseLedger(), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  let body;
  try { body = await req.json(); } catch { return Response.json({ ok: false, error: "입력 내용을 확인해 주세요." }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return Response.json({ ok: false, error: "입력 내용을 확인해 주세요." }, { status: 400 });
  if (body.action === "delete" || body.action === "restore") {
    const result = setExpenseDeleted(body.expense_id, body.action === "delete");
    return Response.json(result, { status: result.ok ? 200 : 400 });
  }
  if (body.action !== "add" && body.action !== "update") return Response.json({ ok: false, error: "기록 방식을 확인해 주세요." }, { status: 400 });
  if (body.action === "add" && (typeof body.request_id !== "string" || !/^[a-zA-Z0-9_-]{8,100}$/.test(body.request_id))) {
    return Response.json({ ok: false, error: "창을 다시 열어 기록해 주세요." }, { status: 400 });
  }
  if (body.action === "update" && !Number.isInteger(body.expense_id)) return Response.json({ ok: false, error: "지출 번호를 확인해 주세요." }, { status: 400 });
  const result = saveExpense(body, { id: body.action === "update" ? body.expense_id : undefined, sourceKey: body.request_id });
  return Response.json(result, { status: result.ok ? 200 : 400 });
}
