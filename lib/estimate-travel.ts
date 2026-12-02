import { GoogleGenAI } from "@google/genai";
import db from "@/lib/db";
import { travelTime } from "@/lib/travel-time";

type EstimateResult = {
  minutes: number;
  label: string;
};

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const legCache = new Map<string, { expiresAt: number; value: EstimateResult | null }>();

export async function estimateLegMinutes(
  destination: string,
  fromPlace: string,
  toPlace: string,
  date = "2027-01-01"
): Promise<EstimateResult | null> {
  const from = fromPlace.trim();
  const to = toPlace.trim();
  if (!from || !to || from === to) return null;

  // 1) 정리된 주요 구간 추정치가 있으면 즉시 반환
  const known = travelTime({ place_name: from, date }, { place_name: to, date });
  if (known) return known;

  const cacheKey = `${destination.trim()}::${from}::${to}`;
  const cached = legCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  if (!process.env.GEMINI_API_KEY) return null;

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, httpOptions: { retryOptions: { attempts: 1 } } });
    const response = await ai.models.generateContent({
      model: "gemini-flash-lite-latest",
      contents: `여행지 "${destination}"에서 "${from}"에서 "${to}"까지 일반적인 이동 시간(분)을 추정해 JSON으로만 답해 줘.
형식: {"minutes": 정수 또는 null, "mode": "도보" | "대중교통" | "이동"}
규칙:
- 실시간 교통이 아니라 일반적인 계획용 추정치(3~180 사이 정수)를 준다.
- 두 장소의 위치를 전혀 가늠할 수 없으면 minutes를 null로 반환한다.`,
      config: {
        responseMimeType: "application/json",
        maxOutputTokens: 80,
        abortSignal: AbortSignal.timeout(4000),
      },
    });
    const raw = JSON.parse((response.text ?? "").trim()) as { minutes?: unknown; mode?: unknown };
    const minutes = typeof raw.minutes === "number" && Number.isFinite(raw.minutes)
      ? Math.round(raw.minutes)
      : null;
    if (!minutes || minutes < 2 || minutes > 240) {
      legCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, value: null });
      return null;
    }
    const mode = raw.mode === "도보" ? "도보 추정" : raw.mode === "대중교통" ? "대중교통 추정" : "AI 이동 추정";
    const value: EstimateResult = { minutes, label: mode };
    legCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, value });
    return value;
  } catch {
    return null;
  }
}

type ItineraryStop = {
  itinerary_id: number;
  date: string;
  start_time: string;
  place_name: string;
  visit_status: string;
  travel_from: string | null;
  travel_minutes: number | null;
  travel_to: string | null;
};

// 변경된 일정과 바로 앞·뒤 구간의 예상 이동시간을 자동으로 다시 계산해 DB에 저장해요.
export async function refreshAdjacentTravelTimes(affectedItineraryIds: number[]) {
  if (!affectedItineraryIds.length) return;
  const trip = db.prepare("SELECT destination FROM trips WHERE trip_id = 1").get() as { destination: string } | undefined;
  if (!trip) return;

  const items = db
    .prepare("SELECT itinerary_id, date, start_time, place_name, visit_status, travel_from, travel_minutes, travel_to FROM itinerary WHERE trip_id = 1 ORDER BY date, start_time")
    .all() as ItineraryStop[];

  const affectedSet = new Set(affectedItineraryIds);
  const byDate = new Map<string, ItineraryStop[]>();
  for (const item of items) {
    if (item.visit_status === "skipped") continue;
    const list = byDate.get(item.date) ?? [];
    list.push(item);
    byDate.set(item.date, list);
  }

  const pairsToUpdate: { previous: ItineraryStop; next: ItineraryStop }[] = [];
  for (const stops of byDate.values()) {
    for (let i = 1; i < stops.length; i++) {
      const previous = stops[i - 1];
      const next = stops[i];
      if (!affectedSet.has(previous.itinerary_id) && !affectedSet.has(next.itinerary_id)) continue;
      if (travelTime(previous, next)) continue;
      pairsToUpdate.push({ previous, next });
    }
  }

  await Promise.all(
    pairsToUpdate.map(async ({ previous, next }) => {
      const est = await estimateLegMinutes(trip.destination, previous.place_name, next.place_name, next.date);
      if (est) {
        db.prepare("UPDATE itinerary SET travel_from = ?, travel_minutes = ?, travel_to = ? WHERE trip_id = 1 AND itinerary_id = ?")
          .run(previous.place_name, est.minutes, next.place_name, next.itinerary_id);
      }
    })
  );
}
