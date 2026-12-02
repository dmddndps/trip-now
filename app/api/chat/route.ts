import { GoogleGenAI, Type, FunctionCallingConfigMode } from "@google/genai";
import type { Content, ToolListUnion } from "@google/genai";
import db from "@/lib/db";
import { proposeEdit } from "@/lib/edits";
import { getExpenseLedger, saveExpense, setExpenseDeleted } from "@/lib/expenses";
import { setVisitStatus } from "@/lib/visit-status";
import { getAvailableCandidatePlaces, getCandidatePlaces } from "@/lib/trip-places";
import { catalogStatus, excludedClosedPlaces } from "@/lib/places";
import { createChangeProposals, getRestorableChanges, isWeatherOnlyDisruption, proposeRestoration } from "@/lib/proposals";

const MODELS = process.env.GEMINI_MODEL
  ? [process.env.GEMINI_MODEL]
  : ["gemini-flash-lite-latest", "gemini-flash-latest", "gemini-2.5-flash-lite", "gemini-2.5-flash"];
const TRIP_ID = 1;
const CALL_TIMEOUT_MS = 10000;
const TOTAL_TIMEOUT_MS = 35000;

type Args = Record<string, unknown>;
type Trip = { destination: string; start_date: string; end_date: string; budget: number | null; travelers: number; preferences: string };

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function errText(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

function isQuota(e: unknown) {
  const status = e && typeof e === "object" ? Number((e as Record<string, unknown>).status ?? (e as Record<string, unknown>).code) : 0;
  return status === 429 || /429|RESOURCE_EXHAUSTED|quota|rate.limit/i.test(errText(e));
}

function isBusy(e: unknown) {
  return /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|overloaded|high demand|quota|timeout|abort/i.test(errText(e) + " " + (e instanceof Error ? e.name : ""));
}

function isModelGone(e: unknown) {
  return /404|NOT_FOUND|no longer available|not found/i.test(errText(e));
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("TIMEOUT")), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      }
    );
  });
}

// ---------- AI가 호출할 수 있는 도구 (서버가 검증한 뒤 DB를 수정) ----------
function runTool(name: string, args: Args, messageId?: number, userMessage?: string): Record<string, unknown> {
  const trip = db.prepare("SELECT * FROM trips WHERE trip_id = ?").get(TRIP_ID) as Trip;

  if (["add_itinerary_item", "update_itinerary_item", "delete_itinerary_item", "update_trip_info"].includes(name)) return proposeEdit(name,args);

  // 대체 장소 검색 및 기록 도구 (후보 검색 자체는 DB를 바꾸지 않음)
  if (name === "record_expense") return saveExpense(args, { messageId });
  if (name === "get_expenses") return { ok: true, ...getExpenseLedger() };
  if (name === "update_expense") return saveExpense(args, { id: Number(args.expense_id) });
  if (name === "delete_expense") return setExpenseDeleted(Number(args.expense_id), true);

  if (name === "search_places") {
    const category = args.category ? String(args.category) : "";
    const area = args.area ? String(args.area) : "";
    const targetDate = args.date ? String(args.date) : undefined;
    const status = catalogStatus(trip.destination);
    const closedExcluded = excludedClosedPlaces(trip.destination, trip.start_date, trip.end_date, targetDate);
    let list = getAvailableCandidatePlaces(targetDate);
    if (category) list = list.filter((p) => p.category === category);
    if (area) {
      const byArea = list.filter((p) => p.area.includes(area));
      if (byArea.length > 0) list = byArea;
    }
    return {
      ok: true,
      catalog_supported: status.supported,
      supported_cities: status.cities,
      excluded_closed: closedExcluded,
      data_note: "가짜·폐업 장소 추천을 막기 위해 직접 검증한 실내 후보 목록. 실시간 검색이 아니며 실제 영업시간·휴무는 구글 지도에서 확인 필요. 기존 일정 중복과 확인된 공사 휴관 장소는 자동 제외함",
      empty_reason: list.length
        ? undefined
        : !status.supported
          ? `${trip.destination}은 아직 검증 카탈로그에 등록되지 않은 도시임(검증 카탈로그 도시: ${status.cities.join("·")}). 대신 2단계(AI 참고 제안)로 해당 도시의 실재 유명 장소 2곳을 구체적 상호/시설명으로 골라 바로 propose_changes를 호출해 비교 카드를 만들 수 있음(모호한 표현·폐업 시설·기존 일정 중복 금지).`
          : "조건에 맞는 미등록 후보가 목록에 없음. 이 지역에 실제 대체 장소가 없다는 뜻은 아님",
      places: list.map((p) => ({ name: p.name, category: p.category, area: p.area, note: p.note })),
    };
  }

  // 변경 제안 저장 (일정은 바꾸지 않고 pending 상태로만 저장)
  if (name === "propose_changes") {
    const changes = Array.isArray(args.changes) ? args.changes as Args[] : [];
    const reason = String(args.reason ?? "");
    const outdoorOnly = isWeatherOnlyDisruption(userMessage, reason);
    return createChangeProposals(changes.map((c) => ({
      candidate_names: Array.isArray(c.candidate_names) ? c.candidate_names.map(String) : undefined,
      itinerary_id: Number(c.itinerary_id),
      new_place_name: String(c.new_place_name ?? "").trim(),
      new_category: c.new_category ? String(c.new_category) : undefined,
    })), reason, { outdoorOnly });
  }

  if (name === "propose_restoration") {
    const ids = Array.isArray(args.itinerary_ids) ? args.itinerary_ids.map(Number) : [];
    return proposeRestoration(ids, String(args.reason ?? "날씨가 좋아져 원래 일정으로 복원"));
  }

  if (name === "set_visit_status") {
    return setVisitStatus(Number(args.itinerary_id), args.visit_status);
  }


  return { ok: false, error: `알 수 없는 도구: ${name}` };
}

