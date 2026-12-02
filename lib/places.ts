// 직접 정리한 실내 장소 목록. 실시간 장소 검색이나 영업 여부 조회는 아니에요.
export type Place = {
  name: string;
  category: string; // 이동, 관광, 맛집, 쇼핑, 휴식
  area: string;
  indoor: boolean;
  note: string;
  fits?: string; // 어떤 여행 취향에 잘 맞는지
  mapQuery?: string;
  sourceUrl?: string;
  aliases?: string[];
  stayMinutes?: number;
  interests?: string[];
  caution?: string;
  closedPeriods?: { from: string; to: string; reason: string }[];
  checkedOn?: string;
};

export const PLACES: Place[] = [
  { name: "캐널시티 하카타", category: "쇼핑", area: "하카타", indoor: true, fits: "쇼핑 · 가족 여행", note: "비 맞지 않고 쇼핑과 식사를 함께 둘러볼 수 있는 대형 복합 쇼핑몰이에요." },
  { name: "아뮤플라자 하카타", category: "쇼핑", area: "하카타역", indoor: true, fits: "쇼핑 · 여유로운 휴식", note: "하카타역과 바로 연결되어 이동 부담이 적은 실내 쇼핑몰이에요." },
  { name: "후쿠오카 아시아 미술관", category: "관광", area: "하카타", indoor: true, fits: "관광 명소 · 여유로운 휴식", note: "리버레인 몰 안에 있어 비 오는 날 조용히 전시를 보기 좋은 미술관이에요." },
  { name: "후쿠오카시 박물관", category: "관광", area: "모모치", indoor: true, fits: "관광 명소 · 가족 여행", note: "후쿠오카의 역사와 문화를 실내에서 여유롭게 관람하는 박물관이에요." },
  { name: "마린월드 우미노나카미치", category: "관광", area: "우미노나카미치", indoor: true, fits: "가족 여행 · 관광 명소", note: "실내 수족관이지만 시내에서 이동 시간이 있어 동선을 먼저 확인해 주세요." },
  { name: "텐진 지하가", category: "쇼핑", area: "텐진", indoor: true, fits: "쇼핑 · 여유로운 휴식", note: "지하로 이어져 비를 맞지 않고 쇼핑과 이동을 함께 할 수 있어요." },
  { name: "이치란 라멘 본점", category: "맛집", area: "나카스", indoor: true, fits: "맛집 탐방", note: "나카스 중심에 있는 돈코츠 라멘 본점이에요. 대기 시간과 영업시간을 확인해 주세요." },
  { name: "하카타 하나미도리 나카스 본점", category: "맛집", area: "나카스", indoor: true, fits: "맛집 탐방 · 가족 여행", note: "닭고기 전골 미즈타키를 먹는 식사 후보예요. 예약·가격을 확인해 주세요.", mapQuery: "博多華味鳥 中洲本店 福岡市博多区中洲5-4-24", sourceUrl: "https://www.hanamidori.net/stores-area/fukuoka/" },
  { name: "모츠나베 맛집(모의)", category: "맛집", area: "하카타", indoor: true, note: "내장 전골 식당 예시, 실제 가게는 직접 확인 필요" },
];

// 마쓰야마: 공식 시설·관광 안내로 장소와 시설 유형을 확인한 후보.
// 운영시간·휴무·예약 가능 여부는 방문 날짜에 별도로 확인해야 해요.
export const MATSUYAMA_PLACES: Place[] = [
  { name: "사카노우에노쿠모 뮤지엄", aliases: ["사카노우에노쿠모 박물관", "坂の上の雲ミュージアム"], category: "관광", area: "마쓰야마성·오카이도", indoor: true, fits: "관광 명소 · 여유로운 휴식", note: "마쓰야마성 바로 아래에 있어 오카이도 동선을 크게 바꾸지 않고 역사와 문학 전시를 보는 실내 박물관이에요.", mapQuery: "坂の上の雲ミュージアム 松山市", sourceUrl: "https://www.sakanouenokumomuseum.jp/guide/access/", stayMinutes: 75, interests: ["역사", "문학", "여유로운 휴식"] },
  { name: "에히메현 미술관", aliases: ["에히메 현립 미술관", "愛媛県美術館"], category: "관광", area: "마쓰야마성 주변", indoor: true, fits: "관광 명소 · 여유로운 휴식", note: "마쓰야마성 인근에서 비를 피해 조용히 미술 전시를 관람하는 실내 후보예요. 방문일의 전시·휴관 여부를 확인해 주세요.", mapQuery: "愛媛県美術館 松山市", sourceUrl: "https://www.ehime-art.jp/", stayMinutes: 90, interests: ["미술", "전시"] },
  { name: "마쓰야마 시립 시키 기념박물관", aliases: ["시키 기념박물관", "시키 기념 박물관", "松山市立子規記念博物館"], category: "관광", area: "도고", indoor: true, fits: "관광 명소 · 여유로운 휴식", note: "도고온천·이시테지 인근에서 시인 마사오카 시키와 마쓰야마 문화를 볼 수 있는 실내 박물관이에요.", mapQuery: "松山市立子規記念博物館", sourceUrl: "https://shiki-museum.com/visit/traveler.php", stayMinutes: 75, interests: ["문학", "역사"] },
  { name: "반스이소", aliases: ["萬翠荘"], category: "관광", area: "마쓰야마성·오카이도", indoor: true, fits: "관광 명소 · 사진·건축", note: "오카이도 바로 옆 언덕의 역사적인 서양식 저택 내부를 둘러보는 후보예요. 건물 입구까지 짧은 야외 이동이 있어요.", mapQuery: "萬翠荘 松山市", sourceUrl: "https://www.bansuisou.org/", stayMinutes: 60, interests: ["건축", "역사"], caution: "건물 입구까지 짧은 야외 언덕 이동이 있어요." },
  { name: "마쓰야마 미쓰코시", aliases: ["미츠코시 마쓰야마점", "마쓰야마 미츠코시", "松山三越"], category: "쇼핑", area: "오카이도", indoor: true, fits: "쇼핑 · 여유로운 휴식", note: "오카이도 아케이드 바로 인근 백화점에서 비를 피해 실내 쇼핑과 휴식을 함께 할 수 있어요.", mapQuery: "松山三越 松山市一番町3-1-1", sourceUrl: "https://www.mitsukoshi.mistore.jp/matsuyama/access.html", stayMinutes: 75, interests: ["쇼핑", "휴식"] },
  { name: "이요테쓰 다카시마야", aliases: ["이요테츠 다카시마야", "いよてつ髙島屋"], category: "쇼핑", area: "마쓰야마시역", indoor: true, fits: "쇼핑 · 가족 여행", note: "마쓰야마시역 직결 백화점에서 실내 쇼핑과 식사를 둘러보는 후보예요. 현재 일정에서의 이동 경로를 확인해 주세요.", mapQuery: "いよてつ髙島屋 松山市湊町5-1-1", sourceUrl: "https://www.iyotetsu-takashimaya.co.jp/business-hours-parking/", stayMinutes: 90, interests: ["쇼핑", "가족 여행"] },
  { name: "고시키 본점", aliases: ["고시키", "五志喜 本店"], category: "맛집", area: "오카이도·산반초", indoor: true, fits: "맛집 탐방 · 가족 여행", note: "오카이도 인근에서 마쓰야마 향토 요리와 도미밥·오색 소면을 맛보는 실내 식당 후보예요. 영업시간·휴무를 확인해 주세요.", mapQuery: "郷土料理 五志喜 本店 愛媛県松山市三番町3-5-4", sourceUrl: "https://www.goshikiya.com/", stayMinutes: 60, interests: ["맛집 탐방", "지역 음식"], checkedOn: "2026-11-30" },
  { name: "카도야 ANA 크라운플라자 호텔 마쓰야마점", aliases: ["카도야 마쓰야마", "かどや ANAクラウンプラザホテル松山"], category: "맛집", area: "오카이도", indoor: true, fits: "맛집 탐방 · 여유로운 휴식", note: "오카이도 인근 호텔 지하 1층에서 우와지마 도미밥 등 에히메 향토 요리를 먹는 실내 식당 후보예요. 운영시간을 확인해 주세요.", mapQuery: "かどや ANAクラウンプラザホテル松山 松山市一番町3-2-1", sourceUrl: "https://www.kadoya-taimeshi.com/", stayMinutes: 60, interests: ["맛집 탐방", "지역 음식"], checkedOn: "2026-11-30" },
];

