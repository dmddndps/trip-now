import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import Database from "better-sqlite3";

const nodeRequire = createRequire(import.meta.url);
const testDirectory = path.dirname(fileURLToPath(import.meta.url));

// 실제 여행 DB와 Gemini API를 건드리지 않고 같은 서버 코드를 실행해요.
function load(file, overrides = {}) {
  const filename = path.join(testDirectory, "..", file);
  const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText;
  const loaded = { exports: {} };
  vm.runInThisContext(`(function(require,module,exports,process){${source}\n})`, { filename })(
    (name) => overrides[name] ?? nodeRequire(name), loaded, loaded.exports, overrides.process ?? process,
  );
  return loaded.exports;
}

function candidatesFor(db) {
  const places = load("lib/places.ts");
  return load("lib/trip-places.ts", {
    "@/lib/db": { __esModule: true, default: db },
    "@/lib/places": places,
  });
}

function setup() {
  const db = new Database(":memory:");
  function MemoryDatabase() { return db; }
  load("lib/db.ts", { "better-sqlite3": MemoryDatabase });
  // 실제 앱에는 기본 여행을 넣지 않고, 기존 기능 검사용 자료만 여기에서 준비해요.
  db.prepare("INSERT INTO trips (trip_id,destination,start_date,end_date,budget,travelers,preferences) VALUES (1,?,?,?,?,?,?)").run("후쿠오카", "2027-01-15", "2027-01-17", 600000, 2, "맛집 탐방");
  const seed = db.prepare("INSERT INTO itinerary (trip_id,date,start_time,place_name,place_category,is_outdoor) VALUES (1,'2027-01-15',?,?,?,?)");
  seed.run("09:00", "하카타역 출발", "이동", 0);
  seed.run("11:00", "다자이후 텐만구", "관광", 1);
  seed.run("13:30", "점심 · 우메가에 모치", "맛집", 0);
  seed.run("15:00", "오호리 공원", "야외", 1);
  seed.run("18:00", "나카스 야타이 저녁", "맛집", 1);
  const places = load("lib/places.ts");
  const api = load("lib/proposals.ts", {
    "@/lib/db": { __esModule: true, default: db },
    "@/lib/places": places,
    "@/lib/trip-places": candidatesFor(db),
  });
  return { db, api, places };
}

function accept(api, db, pickIndex = 0) {
  const pending = db.prepare("SELECT * FROM proposals WHERE status='pending' ORDER BY proposal_id").all();
  const selections = {};
  for (const p of pending) {
    if (p.restore_of === null && p.options_json) {
      const opts = JSON.parse(p.options_json);
      selections[String(p.proposal_id)] = opts[pickIndex] ?? opts[0];
    }
  }
  return api.resolveProposals("accept", selections, pending.map((p) => p.proposal_id));
}

function onboardingSetup() {
  const db = new Database(":memory:");
  function MemoryDatabase() { return db; }
  load("lib/db.ts", { "better-sqlite3": MemoryDatabase });
  const places = load("lib/places.ts");
  const travel = load("lib/travel-time.ts");
  const plans = load("lib/trip-plan.ts", {
    "@/lib/db": { __esModule: true, default: db },
    "@/lib/places": places,
    "@/lib/travel-time": travel,
  });
  const input = plans.validateTripInput({
    destination: "부산", start_date: "2027-02-01", end_date: "2027-02-02",
    travelers: 2, budget: 400000, preferences: "바다 산책", mode: "ai",
  });
  const raw = {
    understood: true,
    source_days: 2,
    summary: "부산 1박 2일 일정",
    notes: [],
    items: [
      { day: 1, start_time: "10:00", place_name: "해운대 해수욕장", category: "관광", is_outdoor: true, source_seconds: -1, evidence: "", time_origin: "suggested" },
      { day: 2, start_time: "10:00", place_name: "감천문화마을", category: "관광", is_outdoor: true, source_seconds: -1, evidence: "", time_origin: "suggested" },
    ],
  };
  return { db, plans, input, raw };
}