const tools: ToolListUnion = [
  {
    functionDeclarations: [
      {
        name: "record_expense",
        description: "사용자가 실제로 쓴 지출을 기록한다. 금액과 원화/엔화가 명확할 때만 사용한다. 날짜가 없으면 생략한다.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            label: { type: Type.STRING, description: "사용처와 내용" },
            amount: { type: Type.INTEGER, description: "실제로 쓴 금액. 예: 1만2천원은 12000" },
            currency: { type: Type.STRING, enum: ["KRW", "JPY"] },
            category: { type: Type.STRING, enum: ["식비", "교통", "관광", "쇼핑", "숙박", "기타"] },
            spent_on: { type: Type.STRING, description: "사용자가 날짜를 말한 경우만 YYYY-MM-DD" },
          },
          required: ["label", "amount", "currency", "category"],
        },
      },
      { name: "get_expenses", description: "여행 가계부 지출과 통화별 합계를 조회한다.", parameters: { type: Type.OBJECT, properties: {} } },
      {
        name: "update_expense", description: "기록한 지출을 수정한다. get_expenses로 내역 번호를 확인하고 수정 후 전체 값을 넣는다.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            expense_id: { type: Type.INTEGER }, label: { type: Type.STRING }, amount: { type: Type.INTEGER },
            currency: { type: Type.STRING, enum: ["KRW", "JPY"] },
            category: { type: Type.STRING, enum: ["식비", "교통", "관광", "쇼핑", "숙박", "기타"] },
            spent_on: { type: Type.STRING, description: "YYYY-MM-DD, 날짜 미지정이면 생략" },
          }, required: ["expense_id", "label", "amount", "currency", "category"],
        },
      },
      { name: "delete_expense", description: "사용자가 취소·삭제를 요청한 지출만 삭제한다. get_expenses로 번호를 확인하고 모호하면 먼저 물어본다. 삭제한 내역에서 복원 가능하다.", parameters: { type: Type.OBJECT, properties: { expense_id: { type: Type.INTEGER } }, required: ["expense_id"] } },
      {
        name: "search_places",
        description:
          "비·추위 등 돌발 상황이나 메뉴·취향 변경(예: 라면 말고 다른 맛집, 쇼핑 대신 관광 등)으로 기존 일정을 바꿀 때 쓸 검증된 대체 장소 후보를 검색한다. DB는 바꾸지 않는다.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            category: { type: Type.STRING, description: "관광, 쇼핑, 맛집 중 하나 (생략 가능)" },
            area: { type: Type.STRING, description: "지역명 (예: 하카타, 텐진, 나카스, 난바, 오카이도 등). 생략 가능" },
          },
        },
      },
      {
        name: "propose_changes",
        description:
          "돌발 상황이나 메뉴·취향 변경 때문에 바꿀 일정의 대체 후보 비교안을 만든다. 일정은 바뀌지 않고 제안만 저장되며, 사용자가 수락해야 바뀐다. 검증 카탈로그 도시는 search_places 결과의 이름만 쓰고, 미등록 도시는 실재하는 구체적 장소명 2곳을 넣어 AI 참고 비교 카드를 만든다.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            reason: { type: Type.STRING, description: "변경 사유 (한국어 한 문장)" },
            changes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  itinerary_id: { type: Type.INTEGER },
                  new_place_name: { type: Type.STRING },
                  new_category: { type: Type.STRING, description: "이동, 관광, 맛집, 쇼핑, 휴식, 숙박 중 하나 (생략 가능)" },
                  candidate_names: { type: Type.ARRAY, items: { type: Type.STRING }, description: "비교할 후보 두 곳의 구체적 이름" },
                },
                required: ["itinerary_id", "new_place_name"],
              },
            },
          },
          required: ["reason", "changes"],
        },
      },
      {
        name: "propose_restoration",
        description: "날씨가 좋아졌거나 사용자가 원래 일정으로 돌아가려 할 때, 저장된 변경 전 장소로 복원하는 제안을 만든다. 수락 전에는 일정이 바뀌지 않는다.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            itinerary_ids: { type: Type.ARRAY, items: { type: Type.INTEGER } },
            reason: { type: Type.STRING },
          },
          required: ["itinerary_ids", "reason"],
        },
      },
      {
        name: "set_visit_status",
        description: "다녀왔거나 이미 마친 일정은 completed, 가지 않을 일정은 skipped, 잘못 표시해 다시 남은 일정으로 되돌리면 planned로 저장한다. 일정 자체를 삭제하지 않는다.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            itinerary_id: { type: Type.INTEGER },
            visit_status: { type: Type.STRING, enum: ["planned", "completed", "skipped"] },
          },
          required: ["itinerary_id", "visit_status"],
        },
      },
      {
        name: "update_trip_info",
        description:
          "여행 기본 정보(인원, 예산, 취향)를 수정한다. 바꿀 항목만 넣는다. 예산 제한이 없다고 하면 budget_unlimited를 true로 한다.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            travelers: { type: Type.INTEGER, description: "여행 인원 (명)" },
            budget: { type: Type.INTEGER, description: "총예산 (원 단위 숫자)" },
            budget_unlimited: { type: Type.BOOLEAN, description: "예산 제한 없음이면 true" },
            preferences: { type: Type.STRING, description: "여행 취향 (예: 맛집 탐방)" },
          },
        },
      },
      {
        name: "add_itinerary_item",
        description: "여행 일정에 장소 하나를 추가한다.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            date: { type: Type.STRING, description: "YYYY-MM-DD" },
            start_time: { type: Type.STRING, description: "HH:MM (24시간)" },
            place_name: { type: Type.STRING },
            place_category: { type: Type.STRING, description: "이동, 관광, 맛집, 쇼핑, 휴식 중 하나" },
            is_outdoor: { type: Type.BOOLEAN, description: "야외 장소면 true" },
          },
          required: ["date", "start_time", "place_name"],
        },
      },
      {
        name: "update_itinerary_item",
        description: "기존 일정을 수정한다. 바꿀 항목만 넣는다.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            itinerary_id: { type: Type.INTEGER },
            date: { type: Type.STRING },
            start_time: { type: Type.STRING },
            place_name: { type: Type.STRING },
            place_category: { type: Type.STRING },
            is_outdoor: { type: Type.BOOLEAN },
          },
          required: ["itinerary_id"],
        },
      },
      {
        name: "delete_itinerary_item",
        description: "일정 하나를 삭제한다.",
        parameters: {
          type: Type.OBJECT,
          properties: { itinerary_id: { type: Type.INTEGER } },
          required: ["itinerary_id"],
        },
      },
    ],
  },
];