export const OSAKA_PLACES: Place[] = [
  { name: "몬자무기 난바점", category: "맛집", area: "난바", indoor: true, fits: "맛집 탐방", note: "직원이 테이블 철판에서 구워 주는 몬자야키 전문점이에요. 오사카 한정 타코야키 몬자를 살펴보세요.", mapQuery: "もんじゃ麦 なんば店 大阪市中央区難波4-5-8", sourceUrl: "https://usagi-corp.com/brand/monjamugi-namba/" },
  { name: "츠키시마 몬자 산큐 난바점", category: "맛집", area: "난바", indoor: true, fits: "맛집 탐방", note: "육수 맛을 살린 츠키시마식 몬자야키와 철판요리를 내는 난바 지점이에요.", mapQuery: "月島もんじゃ三九 難波店 大阪", sourceUrl: "https://www.monja-sankyu.com/nanba" },
  { name: "도톤보리 이마이 다이마루 신사이바시점", category: "맛집", area: "신사이바시", indoor: true, fits: "맛집 탐방 · 여유로운 휴식", note: "다이마루 지하 2층 실내에서 기쓰네 우동을 먹을 수 있어요.", mapQuery: "道頓堀今井 大丸心斎橋店 大阪", sourceUrl: "https://www.d-imai.com/shops/daimarushinsaibashi/" },
  { name: "쿠쿠루 도톤보리 본점", category: "맛집", area: "도톤보리", indoor: true, fits: "맛집 탐방", note: "도톤보리에 있는 타코야키 전문점 본점이에요.", mapQuery: "たこ家道頓堀くくる 道頓堀本店 大阪", sourceUrl: "https://dotonbori-kukuru.com/dotonbori-honten/" },
  { name: "가미가타 우키요에관", category: "관광", area: "난바·도톤보리", indoor: true, fits: "관광 명소 · 여유로운 휴식", note: "에도 시대 오사카의 가부키 배우를 그린 판화 전시를 실내에서 둘러볼 수 있어요.", mapQuery: "上方浮世絵館 大阪市中央区難波1-6-4", sourceUrl: "https://osaka-info.jp/experience/ja/osaka/spot/395" },
  { name: "도톤보리 뮤지엄 나미키자", category: "관광", area: "도톤보리", indoor: true, fits: "관광 명소", note: "도톤보리의 극장과 가부키 역사를 살펴보는 실내 전시예요.", mapQuery: "道頓堀ミュージアム並木座 大阪", sourceUrl: "https://www.e-pass.osaka-info.jp/jp/facility/free" },
  { name: "신사이바시 파르코", category: "쇼핑", area: "신사이바시", indoor: true, fits: "쇼핑 · 가족 여행", note: "신사이바시역과 연결된 쇼핑몰로 패션과 캐릭터 매장을 함께 둘러볼 수 있어요.", mapQuery: "心斎橋PARCO 大阪", sourceUrl: "https://shinsaibashi.parco.jp/info/" },
  { name: "난바 파크스", category: "쇼핑", area: "난바", indoor: true, fits: "쇼핑 · 여유로운 휴식", note: "난카이 난바역과 연결된 쇼핑몰로 패션 매장과 식당가를 둘러볼 수 있어요.", mapQuery: "なんばパークス 大阪", sourceUrl: "https://osaka-info.jp/experience/ja/osaka/spot/240" },
];

// 가고시마: 공식 사이트로 확인한 실내 후보 (운영시간·휴관일은 방문 전 별도 확인)
export const KAGOSHIMA_PLACES: Place[] = [
  { name: "이오월드 가고시마 수족관", aliases: ["가고시마 수족관", "いおワールドかごしま水族館"], category: "관광", area: "가고시마항", indoor: true, fits: "가족 여행 · 관광 명소", note: "가고시마의 바다 생물과 구로시오 대수조를 실내에서 관람하는 수족관이에요.", mapQuery: "いおワールドかごしま水族館", sourceUrl: "https://ioworld.jp/", stayMinutes: 120, interests: ["가족 여행", "해양 생물"], caution: "실외 프로그램과 휴관 일정은 별도 확인이 필요해요.", checkedOn: "2026-11-30" },
  { name: "가고시마 시립 미술관", category: "관광", area: "시로야마", indoor: true, fits: "관광 명소 · 여유로운 휴식", note: "시로야마 문화시설 주변에서 미술 전시를 조용히 관람하는 실내 후보예요.", mapQuery: "鹿児島市立美術館", sourceUrl: "https://www.city.kagoshima.lg.jp/artmuseum/", stayMinutes: 75, interests: ["미술", "여유로운 휴식"], checkedOn: "2026-11-30" },
  { name: "레이메이칸", aliases: ["가고시마현 역사·미술센터 레이메이칸", "黎明館", "鹿児島県歴史・美術センター 黎明館"], category: "관광", area: "시로야마", indoor: true, fits: "관광 명소 · 여유로운 휴식", note: "가고시마의 역사와 문화를 실내에서 깊이 둘러볼 수 있는 종합 박물관이에요.", mapQuery: "鹿児島県歴史美術センター黎明館", sourceUrl: "https://www.pref.kagoshima.jp/reimeikan/index.html", stayMinutes: 90, interests: ["지역 역사", "전시"], checkedOn: "2026-11-30" },
  { name: "가고시마 근대문학관", category: "관광", area: "시로야마", indoor: true, fits: "관광 명소 · 여유로운 휴식", note: "지역과 관련된 문학 전시를 둘러보는 실내 시설로 인근 문화시설과 함께 묶기 좋아요.", mapQuery: "かごしま近代文学館", sourceUrl: "https://www.k-kb.or.jp/kinmeru/", stayMinutes: 60, interests: ["문학", "전시"], checkedOn: "2026-11-30" },
  { name: "마루야 가든즈", aliases: ["마루야가든즈", "マルヤガーデンズ"], category: "쇼핑", area: "텐몬칸", indoor: true, fits: "쇼핑 · 여유로운 휴식", note: "텐몬칸 중심의 실내 상업시설로 쇼핑과 카페·식사를 함께 둘러볼 수 있어요.", mapQuery: "マルヤガーデンズ 鹿児島", sourceUrl: "https://www.maruya-gardens.com/opening_hours/", stayMinutes: 90, interests: ["쇼핑", "카페"], checkedOn: "2026-11-30" },
  { name: "아뮤플라자 가고시마", aliases: ["아뮤 플라자 가고시마", "アミュプラザ鹿児島"], category: "쇼핑", area: "가고시마 중앙역", indoor: true, fits: "쇼핑 · 맛집 탐방 · 가족 여행", note: "JR 가고시마 중앙역과 직결된 대형 실내 상업시설로 비 오는 날 쇼핑·식사에 편리해요.", mapQuery: "アミュプラザ鹿児島", sourceUrl: "https://www.jrkagoshimacity.com/", stayMinutes: 90, interests: ["쇼핑", "식사"], checkedOn: "2026-11-30" },
  { name: "텐몬칸 무자키 본점", aliases: ["天文館むじゃき"], category: "맛집", area: "텐몬칸", indoor: true, fits: "맛집 탐방", note: "시로쿠마 빙수로 알려진 본점이에요. 층별 메뉴가 다르니 식사·디저트 여부를 확인해 주세요.", mapQuery: "天文館むじゃき 本店", sourceUrl: "https://mujyaki.co.jp/", stayMinutes: 60, interests: ["디저트", "지역 음식"], checkedOn: "2026-11-30" },
  { name: "구로카쓰테이 텐몬칸점", category: "맛집", area: "텐몬칸", indoor: true, fits: "맛집 탐방", note: "가고시마 흑돼지 돈가스를 먹는 식사 후보예요. 본점과 위치가 다르니 텐몬칸점을 확인해 주세요.", mapQuery: "黒かつ亭 天文館店 鹿児島市山下町2-2", sourceUrl: "https://www.kurokatutei.net/tenmonkan/tenmonkan.html", stayMinutes: 60, interests: ["지역 음식", "돈가스"], checkedOn: "2026-11-30" },
  { name: "유신 후루사토관", aliases: ["維新ふるさと館"], category: "관광", area: "가고시마 중앙역", indoor: true, fits: "관광 명소", note: "메이지 유신과 지역 역사를 소개하는 실내 전시시설이에요.", mapQuery: "維新ふるさと館", sourceUrl: "https://www.kagoshima-kankou.com/guide/10511", stayMinutes: 75, closedPeriods: [{ from: "2026-11-24", to: "2027-01-22", reason: "공식 안내: 전시 리뉴얼 공사 휴관" }], checkedOn: "2026-11-30" },
];

