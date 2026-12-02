import { resolveEdit } from "@/lib/edits";
import { refreshAdjacentTravelTimes } from "@/lib/estimate-travel";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const result = resolveEdit(body?.edit_id, body?.action);
    if (result.ok && "affected_id" in result && typeof result.affected_id === "number") {
      await refreshAdjacentTravelTimes([result.affected_id]);
    }
    return Response.json(result, { status: result.ok ? 200 : 409 });
  } catch {
    return Response.json({ ok: false, error: "변경 정보를 확인해 주세요." }, { status: 400 });
  }
}
