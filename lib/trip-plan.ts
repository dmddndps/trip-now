import db from "@/lib/db";
import { canonicalizePlaceName, closureOn, curatedPlacesFor, invalidAiPlaceReason, isBroadPlaceName, matchesPlaceName } from "@/lib/places";
import { clockMinutes, travelTime } from "@/lib/travel-time";
import { randomUUID } from "node:crypto";

export type TripInput = {
  destination: string; start_date: string; end_date: string; travelers: number;
  budget: number | null; preferences: string; mode: "ai" | "youtube";
  youtube_url: string; transcript: string; video_schedule?: "fit" | "original";
};
export type PlanItem = {
  day: number; date: string; start_time: string; place_name: string; category: string;
  travel_to?: string; travel_from?: string; travel_minutes?: number;
  is_outdoor: boolean; source_seconds: number; evidence: string; time_origin: "video" | "suggested";
};
export type TripPlan = { summary: string; notes: string[]; items: PlanItem[]; source: "ai" | "youtube" | "transcript" | "demo"; source_url: string };
export type TripDraft = { draft_id: string; input: TripInput; plan: TripPlan };

export function validDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}
export function tripDates(start: string, end: string) {
  const dates: string[] = [];
  for (let time = Date.parse(`${start}T00:00:00Z`); time <= Date.parse(`${end}T00:00:00Z`) && dates.length < 15; time += 86400000) dates.push(new Date(time).toISOString().slice(0, 10));
  return dates;
}
export function normalizeYouTube(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    let id: string | null = null;
    if (url.hostname === "youtu.be") id = url.pathname.split("/")[1];
    else if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname)) {
      id = url.pathname === "/watch" ? url.searchParams.get("v") : /^\/(shorts|embed)\//.test(url.pathname) ? url.pathname.split("/")[2] : null;
    }
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? `https://www.youtube.com/watch?v=${id}` : null;
  } catch { return null; }
}

export function validateTripInput(value: unknown): TripInput {
  if (!value || typeof value !== "object") throw new Error("여행 조건을 입력해 주세요.");
  const body = value as Record<string, unknown>;
  const destination = typeof body.destination === "string" ? body.destination.trim() : "";
  const preferences = typeof body.preferences === "string" ? body.preferences.trim() : "";
  if (!destination || destination.length > 80) throw new Error("여행지를 80자 이내로 입력해 주세요.");
  if (!validDate(body.start_date) || !validDate(body.end_date) || body.end_date < body.start_date) throw new Error("여행 시작일과 종료일을 확인해 주세요.");
  if (tripDates(body.start_date, body.end_date).length > 14) throw new Error("현재는 최대 14일 여행을 만들 수 있어요.");
  if (typeof body.travelers !== "number" || !Number.isInteger(body.travelers) || body.travelers < 1 || body.travelers > 50) throw new Error("여행 인원은 1~50명으로 입력해 주세요.");
  if (body.budget !== null && (typeof body.budget !== "number" || !Number.isSafeInteger(body.budget) || body.budget <= 0 || body.budget > 1000000000)) throw new Error("총예산을 원 단위로 입력하거나 예산 미정으로 선택해 주세요.");
  if (!preferences || preferences.length > 1500) throw new Error("원하는 여행 스타일을 1~1500자로 적어 주세요.");
  if (body.mode !== "ai" && body.mode !== "youtube") throw new Error("여행을 만들 방식을 선택해 주세요.");
  const transcript = typeof body.transcript === "string" ? body.transcript.trim() : "";
  if (transcript.length > 20000) throw new Error("자막·메모는 20,000자 이내로 붙여 주세요.");
  if (body.video_schedule !== undefined && body.video_schedule !== "fit" && body.video_schedule !== "original") throw new Error("영상 일정 배치 방식을 확인해 주세요.");
  const youtube = body.mode === "youtube" ? normalizeYouTube(String(body.youtube_url ?? "")) : "";
  if (body.mode === "youtube" && !youtube) throw new Error("올바른 공개 유튜브 영상 주소를 입력해 주세요.");
  return { video_schedule: body.video_schedule === "original" ? "original" : "fit", destination, preferences, start_date: body.start_date, end_date: body.end_date, travelers: body.travelers, budget: body.budget as number | null, mode: body.mode, youtube_url: youtube ?? "", transcript: body.mode === "youtube" ? transcript : "" };
}

