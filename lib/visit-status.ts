import db from "@/lib/db";

export type VisitStatus = "planned" | "completed" | "skipped";

export function setVisitStatus(id: number, status: unknown) {
  if (!Number.isInteger(id) || id < 1 || (status !== "planned" && status !== "completed" && status !== "skipped")) {
    return { ok: false, error: "올바른 일정과 방문 상태를 선택해 주세요." };
  }
  return db.transaction(() => {
    const item = db.prepare("SELECT itinerary_id FROM itinerary WHERE trip_id = 1 AND itinerary_id = ?").get(id);
    if (!item) return { ok: false, error: "해당 일정이 없어요." };
    db.prepare("UPDATE itinerary SET visit_status = ? WHERE trip_id = 1 AND itinerary_id = ?").run(status, id);
    if (status !== "planned") {
      db.prepare("UPDATE proposals SET status = 'cancelled' WHERE trip_id = 1 AND itinerary_id = ? AND status = 'pending'").run(id);
    }
    return { ok: true, visit_status: status };
  })();
}