test("마쓰야마 비 대응은 기존 장소를 제외하고 새 실내 후보 비교 → 수락 → 복원까지 연결", async () => {
  const { db, api } = setup();
  db.prepare("UPDATE trips SET destination='마쓰야마'").run();
  db.prepare("DELETE FROM itinerary").run();
  const insert = db.prepare("INSERT INTO itinerary(trip_id,date,start_time,place_name,place_category,is_outdoor) VALUES(1,'2027-01-16',?,?,?,?)");
  const target = Number(insert.run("10:00", "이시테지", "관광", 1).lastInsertRowid);
  insert.run("13:00", "에히메현 미술관", "관광", 0);
  insert.run("15:00", "미츠코시 마쓰야마점", "쇼핑", 0);
  assert.equal(candidatesFor(db).getAvailableCandidatePlaces().some((p) => p.name === "마쓰야마 미쓰코시"), false);
  assert.equal(api.createChangeProposals([{ itinerary_id: target, new_place_name: "미츠코시 마쓰야마점" }], "비").ok, false);
  assert.equal(api.createChangeProposals([{ itinerary_id: target, new_place_name: "마쓰야마 미쓰코시" }], "비").ok, false);

  // 별칭으로도 미등록 실내 후보를 안전하게 매칭할 수 있는지 확인
  const aliasCheck = api.createChangeProposals([{ itinerary_id: target, new_place_name: "사카노우에노쿠모 박물관" }], "비");
  assert.equal(aliasCheck.ok, true);
  assert.equal(aliasCheck.created[0].options[0], "사카노우에노쿠모 뮤지엄");
  assert.equal(aliasCheck.created[0].options.length, 2);

  const info = load("lib/place-info.ts", { "./places": load("lib/places.ts") }).getPlaceInfo("사카노우에노쿠모 뮤지엄", "마쓰야마");
  assert.match(new URL(info.mapsUrl).searchParams.get("query"), /坂の上の雲ミュージアム/);
  assert.match(info.sourceUrl, /sakanouenokumomuseum/);

  let step = 0;
  const functionResult = (name, args) => {
    const call = { name, args };
    return { functionCalls: [call], candidates: [{ content: { role: "model", parts: [{ functionCall: call }] } }] };
  };
  class FakeAI {
    models = {
      generateContent: async ({ contents }) => {
        if (step++ === 0) return functionResult("search_places", { category: "관광" });
        if (step === 2) {
          const result = contents.at(-1).parts[0].functionResponse.response;
          assert.equal(result.places.some((p) => p.name === "에히메현 미술관"), false);
          assert.equal(result.places.some((p) => p.name === "후쿠오카 아시아 미술관"), false);
          assert.ok(result.places.length >= 2);
          return functionResult("propose_changes", {
            changes: [{ itinerary_id: target, new_place_name: result.places[0].name, candidate_names: result.places.slice(0, 2).map((p) => p.name) }],
            reason: "둘째 날 비 대비",
          });
        }
        assert.equal(contents.at(-1).parts[0].functionResponse.response.ok, true);
        return { text: "둘째 날 실내 대체 장소를 비교해 주세요." };
      },
    };
  }
  const chat = load("app/api/chat/route.ts", {
    "@google/genai": { ...nodeRequire("@google/genai"), GoogleGenAI: FakeAI },
    "@/lib/db": { __esModule: true, default: db },
    "@/lib/edits": load("lib/edits.ts", { "@/lib/db": { __esModule: true, default: db } }),
    "@/lib/places": load("lib/places.ts"),
    "@/lib/trip-places": candidatesFor(db),
    "@/lib/proposals": api,
    "@/lib/expenses": load("lib/expenses.ts", { "@/lib/db": { __esModule: true, default: db } }),
    "@/lib/visit-status": load("lib/visit-status.ts", { "@/lib/db": { __esModule: true, default: db } }),
    process: { env: { GEMINI_API_KEY: "test-placeholder" } },
  });
  const body = await (await chat.POST(new Request("http://localhost/api/chat", { method: "POST", body: JSON.stringify({ message: "둘째날에 비온대" }) }))).json();
  assert.equal(body.changed, true);
  assert.equal(body.proposal, true);
  assert.match(body.reply, /이시테지/);
  // 수락 전에는 실제 일정이 바뀌지 않아야 함
  assert.equal(db.prepare("SELECT place_name FROM itinerary WHERE itinerary_id=?").get(target).place_name, "이시테지");
  const pending = db.prepare("SELECT * FROM proposals WHERE status='pending'").get();
  const options = JSON.parse(pending.options_json);
  assert.equal(options.length, 2);

  // 두 번째 후보 선택 수락 -> 선택한 후보만 반영
  assert.equal(accept(api, db, 1).applied, 1);
  const changedRow = db.prepare("SELECT place_name, is_outdoor, schedule_status FROM itinerary WHERE itinerary_id=?").get(target);
  assert.equal(changedRow.place_name, options[1]);
  assert.equal(changedRow.is_outdoor, 0);
  assert.equal(changedRow.schedule_status, "changed");

  // 복원 제안 및 수락 -> 원래 장소·야외·normal 상태 복귀
  const restoreProp = api.proposeRestoration([target], "비가 그쳐 원래 일정 복원");
  assert.equal(restoreProp.ok, true);
  assert.equal(db.prepare("SELECT place_name FROM itinerary WHERE itinerary_id=?").get(target).place_name, options[1]);
  assert.equal(accept(api, db).applied, 1);
  const restoredRow = db.prepare("SELECT place_name, is_outdoor, schedule_status FROM itinerary WHERE itinerary_id=?").get(target);
  assert.equal(restoredRow.place_name, "이시테지");
  assert.equal(restoredRow.is_outdoor, 1);
  assert.equal(restoredRow.schedule_status, "normal");
  db.close();
});

