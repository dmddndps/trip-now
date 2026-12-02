import db from "@/lib/db";
import { catalogStatus, invalidAiPlaceReason, isBroadPlaceName, matchesPlaceName } from "@/lib/places";
import type { Place } from "@/lib/places";
import { getCandidatePlaces, getAvailableCandidatePlaces } from "@/lib/trip-places";

const TRIP_ID = 1;
const ALLOWED_CATEGORIES = new Set(["이동", "관광", "맛집", "쇼핑", "휴식", "숙박"]);
type Item = {
  itinerary_id: number;
  date: string;
  start_time: string;
  place_name: string;
  place_category: string | null;
  is_outdoor: number;
  schedule_status: string;
  reservation_status: string | null;
  visit_status: string;
};
type Proposal = {
  proposal_id: number;
  itinerary_id: number;
  old_place: string;
  old_category: string | null;
  old_is_outdoor: number | null;
  old_schedule_status: string | null;
  new_place: string;
  new_category: string | null;
  new_is_outdoor: number | null;
  restore_of: number | null;
  reason: string | null;
  options_json: string | null;
  source?: string | null;
};

function itemFor(id: number) {
  return db.prepare("SELECT * FROM itinerary WHERE trip_id = ? AND itinerary_id = ?")
    .get(TRIP_ID, id) as Item | undefined;
}

function activeChanges(id: number) {
  return db.prepare("SELECT * FROM proposals WHERE trip_id = ? AND itinerary_id = ? AND status = 'accepted' AND restore_of IS NULL ORDER BY proposal_id")
    .all(TRIP_ID, id) as Proposal[];
}

// 예전 버전은 이전 장소명만 기록했으므로, 확실히 아는 최초 시연 장소만 복원 가능해요.
const ORIGINAL_DEMO_PLACES: Record<string, { category: string; outdoor: number }> = {
  "하카타역 출발": { category: "이동", outdoor: 0 },
  "다자이후 텐만구": { category: "관광", outdoor: 1 },
  "점심 · 우메가에 모치": { category: "맛집", outdoor: 0 },
  "오호리 공원": { category: "야외", outdoor: 1 },
  "나카스 야타이 저녁": { category: "맛집", outdoor: 1 },
};

function originalOf(p: Proposal) {
  if (p.old_is_outdoor !== null && p.old_schedule_status !== null) {
    return { place: p.old_place, category: p.old_category, outdoor: p.old_is_outdoor, status: p.old_schedule_status };
  }
  const demo = ORIGINAL_DEMO_PLACES[p.old_place];
  if (!demo) return null;
  return { place: p.old_place, category: demo.category, outdoor: demo.outdoor, status: "normal" };
}

function matchesCurrent(item: Item, p: Proposal) {
  return item.place_name === p.new_place && item.place_category === p.new_category &&
    item.is_outdoor === p.new_is_outdoor && item.schedule_status === "changed";
}

function resolveCandidate(places: Place[], name: string): Place | undefined {
  const trimmed = name.trim();
  if (!trimmed || /모의/.test(trimmed)) return undefined;
  return places.find((p) => p.name === trimmed && p.indoor && !/모의/.test(p.name))
    ?? places.find((p) => p.indoor && !/모의/.test(p.name) && matchesPlaceName(p, trimmed));
}

function insertProposal(
  item: Item,
  place: string,
  category: string | null,
  outdoor: number,
  reason: string,
  restoreOf: number | null = null,
  options: string[] = [],
  source: "curated" | "ai_reference" = "curated"
) {
  db.prepare(`INSERT INTO proposals
    (trip_id, itinerary_id, old_place, old_category, old_is_outdoor, old_schedule_status,
     new_place, new_category, new_is_outdoor, reason, restore_of, options_json, source, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`)
    .run(TRIP_ID, item.itinerary_id, item.place_name, item.place_category, item.is_outdoor,
      item.schedule_status, place, category, outdoor, reason, restoreOf, options.length ? JSON.stringify(options) : null, source);
}

function cancelPending() {
  db.prepare("UPDATE proposals SET status = 'cancelled' WHERE trip_id = ? AND status = 'pending'").run(TRIP_ID);
}

function normalizePlaceKey(value: string) {
  return value.replace(/[\s·・.,()（）-]/g, "").toLowerCase();
}