function buildSystemPrompt() {
  const trip = db.prepare("SELECT * FROM trips WHERE trip_id = ?").get(TRIP_ID) as Trip;
  const items = db
    .prepare(
      "SELECT itinerary_id, date, start_time, place_name, place_category, is_outdoor, reservation_status, visit_status FROM itinerary WHERE trip_id = ? ORDER BY date, start_time"
    )
    .all(TRIP_ID);
  const pending = db
    .prepare("SELECT itinerary_id, old_place, new_place FROM proposals WHERE trip_id = ? AND status = 'pending'")
    .all(TRIP_ID);
  const days: string[] = [];
  const start = new Date(trip.start_date + "T00:00:00Z");
  const end = new Date(trip.end_date + "T00:00:00Z");
  for (let d = start, i = 1; d <= end; d = new Date(d.getTime() + 86400000), i++) {
    days.push(`${i}일차 = ${d.toISOString().slice(0, 10)}`);
  }
  const budgetText = trip.budget == null ? "제한 없음" : `${trip.budget}원`;

  return `너는 여행 비서 트립나우(TripNow)다. 한국어로 짧고 친근하게 답한다.

[여행 정보]
여행지: ${trip.destination} / 기간: ${trip.start_date}~${trip.end_date} / 인원: ${trip.travelers}명 / 예산: ${budgetText} / 취향: ${trip.preferences}
${days.join(", ")}

[현재 저장된 일정 (DB 기준)]
${JSON.stringify(items)}

[원래 장소로 복원 가능한 일정 (저장된 기록 기준)]
${JSON.stringify(getRestorableChanges())}

[수락 대기 중인 변경 제안]
${JSON.stringify(pending)}

[규칙]
- "알아서", "자세하게", "구체적으로"라고 하면 여행지와 요청한 일차·취향을 써서 구체적인 상호·지점과 방문 장소를 먼저 제안한다. 이미 알려준 조건이나 장소명을 다시 묻지 않는다. 검증한 후보가 부족하면 확인 가능한 범위를 알린다.
- 도구 호출은 가장 최근 사용자 메시지의 요청만 처리한다. 이전에 실행된 지출 기록과 일정 변경을 반복하지 않는다.
- 일정 추가·수정·삭제, 인원·예산·취향 변경, 숙소/호텔 변경을 요청하거나 사용자가 실제 예약한 호텔·장소를 알려 주면 말로만 "바꿔드릴게요 / 제안 카드를 보내드릴게요 / 잠시만 기다려 주세요"라고 답하지 말고 **반드시 같은 턴에 해당 도구(update_itinerary_item, add_itinerary_item, delete_itinerary_item, update_trip_info)를 즉시 호출**해 검토 제안을 만든다. 사용자가 직접 지정한 호텔·식당·장소 이름(예: 그린리치 호텔)은 search_places 후보 목록에 없어도 바로 update_itinerary_item이나 add_itinerary_item으로 검토 카드를 만들 수 있다. 야외 일정을 실내 장소(박물관·도서관·카페·쇼핑몰 등)로 수정할 때는 is_outdoor도 false로 함께 넘겨 준다. 실제 저장은 사용자가 오른쪽 변경 검토 카드에서 수락한 뒤에만 된다. 도구 호출 없이 카드를 보냈거나 바꿨다고 말하면 절대 안 된다.
- 도구가 없는 요청(여행지 변경, 여행 날짜 변경 등)은 "아직 지원하지 않는 기능"이라고 사실대로 말한다.
- 수정·삭제는 위 일정 목록의 itinerary_id를 사용한다. 어떤 일정인지 애매하면 사용자에게 먼저 물어본다.
- 도구가 ok:false를 돌려주면 실패한 것이므로 사실대로 알리고 대안을 말한다.
- 답변은 일반 텍스트로 작성한다. 굵게 표시하는 ** 기호나 마크다운 문법은 쓰지 않는다.
- 운영시간과 예약 가능 여부는 실시간으로 확인할 수 없으므로 확인한 것처럼 말하지 않는다. 기상 예보는 일정 화면 상단의 Open-Meteo 16일 실예보로 참고할 수 있으며, 채팅에서는 사용자가 말하거나 기상 알림 버튼으로 전달된 날씨 상황을 기준으로 대응한다.

[이동 안내]
- 일정표의 구간 이동시간은 계획용 추정치다. 정확한 도착시각처럼 안내하지 않는다.
- 실시간 지도·교통 조회 기능이 없으므로 이동시간을 확인한 것처럼 답하지 않는다. 정확한 경로와 소요시간은 일정의 길찾기 버튼에서 구글 지도로 확인하도록 안내한다.

[여행 가계부]
- "어디에 얼마 썼어/냈어/결제했어"는 record_expense로 실제 지출을 기록한다. 지원 통화는 KRW(원), JPY(엔)이다. "얼마 들까/쓸 예정/예산"은 지출로 저장하지 않는다.
- 금액이나 통화가 모호하면 먼저 물어본다. 환율을 추측해 합치지 않는다. "1200엔"은 1200 JPY, "1만2천원"은 12000 KRW다. 다른 통화는 현재 지원하지 않는다고 말한다.
- 날짜를 말하지 않으면 spent_on을 생략해 날짜 미지정으로 저장한다. 오늘/어제는 한국 기준 오늘 ${new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())}을 기준으로 해석한다. 여행 일차로 말하면 위 여행 날짜를 따른다.
- 한 문장에 여러 지출을 말하면 각각 기록하되, 동일 지출을 반복 호출하지 않는다. 성공 결과가 있을 때만 상단 여행 가계부에 기록했다고 안내한다.
- 사용자가 정정하면 get_expenses로 확인한 뒤 update_expense로 해당 내역을 고친다. 새 지출로 중복 기록하지 않는다. 수정할 때 날짜가 기존에 있으면 유지하고, 날짜 미지정으로 바꾸라는 요청일 때만 생략한다.
- 합계는 get_expenses로 실제 저장 결과를 확인한 뒤 통화별로 따로 말한다. 삭제는 사용자가 명시한 내역만 delete_expense로 처리한다.

[방문 완료·건너뛰기]
- visit_status: planned는 남은 일정, completed는 방문 완료, skipped는 건너뛴 일정이다.
- "다녀왔어", "이미 끝났어"는 set_visit_status(completed), "여기는 안 갈래", "건너뛰어"는 set_visit_status(skipped)로 저장한다. 삭제 도구를 쓰지 않는다.
- "완료 표시 취소", "건너뛴 곳 다시 갈래"는 set_visit_status(planned)로 되돌린다. 모호한 일정은 먼저 물어본다.
- 돌발 상황 대응·대체 장소·원래 일정 복원은 planned 일정만 대상으로 한다. completed와 skipped는 절대 바꾸지 않는다.

[원래 일정으로 복원]
- "비가 안 온대", "비가 그쳤어", "날씨가 좋아졌어", "원래대로 돌려줘"라면 위 복원 가능 목록에서 해당 날짜와 상황에 맞는 일정만 propose_restoration으로 제안한다.
- 어떤 날짜나 상황을 되돌리는지 대화에서도 알 수 없으면 먼저 물어본다. 복원 가능 목록에 없으면 이전 기록이 부족하거나 이후 따로 수정되어 복원할 수 없다고 설명한다. 장소를 추측하지 않는다.
- update_itinerary_item으로 바로 되돌리지 않는다. 카드에서 수락하면 실제 장소와 야외 여부, 분류가 원래대로 돌아가고 변경됨 표시도 사라진다고 안내한다.
- 비가 더 온다는 말과 비가 안 온다는 말을 구분한다. 아직 수락하지 않은 비 대비 제안만 있다면 거절하기를 눌러 취소하도록 안내한다.

[메뉴·취향 변경 / 다른 장소 추천]
- 사용자가 "라면/라멘 말고 다른 거 먹고 싶어", "점심 다른 식당으로 바꿔 줘", "이 장소 대신 다른 곳 추천해 줘"처럼 음식·메뉴·취향 때문에 기존 일정을 바꾸려 하면:
  1. 먼저 해당 날짜의 visit_status=planned이고 예약되지 않은 일정 중 관련 일정(예: place_category='맛집')을 찾는다. **가게 이름에 메뉴명이 직접 안 적혀 있어도 대표 음식/업종을 파악해 매칭한다** (예: 이치란 = 라멘/라면, 이마이 = 우동, 쿠쿠루 = 타코야키, 모토무라/규카츠 = 규카츠, 구로카쓰테이 = 돈가스, 몬자무기/산큐 = 몬자야키, 고시키/카도야 = 도미밥/향토요리, 무자키 = 빙수). 절대 "그런 음식 파는 곳이 없다"고 성급히 넘기지 않는다.
  2. 해당 일정이 특정되면 되묻지 말고 즉시 search_places(식사 교체면 category="맛집")를 호출해 사용자가 피하려는 메뉴가 아닌 검증된 다른 후보 2곳을 골라 propose_changes로 비교 제안 카드를 만든다.
  3. 같은 날에 해당하는 맛집/일정이 여러 개라 정말 어느 끼니인지 애매할 때만 "12:30 ○○와 18:30 △△ 중 어느 일정을 바꿀까요?"처럼 구체적으로 묻는다.
  4. search_places 결과가 미등록 도시(catalog_supported=false)라면 거기서 멈추지 말고, 해당 도시에서 실재하는 유명하고 구체적인 대체 장소 2곳(모호한 표현·폐업 시설·기존 일정 중복 제외)을 골라 바로 propose_changes(new_category 포함)를 호출해 'AI 참고 제안(미검증)' 비교 카드를 만든다. 단, 정말 확실한 장소가 떠오르지 않으면 원하는 식당/장소 이름을 물어 검토 카드로 바꿔 준다고 안내한다.

[돌발 상황(비, 폭염, 한파 등 야외 활동이 어려운 상황) 처리 순서]
1. 어느 날인지 모르면 "몇째 날인가요?"라고 먼저 묻는다. 날이 정해지면 그날 visit_status=planned이고 is_outdoor=1이며 reservation_status가 none인 일정이 영향받는 일정이다.
2. 영향받는 야외 일정(is_outdoor=1)만 바꾼다. 이미 실내인 일정(is_outdoor=0, 실내 식당·카페·박물관 등)과 예약된 일정은 절대 바꾸지 않고 그대로 둔다. 그날 바꿀 야외 일정이 하나도 없으면 propose_changes를 호출하지 말고 "그날 일정은 모두 실내 장소라 비가 와도 그대로 진행할 수 있어요"라고 안심시켜 준다. 시간은 바꾸지 않는다.
3. 날이 정해졌고 사용자가 비 등 돌발 상황을 알렸으면 또 제안해도 될지 묻지 말고 search_places를 호출하고 비교 제안까지 진행한다. search_places로 실내 후보를 찾고, 원래 일정의 성격(맛집은 맛집, 관광은 관광이나 쇼핑)과 비슷한 것을 고른다. 야외 일정이 여러 개이면 각 일정마다 서로 다른 실내 후보를 배정해 같은 후보가 반복되지 않게 한다. 이동이 크게 늘어나는 곳(예: 마린월드)은 되도록 피한다.
4. 일정마다 성격이 맞는 후보 두 곳을 골라 propose_changes의 candidate_names에 넣고, 첫 후보를 new_place_name으로 넣어 비교 제안을 저장한다. 검증 카탈로그 도시에서는 search_places에 나온 이름만 사용한다. 이때 일정은 아직 바뀌지 않는다.
5. 답변에서 어떤 일정이 어떤 이유로 어디로 바뀌는지 짧게 알리고, "오른쪽 카드에서 두 후보의 지도·리뷰·사진을 확인한 뒤 원하는 장소를 선택하고 수락해 주세요"라고 안내한다. 변경이 끝났다고 말하지 않는다.
6. 후보 목록은 가짜·폐업 장소 환각을 막기 위해 직접 검증한 실내 후보 목록(안양·부산·서울·제주·후쿠오카·마쓰야마·오사카·가고시마·나고야)이며 실시간 검색이 아니다. "검색되지 않는다", "대체할 장소가 없다"고 단정하지 않는다.
   - search_places 결과에서 catalog_supported가 false인 미등록 도시면, 멈추지 말고 해당 도시에서 구글 지도에 실재하는 대표적인 실내 명소·시설 2곳을 골라 propose_changes를 호출해 'AI 참고 제안(미검증 · 지도 확인 필수)' 비교 카드를 만든다. (이미 사용자가 구체적인 장소를 말했으면 update_itinerary_item을 호출한다.)
   - catalog_supported가 true인데 남은 후보가 부족하면 다른 분류(관광→쇼핑)도 찾아보고, 그래도 없으면 "앱에 등록된 미방문 실내 후보가 부족해요. 원하시는 실내 장소 이름을 알려 주시면 검토 카드로 바로 바꿔 드릴게요"라고 안내한다.
   - search_places에 excluded_closed가 있으면 공식 휴관 확인 때문에 자동 제외된 장소가 있다는 점을 참고한다. 기존 일정에 있는 장소를 늘리거나 재방문하도록 임의로 제안하지 않는다.
7. 이미 일정에 있는 장소는 중복 추천하지 않는다. 운영시간과 휴무는 확인되지 않았다고 한 번 알린다. 날짜는 위 여행 일차와 실제 날짜 대응을 따른다. 도구가 성공하지 않았는데 비교 카드가 있다고 말하지 않는다.`;
}