test("방문 완료·건너뛴 일정은 대체 제안과 복원에서 보호됨", () => {
  const { db, api } = setup();
  const visitStatus = load("lib/visit-status.ts", { "@/lib/db": { __esModule: true, default: db } });
  const target = db.prepare("SELECT itinerary_id FROM itinerary WHERE place_name='오호리 공원'").get().itinerary_id;
  assert.equal(visitStatus.setVisitStatus(target, "completed").ok, true);
  assert.equal(api.createChangeProposals([{ itinerary_id: target, new_place_name: "후쿠오카 아시아 미술관" }], "비").ok, false);
  assert.equal(visitStatus.setVisitStatus(target, "skipped").ok, true);
  assert.equal(api.createChangeProposals([{ itinerary_id: target, new_place_name: "후쿠오카 아시아 미술관" }], "비").ok, false);
  db.close();
});

test("두루뭉실한 장소명은 광역·모호 표현으로 감지됨", () => {
  const { isBroadPlaceName } = load("lib/places.ts");
  assert.equal(isBroadPlaceName("난바에서 밥 먹기", "오사카"), true);
  assert.equal(isBroadPlaceName("근처 식당", "오사카"), true);
  assert.equal(isBroadPlaceName("쇼핑하기", "마쓰야마"), true);
  assert.equal(isBroadPlaceName("사카노우에노쿠모 뮤지엄", "마쓰야마"), false);
  assert.equal(isBroadPlaceName("몬자무기 난바점", "오사카"), false);
});

test("새 일정에 이동 여유를 확보하고 장소가 바뀌면 이전 구간 추정을 숨김", () => {
  const { db, plans, input, raw } = onboardingSetup();
  const first = raw.items[0];
  raw.items.splice(1, 0, { ...first, start_time: "10:15", place_name: "동백섬", travel_minutes: 20 });
  const plan = plans.validatePlan(raw, input);
  const [previous, next, tomorrow] = plan.items;
  assert.equal(next.start_time, "10:50");
  assert.equal(tomorrow.start_time, "10:00");
  assert.equal(tomorrow.travel_minutes, undefined);
  const { travelTime } = load("lib/travel-time.ts");
  assert.equal(travelTime(previous, next).minutes, 20);
  assert.equal(travelTime(previous, { ...next, place_name: "센텀시티" }), null);
  assert.equal(travelTime({ ...previous, place_name: "광안리" }, next), null);
  db.close();
});

