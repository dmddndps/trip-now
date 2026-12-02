import { curatedPlacesFor, landmarksFor, stayMinutesFor, isBroadPlaceName, matchesPlaceName } from "./places";

type KnownStop = { query: string; note: string; area?: string; category?: string; fits?: string };

const KNOWN_FUKUOKA: Record<string, KnownStop> = {
  "하카타역 출발": { query: "博多駅", area: "하카타", category: "이동", note: "하카타역에서 여행을 시작하는 이동 일정이에요." },
  "다자이후 텐만구": { query: "太宰府天満宮", area: "다자이후", category: "관광", note: "다자이후를 둘러보는 야외 관광 일정이에요." },
  "오호리 공원": { query: "大濠公園", area: "오호리", category: "야외", note: "공원에서 산책하는 야외 일정이에요." },
  "나카스 야타이 저녁": { query: "中洲 屋台", area: "나카스", category: "맛집", note: "여러 포장마차가 있는 지역이에요. 검색 결과에서 가고 싶은 가게를 골라 주세요." },
  "캐널시티 하카타": { query: "キャナルシティ博多", area: "하카타", category: "쇼핑", note: "쇼핑과 식사를 함께 살펴볼 수 있는 복합시설이에요." },
  "아뮤플라자 하카타": { query: "アミュプラザ博多", area: "하카타역", category: "쇼핑", note: "하카타역과 연결된 쇼핑시설이에요." },
  "후쿠오카 아시아 미술관": { query: "福岡アジア美術館", area: "하카타", category: "관광", note: "실내에서 전시를 관람하는 관광 후보예요." },
  "후쿠오카시 박물관": { query: "福岡市博物館", area: "모모치", category: "관광", note: "역사 전시를 둘러보는 실내 관광 후보예요." },
  "마린월드 우미노나카미치": { query: "マリンワールド海の中道", area: "우미노나카미치", category: "관광", note: "수족관 관광 후보예요. 시내에서의 이동 경로를 먼저 확인해 주세요." },
  "텐진 지하가": { query: "天神地下街", area: "텐진", category: "쇼핑", note: "지하 쇼핑가를 둘러보는 후보예요." },
  "텐진 지하상가": { query: "天神地下街", area: "텐진", category: "쇼핑", note: "지하 쇼핑가를 둘러보는 일정이에요." },
  "이치란 라멘 본점": { query: "一蘭 本社総本店", area: "나카스", category: "맛집", note: "라멘 식사 후보예요. 지도에서 지점을 확인해 주세요." },
  "이치란 라멘 본사 점심": { query: "一蘭 本社総本店", area: "나카스", category: "맛집", note: "라멘 식사 일정이에요. 지도에서 지점을 확인해 주세요." },
};

const KNOWN_MATSUYAMA: Record<string, KnownStop> = {
  "마쓰야마 성": { query: "松山城 松山市", area: "마쓰야마성", category: "관광", fits: "관광 명소 · 자연과 산책", note: "로프웨이·리프트를 타고 올라가 시내 전경을 둘러보는 마쓰야마의 대표 야외 관광지예요. 비 오는 날에는 미끄럽고 시야가 제한될 수 있어요." },
  "오카이도 상점가": { query: "大街道商店街 松山市", area: "오카이도", category: "쇼핑", fits: "쇼핑 · 맛집 탐방", note: "지붕 아케이드가 있어 비가 와도 걷기 편한 마쓰야마 중심 상점가예요." },
  "도고온천 본관": { query: "道後温泉本館 松山市", area: "도고", category: "휴식", fits: "여유로운 휴식 · 관광 명소", note: "마쓰야마를 대표하는 역사적인 실내 온천 시설이에요. 현장 대기나 이용 안내는 지도·공식 안내에서 확인해 주세요." },
  "이시테지": { query: "石手寺 松山市", area: "도고 인근", category: "관광", fits: "관광 명소 · 자연과 산책", note: "도고 온천 인근의 고찰로 야외 경내를 걸으며 둘러보는 관광지예요." },
  "도고 맥주관": { query: "道後麦酒館 松山市", area: "도고", category: "맛집", fits: "맛집 탐방 · 여유로운 휴식", note: "도고온천 본관 바로 앞 실내에서 지역 맥주와 식사를 즐길 수 있는 식당이에요." },
};

export function getPlaceInfo(name: string, destination = "후쿠오카") {
  const place = isBroadPlaceName(name, destination) ? undefined : [...curatedPlacesFor(destination), ...landmarksFor(destination)].find((p) => matchesPlaceName(p, name));
  const known = /후쿠오카|福岡|fukuoka/i.test(destination)
    ? KNOWN_FUKUOKA[name]
    : /마[쓰츠]야마|松山|matsuyama/i.test(destination)
      ? KNOWN_MATSUYAMA[name]
      : undefined;
  const isMock = /모의/.test(name);
  const rawQuery = place?.mapQuery ?? known?.query ?? name;
  const query = rawQuery.includes(destination) || /[一-龥ぁ-んァ-ン]/.test(rawQuery) ? rawQuery : `${destination} ${rawQuery}`;
  return {
    name,
    canonicalName: place?.name ?? name,
    jaQuery: /[一-龥ぁ-んァ-ン]/.test(place?.mapQuery ?? known?.query ?? "") ? (place?.mapQuery ?? known?.query ?? "") : "",
    query,
    isMock,
    area: place?.area ?? known?.area,
    category: place?.category ?? known?.category,
    fits: place?.fits ?? known?.fits,
    indoor: place?.indoor,
    note: isMock
      ? "설명을 위한 모의 장소로, 실제 가게가 정해지지 않았어요."
      : place?.note ?? known?.note ?? "일정에 등록한 장소예요. 구글 지도에서 정확한 위치·사진·리뷰를 확인해 주세요.",
    mapsUrl: isMock ? null : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
    // 출발지를 생략하면 구글 지도가 사용 가능한 현재 위치를 사용해요.
    directionsUrl: isMock ? null : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`,
    youtubeUrl: isMock ? null : `https://www.youtube.com/results?search_query=${encodeURIComponent(`${destination} ${name} 여행`)}`,
    sourceUrl: place?.sourceUrl,
    stayMinutes: stayMinutesFor(name,destination,place?.category ?? "관광"),
    interests: place?.interests ?? (place?.category === "맛집" ? ["맛집 탐방"] : place?.category === "쇼핑" ? ["쇼핑"] : ["전시·관광"]),
    caution: place?.caution,
    closedPeriods: place?.closedPeriods ?? [],
    checkedOn: place?.checkedOn,
    detailKnown: !!(place || known),
  };
}
