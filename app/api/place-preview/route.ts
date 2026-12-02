import { GoogleGenAI } from "@google/genai";
import { getPlaceInfo } from "@/lib/place-info";

type PreviewPayload = {
  ok: true;
  canonicalName: string;
  imageUrl: string | null;
  imageSource: string | null;
  wikiUrl: string | null;
  summary: string | null;
  summarySource: "curated" | "wikipedia" | "ai" | "fallback";
};

const CACHE_TTL_MS = 60 * 60 * 1000;
const previewCache = new Map<string, { expiresAt: number; data: PreviewPayload }>();

type WikiPage = {
  title?: string;
  extract?: string;
  fullurl?: string;
  missing?: boolean;
  thumbnail?: { source?: string; width?: number; height?: number };
};

function norm(value: string): string {
  return value.replace(/[\s·・.,()（）「」『』\-_]/g, "").toLowerCase();
}

function cleanExtract(text: string): string {
  const normalized = text.replace(/\([^)]*\)/g, (m) => (m.length > 35 ? "" : m)).replace(/\s+/g, " ").trim();
  if (normalized.length <= 240) return normalized;
  const cut = normalized.slice(0, 240);
  const lastPeriod = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("다."), cut.lastIndexOf("。"));
  return lastPeriod > 80 ? cut.slice(0, lastPeriod + 1) : `${cut.trim()}…`;
}

function isGoodImage(url: string | undefined): boolean {
  if (!url) return false;
  if (/\.svg(\?|$)/i.test(url)) return false;
  if (/flag_of|map_of|locator|blank|no_image|icon|logo|symbol|coat_of_arms/i.test(url)) return false;
  return true;
}

// 검색된 위키백과 문서 제목이 실제 장소명과 일치하는지 엄격히 검증 (도시 전체 문서나 엉뚱한 인물 문서 차단)
function titleMatches(pageTitle: string | undefined, expectedTerms: string[], destination: string): boolean {
  if (!pageTitle) return false;
  const titleNorm = norm(pageTitle);
  const destNorm = norm(destination);
  if (!titleNorm) return false;
  // 장소가 도시 자체를 뜻하지 않는데 도시/현 문서가 반환된 경우 차단
  const isGenericRegion = destNorm && (
    titleNorm === destNorm ||
    titleNorm === `${destNorm}현` ||
    titleNorm === `${destNorm}시` ||
    titleNorm === `${destNorm}부` ||
    /^(鹿児島県|鹿児島市|愛媛県|松山市|福岡県|福岡市|大阪府|大阪市)$/.test(pageTitle)
  );
  if (isGenericRegion && !expectedTerms.some((t) => norm(t) === destNorm)) return false;

  return expectedTerms.some((term) => {
    const t = norm(term);
    if (t.length < 2) return false;
    return titleNorm === t || titleNorm.includes(t) || (titleNorm.length >= 2 && t.includes(titleNorm));
  });
}