test("가계부 재전송 시 중복 기록 방지 및 삭제·복원 동작", () => {
  const { db } = setup();
  const expenses = load("lib/expenses.ts", { "@/lib/db": { __esModule: true, default: db } });
  const first = expenses.saveExpense({ label: "이치란 라멘", amount: 1200, currency: "JPY", category: "식비" }, { sourceKey: "req-12345678" });
  const dup = expenses.saveExpense({ label: "이치란 라멘", amount: 1200, currency: "JPY", category: "식비" }, { sourceKey: "req-12345678" });
  assert.equal(first.ok, true);
  assert.equal(dup.ok, true);
  assert.equal(dup.already_recorded, true);
  assert.equal(expenses.getExpenseLedger().entries.length, 1);
  assert.equal(expenses.setExpenseDeleted(first.expense_id, true).ok, true);
  assert.equal(expenses.getExpenseLedger().entries.length, 0);
  assert.equal(expenses.setExpenseDeleted(first.expense_id, false).ok, true);
  assert.equal(expenses.getExpenseLedger().entries.length, 1);
  db.close();
});

test("가고시마 휴관 기간 장소 제외 및 일반 변경 제안(pending_edits) 수락·거절", () => {
  const { db } = setup();
  db.prepare("UPDATE trips SET destination='가고시마', start_date='2027-01-13', end_date='2027-01-16'").run();
  const available = candidatesFor(db).getAvailableCandidatePlaces("2027-01-14");
  assert.equal(available.some((p) => p.name === "유신 후루사토관"), false);
  assert.ok(available.some((p) => p.name === "이오월드 가고시마 수족관"));

  const edits = load("lib/edits.ts", { "@/lib/db": { __esModule: true, default: db } });
  const prop = edits.proposeEdit("update_trip_info", { travelers: 4 });
  assert.equal(prop.ok, true);
  assert.equal(db.prepare("SELECT travelers FROM trips WHERE trip_id=1").get().travelers, 2);
  assert.equal(edits.resolveEdit(prop.edit_id, "accept").ok, true);
  assert.equal(db.prepare("SELECT travelers FROM trips WHERE trip_id=1").get().travelers, 4);
  db.close();
});

test("AI 일정 검증은 오타 정규화·폐업 시설·버스 노선·공사 휴관 장소를 자동 교정·차단함", () => {
  const { db, plans } = onboardingSetup();
  const kagoshimaInput = plans.validateTripInput({
    destination: "가고시마", start_date: "2027-01-08", end_date: "2027-01-09",
    travelers: 2, budget: null, preferences: "관광 명소, 맛집 탐방", mode: "ai",
  });
  const raw = {
    understood: true,
    source_days: 2,
    summary: "가고시마 1박 2일",
    notes: [],
    items: [
      { day: 1, start_time: "10:00", place_name: "센가인", category: "관광", is_outdoor: true, source_seconds: -1, evidence: "", time_origin: "suggested" },
      { day: 1, start_time: "13:00", place_name: "돌핀 포트", category: "맛집", is_outdoor: false, source_seconds: -1, evidence: "", time_origin: "suggested" },
      { day: 2, start_time: "10:00", place_name: "가고시마 시티 뷰", category: "관광", is_outdoor: true, source_seconds: -1, evidence: "", time_origin: "suggested" },
      { day: 2, start_time: "14:00", place_name: "유신 후루사토관", category: "관광", is_outdoor: false, source_seconds: -1, evidence: "", time_origin: "suggested" },
    ],
  };
  const plan = plans.validatePlan(raw, kagoshimaInput);
  assert.equal(plan.items[0].place_name, "센간엔");
  assert.equal(plan.items.some((it) => /돌핀|시티\s*뷰|유신\s*후루사토관/.test(it.place_name)), false);
  assert.ok(plan.notes.some((n) => n.includes("돌핀 포트")));
  assert.ok(plan.notes.some((n) => n.includes("유신 후루사토관")));

  // 미등록 도시에서도 버스 노선은 관광지로 통과 불가
  const tokyoInput = plans.validateTripInput({
    destination: "도쿄", start_date: "2027-01-08", end_date: "2027-01-08",
    travelers: 2, budget: null, preferences: "관광", mode: "ai",
  });
  assert.throws(
    () => plans.validatePlan({
      understood: true, source_days: 1, summary: "도쿄", notes: [],
      items: [{ day: 1, start_time: "10:00", place_name: "도쿄 시티 뷰 버스", category: "관광", is_outdoor: true, source_seconds: -1, evidence: "", time_origin: "suggested" }],
    }, tokyoInput),
    /교통수단/
  );
  db.close();
});