export function validatePlan(raw: unknown, input: TripInput): TripPlan {
  if (!raw || typeof raw !== "object") throw new Error("일정을 읽지 못했어요. 다시 시도해 주세요.");
  const data = raw as Record<string, unknown>;
  if (data.understood !== true) throw new Error(input.mode === "youtube" ? "영상에서 여행 경로를 확인하지 못했어요. 영상 자막이나 장소 메모를 붙여 넣어 다시 시도해 주세요." : "입력한 조건으로 일정을 만들지 못했어요. 여행지를 조금 더 구체적으로 적어 주세요.");
  const dates = tripDates(input.start_date, input.end_date);
  if (input.mode === "youtube" && input.video_schedule === "original" && Number(data.source_days) > dates.length) throw new Error(`영상의 여행 기간(${Number(data.source_days)}일)이 입력한 기간보다 길어요. 날짜를 늘리거나 필요한 부분의 자막만 붙여 주세요.`);
  if (typeof data.summary !== "string" || !data.summary.trim() || data.summary.length > 1500 || !Array.isArray(data.items) || !data.items.length || data.items.length > 100) throw new Error("일정 형식이 올바르지 않아요. 다시 생성해 주세요.");
  const source = input.mode === "ai" ? "ai" : input.transcript ? "transcript" : "youtube";
  const seen = new Set<string>();
  const items = data.items.map<PlanItem>((value: unknown) => {
    if (!value || typeof value !== "object") throw new Error("일정 정보를 확인해 주세요.");
    const row = value as Record<string, unknown>;
    if (typeof row.day !== "number" || !Number.isInteger(row.day) || row.day < 1 || row.day > dates.length) throw new Error("여행 기간 밖의 일정이 있어요. 다시 생성해 주세요.");
    if (typeof row.start_time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(row.start_time)) throw new Error("일정 시간 형식이 올바르지 않아요.");
    if (typeof row.place_name !== "string" || !row.place_name.trim() || row.place_name.length > 150 || /모의|가상 장소/.test(row.place_name)) throw new Error("확인할 수 있는 장소 이름이 필요해요.");
    if (!["이동", "관광", "맛집", "쇼핑", "휴식", "숙박"].includes(String(row.category)) || typeof row.is_outdoor !== "boolean") throw new Error("장소 분류를 확인하지 못했어요.");
    if (row.time_origin !== "video" && row.time_origin !== "suggested") throw new Error("시간의 출처가 올바르지 않아요.");
    const evidence = typeof row.evidence === "string" ? row.evidence.trim() : "";
    if (source !== "ai" && (!evidence || evidence.length > 300)) throw new Error("영상·자막의 근거가 없는 장소는 가져오지 않았어요. 자막을 붙여 다시 시도해 주세요.");
    if (source === "transcript" && !input.transcript.replace(/\s+/g, " ").includes(evidence.replace(/\s+/g, " "))) throw new Error("붙여 넣은 내용에서 근거를 확인하지 못했어요. 장소가 나온 자막을 포함해 주세요.");
    if (source === "youtube" && (typeof row.source_seconds !== "number" || !Number.isInteger(row.source_seconds) || row.source_seconds < 0 || row.source_seconds > 86400)) throw new Error("영상에서 확인할 시점을 찾지 못했어요. 자막을 붙여 다시 시도해 주세요.");
    const key = `${row.day}:${row.start_time}`;
    if (seen.has(key)) throw new Error("같은 시각에 겹치는 일정이 있어요. 다시 생성해 주세요.");
    seen.add(key);
    const travel = source === "ai" && typeof row.travel_minutes === "number" && Number.isInteger(row.travel_minutes) && row.travel_minutes >= 1 && row.travel_minutes <= 360 ? row.travel_minutes : undefined;
    return { travel_minutes: travel, day: row.day, date: dates[row.day - 1], start_time: row.start_time, place_name: row.place_name.trim(), category: String(row.category), is_outdoor: row.is_outdoor, source_seconds: source === "youtube" ? Number(row.source_seconds) : -1, evidence: source === "ai" ? "" : evidence, time_origin: source === "ai" ? "suggested" as const : row.time_origin };
  });
  if (source === "ai" && dates.some((_, index) => !items.some((item) => item.day === index + 1))) throw new Error("빠진 날짜가 있어요. 다시 생성해 주세요.");
  // 영상의 방문 순서를 유지하려면 날짜·시간도 그 순서대로 배치되어야 해요.
  if (source !== "ai" && items.some((item, i) => i > 0 && `${item.date} ${item.start_time}` < `${items[i - 1].date} ${items[i - 1].start_time}`)) throw new Error("영상 방문 순서와 일정 시간이 맞지 않아요. 자막·메모로 다시 가져와 주세요.");
  const notes = Array.isArray(data.notes) ? data.notes.filter((note): note is string => typeof note === "string").slice(0, 8).map((note) => note.slice(0, 500)) : [];
  if (source !== "ai") {
    const missingDays = dates.some((_, index) => !items.some((item) => item.day === index + 1));
    if (input.video_schedule !== "original") {
      if (missingDays) {
        throw new Error(
          items.length < dates.length
            ? `영상에서 확인된 장소(${items.length}곳)가 입력한 여행 기간(${dates.length}일)보다 적어 모든 날짜를 채울 수 없어요. 기간을 줄이거나 ‘영상 일정 그대로’를 선택해 주세요.`
            : "영상 속 장소만으로 입력한 모든 날짜를 채우지 못했어요. 기간을 줄이거나 ‘영상 일정 그대로’를 선택해 주세요."
        );
      }
      notes.unshift(`영상에 나온 장소를 입력한 ${dates.length}일에 맞춰 재배치했어요. 영상 원래의 일차·방문 시각과 다를 수 있어요.`);
      for (const item of items) item.time_origin = "suggested";
    } else if (missingDays) notes.push("영상에 해당하는 일정이 없는 날짜는 비워 두었어요. 모든 날짜에 나누려면 ‘내 여행 기간에 맞추기’를 선택해 주세요.");
  }
  if (source === "ai") {
    items.sort((a, b) => a.date.localeCompare(b.date) || a.start_time.localeCompare(b.start_time));
    const catalog = curatedPlacesFor(input.destination);

    // 1) 검증된 장소 표기 오타(예: 센가인 → 센간엔) 자동 정규화
    for (const item of items) {
      item.place_name = canonicalizePlaceName(item.place_name, input.destination);
    }

    const used = new Set(items.map((item) => item.place_name));
    const replaced = new Set<PlanItem>();
    const monja = /몬자(?:야키|야끼)?|もんじゃ/i.test(input.preferences);

    // 2) 폐업 시설·버스 노선·방문 기간 공식 휴관 시설·두루뭉실한 표현 검증 및 교체
    for (const item of items) {
      const invalidReason = invalidAiPlaceReason(item.place_name, input.destination);
      const closedPlace = catalog.find((p) => matchesPlaceName(p, item.place_name) && closureOn(p, item.date));
      const broad = ["맛집", "관광", "쇼핑"].includes(item.category) && isBroadPlaceName(item.place_name, input.destination);

      if (!invalidReason && !closedPlace && !broad) continue;

      const desiredCategory = item.category === "이동" ? "관광" : item.category;
      const replacement = catalog.find((place) =>
        !used.has(place.name) &&
        !closureOn(place, item.date) &&
        (place.category === desiredCategory || (!broad && ["관광", "쇼핑", "맛집"].includes(place.category))) &&
        (!monja || desiredCategory !== "맛집" || /몬자/.test(place.name))
      );

      if (replacement) {
        const previousName = item.place_name;
        item.place_name = replacement.name;
        item.category = replacement.category;
        item.is_outdoor = !replacement.indoor;
        used.add(replacement.name);
        replaced.add(item);
        if (closedPlace) {
          notes.push(`방문 기간 휴관이 확인된 ‘${previousName}’ 대신 ‘${replacement.name}’으로 자동 조정했어요.`);
        } else if (invalidReason) {
          notes.push(`‘${previousName}’(${invalidReason}) 대신 확인된 장소 ‘${replacement.name}’으로 자동 조정했어요.`);
        }
        continue;
      }

      if (closedPlace) {
        throw new Error(`방문 기간 휴관이 확인된 ‘${item.place_name}’이 일정에 포함됐어요. 다시 생성해 주세요.`);
      }
      if (invalidReason) {
        throw new Error(`‘${item.place_name}’은 일정 장소로 적합하지 않아요(${invalidReason}). 다시 생성해 주세요.`);
      }
      throw new Error(`‘${item.place_name}’처럼 두루뭉실한 일정 대신 구체적인 방문 장소가 필요해요. 다시 생성해 주세요.`);
    }

    for (const [index, item] of items.entries()) {
      const previous = items[index - 1];
      if (!previous || previous.date !== item.date) {
        delete item.travel_minutes;
        continue;
      }
      if (replaced.has(item) || replaced.has(previous)) delete item.travel_minutes;
      item.travel_from = previous.place_name;
      item.travel_to = item.place_name;
      const leg = travelTime(previous, item);
      const stay = previous.category === "이동" ? 0 : 30;
      const earliest = clockMinutes(previous.start_time) + stay + (leg?.minutes ?? 30);
      if (earliest >= 1440) throw new Error("이동 여유를 넣으면 자정을 넘는 일정이 있어요. 일정을 조금 줄여 다시 만들어 주세요.");
      if (earliest > clockMinutes(item.start_time)) {
        item.start_time = `${String(Math.floor(earliest / 60)).padStart(2, "0")}:${String(earliest % 60).padStart(2, "0")}`;
      }
    }
  }
  return { summary: data.summary.trim(), notes, items, source, source_url: input.youtube_url };
}