// 나고야: 공식 사이트로 확인한 실내 후보 (운영시간·휴관일은 방문 전 별도 확인)
export const NAGOYA_PLACES: Place[] = [
  { name: "도요타 산업기술 기념관", aliases: ["토요타 산업기술 기념관", "トヨタ産業技術記念館"], category: "관광", area: "나고야역 인근", indoor: true, fits: "관광 명소 · 가족 여행", note: "방직기와 자동차 기술의 역사를 실내 대형 전시관에서 체험하며 둘러보는 박물관이에요. 휴관일과 운영시간을 확인해 주세요.", mapQuery: "トヨタ産業技術記念館", sourceUrl: "https://www.tcmit.org/", stayMinutes: 120, interests: ["기술", "가족 여행"], checkedOn: "2026-11-30" },
  { name: "도쿠가와 미술관", aliases: ["徳川美術館"], category: "관광", area: "오조네·히가시구", indoor: true, fits: "관광 명소 · 여유로운 휴식", note: "오와리 도쿠가와 가문의 유물과 전통 미술품을 실내에서 차분히 관람하는 미술관이에요. 휴관일을 확인해 주세요.", mapQuery: "徳川美術館", sourceUrl: "https://www.tokugawa-art-museum.jp/", stayMinutes: 90, interests: ["역사", "미술"], checkedOn: "2026-11-30" },
  { name: "리니어 철도관", aliases: ["SCMAGLEV 리니어 철도관", "リニア・鉄道館"], category: "관광", area: "긴조후토", indoor: true, fits: "가족 여행 · 관광 명소", note: "신칸센과 초전도 리니어 실물 차량을 실내에서 관람하는 철도 박물관이에요. 시내에서 이동 시간이 있어 동선을 확인해 주세요.", mapQuery: "リニア・鉄道館", sourceUrl: "https://museum.jr-central.co.jp/", stayMinutes: 120, interests: ["가족 여행", "전시"], checkedOn: "2026-11-30" },
  { name: "오아시스 21", aliases: ["オアシス21"], category: "쇼핑", area: "사카에", indoor: true, fits: "쇼핑 · 여유로운 휴식", note: "사카에 중심의 유리 지붕 아래 지하 광장과 상점·식당가가 이어져 비 오는 날 들르기 편한 복합 공간이에요.", mapQuery: "オアシス21", sourceUrl: "https://www.sakaepark.co.jp/", stayMinutes: 75, interests: ["쇼핑", "휴식"], checkedOn: "2026-11-30" },
];

