import { connection } from "next/server";
import db from "@/lib/db";
import { tripDates } from "@/lib/trip-plan";
import { getTripWeather } from "@/lib/weather";

type TripRow = { destination: string; start_date: string; end_date: string };
type StopRow = {
  itinerary_id: number;
  date: string;
  start_time: string;
  place_name: string;
  is_outdoor: number;
  visit_status: string;
  reservation_status: string | null;
};

export async function GET() {
  await connection();
  const trip = db.prepare("SELECT destination, start_date, end_date FROM trips WHERE trip_id = 1").get() as TripRow | undefined;
  if (!trip) {
    return Response.json({ ok: false, error: "저장된 여행이 없어요." }, { status: 404 });
  }

  const dates = tripDates(trip.start_date, trip.end_date);
  const weather = await getTripWeather(trip.destination, dates);
  if (!weather.ok) {
    return Response.json({ ok: false, days: {}, alerts: [], outOfRange: false }, { headers: { "Cache-Control": "no-store" } });
  }

  const stops = db
    .prepare("SELECT itinerary_id, date, start_time, place_name, is_outdoor, visit_status, reservation_status FROM itinerary WHERE trip_id = 1 ORDER BY date, start_time")
    .all() as StopRow[];

  const alerts = dates.flatMap((date, idx) => {
    const forecast = weather.days[date];
    if (!forecast?.outdoorAlert) return [];
    const affected = stops
      .filter((s) => s.date === date && s.is_outdoor === 1 && s.visit_status === "planned" && (!s.reservation_status || s.reservation_status === "none"))
      .map((s) => s.place_name);
    if (!affected.length) return [];
    return [{
      date,
      dayNumber: idx + 1,
      weather: forecast,
      outdoorStops: affected,
    }];
  });

  return Response.json(
    {
      ok: true,
      source: weather.source,
      locationLabel: weather.locationLabel,
      days: weather.days,
      alerts,
      outOfRange: weather.outOfRange,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