test("가고시마 비 대응 채팅 응답은 공식 휴관 자동 제외 사실을 함께 안내하고 미등록 도시는 투명하게 안내", async () => {
  const { db, api } = setup();
  db.prepare("UPDATE trips SET destination='가고시마', start_date='2027-01-13', end_date='2027-01-14'").run();
  db.prepare("DELETE FROM itinerary").run();
  const target = Number(db.prepare("INSERT INTO itinerary(trip_id,date,start_time,place_name,place_category,is_outdoor) VALUES(1,'2027-01-13','10:00','센간엔','관광',1)").run().lastInsertRowid);

  let step = 0;
  const fn = (name, args) => ({ functionCalls: [{ name, args }], candidates: [{ content: { role: "model", parts: [{ functionCall: { name, args } }] } }] });
  class FakeAI {
    models = {
      generateContent: async ({ contents }) => {
        if (step++ === 0) return fn("search_places", { category: "관광", date: "2027-01-13" });
        const resp = contents.at(-1).parts[0].functionResponse.response;
        assert.equal(resp.catalog_supported, true);
        assert.ok(resp.excluded_closed.some((c) => c.name === "유신 후루사토관"));
        return fn("propose_changes", {
          changes: [{ itinerary_id: target, new_place_name: resp.places[0].name, candidate_names: resp.places.slice(0, 2).map((p) => p.name) }],
          reason: "첫째 날 비 대비",
        });
      },
    };
  }
  const chat = load("app/api/chat/route.ts", {
    "@google/genai": { ...nodeRequire("@google/genai"), GoogleGenAI: FakeAI },
    "@/lib/db": { __esModule: true, default: db },
    "@/lib/edits": load("lib/edits.ts", { "@/lib/db": { __esModule: true, default: db } }),
    "@/lib/places": load("lib/places.ts"),
    "@/lib/trip-places": candidatesFor(db),
    "@/lib/proposals": api,
    "@/lib/expenses": load("lib/expenses.ts", { "@/lib/db": { __esModule: true, default: db } }),
    "@/lib/visit-status": load("lib/visit-status.ts", { "@/lib/db": { __esModule: true, default: db } }),
    process: { env: { GEMINI_API_KEY: "test-placeholder" } },
  });
  const body = await (await chat.POST(new Request("http://localhost/api/chat", { method: "POST", body: JSON.stringify({ message: "첫째 날 비가 온대" }) }))).json();
  assert.equal(body.changed, true);
  assert.match(body.reply, /유신 후루사토관/);
  assert.match(body.reply, /자동 제외/);

  // 미등록 도시(파주)에서 search_places가 빈 목록을 돌려줄 때 정상 조건부 안내 문구가 덮어씌워지지 않아야 함
  db.prepare("UPDATE trips SET destination='파주', start_date='2026-12-01', end_date='2026-12-02'").run();
  db.prepare("DELETE FROM itinerary").run();
  db.prepare("INSERT INTO itinerary(trip_id,date,start_time,place_name,place_category,is_outdoor) VALUES(1,'2026-12-01','10:00','임진각 평화누리공원','관광',1)").run();
  let pajuStep = 0;
  class PajuAI {
    models = {
      generateContent: async ({ contents }) => {
        if (pajuStep++ === 0) return fn("search_places", { category: "관광", date: "2026-12-01" });
        const resp = contents.at(-1).parts[0].functionResponse.response;
        assert.equal(resp.catalog_supported, false);
        return { text: "현재 자동 비교 카드는 검증된 후보가 등록된 도시에서 제공하고 있어요. 가고 싶은 실내 장소 이름을 알려 주시면 바로 일정 변경 검토 카드로 만들어 드릴게요." };
      },
    };
  }
  const pajuChat = load("app/api/chat/route.ts", {
    "@google/genai": { ...nodeRequire("@google/genai"), GoogleGenAI: PajuAI },
    "@/lib/db": { __esModule: true, default: db },
    "@/lib/edits": load("lib/edits.ts", { "@/lib/db": { __esModule: true, default: db } }),
    "@/lib/places": load("lib/places.ts"),
    "@/lib/trip-places": candidatesFor(db),
    "@/lib/proposals": api,
    "@/lib/expenses": load("lib/expenses.ts", { "@/lib/db": { __esModule: true, default: db } }),
    "@/lib/visit-status": load("lib/visit-status.ts", { "@/lib/db": { __esModule: true, default: db } }),
    process: { env: { GEMINI_API_KEY: "test-placeholder" } },
  });
  const pajuBody = await (await pajuChat.POST(new Request("http://localhost/api/chat", { method: "POST", body: JSON.stringify({ message: "첫째 날 비가 온대" }) }))).json();
  assert.equal(pajuBody.changed, false);
  assert.match(pajuBody.reply, /검증된 후보가 등록된 도시/);
  assert.doesNotMatch(pajuBody.reply, /1일차 19:00 호텔/);
  db.close();
});