export function storeTripDraft(input: TripInput, plan: TripPlan): TripDraft {
  const id = randomUUID();
  db.prepare("DELETE FROM trip_drafts WHERE created_at < ?").run(new Date(Date.now() - 3600000).toISOString());
  db.prepare("INSERT INTO trip_drafts (draft_id,input_json,plan_json,created_at) VALUES (?,?,?,?)").run(id, JSON.stringify(input), JSON.stringify(plan), new Date().toISOString());
  return { draft_id: id, input: { ...input, transcript: "" }, plan };
}

export function confirmTripDraft(id: string, replaceExisting = false) {
  return db.transaction(() => {
    const existing = db.prepare("SELECT * FROM trips WHERE trip_id=1").get();
    if (existing && !replaceExisting) return { ok: false, error: "이미 여행이 만들어졌어요. 새로고침해 주세요." };
    const row = db.prepare("SELECT * FROM trip_drafts WHERE draft_id=? AND created_at>=?").get(id, new Date(Date.now() - 3600000).toISOString()) as { input_json: string; plan_json: string } | undefined;
    if (!row) return { ok: false, error: "초안이 만료되었어요. 다시 만들어 주세요." };
    const input = JSON.parse(row.input_json) as TripInput;
    const plan = JSON.parse(row.plan_json) as TripPlan;
    if (existing) {
      const related = ["itinerary", "proposals", "messages", "expenses", "pending_edits"] as const;
      const snapshot = Object.fromEntries(related.map((table) => [table, db.prepare(`SELECT * FROM ${table} WHERE trip_id=1`).all()]));
      db.prepare("INSERT INTO trip_archives(snapshot_json) VALUES (?)").run(JSON.stringify({ trip: existing, ...snapshot }));
      for (const table of related) db.prepare(`DELETE FROM ${table} WHERE trip_id=1`).run();
      db.prepare("DELETE FROM trips WHERE trip_id=1").run();
    }
    db.prepare("INSERT INTO trips (trip_id,destination,start_date,end_date,budget,travelers,preferences,plan_source,source_url) VALUES (1,?,?,?,?,?,?,?,?)")
      .run(input.destination, input.start_date, input.end_date, input.budget, input.travelers, input.preferences, plan.source, plan.source_url || null);
    const insert = db.prepare("INSERT INTO itinerary (trip_id,date,start_time,place_name,place_category,is_outdoor,source_seconds,source_evidence,time_origin,travel_from,travel_minutes,travel_to) VALUES (1,?,?,?,?,?,?,?,?,?,?,?)");
    for (const item of plan.items) insert.run(item.date, item.start_time, item.place_name, item.category, item.is_outdoor ? 1 : 0, item.source_seconds < 0 ? null : item.source_seconds, item.evidence || null, item.time_origin, item.travel_from ?? null, item.travel_minutes ?? null, item.travel_to ?? null);
    db.prepare("INSERT INTO messages (trip_id,role,content) VALUES (1,'model',?)").run(`${input.destination} 여행 일정을 저장했어요. 장소의 운영시간과 실제 이동 경로는 지도에서 확인해 주세요.`);
    db.prepare("DELETE FROM trip_drafts").run();
    return { ok: true };
  })();
}

