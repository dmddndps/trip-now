import Database from "better-sqlite3";
import path from "path";

const db = new Database(path.join(process.cwd(), "trip-rescue.db"), { timeout: 10000 });

db.exec(`
  PRAGMA busy_timeout = 10000;
  CREATE TABLE IF NOT EXISTS trips (
    trip_id INTEGER PRIMARY KEY AUTOINCREMENT,
    destination TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    budget INTEGER,
    travelers INTEGER,
    preferences TEXT,
    plan_source TEXT DEFAULT 'manual',
    source_url TEXT
  );

  CREATE TABLE IF NOT EXISTS itinerary (
    itinerary_id INTEGER PRIMARY KEY AUTOINCREMENT,
    trip_id INTEGER NOT NULL,
    date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT,
    place_name TEXT NOT NULL,
    place_category TEXT,
    is_outdoor INTEGER DEFAULT 0,
    reservation_status TEXT DEFAULT 'none',
    schedule_status TEXT DEFAULT 'normal',
    visit_status TEXT NOT NULL DEFAULT 'planned',
    source_seconds INTEGER,
    source_evidence TEXT,
    time_origin TEXT DEFAULT 'suggested',
    travel_from TEXT,
    travel_minutes INTEGER,
    travel_to TEXT,
    FOREIGN KEY (trip_id) REFERENCES trips(trip_id)
  );

  CREATE TABLE IF NOT EXISTS proposals (
    proposal_id INTEGER PRIMARY KEY AUTOINCREMENT,
    trip_id INTEGER NOT NULL,
    itinerary_id INTEGER NOT NULL,
    old_place TEXT NOT NULL,
    old_category TEXT,
    old_is_outdoor INTEGER,
    old_schedule_status TEXT,
    new_place TEXT NOT NULL,
    new_category TEXT,
    new_is_outdoor INTEGER DEFAULT 0,
    reason TEXT,
    restore_of INTEGER,
    options_json TEXT,
    source TEXT NOT NULL DEFAULT 'curated',
    status TEXT DEFAULT 'pending'
  );

  CREATE TABLE IF NOT EXISTS messages (
    message_id INTEGER PRIMARY KEY AUTOINCREMENT,
    trip_id INTEGER NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS expenses (
    expense_id INTEGER PRIMARY KEY AUTOINCREMENT,
    trip_id INTEGER NOT NULL,
    label TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK (amount > 0),
    currency TEXT NOT NULL CHECK (currency IN ('KRW', 'JPY')),
    category TEXT NOT NULL,
    spent_on TEXT,
    source_key TEXT UNIQUE,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    deleted_at TEXT,
    FOREIGN KEY (trip_id) REFERENCES trips(trip_id)
  );

  CREATE TABLE IF NOT EXISTS trip_archives (
    archive_id INTEGER PRIMARY KEY AUTOINCREMENT,
    archived_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    snapshot_json TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS trip_drafts (
    draft_id TEXT PRIMARY KEY,
    input_json TEXT NOT NULL,
    plan_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

`);

// 이미 만들어진 DB에 새 컬럼이 없으면 추가해요 (빌드 시 다중 워커 동시 초기화 안전 처리)
function addColumnIfMissing(table: string, column: string, def: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === column)) {
    try {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${def}`);
    } catch (error) {
      if (!(error instanceof Error) || !/duplicate column name/i.test(error.message)) {
        throw error;
      }
    }
  }
}
addColumnIfMissing("proposals", "new_is_outdoor", "INTEGER DEFAULT 0");
addColumnIfMissing("proposals", "old_category", "TEXT");
addColumnIfMissing("proposals", "old_is_outdoor", "INTEGER");
addColumnIfMissing("proposals", "old_schedule_status", "TEXT");
addColumnIfMissing("proposals", "restore_of", "INTEGER");
addColumnIfMissing("proposals", "options_json", "TEXT");
addColumnIfMissing("proposals", "source", "TEXT NOT NULL DEFAULT 'curated'");
addColumnIfMissing("itinerary", "visit_status", "TEXT NOT NULL DEFAULT 'planned'");
addColumnIfMissing("trips", "plan_source", "TEXT DEFAULT 'manual'");
addColumnIfMissing("trips", "source_url", "TEXT");
addColumnIfMissing("itinerary", "source_seconds", "INTEGER");
addColumnIfMissing("itinerary", "source_evidence", "TEXT");
addColumnIfMissing("itinerary", "time_origin", "TEXT DEFAULT 'suggested'");

addColumnIfMissing("itinerary", "travel_from", "TEXT");
addColumnIfMissing("itinerary", "travel_minutes", "INTEGER");

addColumnIfMissing("itinerary", "travel_to", "TEXT");

export default db;

// 검토 대기 변경은 실제 일정과 분리해 저장해요.
db.exec(`CREATE TABLE IF NOT EXISTS pending_edits (
  edit_id INTEGER PRIMARY KEY AUTOINCREMENT,
  trip_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  target_id INTEGER,
  before_json TEXT,
  changes_json TEXT NOT NULL,
  trip_snapshot TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
)`);