test("기상 예보 코드는 맑음·비·눈·높은 강수확률을 정확히 구분해 야외 알림 여부를 결정함", () => {
  const { describeWmoCode } = load("lib/weather.ts");
  assert.equal(describeWmoCode(0, 10, 0).outdoorAlert, false);
  assert.equal(describeWmoCode(61, 80, 4.2).outdoorAlert, true);
  assert.equal(describeWmoCode(61, 80, 4.2).alertKind, "rain");
  assert.equal(describeWmoCode(73, 70, 2.0).outdoorAlert, true);
  assert.equal(describeWmoCode(73, 70, 2.0).alertKind, "snow");
  assert.equal(describeWmoCode(3, 65, 0.5).outdoorAlert, true);
});

test("안양·부산 검증 카탈로그(1단계) 및 미등록 도시 AI 참고 제안(2단계) 비교·수락·복원 동작", () => {
  const { db, api } = setup();

  // 1단계: 안양(검증 카탈로그 도시) 비 대응
  db.prepare("UPDATE trips SET destination='안양', start_date='2026-12-05', end_date='2026-12-06'").run();
  db.prepare("DELETE FROM itinerary").run();
  const anyangTarget = Number(
    db.prepare("INSERT INTO itinerary(trip_id,date,start_time,place_name,place_category,is_outdoor) VALUES(1,'2026-12-05','11:00','안양예술공원','관광',1)").run().lastInsertRowid
  );
  const anyangProp = api.createChangeProposals(
    [{ itinerary_id: anyangTarget, new_place_name: "안양박물관", candidate_names: ["안양박물관", "김중업건축박물관"] }],
    "비 예보로 실내 전시로 전환"
  );
  assert.equal(anyangProp.ok, true);
  assert.equal(anyangProp.source, "curated");
  assert.equal(accept(api, db, 1).applied, 1);
  assert.equal(db.prepare("SELECT place_name FROM itinerary WHERE itinerary_id=?").get(anyangTarget).place_name, "김중업건축박물관");

  // 1단계: 부산(검증 카탈로그 도시) 맛집 메뉴 교체
  db.prepare("UPDATE trips SET destination='부산', start_date='2026-12-05', end_date='2026-12-06'").run();
  db.prepare("DELETE FROM itinerary").run();
  db.prepare("DELETE FROM proposals").run();
  const busanTarget = Number(
    db.prepare("INSERT INTO itinerary(trip_id,date,start_time,place_name,place_category,is_outdoor) VALUES(1,'2026-12-05','12:30','쌍둥이돼지국밥','맛집',0)").run().lastInsertRowid
  );
  const busanProp = api.createChangeProposals(
    [{ itinerary_id: busanTarget, new_place_name: "초량밀면", candidate_names: ["초량밀면", "이재모피자 본점"] }],
    "국밥 대신 다른 부산 대표 맛집 비교"
  );
  assert.equal(busanProp.ok, true);
  assert.equal(busanProp.source, "curated");
  assert.equal(accept(api, db, 1).applied, 1);
  assert.equal(db.prepare("SELECT place_name FROM itinerary WHERE itinerary_id=?").get(busanTarget).place_name, "이재모피자 본점");

  // 2단계: 미등록 도시(경주) AI 참고 제안 — 모호한 표현은 차단, 구체적 장소는 ai_reference 출처로 수락·복원 가능
  db.prepare("UPDATE trips SET destination='경주', start_date='2026-12-05', end_date='2026-12-06'").run();
  db.prepare("DELETE FROM itinerary").run();
  db.prepare("DELETE FROM proposals").run();
  const gyeongjuTarget = Number(
    db.prepare("INSERT INTO itinerary(trip_id,date,start_time,place_name,place_category,is_outdoor) VALUES(1,'2026-12-05','14:00','불국사','관광',1)").run().lastInsertRowid
  );
  // 모호한 이름은 2단계에서도 차단
  const broadAttempt = api.createChangeProposals(
    [{ itinerary_id: gyeongjuTarget, new_place_name: "근처 식당", candidate_names: ["근처 식당"] }],
    "비 대비"
  );
  assert.equal(broadAttempt.ok, false);

  // 구체적 실재 장소 2곳은 ai_reference로 제안·수락·복원 성공
  const aiRefProp = api.createChangeProposals(
    [{ itinerary_id: gyeongjuTarget, new_place_name: "국립경주박물관", candidate_names: ["국립경주박물관", "경주 솔거미술관"], new_category: "관광" }],
    "비 예보로 실내 박물관·미술관 참고 제안"
  );
  assert.equal(aiRefProp.ok, true);
  assert.equal(aiRefProp.source, "ai_reference");
  const pendingRow = db.prepare("SELECT source, options_json FROM proposals WHERE status='pending'").get();
  assert.equal(pendingRow.source, "ai_reference");
  assert.equal(accept(api, db, 0).applied, 1);
  assert.equal(db.prepare("SELECT place_name, is_outdoor, schedule_status FROM itinerary WHERE itinerary_id=?").get(gyeongjuTarget).place_name, "국립경주박물관");

  // 2단계로 변경한 일정도 원래대로 복원 가능
  assert.equal(api.proposeRestoration([gyeongjuTarget], "비가 그침").ok, true);
  assert.equal(accept(api, db).applied, 1);
  const restored = db.prepare("SELECT place_name, is_outdoor, schedule_status FROM itinerary WHERE itinerary_id=?").get(gyeongjuTarget);
  assert.equal(restored.place_name, "불국사");
  assert.equal(restored.is_outdoor, 1);
  assert.equal(restored.schedule_status, "normal");
  db.close();
});