export function createExampleDraft() {
  const input = validateTripInput({
    destination: "마쓰야마", start_date: "2027-01-15", end_date: "2027-01-16",
    travelers: 2, budget: null, preferences: "관광과 온천", mode: "ai",
  });
  const stops = [
    { day: 1, start_time: "10:00", place_name: "마쓰야마 성", category: "관광", is_outdoor: true, travel_minutes: 0 },
    { day: 1, start_time: "13:00", place_name: "오카이도 상점가", category: "쇼핑", is_outdoor: false, travel_minutes: 20 },
    { day: 2, start_time: "09:30", place_name: "이시테지", category: "관광", is_outdoor: true, travel_minutes: 0 },
    { day: 2, start_time: "11:30", place_name: "도고 맥주관", category: "맛집", is_outdoor: false, travel_minutes: 20 },
    { day: 1, start_time: "16:00", place_name: "도고온천 본관", category: "휴식", is_outdoor: false, travel_minutes: 25 },
  ];
  const plan = validatePlan({
    understood: true, summary: "마쓰야마의 성과 상점가, 도고 온천을 둘러보는 체험 일정이에요.",
    items: stops.map((stop) => ({ ...stop, time_origin: "suggested" })),
  }, input);
  return storeTripDraft(input, { ...plan, source: "demo" });
}
