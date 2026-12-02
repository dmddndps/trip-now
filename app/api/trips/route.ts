import db from "@/lib/db";
import { validateTripInput, storeTripDraft, confirmTripDraft, createExampleDraft } from "@/lib/trip-plan";
import { generateTrip, TripGenerationError } from "@/lib/generate-trip";

export const maxDuration = 90;

export async function POST(req: Request) {
  let body;
  try { body = await req.json(); } catch { return Response.json({ ok: false, error: "여행 조건을 확인해 주세요." }, { status: 400 }); }
  if (!body || typeof body !== "object") return Response.json({ ok: false, error: "여행 조건을 확인해 주세요." }, { status: 400 });
  if (body.action === "confirm") {
    if (typeof body.draft_id !== "string" || body.draft_id.length > 100) return Response.json({ ok: false, error: "초안을 다시 만들어 주세요." }, { status: 400 });
    const result = confirmTripDraft(body.draft_id, body.replace_existing === true);
    return Response.json(result, { status: result.ok ? 200 : 409 });
  }
  if (body.action === "example") return Response.json({ ok: true, draft: createExampleDraft() });
  let input;
  try { input = validateTripInput(body); } catch (error) {
    return Response.json({ ok: false, error: error instanceof Error ? error.message : "입력 내용을 확인해 주세요." }, { status: 400 });
  }
  try {
    const plan = await generateTrip(input);
    return Response.json({ ok: true, draft: storeTripDraft(input, plan) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof TripGenerationError) {
      return Response.json({ ok: false, error: error.message, code: error.code, retry_after_seconds: error.retryAfterSeconds }, {
        status: error.status, headers: { "Cache-Control": "no-store", ...(error.retryAfterSeconds > 0 ? { "Retry-After": String(error.retryAfterSeconds) } : {}) },
      });
    }
    return Response.json({ ok: false, error: error instanceof Error ? error.message : "일정을 만들지 못했어요. 다시 시도해 주세요." }, { status: 502 });
  }
}