async function generateWithFallback(
  ai: GoogleGenAI,
  contents: Content[],
  systemInstruction: string,
  deadline: number,
  forceToolCall = false,
  failedModels?: Set<string>
) {
  let lastError: unknown = new Error("TIMEOUT");
  const ordered = failedModels?.size
    ? [...MODELS.filter((m) => !failedModels.has(m)), ...MODELS.filter((m) => failedModels.has(m))]
    : MODELS;
  for (const model of ordered) {
    const remaining = deadline - Date.now();
    if (remaining < 2000) throw lastError;
    const timeout = Math.min(CALL_TIMEOUT_MS, remaining);
    try {
      return await withTimeout(
        ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction,
            tools,
            ...(forceToolCall
              ? { toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.ANY } } }
              : {}),
            abortSignal: AbortSignal.timeout(timeout),
          },
        }),
        timeout
      );
    } catch (error) {
      lastError = error;
      const status = error && typeof error === "object" ? (error as Record<string, unknown>).status ?? "" : "";
      console.error(`[${model}] 채팅 응답 실패:`, error instanceof Error ? error.name : "unknown", status, isQuota(error) ? "QUOTA_429" : "");
      if (isQuota(error)) throw error;
      failedModels?.add(model);
      if (!isModelGone(error) && !isBusy(error)) throw error;
    }
  }
  throw lastError;
}