const WEATHER_DISRUPTION_RE = /비|우천|강수|폭우|소나기|장마|눈|폭설|태풍|폭염|한파|날씨/;
const EXPLICIT_PREF_SWAP_RE =
  /말고|대신|싫|안\s*먹|메뉴|음식\s*바|다른\s*(?:식당|맛집|메뉴|음식|카페|곳|장소)|바꿔\s*줘.*(?:맛집|식당|메뉴|라멘|라면|국밥|카페)/;

export function isWeatherOnlyDisruption(userMessage?: string, reason?: string): boolean {
  const userText = (userMessage ?? "").trim();
  const reasonText = (reason ?? "").trim();
  if (userText) {
    if (EXPLICIT_PREF_SWAP_RE.test(userText)) return false;
    return WEATHER_DISRUPTION_RE.test(userText);
  }
  if (reasonText) {
    if (EXPLICIT_PREF_SWAP_RE.test(reasonText)) return false;
    return WEATHER_DISRUPTION_RE.test(reasonText);
  }
  return false;
}

function pickUnusedCuratedCandidate(
  places: Place[],
  item: Item,
  anchor: Place,
  excludeNames: Set<string>,
  batchUsed: Set<string>
): Place | undefined {
  const wantsFood = item.place_category === "맛집" || anchor.category === "맛집";
  const sameGroup = places.filter(
    (p) =>
      p.indoor &&
      !/모의/.test(p.name) &&
      p.name !== item.place_name &&
      !excludeNames.has(p.name) &&
      !batchUsed.has(p.name) &&
      (wantsFood ? p.category === "맛집" : p.category === "관광" || p.category === "쇼핑")
  );
  const sortCandidates = (list: Place[]) =>
    list.sort(
      (a, b) =>
        Number(b.area === anchor.area) - Number(a.area === anchor.area) ||
        Number(b.category === anchor.category) - Number(a.category === anchor.category)
    );
  if (sameGroup.length) return sortCandidates(sameGroup)[0];
  return undefined;
}

