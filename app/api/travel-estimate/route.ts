import db from "@/lib/db";
import { estimateLegMinutes } from "@/lib/estimate-travel";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const destination = (searchParams.get("destination") ?? "").trim().slice(0, 80);
  const from = (searchParams.get("from") ?? "").trim().slice(0, 150);
  const to = (searchParams.get("to") ?? "").trim().slice(0, 150);
  const itineraryId = Number(searchParams.get("itinerary_id") ?? "0");

  if (!destination || !from || !to || from === to) {
    return Response.json({ ok: false, error: "구간 정보가 필요해요." }, { status: 400 });
  }

  const estimate = await estimateLegMinutes(destination, from, to);
  if (estimate && Number.isInteger(itineraryId) && itineraryId > 0) {
    // 현재 저장된 일정 장소와 일치할 때만 DB에 캐시 저장
    db.prepare("UPDATE itinerary SET travel_from = ?, travel_minutes = ?, travel_to = ? WHERE trip_id = 1 AND itinerary_id = ? AND place_name = ?")
      .run(from, estimate.minutes, to, itineraryId, to);
  }

  return Response.json({ ok: true, estimate });
}
