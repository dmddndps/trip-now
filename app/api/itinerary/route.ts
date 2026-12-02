import db from "@/lib/db";

export async function GET() {
  const rows = db
    .prepare("SELECT * FROM itinerary WHERE trip_id = 1 ORDER BY date, start_time")
    .all();
  return Response.json(rows);
}