export function createChangeProposals(
  changes: { itinerary_id: number; new_place_name: string; candidate_names?: string[]; new_category?: string }[],
  reason: string,
  options?: { outdoorOnly?: boolean }
) {
  const trip = db.prepare("SELECT destination FROM trips WHERE trip_id = ?").get(TRIP_ID) as { destination: string } | undefined;
  const destination = trip?.destination ?? "";
  const isCuratedCity = catalogStatus(destination).supported;
  const places = isCuratedCity ? getAvailableCandidatePlaces() : [];
  if (!changes.length) return { ok: false, error: "변경할 항목이 없습니다." };

  const outdoorOnly = options?.outdoorOnly ?? isWeatherOnlyDisruption(undefined, reason);

  const existingItineraryKeys = new Set(
    (db.prepare("SELECT place_name FROM itinerary WHERE trip_id = ? AND visit_status != 'skipped'").all(TRIP_ID) as { place_name: string }[])
      .map((row) => normalizePlaceKey(row.place_name))
  );

  const ids = new Set<number>();
  const batchUsed = new Set<string>();
  const skippedIndoor: string[] = [];
  const skippedIndoorDates = new Set<string>();
  const prepared: { item: Item; placeName: string; category: string; outdoor: number; options: string[]; source: "curated" | "ai_reference" }[] = [];

  for (const change of changes) {
    const item = itemFor(change.itinerary_id);
    if (!item) return { ok: false, error: `일정 ${change.itinerary_id}번이 없습니다.` };
    if (item.visit_status !== "planned") return { ok: false, error: `${item.place_name}은 방문 완료 또는 건너뛴 일정이라 변경 제안에서 제외돼요.` };
    if (ids.has(item.itinerary_id)) return { ok: false, error: "같은 일정은 한 번만 제안해 주세요." };
    ids.add(item.itinerary_id);
    if (item.reservation_status && item.reservation_status !== "none") {
      return { ok: false, error: `${item.place_name}은 예약된 일정이라 바꿀 수 없습니다.` };
    }
    if (outdoorOnly && item.is_outdoor === 0) {
      skippedIndoor.push(item.place_name);
      skippedIndoorDates.add(item.date);
      continue;
    }

    if (isCuratedCity) {
      const place = resolveCandidate(places, change.new_place_name);
      if (!place) return { ok: false, error: "기존 일정과 겹치지 않는 search_places 후보만 제안할 수 있습니다." };
      if (place.name === item.place_name) return { ok: false, error: "현재 장소와 같은 장소입니다." };

      const rawRequested = [place.name, ...(change.candidate_names ?? [])];
      const requested: string[] = [];
      for (const rawName of rawRequested) {
        const resolved = resolveCandidate(places, rawName);
        if (!resolved || resolved.name === item.place_name) {
          return { ok: false, error: "비교 후보는 목록 안의 서로 다른 실내 장소여야 합니다." };
        }
        if (!requested.includes(resolved.name)) requested.push(resolved.name);
      }
      if (requested.length > 2) return { ok: false, error: "비교 후보는 일정당 최대 두 곳입니다." };

      // 같은 배치 내 여러 일정에 동일한 후보가 반복되지 않도록 미사용 실내 후보로 자동 분산
      const diversified: string[] = [];
      for (const candidateName of requested) {
        if (!batchUsed.has(candidateName) && !diversified.includes(candidateName)) {
          diversified.push(candidateName);
          continue;
        }
        const exclude = new Set([...diversified, ...requested]);
        const unused = pickUnusedCuratedCandidate(places, item, place, exclude, batchUsed);
        if (unused) {
          diversified.push(unused.name);
        } else if (!diversified.includes(candidateName)) {
          diversified.push(candidateName);
        }
      }

      if (diversified.length === 1) {
        const anchor = resolveCandidate(places, diversified[0]) ?? place;
        const exclude = new Set(diversified);
        const unusedFallback = pickUnusedCuratedCandidate(places, item, anchor, exclude, batchUsed);
        if (unusedFallback) {
          diversified.push(unusedFallback.name);
        } else {
          const sameGroup = places.filter(
            (p) =>
              p.indoor &&
              !/모의/.test(p.name) &&
              p.name !== item.place_name &&
              !exclude.has(p.name) &&
              (anchor.category === "맛집" ? p.category === "맛집" : p.category === "관광" || p.category === "쇼핑")
          );
          const pool = sameGroup.length
            ? sameGroup
            : places.filter((p) => p.indoor && !/모의/.test(p.name) && p.name !== item.place_name && !exclude.has(p.name));
          const fallback = pool.sort(
            (a, b) =>
              Number(batchUsed.has(a.name)) - Number(batchUsed.has(b.name)) ||
              Number(b.area === anchor.area) - Number(a.area === anchor.area) ||
              Number(b.category === anchor.category) - Number(a.category === anchor.category)
          )[0];
          if (fallback) diversified.push(fallback.name);
        }
      }

      const firstResolved = resolveCandidate(places, diversified[0]) ?? place;
      diversified.forEach((n) => batchUsed.add(n));
      prepared.push({
        item,
        placeName: firstResolved.name,
        category: firstResolved.category,
        outdoor: firstResolved.indoor ? 0 : 1,
        options: diversified,
        source: "curated",
      });
    } else {
      // Tier-2: 검증 카탈로그 미등록 도시 — 구체적 실재 장소만 통과시키고 'ai_reference' 출처로 투명하게 저장
      const rawRequested = [change.new_place_name, ...(change.candidate_names ?? [])]
        .map((n) => String(n ?? "").trim())
        .filter(Boolean);
      const requested: string[] = [];
      for (const rawName of rawRequested) {
        if (rawName.length > 120 || /모의|가상 장소/.test(rawName)) {
          return { ok: false, error: "구체적인 실제 장소명만 제안할 수 있습니다." };
        }
        if (isBroadPlaceName(rawName, destination)) {
          return { ok: false, error: `'${rawName}'처럼 모호한 표현 대신 구체적인 상호나 시설명을 제안해 주세요.` };
        }
        const invalidReason = invalidAiPlaceReason(rawName, destination);
        if (invalidReason) return { ok: false, error: invalidReason };
        const key = normalizePlaceKey(rawName);
        if (key === normalizePlaceKey(item.place_name) || existingItineraryKeys.has(key)) {
          return { ok: false, error: "기존 일정과 겹치지 않는 새로운 장소를 제안해 주세요." };
        }
        if (!requested.some((r) => normalizePlaceKey(r) === key)) requested.push(rawName);
      }
      if (!requested.length) return { ok: false, error: "제안할 구체적인 장소 이름이 필요합니다." };
      if (requested.length > 2) return { ok: false, error: "비교 후보는 일정당 최대 두 곳입니다." };
      const category = change.new_category && ALLOWED_CATEGORIES.has(change.new_category)
        ? change.new_category
        : (item.place_category && ALLOWED_CATEGORIES.has(item.place_category) ? item.place_category : "관광");
      prepared.push({
        item,
        placeName: requested[0],
        category,
        outdoor: 0,
        options: requested,
        source: "ai_reference",
      });
    }
  }

  if (!prepared.length && skippedIndoor.length > 0) {
    const outdoorOnDates = [...skippedIndoorDates].flatMap((date) =>
      db
        .prepare(
          "SELECT itinerary_id, date, start_time, place_name FROM itinerary WHERE trip_id = ? AND date = ? AND visit_status = 'planned' AND is_outdoor = 1 AND COALESCE(reservation_status, 'none') = 'none' ORDER BY start_time"
        )
        .all(TRIP_ID, date) as { itinerary_id: number; date: string; start_time: string; place_name: string }[]
    );
    return {
      ok: false,
      all_indoor: true,
      skipped_indoor: skippedIndoor,
      outdoor_alternatives_on_date: outdoorOnDates,
      error: outdoorOnDates.length
        ? `요청한 일정(${skippedIndoor.join(", ")})은 이미 실내 장소라 비가 와도 그대로 방문할 수 있어요. 같은 날 야외 일정(${outdoorOnDates
            .map((o) => `#${o.itinerary_id} ${o.start_time} ${o.place_name}`)
            .join(", ")})만 실내 대체 후보로 제안해 주세요.`
        : `해당 날짜의 일정(${skippedIndoor.join(", ")})은 모두 실내 장소로 구성되어 있어 비가 와도 그대로 진행할 수 있어요.`,
    };
  }

  db.transaction(() => {
    cancelPending();
    for (const entry of prepared) {
      insertProposal(entry.item, entry.placeName, entry.category, entry.outdoor, reason, null, entry.options, entry.source);
    }
  })();
  const source: "curated" | "ai_reference" = isCuratedCity ? "curated" : "ai_reference";
  return {
    ok: true,
    proposed: prepared.length,
    source,
    skipped_indoor: skippedIndoor.length ? skippedIndoor : undefined,
    created: prepared.map(({ item, options }) => ({
      itinerary_id: item.itinerary_id,
      date: item.date,
      start_time: item.start_time,
      old_place: item.place_name,
      options,
    })),
    note: source === "ai_reference"
      ? "미등록 도시 AI 참고 후보를 저장함. 카드에서 지도·영업 여부를 직접 확인하고 수락해야 일정이 바뀜"
      : "검증된 비교 후보를 저장함. 카드에서 후보를 선택하고 수락해야 일정이 바뀜",
  };
}

export function getRestorableChanges() {
  const items = db.prepare("SELECT * FROM itinerary WHERE trip_id = ? ORDER BY date, start_time").all(TRIP_ID) as Item[];
  return items.flatMap((item) => {
    if (item.visit_status !== "planned") return [];
    const changes = activeChanges(item.itinerary_id);
    if (!changes.length || !matchesCurrent(item, changes[changes.length - 1])) return [];
    const original = originalOf(changes[0]);
    if (!original || (item.reservation_status && item.reservation_status !== "none")) return [];
    return [{ itinerary_id: item.itinerary_id, date: item.date, start_time: item.start_time,
      current_place: item.place_name, original_place: original.place,
      change_reasons: changes.map((change) => change.reason) }];
  });
}

export function proposeRestoration(ids: number[], reason: string) {
  if (!ids.length) return { ok: false, error: "복원할 일정을 선택해 주세요." };
  const eligible = getRestorableChanges();
  const prepared: { item: Item; original: NonNullable<ReturnType<typeof originalOf>>; source: number }[] = [];
  for (const id of new Set(ids)) {
    if (!eligible.some((item) => item.itinerary_id === id)) {
      return { ok: false, error: `일정 ${id}번은 복원할 수 없습니다. 이후 장소를 따로 수정했거나 예약되었거나, 이전 기록이 부족할 수 있어요.` };
    }
    const item = itemFor(id)!;
    const changes = activeChanges(id);
    prepared.push({ item, original: originalOf(changes[0])!, source: changes[0].proposal_id });
  }
  db.transaction(() => {
    cancelPending();
    for (const { item, original, source } of prepared) {
      insertProposal(item, original.place, original.category, original.outdoor, reason, source);
    }
  })();
  return {
    ok: true,
    proposed: prepared.length,
    created: prepared.map(({ item, original }) => ({
      itinerary_id: item.itinerary_id,
      date: item.date,
      start_time: item.start_time,
      current_place: item.place_name,
      original_place: original.place,
    })),
    note: "원래 일정 복원 제안만 저장됨. 카드에서 수락해야 실제 복원됨",
  };
}

export function resolveProposals(action: "accept" | "reject", selections: Record<string, string> = {}, proposalIds?: number[]) {
  return db.transaction(() => {
    const places = getCandidatePlaces();
    const pending = db.prepare("SELECT * FROM proposals WHERE trip_id = ? AND status = 'pending' ORDER BY proposal_id")
      .all(TRIP_ID) as Proposal[];
    if (proposalIds && (proposalIds.length !== pending.length || new Set(proposalIds).size !== pending.length || pending.some((p) => !proposalIds.includes(p.proposal_id)))) {
      return { ok: false, error: "제안이 바뀌었어요. 새로고침 후 다시 선택해 주세요." };
    }
    if (!pending.length) return { ok: false, error: "대기 중인 제안이 없어요." };
    if (action === "reject") {
      db.prepare("UPDATE proposals SET status = 'rejected' WHERE trip_id = ? AND status = 'pending'").run(TRIP_ID);
      return { ok: true, applied: 0, skipped: 0 };
    }
    const picked = new Map<number, { name: string; category: string | null; outdoor: number }>();
    for (const p of pending) {
      if (p.restore_of !== null || !p.options_json) continue;
      const names = JSON.parse(p.options_json) as string[];
      const selected = selections[String(p.proposal_id)];
      if (!selected || !names.includes(selected)) return { ok: false, error: "각 일정에서 원하는 대체 장소를 선택해 주세요." };
      if (p.source === "ai_reference") {
        if (/모의|가상 장소/.test(selected)) return { ok: false, error: "유효한 대체 장소가 아닙니다." };
        picked.set(p.proposal_id, { name: selected, category: p.new_category, outdoor: p.new_is_outdoor ?? 0 });
      } else {
        const place = places.find((candidate) => candidate.name === selected && !/모의/.test(candidate.name));
        if (!place) return { ok: false, error: "유효한 대체 장소가 아닙니다." };
        picked.set(p.proposal_id, { name: place.name, category: place.category, outdoor: place.indoor ? 0 : 1 });
      }
    }
    let applied = 0;
    let skipped = 0;
    const appliedIds: number[] = [];
    for (const p of pending) {
      const item = itemFor(p.itinerary_id);
      const unchanged = item && item.place_name === p.old_place &&
        (p.old_schedule_status === null || (item.place_category === p.old_category &&
          item.is_outdoor === p.old_is_outdoor && item.schedule_status === p.old_schedule_status));
      const source = p.restore_of === null ? null : activeChanges(p.itinerary_id)[0];
      const original = source ? originalOf(source) : null;
      if (!unchanged || item.visit_status !== "planned" || (item.reservation_status && item.reservation_status !== "none") ||
          (p.restore_of !== null && (!original || source?.proposal_id !== p.restore_of))) {
        db.prepare("UPDATE proposals SET status = 'cancelled' WHERE proposal_id = ?").run(p.proposal_id);
        skipped++;
        continue;
      }
      const selected = picked.get(p.proposal_id);
      const newPlace = selected?.name ?? p.new_place;
      const newCategory = selected?.category ?? p.new_category;
      const newOutdoor = selected ? selected.outdoor : p.new_is_outdoor ?? 0;
      db.prepare("UPDATE itinerary SET place_name = ?, place_category = ?, is_outdoor = ?, schedule_status = ? WHERE itinerary_id = ? AND trip_id = ?")
        .run(newPlace, newCategory, newOutdoor,
          original ? original.status : "changed", p.itinerary_id, TRIP_ID);
      if (original) {
        db.prepare("UPDATE proposals SET status = 'restored' WHERE trip_id = ? AND itinerary_id = ? AND status = 'accepted' AND restore_of IS NULL")
          .run(TRIP_ID, p.itinerary_id);
      }
      db.prepare("UPDATE itinerary SET source_seconds=NULL, source_evidence=NULL, time_origin='manual' WHERE trip_id=? AND itinerary_id=?").run(TRIP_ID, p.itinerary_id);
      db.prepare("UPDATE proposals SET status = ?, new_place = ?, new_category = ?, new_is_outdoor = ? WHERE proposal_id = ?")
        .run(original ? "restoration_accepted" : "accepted", newPlace, newCategory, newOutdoor, p.proposal_id);
      appliedIds.push(p.itinerary_id);
      applied++;
    }
    return { ok: true, applied, skipped, applied_ids: appliedIds };
  })();
}