// 안양: 안양문화예술재단·공식 안내로 확인한 실내 후보 (운영시간·휴관일은 방문 전 확인)
export const ANYANG_PLACES: Place[] = [
  { name: "안양박물관", aliases: ["안양 박물관"], category: "관광", area: "안양예술공원", indoor: true, fits: "관광 명소 · 가족 여행", note: "안양예술공원 초입에서 선사시대부터 근현대까지 안양의 역사와 유물을 실내에서 둘러보는 공립 박물관이에요. 월요일 휴관 여부를 확인해 주세요.", mapQuery: "안양박물관 경기도 안양시 만안구 예술공원로103번길 4", sourceUrl: "https://www.ayac.or.kr", stayMinutes: 75, interests: ["역사", "전시"], checkedOn: "2026-12-02" },
  { name: "김중업건축박물관", aliases: ["김중업 건축박물관"], category: "관광", area: "안양예술공원", indoor: true, fits: "관광 명소 · 여유로운 휴식", note: "안양박물관 바로 옆에 자리한 국내 최초의 건축 전문 공립박물관으로, 한국 근대건축의 거장 김중업의 작품 세계를 실내에서 관람할 수 있어요.", mapQuery: "김중업건축박물관 경기도 안양시 만안구 예술공원로103번길 4", sourceUrl: "https://www.ayac.or.kr", stayMinutes: 75, interests: ["건축", "전시"], checkedOn: "2026-12-02" },
  { name: "안양파빌리온", aliases: ["안양 파빌리온", "APAP 파빌리온"], category: "관광", area: "안양예술공원", indoor: true, fits: "여유로운 휴식 · 관광 명소", note: "건축가 알바루 시자가 설계한 안양예술공원 내 공공예술 도서관·전시 공간이에요. 비 오는 날 조용히 전시와 책을 둘러보기 좋아요.", mapQuery: "안양파빌리온 경기도 안양시 만안구 예술공원로 180", sourceUrl: "https://www.ayac.or.kr", stayMinutes: 60, interests: ["건축", "예술", "여유로운 휴식"], checkedOn: "2026-12-02" },
  { name: "엔터식스 안양역점", aliases: ["안양역 엔터식스"], category: "쇼핑", area: "안양역", indoor: true, fits: "쇼핑 · 맛집 탐방", note: "안양역사와 바로 연결된 복합 쇼핑몰로 비를 맞지 않고 쇼핑·식사·휴식을 한곳에서 해결할 수 있어요.", mapQuery: "엔터식스 안양역점 경기도 안양시 만안구 만안로 232", stayMinutes: 90, interests: ["쇼핑", "식사"], checkedOn: "2026-12-02" },
  { name: "안양역 지하상가", aliases: ["안양일번가 지하상가"], category: "쇼핑", area: "안양역·안양일번가", indoor: true, fits: "쇼핑 · 지역 상권", note: "안양역과 안양일번가 지하로 이어지는 대형 지하 쇼핑몰로 날씨에 구애받지 않고 지역 상권을 둘러보기 좋아요.", mapQuery: "안양역 지하상가 경기도 안양시 만안구", stayMinutes: 75, interests: ["쇼핑", "지역 상권"], checkedOn: "2026-12-02" },
  { name: "롯데백화점 평촌점", aliases: ["평촌 롯데백화점", "롯데백화점 범계점"], category: "쇼핑", area: "범계역·평촌", indoor: true, fits: "쇼핑 · 가족 여행", note: "4호선 범계역과 직결된 대형 백화점으로 실내 쇼핑과 식당가·영화관을 함께 이용하기 편리해요.", mapQuery: "롯데백화점 평촌점 경기도 안양시 동안구 시민대로 180", stayMinutes: 90, interests: ["쇼핑", "가족 여행"], checkedOn: "2026-12-02" },
  { name: "안양중앙시장 순대곱창골목", aliases: ["안양중앙시장 곱창골목", "안양명물순대곱창골목", "안양중앙시장"], category: "맛집", area: "안양중앙시장", indoor: true, fits: "맛집 탐방 · 지역 상권", note: "안양역 인근 안양중앙시장 아케이드 안의 대표 먹거리 골목으로, 순대곱창볶음 등 지역 상권 대표 메뉴를 맛볼 수 있어요.", mapQuery: "안양중앙시장 순대곱창골목 경기도 안양시 만안구 냉천로 195", stayMinutes: 60, interests: ["맛집 탐방", "지역 상권"], checkedOn: "2026-12-02" },
  { name: "안양아트센터", aliases: ["안양 아트센터"], category: "관광", area: "명학역·만안구", indoor: true, fits: "관광 명소 · 여유로운 휴식", note: "전시와 공연을 실내에서 즐길 수 있는 안양 대표 문화예술 복합공간이에요. 방문일 전시·공연 일정을 확인해 주세요.", mapQuery: "안양아트센터 경기도 안양시 만안구 문예로 36번길 16", sourceUrl: "https://www.ayac.or.kr", stayMinutes: 75, interests: ["전시", "공연"], checkedOn: "2026-12-02" },
];

// 부산: 공식 안내·부산 미식 가이드로 확인한 실내 후보 (운영시간·휴무일은 방문 전 확인)
export const BUSAN_PLACES: Place[] = [
  { name: "부산시립미술관", aliases: ["부산 시립미술관", "BMA"], category: "관광", area: "해운대·센텀시티", indoor: true, fits: "관광 명소 · 여유로운 휴식", note: "현대미술 전시와 이우환 공간을 실내에서 차분히 관람할 수 있는 부산 대표 공립 미술관이에요. 월요일 휴관과 전시 일정을 확인해 주세요.", mapQuery: "부산시립미술관 부산광역시 해운대구 APEC로 58", sourceUrl: "https://art.busan.go.kr", stayMinutes: 90, interests: ["미술", "전시"], checkedOn: "2026-12-02" },
  { name: "SEA LIFE 부산아쿠아리움", aliases: ["부산아쿠아리움", "해운대 아쿠아리움", "씨라이프 부산아쿠아리움"], category: "관광", area: "해운대", indoor: true, fits: "가족 여행 · 관광 명소", note: "해운대해수욕장 바로 앞에 있는 대형 실내 수족관으로 비 오는 날에도 해운대 동선을 유지하며 관람하기 좋아요.", mapQuery: "SEA LIFE 부산아쿠아리움 부산광역시 해운대구 해운대해변로 266", sourceUrl: "https://www.visitsealife.com/busan/", stayMinutes: 100, interests: ["가족 여행", "해양 생물"], checkedOn: "2026-12-02" },
  { name: "국립해양박물관", aliases: ["부산 국립해양박물관"], category: "관광", area: "영도", indoor: true, fits: "가족 여행 · 관광 명소", note: "영도 동삼동에 자리한 종합 해양박물관으로 실내 수족관과 해양 전시를 쾌적하게 둘러볼 수 있어요.", mapQuery: "국립해양박물관 부산광역시 영도구 해양로301번길 45", sourceUrl: "https://www.mmk.or.kr", stayMinutes: 100, interests: ["해양", "가족 여행"], checkedOn: "2026-12-02" },
  { name: "신세계백화점 센텀시티점", aliases: ["신세계센텀시티", "센텀시티 스파랜드"], category: "쇼핑", area: "센텀시티", indoor: true, fits: "쇼핑 · 여유로운 휴식", note: "쇼핑·스파랜드·서점·식당가가 모두 연결된 대형 실내 복합시설로 비 오는 날 하루 코스로도 편해요.", mapQuery: "신세계백화점 센텀시티점 부산광역시 해운대구 센텀남대로 35", sourceUrl: "https://www.shinsegae.com", stayMinutes: 120, interests: ["쇼핑", "휴식"], checkedOn: "2026-12-02" },
  { name: "초량밀면", aliases: ["부산역 초량밀면"], category: "맛집", area: "부산역·초량", indoor: true, fits: "맛집 탐방", note: "부산역 인근에서 물밀면·비빔밀면과 왕만두를 함께 맛볼 수 있는 부산 대표 밀면 노포예요. 대기 시간과 영업시간을 확인해 주세요.", mapQuery: "초량밀면 부산광역시 동구 중앙대로 225", stayMinutes: 50, interests: ["맛집 탐방", "지역 음식"], checkedOn: "2026-12-02" },
  { name: "이재모피자 본점", aliases: ["이재모피자", "남포동 이재모피자"], category: "맛집", area: "남포동·중구", indoor: true, fits: "맛집 탐방 · 가족 여행", note: "임실 치즈를 듬뿍 올린 피자로 유명한 부산 남포동 대표 로컬 맛집이에요. 대기 현황과 휴무일을 확인해 주세요.", mapQuery: "이재모피자 본점 부산광역시 중구 광복중앙로 31", stayMinutes: 70, interests: ["맛집 탐방", "로컬 맛집"], checkedOn: "2026-12-02" },
  { name: "해운대암소갈비집", aliases: ["해운대 암소갈비집"], category: "맛집", area: "해운대", indoor: true, fits: "맛집 탐방 · 가족 여행", note: "1964년부터 이어온 해운대 대표 한우 갈비 노포로, 갈비와 감자사리가 유명해요. 대기·예약 여부를 꼭 확인해 주세요.", mapQuery: "해운대암소갈비집 부산광역시 해운대구 중동2로10번길 32-10", stayMinutes: 80, interests: ["맛집 탐방", "한식"], checkedOn: "2026-12-02" },
  { name: "개금밀면", aliases: ["부산 개금밀면"], category: "맛집", area: "부산진구·개금", indoor: true, fits: "맛집 탐방", note: "부산 향토 음식 밀면으로 오래 사랑받아 온 노포 식당이에요. 영업시간과 휴무일을 확인해 주세요.", mapQuery: "개금밀면 부산광역시 부산진구 가야대로482번길 9-4", stayMinutes: 50, interests: ["맛집 탐방", "지역 음식"], checkedOn: "2026-12-02" },
];

