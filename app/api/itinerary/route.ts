import { connection } from "next/server";
import db from "@/lib/db";

export async function GET() {
  await connection();
  const rows = db
    .prepare("SELECT * FROM itinerary WHERE trip_id = 1 ORDER BY date, start_time")
    .all();
  return Response.json(rows, { headers: { "Cache-Control": "no-store" } });
}
