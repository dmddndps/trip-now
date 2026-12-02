export type DayWeather = {
  date: string;
  code: number;
  icon: string;
  label: string;
  tempMin: number;
  tempMax: number;
  precipProb: number;
  precipSum: number;
  outdoorAlert: boolean;
  alertKind: "rain" | "snow" | null;
};

export type WeatherLookupResult = {
  ok: boolean;
  source: "Open-Meteo";
  locationLabel: string;
  days: Record<string, DayWeather>;
  outOfRange: boolean;
};

type Coords = { lat: number; lon: number; label: string; tz: string };

const KNOWN_COORDS: { pattern: RegExp; coords: Coords }[] = [
  // 일본 주요 도시
  { pattern: /마[쓰츠]야마|松山|matsuyama/i, coords: { lat: 33.8392, lon: 132.7657, label: "마쓰야마", tz: "Asia/Tokyo" } },
  { pattern: /후쿠오카|福岡|fukuoka/i, coords: { lat: 33.5902, lon: 130.4017, label: "후쿠오카", tz: "Asia/Tokyo" } },
  { pattern: /오사카|大阪|osaka/i, coords: { lat: 34.6937, lon: 135.5023, label: "오사카", tz: "Asia/Tokyo" } },
  { pattern: /가고시마|鹿児島|kagoshima/i, coords: { lat: 31.5966, lon: 130.5571, label: "가고시마", tz: "Asia/Tokyo" } },
  { pattern: /나고야|名古屋|nagoya/i, coords: { lat: 35.1815, lon: 136.9066, label: "나고야", tz: "Asia/Tokyo" } },
  { pattern: /도쿄|東京|tokyo/i, coords: { lat: 35.6762, lon: 139.6503, label: "도쿄", tz: "Asia/Tokyo" } },
  { pattern: /교토|京都|kyoto/i, coords: { lat: 35.0116, lon: 135.7681, label: "교토", tz: "Asia/Tokyo" } },
  { pattern: /삿포로|札幌|sapporo/i, coords: { lat: 43.0618, lon: 141.3545, label: "삿포로", tz: "Asia/Tokyo" } },
  { pattern: /오키나와|나하|沖縄|okinawa/i, coords: { lat: 26.2124, lon: 127.6809, label: "오키나와", tz: "Asia/Tokyo" } },
  // 국내 주요 도시
  { pattern: /서울|seoul/i, coords: { lat: 37.5665, lon: 126.978, label: "서울", tz: "Asia/Seoul" } },
  { pattern: /부산|busan/i, coords: { lat: 35.1796, lon: 129.0756, label: "부산", tz: "Asia/Seoul" } },
  { pattern: /제주|jeju/i, coords: { lat: 33.4996, lon: 126.5312, label: "제주", tz: "Asia/Seoul" } },
  { pattern: /파주|paju/i, coords: { lat: 37.7599, lon: 126.7802, label: "파주", tz: "Asia/Seoul" } },
  { pattern: /안양|anyang/i, coords: { lat: 37.3943, lon: 126.9568, label: "안양", tz: "Asia/Seoul" } },
  { pattern: /수원|suwon/i, coords: { lat: 37.2636, lon: 127.0286, label: "수원", tz: "Asia/Seoul" } },
  { pattern: /인천|incheon/i, coords: { lat: 37.4563, lon: 126.7052, label: "인천", tz: "Asia/Seoul" } },
  { pattern: /강릉|gangneung/i, coords: { lat: 37.7519, lon: 128.8761, label: "강릉", tz: "Asia/Seoul" } },
  { pattern: /속초|sokcho/i, coords: { lat: 38.207, lon: 128.5918, label: "속초", tz: "Asia/Seoul" } },
  { pattern: /경주|gyeongju/i, coords: { lat: 35.8562, lon: 129.2247, label: "경주", tz: "Asia/Seoul" } },
  { pattern: /여수|yeosu/i, coords: { lat: 34.7604, lon: 127.6622, label: "여수", tz: "Asia/Seoul" } },
  { pattern: /전주|jeonju/i, coords: { lat: 35.8242, lon: 127.148, label: "전주", tz: "Asia/Seoul" } },
];