// 서울: 공식 안내로 확인한 실내 후보 (운영시간·휴관일은 방문 전 확인)
export const SEOUL_PLACES: Place[] = [
  { name: "국립중앙박물관", aliases: ["용산 국립중앙박물관"], category: "관광", area: "용산", indoor: true, fits: "관광 명소 · 가족 여행", note: "한국을 대표하는 대형 실내 박물관으로 국보·보물 상설전과 기획전을 날씨와 무관하게 여유롭게 관람할 수 있어요.", mapQuery: "국립중앙박물관 서울특별시 용산구 서빙고로 137", sourceUrl: "https://www.museum.go.kr", stayMinutes: 120, interests: ["역사", "전시"], checkedOn: "2026-12-02" },
  { name: "국립현대미술관 서울", aliases: ["MMCA 서울", "국립현대미술관 서울관"], category: "관광", area: "삼청동·종로", indoor: true, fits: "관광 명소 · 여유로운 휴식", note: "경복궁 바로 옆 삼청동에 있어 야외 궁궐 일정이 비로 어려울 때 바로 옮기기 좋은 현대미술관이에요.", mapQuery: "국립현대미술관 서울 서울특별시 종로구 삼청로 30", sourceUrl: "https://www.mmca.go.kr", stayMinutes: 90, interests: ["미술", "전시"], checkedOn: "2026-12-02" },
  { name: "코엑스 별마당도서관", aliases: ["별마당도서관", "스타필드 코엑스몰"], category: "관광", area: "삼성역·강남", indoor: true, fits: "여유로운 휴식 · 쇼핑", note: "스타필드 코엑스몰 중심의 초대형 열린 도서관으로 쇼핑·식사·전시 관람을 한 번에 이어가기 좋아요.", mapQuery: "코엑스 별마당도서관 서울특별시 강남구 영동대로 513", sourceUrl: "https://www.starfield.co.kr", stayMinutes: 75, interests: ["독서", "쇼핑"], checkedOn: "2026-12-02" },
  { name: "더현대 서울", aliases: ["여의도 더현대 서울"], category: "쇼핑", area: "여의도", indoor: true, fits: "쇼핑 · 여유로운 휴식", note: "실내 정원(사운즈 포레스트)과 팝업·식당가가 어우러진 대형 복합 쇼핑 공간이에요.", mapQuery: "더현대 서울 서울특별시 영등포구 여의대로 108", stayMinutes: 120, interests: ["쇼핑", "카페"], checkedOn: "2026-12-02" },
  { name: "롯데월드몰", aliases: ["잠실 롯데월드몰"], category: "쇼핑", area: "잠실", indoor: true, fits: "쇼핑 · 가족 여행", note: "잠실역과 연결된 대형 실내 복합몰로 쇼핑·식당가·아쿠아리움 등을 날씨 걱정 없이 둘러볼 수 있어요.", mapQuery: "롯데월드몰 서울특별시 송파구 올림픽로 300", stayMinutes: 120, interests: ["쇼핑", "가족 여행"], checkedOn: "2026-12-02" },
  { name: "광장시장", aliases: ["종로 광장시장"], category: "맛집", area: "종로5가", indoor: true, fits: "맛집 탐방 · 지역 상권", note: "아케이드 지붕 아래 빈대떡·육회·칼국수 등 전통 먹거리가 모여 있는 서울 대표 상설 시장이에요.", mapQuery: "광장시장 서울특별시 종로구 창경궁로 88", sourceUrl: "http://www.kwangjangmarket.co.kr", stayMinutes: 70, interests: ["맛집 탐방", "전통시장"], checkedOn: "2026-12-02" },
  { name: "명동교자 본점", aliases: ["명동교자"], category: "맛집", area: "명동", indoor: true, fits: "맛집 탐방", note: "칼국수와 만두로 잘 알려진 명동 대표 실내 식당이에요. 대기 시간과 영업시간을 확인해 주세요.", mapQuery: "명동교자 본점 서울특별시 중구 명동10길 29", stayMinutes: 50, interests: ["맛집 탐방", "한식"], checkedOn: "2026-12-02" },
];

// 제주: 공식 안내로 확인한 실내 후보 (운영시간·휴무일은 방문 전 확인)
export const JEJU_PLACES: Place[] = [
  { name: "아르떼뮤지엄 제주", aliases: ["애월 아르떼뮤지엄"], category: "관광", area: "애월", indoor: true, fits: "관광 명소 · 여유로운 휴식", note: "빛과 소리로 제주 자연을 구현한 대형 몰입형 미디어아트 실내 전시관이에요. 비·강풍이 부는 날 서부권 대안으로 좋아요.", mapQuery: "아르떼뮤지엄 제주 제주특별자치도 제주시 애월읍 어림비로 478", sourceUrl: "https://artemuseum.com", stayMinutes: 90, interests: ["전시", "미디어아트"], checkedOn: "2026-12-02" },
  { name: "아쿠아플라넷 제주", aliases: ["성산 아쿠아플라넷 제주"], category: "관광", area: "성산·섭지코지", indoor: true, fits: "가족 여행 · 관광 명소", note: "성산일출봉·섭지코지 인근의 대형 실내 수족관으로, 동부권 야외 일정이 비로 어려울 때 옮기기 좋아요.", mapQuery: "아쿠아플라넷 제주 제주특별자치도 서귀포시 성산읍 섭지코지로 95", sourceUrl: "https://www.aquaplanet.co.kr/jeju/", stayMinutes: 120, interests: ["가족 여행", "해양 생물"], checkedOn: "2026-12-02" },
  { name: "국립제주박물관", aliases: ["제주국립박물관"], category: "관광", area: "제주시", indoor: true, fits: "관광 명소 · 가족 여행", note: "탐라 문화와 제주의 역사를 실내에서 무료로 차분히 둘러볼 수 있는 국립 박물관이에요.", mapQuery: "국립제주박물관 제주특별자치도 제주시 일주동로 17", stayMinutes: 90, interests: ["역사", "전시"], checkedOn: "2026-12-02" },
  { name: "제주현대미술관", aliases: ["저지리 제주현대미술관"], category: "관광", area: "한경·저지리", indoor: true, fits: "여유로운 휴식 · 관광 명소", note: "저지문화예술인마을 안에 자리한 공립 현대미술관으로 비 오는 날 한적하게 전시를 보기 좋아요.", mapQuery: "제주현대미술관 제주특별자치도 제주시 한경면 저지14길 35", stayMinutes: 75, interests: ["미술", "전시"], checkedOn: "2026-12-02" },
  { name: "동문재래시장", aliases: ["동문시장", "제주 동문시장"], category: "맛집", area: "제주시", indoor: true, fits: "맛집 탐방 · 지역 상권", note: "아케이드 지붕이 갖춰진 제주 대표 전통시장으로 지역 먹거리와 특산품을 비를 피해 둘러보기 좋아요.", mapQuery: "동문재래시장 제주특별자치도 제주시 관덕로14길 20", stayMinutes: 75, interests: ["맛집 탐방", "전통시장"], checkedOn: "2026-12-02" },
  { name: "서귀포매일올레시장", aliases: ["올레시장", "서귀포 올레시장"], category: "맛집", area: "서귀포", indoor: true, fits: "맛집 탐방 · 지역 상권", note: "서귀포 중심의 아케이드형 전통시장으로 흑돼지 꼬치·감귤 디저트 등 지역 상권 먹거리가 풍부해요.", mapQuery: "서귀포매일올레시장 제주특별자치도 서귀포시 중앙로62번길 18", stayMinutes: 75, interests: ["맛집 탐방", "전통시장"], checkedOn: "2026-12-02" },
  { name: "오설록 티 뮤지엄", aliases: ["오설록", "제주 오설록"], category: "휴식", area: "안덕", indoor: true, fits: "여유로운 휴식 · 맛집 탐방", note: "녹차 전시 공간과 실내 티 카페에서 제주 녹차 디저트를 즐기며 쉬어 갈 수 있는 공간이에요.", mapQuery: "오설록 티 뮤지엄 제주특별자치도 서귀포시 안덕면 신화역사로 15", stayMinutes: 75, interests: ["카페", "휴식"], checkedOn: "2026-12-02" },
];

