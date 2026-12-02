import { setVisitStatus } from "@/lib/visit-status";

export async function PATCH(req: Request) {
  let body;
  try { body = await req.json(); } catch {
    return Response.json({ ok: false, error: "방문 상태를 확인해 주세요." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || typeof body.itinerary_id !== "number") {
    return Response.json({ ok: false, error: "일정 번호를 확인해 주세요." }, { status: 400 });
  }
  const result = setVisitStatus(body.itinerary_id, body.visit_status);
  return Response.json(result, { status: result.ok ? 200 : 400 });
}