export function describeWmoCode(code: number, precipProb: number, precipSum: number): {
  icon: string;
  label: string;
  outdoorAlert: boolean;
  alertKind: "rain" | "snow" | null;
} {
  const isSnow = (code >= 71 && code <= 77) || code === 85 || code === 86;
  const isStorm = code >= 95 && code <= 99;
  const isRainCode = (code >= 51 && code <= 67) || (code >= 80 && code <= 82);
  const isRainLikely = precipProb >= 60 || (precipProb >= 50 && precipSum >= 1.0);

  if (isStorm) return { icon: "⛈️", label: "소나기·천둥", outdoorAlert: true, alertKind: "rain" };
  if (isSnow) return { icon: "🌨️", label: "눈 예보", outdoorAlert: true, alertKind: "snow" };
  if (isRainCode) return { icon: "🌧️", label: code <= 57 ? "이슬비" : "비 예보", outdoorAlert: true, alertKind: "rain" };
  if (isRainLikely) return { icon: "🌦️", label: "비 가능성 높음", outdoorAlert: true, alertKind: "rain" };
  if (code === 0) return { icon: "☀️", label: "맑음", outdoorAlert: false, alertKind: null };
  if (code === 1 || code === 2) return { icon: "🌤️", label: "구름 조금", outdoorAlert: false, alertKind: null };
  if (code === 3) return { icon: "☁️", label: "흐림", outdoorAlert: false, alertKind: null };
  if (code === 45 || code === 48) return { icon: "🌫️", label: "안개", outdoorAlert: false, alertKind: null };
  return { icon: "🌤️", label: "구름", outdoorAlert: false, alertKind: null };
}

const FORECAST_CACHE_TTL_MS = 30 * 60 * 1000;
const forecastCache = new Map<string, { expiresAt: number; data: Record<string, DayWeather>; label: string }>();

async function resolveCoords(destination: string): Promise<Coords | null> {
  const trimmed = destination.trim();
  const known = KNOWN_COORDS.find((entry) => entry.pattern.test(trimmed));
  if (known) return known.coords;

  try {
    const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
    url.search = new URLSearchParams({ name: trimmed, count: "1", language: "ko", format: "json" }).toString();
    const res = await fetch(url.toString(), { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return null;
    const data = (await res.json()) as { results?: { latitude: number; longitude: number; name: string; timezone?: string }[] };
    const top = data.results?.[0];
    if (!top) return null;
    return { lat: top.latitude, lon: top.longitude, label: top.name, tz: top.timezone ?? "auto" };
  } catch {
    return null;
  }
}

export async function getTripWeather(destination: string, dates: string[]): Promise<WeatherLookupResult> {
  const coords = await resolveCoords(destination);
  if (!coords || !dates.length) {
    return { ok: false, source: "Open-Meteo", locationLabel: destination, days: {}, outOfRange: false };
  }

  const cacheKey = `${coords.lat.toFixed(2)},${coords.lon.toFixed(2)}`;
  let allDays: Record<string, DayWeather> | null = null;
  const cached = forecastCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    allDays = cached.data;
  } else {
    try {
      const url = new URL("https://api.open-meteo.com/v1/forecast");
      url.search = new URLSearchParams({
        latitude: String(coords.lat),
        longitude: String(coords.lon),
        daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum",
        forecast_days: "16",
        timezone: coords.tz,
      }).toString();

      const res = await fetch(url.toString(), { signal: AbortSignal.timeout(3500) });
      if (!res.ok) {
        return { ok: false, source: "Open-Meteo", locationLabel: coords.label, days: {}, outOfRange: false };
      }
      const json = (await res.json()) as {
        daily?: {
          time?: string[];
          weather_code?: number[];
          temperature_2m_max?: number[];
          temperature_2m_min?: number[];
          precipitation_probability_max?: (number | null)[];
          precipitation_sum?: (number | null)[];
        };
      };
      const daily = json.daily;
      if (!daily?.time?.length) {
        return { ok: false, source: "Open-Meteo", locationLabel: coords.label, days: {}, outOfRange: false };
      }

      const parsed: Record<string, DayWeather> = {};
      for (let i = 0; i < daily.time.length; i++) {
        const date = daily.time[i];
        const code = Number(daily.weather_code?.[i] ?? 0);
        const tempMax = Math.round(Number(daily.temperature_2m_max?.[i] ?? 0));
        const tempMin = Math.round(Number(daily.temperature_2m_min?.[i] ?? 0));
        const precipProb = Math.round(Number(daily.precipitation_probability_max?.[i] ?? 0));
        const precipSum = Number((daily.precipitation_sum?.[i] ?? 0).toFixed(1));
        const meta = describeWmoCode(code, precipProb, precipSum);
        parsed[date] = { date, code, tempMin, tempMax, precipProb, precipSum, ...meta };
      }
      forecastCache.set(cacheKey, { expiresAt: Date.now() + FORECAST_CACHE_TTL_MS, data: parsed, label: coords.label });
      allDays = parsed;
    } catch {
      return { ok: false, source: "Open-Meteo", locationLabel: coords.label, days: {}, outOfRange: false };
    }
  }

  const matched: Record<string, DayWeather> = {};
  for (const d of dates) {
    if (allDays[d]) matched[d] = allDays[d];
  }

  return {
    ok: true,
    source: "Open-Meteo",
    locationLabel: coords.label,
    days: matched,
    outOfRange: Object.keys(matched).length === 0,
  };
}