const LANDMARKS: Record<string, Place[]> = {
  matsuyama: [
    { name: "마쓰야마 성", aliases: ["마츠야마 성", "松山城"], category: "관광", area: "마쓰야마성·오카이도", indoor: false, fits: "관광 명소 · 자연과 산책", note: "산 위의 성곽과 천수를 둘러보는 대표 관광지예요. 천수 내부는 실내지만 접근과 주변 관람은 야외 이동이 있어요.", sourceUrl: "https://www.matsuyamajo.jp/guide/qa.html", mapQuery: "松山城", stayMinutes: 90, interests: ["역사", "전망"], caution: "천수 계단이 가파르고 엘리베이터가 없어요. 비 오는 날 접근과 계단 이동을 고려해 주세요.", checkedOn: "2026-11-30" },
    { name: "오카이도 상점가", aliases: ["大街道"], category: "쇼핑", area: "마쓰야마성·오카이도", indoor: true, fits: "쇼핑 · 맛집 탐방", note: "지붕이 있는 아케이드 상점가로 쇼핑과 식사를 둘러볼 수 있어요.", mapQuery: "大街道 松山市", sourceUrl: "https://www.okaido.jp/", stayMinutes: 90, interests: ["쇼핑", "맛집 탐방"] },
    { name: "도고온천 본관", aliases: ["道後温泉本館"], category: "휴식", area: "도고", indoor: true, fits: "여유로운 휴식 · 관광 명소", note: "도고 지역의 대표 실내 온천 입욕 시설이에요. 이용 코스와 접수 가능 여부를 공식 안내에서 확인해 주세요.", mapQuery: "道後温泉本館", sourceUrl: "https://dogo.jp/onsen/honkan", stayMinutes: 90, interests: ["온천", "여유로운 휴식"] },
    { name: "이시테지", aliases: ["石手寺"], category: "관광", area: "도고", indoor: false, fits: "관광 명소 · 자연과 산책", note: "도고 인근의 사찰로 경내를 걷는 야외 구간이 있어요. 비가 오면 실내 전시 일정으로 바꾸는 것을 고려할 수 있어요.", mapQuery: "石手寺 松山市", sourceUrl: "https://matsuyama-sightseeing.com/", stayMinutes: 60, interests: ["사찰", "산책"] },
    { name: "도고 맥주관", aliases: ["道後麦酒館"], category: "맛집", area: "도고", indoor: true, fits: "맛집 탐방 · 여유로운 휴식", note: "도고온천 본관 바로 앞 실내 식사·맥주 장소예요.", mapQuery: "道後麦酒館", sourceUrl: "https://www.dogobeer.co.jp/", stayMinutes: 60, interests: ["지역 음식"] },
  ],
  kagoshima: [
    { name: "센간엔", aliases: ["센가인", "仙巌園"], category: "관광", area: "이소", indoor: false, fits: "자연과 산책 · 관광 명소", note: "사쓰마 번주 시마즈 가문의 별저 정원으로 사쿠라지마와 긴코만 전망을 함께 둘러보는 가고시마 대표 야외 명소예요.", mapQuery: "仙巌園", sourceUrl: "https://www.senganen.jp/", stayMinutes: 120, interests: ["정원", "자연과 산책"] },
    { name: "이소 해수욕장", aliases: ["磯海水浴場"], category: "관광", area: "이소", indoor: false, fits: "자연과 산책", note: "사쿠라지마를 바로 앞에서 바라보며 해변을 걷는 야외 장소예요.", mapQuery: "磯海水浴場 鹿児島", stayMinutes: 45, interests: ["자연과 산책"] },
    { name: "사쿠라지마 비지터 센터", aliases: ["사쿠라지마", "桜島ビジターセンター"], category: "관광", area: "사쿠라지마", indoor: true, fits: "관광 명소 · 자연과 산책", note: "사쿠라지마 화산의 역사와 분화 기록, 지형 모형을 살펴보는 안내 시설이에요.", mapQuery: "桜島ビジターセンター", stayMinutes: 60, interests: ["자연", "전시"] },
    { name: "이부스키 온천", aliases: ["이부스키", "指宿温泉"], category: "휴식", area: "이부스키", indoor: false, fits: "여유로운 휴식 · 가족 여행", note: "천연 모래찜질 온천(스나무시)으로 유명한 가고시마 남부 온천 지역이에요.", mapQuery: "指宿温泉 鹿児島", stayMinutes: 120, interests: ["온천", "여유로운 휴식"] },
    { name: "텐몬칸", aliases: ["덴몬칸", "天文館"], category: "쇼핑", area: "텐몬칸", indoor: true, fits: "쇼핑 · 맛집 탐방", note: "아케이드 지붕이 이어진 가고시마 최대 번화가로 지역 맛집과 쇼핑 매장이 모여 있어요.", mapQuery: "天文館 鹿児島", stayMinutes: 90, interests: ["쇼핑", "맛집 탐방"] },
  ],
  nagoya: [
    { name: "나고야 성", aliases: ["나고야성", "名古屋城"], category: "관광", area: "나고야성·사카에 북쪽", indoor: false, fits: "관광 명소 · 자연과 산책", note: "금빛 샤치호코와 혼마루 어전으로 유명한 나고야의 대표 성곽 관광지예요. 경내 이동은 야외 구간이 많아 비 오는 날에는 실내 대체 일정을 고려할 수 있어요.", mapQuery: "名古屋城", stayMinutes: 90, interests: ["역사", "관광 명소"] },
    { name: "오스 상점가", aliases: ["오스 칸논 상점가", "大須商店街"], category: "쇼핑", area: "오스", indoor: true, fits: "쇼핑 · 맛집 탐방", note: "지붕 아케이드가 이어져 비를 피해 길거리 음식과 쇼핑을 함께 즐기기 좋은 나고야 대표 상점가예요.", mapQuery: "大須商店街", stayMinutes: 90, interests: ["쇼핑", "맛집 탐방"] },
    { name: "지브리 파크", aliases: ["ジブリパーク"], category: "관광", area: "나가쿠테", indoor: false, fits: "관광 명소 · 가족 여행", note: "아이치 지구박람회 기념공원 안에 조성된 지브리 테마 공원이에요. 사전 예약제 구역이 있어 입장권과 운영 정보를 반드시 공식 안내에서 확인해 주세요.", mapQuery: "ジブリパーク", stayMinutes: 180, interests: ["가족 여행", "전시"] },
    { name: "나고야항 수족관", aliases: ["名古屋港水族館"], category: "관광", area: "나고야항", indoor: true, fits: "가족 여행 · 관광 명소", note: "범고래·돌고래·펭귄 등 다양한 해양 생물을 실내에서 관람할 수 있는 대형 수족관이에요.", mapQuery: "名古屋港水族館", stayMinutes: 120, interests: ["가족 여행", "해양 생물"] },
    { name: "히가시야마 동식물원", aliases: ["東山動植物園"], category: "관광", area: "히가시야마", indoor: false, fits: "자연과 산책 · 가족 여행", note: "넓은 야외 동물원과 식물원 온실이 함께 있는 나고야의 대표 공원 시설이에요.", mapQuery: "東山動植物園", stayMinutes: 150, interests: ["자연과 산책", "가족 여행"] },
    { name: "나고야시 과학관", aliases: ["名古屋市科学館"], category: "관광", area: "후시미·사카에", indoor: true, fits: "가족 여행 · 관광 명소", note: "거대한 구체형 플라네타륨과 체험형 과학 전시를 실내에서 둘러보는 과학관이에요.", mapQuery: "名古屋市科学館", stayMinutes: 120, interests: ["과학", "전시"] },
    { name: "아쓰타 신궁", aliases: ["아츠타 신궁", "熱田神宮"], category: "관광", area: "아쓰타", indoor: false, fits: "자연과 산책 · 관광 명소", note: "울창한 숲길 안에 자리한 유서 깊은 신사로 야외 참배 구간을 걸으며 둘러보는 곳이에요.", mapQuery: "熱田神宮", stayMinutes: 75, interests: ["역사", "산책"] },
  ],
  anyang: [
    { name: "안양예술공원", aliases: ["안양 예술공원"], category: "관광", area: "석수동·관악산", indoor: false, fits: "자연과 산책 · 관광 명소", note: "계곡과 숲길 곳곳에 공공예술 작품이 놓인 안양 대표 야외 산책 명소예요. 비가 오면 인근 안양박물관·김중업건축박물관·안양파빌리온으로 옮기기 좋아요.", mapQuery: "안양예술공원 경기도 안양시 만안구", stayMinutes: 90, interests: ["자연과 산책", "예술"] },
    { name: "평촌중앙공원", aliases: ["평촌 중앙공원"], category: "휴식", area: "평촌", indoor: false, fits: "자연과 산책 · 가족 여행", note: "도심 속 넓은 산책로와 녹지가 펼쳐진 야외 공원이에요.", mapQuery: "평촌중앙공원 경기도 안양시 동안구 관평로 149", stayMinutes: 60, interests: ["산책", "휴식"] },
    { name: "삼막사", aliases: ["안양 삼막사"], category: "관광", area: "삼성산·석수동", indoor: false, fits: "자연과 산책 · 관광 명소", note: "삼성산 자락에 자리한 전통 사찰로 야외 산행·산책 구간이 있어요.", mapQuery: "삼막사 경기도 안양시 만안구", stayMinutes: 90, interests: ["역사", "자연과 산책"] },
    { name: "안양일번가", aliases: ["안양 일번가"], category: "쇼핑", area: "안양역", indoor: false, fits: "쇼핑 · 맛집 탐방", note: "안양역 앞 대표 번화가로 식당·카페·상점이 밀집한 지역 상권이에요.", mapQuery: "안양일번가 경기도 안양시 만안구", stayMinutes: 90, interests: ["쇼핑", "지역 상권"] },
  ],
  busan: [
    { name: "해운대 해수욕장", aliases: ["해운대해수욕장"], category: "관광", area: "해운대", indoor: false, fits: "자연과 산책 · 관광 명소", note: "부산의 대표 해변 산책 명소예요. 비가 오면 바로 앞 SEA LIFE 부산아쿠아리움이나 인근 센텀시티로 옮기기 좋아요.", mapQuery: "해운대 해수욕장 부산광역시 해운대구", stayMinutes: 90, interests: ["바다", "산책"] },
    { name: "감천문화마을", aliases: ["감천 문화마을"], category: "관광", area: "사하구", indoor: false, fits: "관광 명소 · 사진", note: "계단식 색채 마을 골목을 걷는 야외 명소로 비 오는 날엔 미끄러울 수 있어요.", mapQuery: "감천문화마을 부산광역시 사하구", stayMinutes: 90, interests: ["사진", "산책"] },
    { name: "광안리 해수욕장", aliases: ["광안리해수욕장"], category: "관광", area: "수영구", indoor: false, fits: "자연과 산책 · 여유로운 휴식", note: "광안대교 전망과 해변 산책로가 이어지는 야외 해변 명소예요.", mapQuery: "광안리 해수욕장 부산광역시 수영구", stayMinutes: 90, interests: ["바다", "야경"] },
    { name: "흰여울문화마을", aliases: ["흰여울 문화마을"], category: "관광", area: "영도", indoor: false, fits: "자연과 산책 · 사진", note: "영도 해안 절벽을 따라 걷는 야외 산책길이에요. 비가 오면 인근 국립해양박물관으로 옮기기 좋아요.", mapQuery: "흰여울문화마을 부산광역시 영도구", stayMinutes: 90, interests: ["바다", "산책"] },
  ],
  seoul: [
    { name: "경복궁", aliases: ["서울 경복궁"], category: "관광", area: "종로", indoor: false, fits: "관광 명소 · 자연과 산책", note: "조선의 대표 법궁으로 야외 경내를 거닐며 관람하는 명소예요. 비가 오면 인근 국립현대미술관 서울로 옮기기 좋아요.", mapQuery: "경복궁 서울특별시 종로구 사직로 161", stayMinutes: 90, interests: ["역사", "관광 명소"] },
    { name: "북촌 한옥마을", aliases: ["북촌한옥마을"], category: "관광", area: "종로", indoor: false, fits: "관광 명소 · 사진", note: "전통 한옥 골목을 걷는 야외 산책 코스로 비 오는 날 언덕길 이동에 주의가 필요해요.", mapQuery: "북촌 한옥마을 서울특별시 종로구", stayMinutes: 75, interests: ["역사", "산책"] },
    { name: "반포 한강공원", aliases: ["반포한강공원"], category: "휴식", area: "서초", indoor: false, fits: "자연과 산책 · 여유로운 휴식", note: "한강변 산책과 피크닉을 즐기는 야외 공원이에요.", mapQuery: "반포 한강공원 서울특별시 서초구", stayMinutes: 90, interests: ["자연과 산책", "휴식"] },
  ],
  jeju: [
    { name: "성산일출봉", aliases: ["성산 일출봉"], category: "관광", area: "성산", indoor: false, fits: "자연과 산책 · 관광 명소", note: "유네스코 세계자연유산 화산체로 야외 탐방로를 오르는 명소예요. 비·강풍 시 인근 아쿠아플라넷 제주로 옮기기 좋아요.", mapQuery: "성산일출봉 제주특별자치도 서귀포시 성산읍", stayMinutes: 90, interests: ["자연과 산책", "전망"] },
    { name: "섭지코지", aliases: ["제주 섭지코지"], category: "관광", area: "성산", indoor: false, fits: "자연과 산책", note: "제주 동쪽 해안 절경을 따라 걷는 야외 산책로예요.", mapQuery: "섭지코지 제주특별자치도 서귀포시 성산읍", stayMinutes: 75, interests: ["바다", "산책"] },
    { name: "함덕 해수욕장", aliases: ["함덕해수욕장"], category: "관광", area: "조천", indoor: false, fits: "자연과 산책 · 여유로운 휴식", note: "에메랄드빛 바다와 서우봉 산책로가 이어지는 야외 해변이에요.", mapQuery: "함덕 해수욕장 제주특별자치도 제주시 조천읍", stayMinutes: 90, interests: ["바다", "휴식"] },
  ],
};