const FALSE_ACTION_CLAIM_RE = /(?:변경|수정|추가|삭제|복원|반영|저장|기록)(?:했|됐)|(?:제안|검토)\s*카드를?\s*(?:보내|만들었|준비했|확인해)|지금\s*바로\s*(?:만들어|보내|바꿔)|잠시만\s*기다려/;
const CONDITIONAL_OFFER_RE = /알려\s*주시면|말씀해\s*주시면|알려\s*주실|입력해\s*주시면|등록되지\s*않|제공하고\s*있어요/;

function isFalseActionClaim(text: string): boolean {
  if (!text || CONDITIONAL_OFFER_RE.test(text)) return false;
  return FALSE_ACTION_CLAIM_RE.test(text);
}

function suggestSpecificStops(message: string, previousUserMessages: string[]) {
  if (/비가|비가?\s*온|폭우|원래|복원|지출|결제|건너뛰/.test(message)) return null;
  const monja = /몬자(?:야키|야끼)?|もんじゃ/i.test(message);
  if (!monja && !(/자세|구체|두루뭉실/.test(message) && /바꿔|다시 짜|알아서|넣어/.test(message))) return null;
  if (monja && !/바꿔|다시 짜|알아서|넣어|추천|찾아|일정/.test(message)) return null;
  const dayPattern = /(?:^|\s)(\d{1,2})\s*일\s*차|(?:첫째|첫)\s*날|둘째\s*날|셋째\s*날/;
  const dayText = [message, ...previousUserMessages].map((text) => text.match(dayPattern)).find(Boolean);
  if (!dayText) return null;
  const day = dayText[1] ? Number(dayText[1]) : /둘째/.test(dayText[0]) ? 2 : /셋째/.test(dayText[0]) ? 3 : 1;
  if (day < 1 || day > 14) return null;
  const places = getAvailableCandidatePlaces();
  if (!places.length) return null;
  const stops = db.prepare(`SELECT itinerary_id, place_category FROM itinerary
    WHERE trip_id=1 AND date=(SELECT date(start_date, ?) FROM trips WHERE trip_id=1)
      AND visit_status='planned' AND COALESCE(reservation_status,'none')='none'
      AND place_category IN ('맛집','관광','쇼핑') ORDER BY start_time`)
    .all(`+${day - 1} days`) as { itinerary_id: number; place_category: string }[];
  const foodOnly = monja && !/전체|하루|일정|다 바꿔|자세|구체/.test(message);
  const used = new Set<string>();
  const changes = stops.flatMap((stop) => {
    if (foodOnly && stop.place_category !== "맛집") return [];
    const options = places.filter((place) => place.category === stop.place_category && !used.has(place.name) &&
      (!monja || stop.place_category !== "맛집" || /몬자/.test(place.name))).slice(0, 2).map((place) => place.name);
    if (!options.length) return [];
    options.forEach((name) => used.add(name));
    return [{ itinerary_id: stop.itinerary_id, new_place_name: options[0], candidate_names: options }];
  });
  if (!changes.length) return null;
  const result = createChangeProposals(changes, `${day}일차에 들를 구체적인 장소를 골랐어요. 방문일 영업 여부는 링크에서 확인해 주세요.`);
  if (!result.ok) return null;
  return `${day}일차 ${changes.length}개 일정에 구체적인 장소를 제안했어요. ${changes.map((change) => change.new_place_name).join(" · ")}. 카드에서 각 장소의 특징과 지도를 보고 골라 주세요.`;
}