test("비 소식일 때 실내 일정은 보호하고, 여러 야외 일정에는 같은 후보가 반복되지 않게 자동 분산함", async () => {
  const { db, api } = setup();
  db.prepare("UPDATE trips SET destination='부산', start_date='2026-12-03', end_date='2026-12-05'").run();
  db.prepare("DELETE FROM itinerary").run();
  db.prepare("DELETE FROM proposals").run();

  const insert = db.prepare(
    "INSERT INTO itinerary(trip_id,date,start_time,place_name,place_category,is_outdoor) VALUES(1,?,?,?,?,?)"
  );
  // 2일차: 모두 실내 식당·카페만 있는 날 (실제 발견된 버그 재현)
  const indoor1 = Number(insert.run("2026-12-04", "10:00", "아저씨대구탕", "맛집", 0).lastInsertRowid);
  const indoor2 = Number(insert.run("2026-12-04", "12:00", "모모스커피 마린시티점", "맛집", 0).lastInsertRowid);

  // 1) 비 소식으로 실내 일정만 바꾸려 하면 서버가 차단하고 all_indoor 안내 반환
  assert.equal(api.isWeatherOnlyDisruption("둘째 날 비가 온대", "비가 와서 변경"), true);
  assert.equal(api.isWeatherOnlyDisruption("첫날 국밥 말고 다른 거 먹고 싶어", "메뉴 변경"), false);
  const blockedAllIndoor = api.createChangeProposals(
    [
      { itinerary_id: indoor1, new_place_name: "초량밀면", candidate_names: ["초량밀면", "개금밀면"] },
      { itinerary_id: indoor2, new_place_name: "초량밀면", candidate_names: ["초량밀면", "개금밀면"] },
    ],
    "비가 와서 실내 맛집으로 변경을 제안합니다.",
    { outdoorOnly: true }
  );
  assert.equal(blockedAllIndoor.ok, false);
  assert.equal(blockedAllIndoor.all_indoor, true);
  assert.equal(db.prepare("SELECT COUNT(*) AS cnt FROM proposals WHERE status='pending'").get().cnt, 0);

  // 2) 채팅 API에서 AI가 실내 일정만 잘못 제안해도 안심 안내로 막아줌
  const fn = (name, args) => ({ functionCalls: [{ name, args }], candidates: [{ content: { role: "model", parts: [{ functionCall: { name, args } }] } }] });
  class RainIndoorBugAI {
    models = {
      generateContent: async () =>
        fn("propose_changes", {
          reason: "비가 와서 실내 맛집으로 변경을 제안합니다.",
          changes: [
            { itinerary_id: indoor1, new_place_name: "초량밀면", candidate_names: ["초량밀면", "개금밀면"] },
            { itinerary_id: indoor2, new_place_name: "초량밀면", candidate_names: ["초량밀면", "개금밀면"] },
          ],
        }),
    };
  }
  const chat = load("app/api/chat/route.ts", {
    "@google/genai": { ...nodeRequire("@google/genai"), GoogleGenAI: RainIndoorBugAI },
    "@/lib/db": { __esModule: true, default: db },
    "@/lib/edits": load("lib/edits.ts", { "@/lib/db": { __esModule: true, default: db } }),
    "@/lib/places": load("lib/places.ts"),
    "@/lib/trip-places": candidatesFor(db),
    "@/lib/proposals": api,
    "@/lib/expenses": load("lib/expenses.ts", { "@/lib/db": { __esModule: true, default: db } }),
    "@/lib/visit-status": load("lib/visit-status.ts", { "@/lib/db": { __esModule: true, default: db } }),
    process: { env: { GEMINI_API_KEY: "test-placeholder" } },
  });
  const chatRes = await (
    await chat.POST(new Request("http://localhost/api/chat", { method: "POST", body: JSON.stringify({ message: "둘째 날 비가 온대" }) }))
  ).json();
  assert.equal(chatRes.changed, false);
  assert.match(chatRes.reply, /모두 실내 장소/);

  // 3) 야외 2곳 + 실내 1곳 섞인 날, AI가 똑같은 후보 2곳을 반복 제안해도 실내 1곳은 자동 제외하고 야외 2곳은 서로 다른 후보로 분산
  const outdoor1 = Number(insert.run("2026-12-03", "10:00", "해운대 해수욕장", "관광", 1).lastInsertRowid);
  const outdoor2 = Number(insert.run("2026-12-03", "15:00", "감천문화마을", "관광", 1).lastInsertRowid);
  const indoor3 = Number(insert.run("2026-12-03", "12:30", "쌍둥이돼지국밥", "맛집", 0).lastInsertRowid);
  const mixed = api.createChangeProposals(
    [
      { itinerary_id: outdoor1, new_place_name: "신세계백화점 센텀시티점", candidate_names: ["신세계백화점 센텀시티점", "부산시립미술관"] },
      { itinerary_id: indoor3, new_place_name: "초량밀면", candidate_names: ["초량밀면", "개금밀면"] },
      { itinerary_id: outdoor2, new_place_name: "신세계백화점 센텀시티점", candidate_names: ["신세계백화점 센텀시티점", "부산시립미술관"] },
    ],
    "첫째 날 비 대비 실내 대체",
    { outdoorOnly: true }
  );
  assert.equal(mixed.ok, true);
  assert.equal(mixed.proposed, 2);
  assert.deepEqual(mixed.skipped_indoor, ["쌍둥이돼지국밥"]);
  const opts1 = mixed.created[0].options;
  const opts2 = mixed.created[1].options;
  assert.equal(opts1.length, 2);
  assert.equal(opts2.length, 2);
  // 두 야외 일정에 서로 겹치지 않는 실내 후보 4곳이 배정되어야 함
  assert.equal(new Set([...opts1, ...opts2]).size, 4);
  db.close();
});