export function landmarksFor(destination: string): Place[] {
  if (/마[쓰츠]야마|松山|matsuyama/i.test(destination)) return LANDMARKS.matsuyama;
  if (/가고시마|鹿児島|kagoshima/i.test(destination)) return LANDMARKS.kagoshima;
  if (/나고야|名古屋|nagoya/i.test(destination)) return LANDMARKS.nagoya;
  if (/안양|anyang/i.test(destination)) return LANDMARKS.anyang;
  if (/부산|busan/i.test(destination)) return LANDMARKS.busan;
  if (/서울|seoul/i.test(destination)) return LANDMARKS.seoul;
  if (/제주|jeju/i.test(destination)) return LANDMARKS.jeju;
  return [];
}

export function stayMinutesFor(name: string, destination: string, category: string) {
  const p = [...curatedPlacesFor(destination), ...landmarksFor(destination)].find((item) => matchesPlaceName(item, name));
  return p?.stayMinutes ?? ({ 관광: 90, 쇼핑: 75, 맛집: 60, 휴식: 60, 숙박: 30, 이동: 0 }[category] ?? 60);
}

export function closureOn(place: Place, date: string) {
  return place.closedPeriods?.find((period) => period.from <= date && date <= period.to);
}

// 과거 학습 데이터 때문에 AI가 자주 잘못 추천하는 폐업 시설 또는 관광지가 아닌 교통 노선명 차단 목록
export const KNOWN_INVALID_AI_PLACES: { pattern: RegExp; destination?: RegExp; reason: string }[] = [
  { pattern: /돌핀\s*포트|ドルフィンポート|dolphin\s*port/i, destination: /가고시마|鹿児島|kagoshima/i, reason: "가고시마 돌핀 포트는 영업을 종료한 시설이에요." },
  { pattern: /시티\s*뷰(?:\s*버스)?|순환\s*버스|시내\s*버스|관광\s*버스|노면\s*전차\s*탑승|트램\s*탑승|지하철\s*패스|교통\s*패스/i, reason: "버스 노선이나 교통수단 자체는 방문 장소가 아니에요." },
];