async function fetchWikiByTitle(lang: "ko" | "ja", exactTitle: string): Promise<WikiPage | null> {
  if (!exactTitle.trim()) return null;
  try {
    const url = new URL(`https://${lang}.wikipedia.org/w/api.php`);
    url.search = new URLSearchParams({
      action: "query",
      format: "json",
      formatversion: "2",
      redirects: "1",
      titles: exactTitle.trim(),
      prop: "pageimages|extracts|info",
      piprop: "thumbnail",
      pithumbsize: "640",
      exintro: "1",
      explaintext: "1",
      exsentences: "3",
      inprop: "url",
    }).toString();

    const response = await fetch(url.toString(), {
      headers: { "User-Agent": "TripNow/1.0 (student-project)" },
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { query?: { pages?: WikiPage[] } };
    const page = data.query?.pages?.[0];
    return page && !page.missing ? page : null;
  } catch {
    return null;
  }
}

async function searchWikipedia(lang: "ko" | "ja", searchQuery: string, expectedTerms: string[], destination: string): Promise<WikiPage | null> {
  if (!searchQuery.trim()) return null;
  try {
    const url = new URL(`https://${lang}.wikipedia.org/w/api.php`);
    url.search = new URLSearchParams({
      action: "query",
      format: "json",
      formatversion: "2",
      generator: "search",
      gsrsearch: searchQuery.trim(),
      gsrlimit: "5",
      prop: "pageimages|extracts|info",
      piprop: "thumbnail",
      pithumbsize: "640",
      exintro: "1",
      explaintext: "1",
      exsentences: "3",
      inprop: "url",
    }).toString();

    const response = await fetch(url.toString(), {
      headers: { "User-Agent": "TripNow/1.0 (student-project)" },
      signal: AbortSignal.timeout(4500),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { query?: { pages?: WikiPage[] } };
    const matching = (data.query?.pages ?? []).filter((p) => !p.missing && titleMatches(p.title, expectedTerms, destination));
    if (!matching.length) return null;
    return matching.find((p) => isGoodImage(p.thumbnail?.source)) ?? matching[0] ?? null;
  } catch {
    return null;
  }
}

async function fetchAiSummary(name: string, destination: string): Promise<string | null> {
  if (!process.env.GEMINI_API_KEY) return null;
  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, httpOptions: { retryOptions: { attempts: 1 } } });
    const response = await ai.models.generateContent({
      model: "gemini-flash-lite-latest",
      contents: `여행지 "${destination}"의 장소 "${name}"에 대해 여행자가 어떤 곳인지 바로 이해할 수 있도록 한국어로 2문장 이내로 소개해 줘.
규칙:
- 확실하지 않은 영업시간, 입장료, 가격, 별점, 예약 가능 여부는 절대 쓰지 마.
- 장소 이름이 약간 오타라면(예: 센가인 → 센간엔) 자연스럽게 실제 장소를 기준으로 설명해 줘.
- 마크다운 기호 없이 일반 문장만 출력해 줘.
- 정말 알 수 없는 장소라면 "UNKNOWN"만 출력해 줘.`,
      config: { maxOutputTokens: 200, abortSignal: AbortSignal.timeout(5500) },
    });
    const text = (response.text ?? "").trim();
    if (!text || /UNKNOWN/i.test(text) || text.length < 10) return null;
    return text.slice(0, 300);
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const name = (searchParams.get("name") ?? "").trim().slice(0, 120);
  const destination = (searchParams.get("destination") ?? "").trim().slice(0, 80);

  if (!name) {
    return Response.json({ ok: false, error: "장소 이름이 필요해요." }, { status: 400 });
  }

  const cacheKey = `${destination}::${name}`;
  const cached = previewCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return Response.json(cached.data);
  }

  const info = getPlaceInfo(name, destination);
  const canonical = info.canonicalName;
  const jaPrimary = info.jaQuery.split(/\s+/)[0] ?? "";
  const koTerms = [canonical, name].filter(Boolean);
  const jaTerms = [jaPrimary, info.jaQuery].filter(Boolean);

  let imageUrl: string | null = null;
  let imageSource: string | null = null;
  let wikiUrl: string | null = null;
  let summary: string | null = info.detailKnown ? info.note : null;
  let summarySource: PreviewPayload["summarySource"] = info.detailKnown ? "curated" : "fallback";

  // 1) 정확한 일본어 위키백과 문서 우선 조회 (일본 관광지 대표 사진 정확도가 가장 높음)
  if (jaPrimary) {
    const jaExact = (await fetchWikiByTitle("ja", jaPrimary))
      ?? (await searchWikipedia("ja", info.jaQuery, jaTerms, destination));
    if (jaExact && isGoodImage(jaExact.thumbnail?.source)) {
      imageUrl = jaExact.thumbnail!.source!;
      imageSource = "위키백과 (Wikimedia)";
      wikiUrl = jaExact.fullurl ?? null;
    }
  }

  // 2) 한국어 위키백과 정확 제목 → 엄격 제목 일치 검색 (사진 보완 + 미등록 장소 설명 확보)
  if (!imageUrl || !summary) {
    const koExact = (await fetchWikiByTitle("ko", canonical))
      ?? (await searchWikipedia("ko", canonical, koTerms, destination));
    if (koExact) {
      if (!imageUrl && isGoodImage(koExact.thumbnail?.source)) {
        imageUrl = koExact.thumbnail!.source!;
        imageSource = "위키백과 (Wikimedia)";
      }
      if (!summary && koExact.extract && koExact.extract.trim().length > 25) {
        summary = cleanExtract(koExact.extract);
        summarySource = "wikipedia";
      }
      if (koExact.fullurl) wikiUrl = koExact.fullurl;
    }
  }

  // 3) 아직 설명이 없으면 AI 기본 장소 소개 생성 (영업시간·가격 추정 금지)
  if (!summary && !info.isMock) {
    const aiText = await fetchAiSummary(canonical, destination);
    if (aiText) {
      summary = aiText;
      summarySource = "ai";
    }
  }

  const payload: PreviewPayload = {
    ok: true,
    canonicalName: canonical,
    imageUrl,
    imageSource,
    wikiUrl,
    summary: summary ?? info.note,
    summarySource,
  };

  previewCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, data: payload });
  return Response.json(payload);
}
