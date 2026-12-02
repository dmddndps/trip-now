import { resolveProposals } from "@/lib/proposals";
import { refreshAdjacentTravelTimes } from "@/lib/estimate-travel";

export async function POST(req: Request) {
  const { action, selections, proposal_ids } = (await req.json()) as {
    action?: string; selections?: Record<string, string>; proposal_ids?: number[];
  };
  if (action !== "accept" && action !== "reject") {
    return Response.json({ ok: false, error: "action은 accept 또는 reject여야 해요." }, { status: 400 });
  }
  if (selections !== undefined && (!selections || typeof selections !== "object" || Array.isArray(selections) || Object.values(selections).some((v) => typeof v !== "string"))) {
    return Response.json({ ok: false, error: "장소 선택 정보를 확인해 주세요." }, { status: 400 });
  }
  if (!Array.isArray(proposal_ids) || !proposal_ids.every(Number.isInteger)) {
    return Response.json({ ok: false, error: "제안을 새로고침해 주세요." }, { status: 400 });
  }
  const result = resolveProposals(action, selections ?? {}, proposal_ids);
  if (result.ok && "applied_ids" in result && Array.isArray(result.applied_ids) && result.applied_ids.length > 0) {
    await refreshAdjacentTravelTimes(result.applied_ids);
  }
  return Response.json(result);
}