export function invalidAiPlaceReason(name: string, destination: string): string | null {
  for (const rule of KNOWN_INVALID_AI_PLACES) {
    if (rule.destination && !rule.destination.test(destination)) continue;
    if (rule.pattern.test(name)) return rule.reason;
  }
  return null;
}

export function canonicalizePlaceName(name: string, destination: string): string {
  const known = [...curatedPlacesFor(destination), ...landmarksFor(destination)];
  const matched = known.find((p) => matchesPlaceName(p, name));
  return matched ? matched.name : name.trim();
}

export function excludedClosedPlaces(destination: string, startDate: string, endDate: string, exactDate?: string) {
  return curatedPlacesFor(destination)
    .map((place) => {
      const period = exactDate
        ? closureOn(place, exactDate)
        : place.closedPeriods?.find((p) => p.from <= endDate && startDate <= p.to);
      return period ? { name: place.name, from: period.from, to: period.to, reason: period.reason } : null;
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
}

export function catalogStatus(destination: string) {
  const count = curatedPlacesFor(destination).filter((p) => p.indoor && !/모의/.test(p.name)).length;
  return {
    supported: count > 0,
    count,
    cities: ["안양", "부산", "서울", "제주", "후쿠오카", "마쓰야마", "오사카", "가고시마", "나고야"],
  };
}

export function isBroadPlaceName(name: string, destination = "") {
  const compact = (value: string) => value.replace(/\s+/g, "").toLowerCase();
  const value = compact(name);
  if (!value) return true;
  if (destination && value === compact(destination)) return true;
  if (/^(난바|남바|난바지역|도톤보리|신사이바시|우메다|오사카|하카타|텐진|마쓰야마|가고시마|なんば|難波|道頓堀|心斎橋|梅田|namba|dotonbori|shinsaibashi|umeda|현지식당|현지맛집|근처식당|근처맛집|근처카페|호텔|숙소|점심|저녁|아침|식사|쇼핑|쇼핑하기|자유시간|휴식|산책|관광)$/.test(value)) {
    return true;
  }
  // "난바에서 밥 먹기", "근처 식당에서 점심", "시내 자유시간", "프로방스마을 레스토랑" 같은 두루뭉실한 표현 차단
  return /(에서밥먹기|에서식사|에서점심|에서저녁|에서쇼핑|근처식당|근처맛집|근처카페|근처레스토랑|주변식당|주변카페|주변레스토랑|현지식당|현지맛집|현지레스토랑|마을레스토랑|자유시간|쇼핑하기|밥먹기|카페휴식|휴식시간)$/.test(value);
}

export function curatedPlacesFor(destination: string): Place[] {
  if (/후쿠오카|福岡|fukuoka/i.test(destination)) return PLACES.filter((place) => !/모의/.test(place.name));
  if (/마[쓰츠]야마|松山|matsuyama/i.test(destination)) return MATSUYAMA_PLACES;
  if (/오사카|大阪|osaka/i.test(destination)) return OSAKA_PLACES;
  if (/가고시마|鹿児島|kagoshima/i.test(destination)) return KAGOSHIMA_PLACES;
  if (/나고야|名古屋|nagoya/i.test(destination)) return NAGOYA_PLACES;
  if (/안양|anyang/i.test(destination)) return ANYANG_PLACES;
  if (/부산|busan/i.test(destination)) return BUSAN_PLACES;
  if (/서울|seoul/i.test(destination)) return SEOUL_PLACES;
  if (/제주|jeju/i.test(destination)) return JEJU_PLACES;
  return [];
}

export function matchesPlaceName(place: Place, name: string): boolean {
  const normalize = (value: string) => value.replace(/[\s·・.,()（）-]/g, "").toLowerCase();
  const normalized = normalize(name);
  return !!normalized && [place.name, ...(place.aliases ?? [])].some((alias) => {
    const candidate = normalize(alias);
    return normalized.includes(candidate) || candidate.includes(normalized);
  });
}