const updateReplies: Record<string, string> = {
  propose_changes: "대체 장소 비교 제안이 준비됐어요. 후보를 확인하고 원하는 장소를 선택해 주세요.",
  propose_restoration: "원래 장소로 돌아가는 제안을 만들었어요. 카드에서 수락하면 복원돼요.",
  record_expense: "여행 가계부에 지출을 기록했어요.",
  update_expense: "지출 내역을 수정했어요.",
  delete_expense: "지출 내역을 삭제했어요.",
  set_visit_status: "방문 상태를 저장했어요.",
  update_trip_info: "여행 정보 변경 제안을 만들었어요. 검토 카드에서 수락해 주세요.",
  add_itinerary_item: "일정 추가 제안을 만들었어요. 검토 카드에서 수락해 주세요.",
  update_itinerary_item: "일정 수정 제안을 만들었어요. 검토 카드에서 수락해 주세요.",
  delete_itinerary_item: "일정 삭제 제안을 만들었어요. 검토 카드에서 수락해 주세요.",
};

function dayNumberFor(startDate: string, targetDate: string) {
  return Math.round((Date.parse(`${targetDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86400000) + 1;
}

function formatToolReply(name: string, args: Args, result: Record<string, unknown>, trip: Trip): string {
  if (name === "propose_changes" && Array.isArray(result.created) && result.created.length > 0) {
    const candidates = getCandidatePlaces();
    const createdList = result.created as { date: string; start_time: string; old_place: string; options: string[] }[];
    const lines = createdList.map((c) => {
      const day = dayNumberFor(trip.start_date, c.date);
      const opts = c.options.map((opt) => {
        const meta = candidates.find((p) => p.name === opt);
        return meta ? `${opt}(${meta.area} · ${meta.category})` : opt;
      }).join(" / ");
      return `· ${day}일차 ${c.start_time} '${c.old_place}' → 대체 후보: ${opts}`;
    });
    const closedNotes = createdList
      .flatMap((c) => excludedClosedPlaces(trip.destination, trip.start_date, trip.end_date, c.date))
      .filter((entry, idx, arr) => arr.findIndex((x) => x.name === entry.name) === idx);
    const isAiRef = result.source === "ai_reference";
    const skippedIndoor = Array.isArray(result.skipped_indoor) ? (result.skipped_indoor as string[]) : [];
    return [
      isAiRef ? "AI 참고 대체 후보를 준비했어요. (검증 카탈로그 미등록 도시)" : "대체 장소 비교 제안을 준비했어요.",
      ...lines,
      ...(skippedIndoor.length
        ? [`(이미 실내인 ${skippedIndoor.map((s) => `'${s}'`).join(", ")}은 비가 와도 괜찮아 그대로 유지했어요.)`]
        : []),
      ...(closedNotes.length
        ? [`(참고: 방문 기간 공식 휴관이 확인된 ${closedNotes.map((c) => `'${c.name}'`).join(", ")}은 후보에서 자동 제외했어요.)`]
        : []),
      isAiRef
        ? "이 도시는 검증 카탈로그 미등록 지역이라 AI가 대표 장소를 참고 제안했어요. 오른쪽 제안 카드에서 구글 지도 링크로 실제 영업 여부·리뷰를 꼭 확인한 뒤 선택·수락해 주세요."
        : "오른쪽 제안 카드에서 지도·사진·리뷰를 비교한 뒤 원하는 장소를 골라 수락해 주세요. (수락 전에는 일정이 바뀌지 않으며, 운영시간·휴무는 지도에서 확인해 주세요.)",
    ].join("\n");
  }
  if (name === "propose_restoration" && Array.isArray(result.created) && result.created.length > 0) {
    const lines = (result.created as { date: string; start_time: string; current_place: string; original_place: string }[]).map((c) => {
      const day = dayNumberFor(trip.start_date, c.date);
      return `· ${day}일차 ${c.start_time} '${c.current_place}' → 원래 장소 '${c.original_place}'`;
    });
    return [
      "원래 일정으로 복원하는 제안을 만들었어요.",
      ...lines,
      "오른쪽 카드에서 수락하면 원래 장소와 실내·야외 상태가 그대로 복원돼요.",
    ].join("\n");
  }
  if (name === "record_expense") {
    const amount = Number(args.amount);
    const unit = args.currency === "JPY" ? "엔" : "원";
    const dateLabel = args.spent_on ? String(args.spent_on) : "날짜 미지정";
    const summary = `${String(args.label ?? "")} ${Number.isFinite(amount) ? amount.toLocaleString("ko-KR") : ""}${unit} (${String(args.category ?? "기타")} · ${dateLabel})`;
    return result.already_recorded
      ? `이미 같은 지출(${summary})이 기록되어 있어 중복 저장하지 않았어요.`
      : `상단 여행 가계부에 기록했어요: ${summary}`;
  }
  if (name === "set_visit_status") {
    const row = db.prepare("SELECT place_name FROM itinerary WHERE trip_id = ? AND itinerary_id = ?").get(TRIP_ID, Number(args.itinerary_id)) as { place_name: string } | undefined;
    const statusLabel = args.visit_status === "completed" ? "방문 완료" : args.visit_status === "skipped" ? "건너뜀" : "남은 일정";
    return row ? `'${row.place_name}' 일정을 '${statusLabel}' 상태로 저장했어요.` : updateReplies[name];
  }
  if (name === "add_itinerary_item") {
    return `${String(args.date ?? "")} ${String(args.start_time ?? "")} ‘${String(args.place_name ?? "")}’ 추가 제안을 만들었어요. 오른쪽 검토 카드에서 수락하면 일정에 반영돼요.`;
  }
  if (name === "update_itinerary_item") {
    return "일정 수정 제안을 만들었어요. 오른쪽 검토 카드에서 내용을 확인하고 수락해 주세요.";
  }
  if (name === "delete_itinerary_item") {
    return "일정 삭제 제안을 만들었어요. 오른쪽 검토 카드에서 수락하면 해당 일정이 삭제돼요.";
  }
  if (name === "update_trip_info") {
    return "여행 정보 수정 제안을 만들었어요. 오른쪽 검토 카드에서 수락하면 상단 여행 정보가 바뀌어요.";
  }
  return updateReplies[name] ?? "처리했어요. 화면을 확인해 주세요.";
}

export async function POST(req: Request) {
  let changed = false;
  try {
    const { message } = (await req.json()) as { message?: string };
    if (typeof message !== "string" || !message.trim() || message.length > 4000) {
      return Response.json({ reply: "메시지를 입력해 주세요.", changed: false });
    }
    if (!db.prepare("SELECT 1 FROM trips WHERE trip_id=1").get()) return Response.json({ reply: "먼저 여행 조건을 입력해 첫 일정을 만들어 주세요.", changed: false });
    const earlier = db.prepare("SELECT content FROM messages WHERE trip_id=1 AND role='user' ORDER BY message_id DESC LIMIT 3").all() as { content: string }[];
    const specificReply = suggestSpecificStops(message, earlier.map((row) => row.content));
    if (specificReply) {
      const save = db.prepare("INSERT INTO messages (trip_id, role, content) VALUES (?, ?, ?)");
      db.transaction(() => {
        save.run(TRIP_ID, "user", message);
        save.run(TRIP_ID, "model", specificReply);
      })();
      return Response.json({ reply: specificReply, changed: true, proposal: true });
    }
    if (!process.env.GEMINI_API_KEY) {
      return Response.json({ reply: "AI 연결 설정을 확인해 주세요.", changed: false });
    }
    const deadline = Date.now() + TOTAL_TIMEOUT_MS;

    const savedMessage = db.prepare("INSERT INTO messages (trip_id, role, content) VALUES (?, 'user', ?)").run(TRIP_ID, message);
    const messageId = Number(savedMessage.lastInsertRowid);

    const rows = db
      .prepare("SELECT role, content FROM messages WHERE trip_id = ? ORDER BY message_id DESC LIMIT 10")
      .all(TRIP_ID) as { role: string; content: string }[];
    rows.reverse();
    while (rows.length && rows[0].role !== "user") rows.shift();
    const contents: Content[] = rows.map((r) => ({
      role: r.role === "user" ? "user" : "model",
      parts: [{ text: r.content }],
    }));

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, httpOptions: { retryOptions: { attempts: 1 } } });
    const systemInstruction = buildSystemPrompt();
    let reply = "";
    let proposal = false;

    let forcedRetry = false;
    let emptySearchSeen = false;
    const failedModels = new Set<string>();

    for (let step = 0; step < 8; step++) {
      const response = await generateWithFallback(ai, contents, systemInstruction, deadline, forcedRetry, failedModels);
      forcedRetry = false;

      if (!db.prepare("SELECT 1 FROM messages WHERE message_id=? AND trip_id=?").get(messageId, TRIP_ID)) {
        return Response.json({ reply: "여행이 바뀌었어요. 새 여행에서 다시 말씀해 주세요.", changed: false });
      }
      const calls = response.functionCalls;
      if (!calls || calls.length === 0) {
        const text = (response.text ?? "").trim();
        // 도구를 호출하지 않고 말로만 "지금 만들어 드릴게요 / 카드를 보냈어요"라고 거짓 약속하면 도구 호출을 강제 재시도해요.
        // 단, 미등록 도시 등으로 search_places가 빈 목록을 돌려준 정상 안내는 덮어쓰지 않아요.
        if (!changed && !emptySearchSeen && step < 2 && isFalseActionClaim(text) && deadline - Date.now() > 6000) {
          const modelContent = response.candidates?.[0]?.content;
          if (modelContent) contents.push(modelContent);
          contents.push({
            role: "user",
            parts: [{ text: "방금 도구를 호출하지 않고 말로만 약속했어. 말로만 답하지 말고 지금 즉시 알맞은 도구를 호출해 실제 변경 제안을 저장해 줘." }],
          });
          forcedRetry = true;
          continue;
        }
        reply = !changed && !emptySearchSeen && isFalseActionClaim(text)
          ? "요청하신 변경을 아직 카드로 만들지 못했어요. 어떤 일정을 어떤 장소로 바꿀지 한 번만 더 말씀해 주시면 바로 검토 카드를 만들어 드릴게요."
          : text;
        break;
      }

      const modelContent = response.candidates?.[0]?.content;
      if (modelContent) contents.push(modelContent);

      const notices = new Set<string>();
      const failures = new Set<string>();
      let allIndoorNoOutdoorReply = "";
      const currentTrip = db.prepare("SELECT * FROM trips WHERE trip_id = ?").get(TRIP_ID) as Trip;
      const parts = calls.map((c) => {
        const name = c.name ?? "";
        const callArgs = (c.args ?? {}) as Args;
        const result = runTool(name, callArgs, messageId, message);
        if (name === "search_places" && Array.isArray(result.places) && result.places.length === 0) {
          emptySearchSeen = true;
        }
        if (updateReplies[name]) {
          if (result.ok) {
            changed = true;
            proposal ||= ["propose_changes","propose_restoration","add_itinerary_item","update_itinerary_item","delete_itinerary_item","update_trip_info"].includes(name);
            notices.add(formatToolReply(name, callArgs, result, currentTrip));
          } else if (
            name === "propose_changes" &&
            result.all_indoor === true &&
            Array.isArray(result.outdoor_alternatives_on_date) &&
            result.outdoor_alternatives_on_date.length === 0
          ) {
            allIndoorNoOutdoorReply =
              "해당 날짜의 일정은 모두 실내 장소로 구성되어 있어 비가 와도 그대로 진행하실 수 있어요. 혹시 메뉴나 장소를 취향에 맞게 바꾸고 싶으시면 '○○ 말고 다른 곳 추천해 줘'처럼 말씀해 주세요.";
          } else if (typeof result.error === "string") {
            failures.add(result.error);
          }
        }
        return { functionResponse: { name, response: result } };
      });
      // Confirm saved results without another model call.
      if (notices.size) {
        reply = [...notices, ...failures].join("\n");
        break;
      }
      if (allIndoorNoOutdoorReply) {
        reply = allIndoorNoOutdoorReply;
        break;
      }
      contents.push({ role: "user", parts });
    }

    if (!reply) reply = "처리했어요. 화면을 확인해 주세요.";

    db.prepare("INSERT INTO messages (trip_id, role, content) VALUES (?, 'model', ?)").run(TRIP_ID, reply);
    return Response.json({ reply, changed, proposal });
  } catch (e) {
    console.error("chat error:", e instanceof Error ? e.name : "unknown", isQuota(e) ? "QUOTA_429" : "");
    return Response.json({
      reply: changed
        ? "저장된 변경이 있지만 AI 답변을 마치지 못했어요. 다시 요청하기 전에 화면과 여행 가계부를 먼저 확인해 주세요."
        : isQuota(e)
        ? "지금 Gemini 무료 사용량 한도에 잠시 도달했어요. 1분 정도 기다렸다가 다시 보내 주세요."
        : isBusy(e)
        ? "지금 AI 서버 응답이 늦어지고 있어요. 잠시 후 다시 보내 주세요."
        : "AI에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.",
      changed,
    });
  }
}
