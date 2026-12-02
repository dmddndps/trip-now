type Stop = { place_name: string; date: string; travel_to?: string | null; travel_from?: string | null; travel_minutes?: number | null };

const knownLegs = [
  // 계획용 추정치에는 전차 대기와 역에서의 도보 이동 여유를 포함해요.
  { from: /오카이도|大街道/, to: /도고\s*온천\s*본관|道後温泉本館/, minutes: 25, label: "전차·도보 예상" },
  { from: /마[쓰츠]야마\s*성|松山城/, to: /오카이도|大街道/, minutes: 20, label: "이동 예상" },
  { from: /사카노우에노쿠모|坂の上の雲/, to: /오카이도|大街道/, minutes: 7, label: "도보 예상" },
  { from: /에히메현\s*미술관|愛媛県美術館/, to: /오카이도|大街道/, minutes: 12, label: "전차·도보 예상" },
  { from: /반스이소|萬翠荘/, to: /오카이도|大街道/, minutes: 6, label: "도보 예상" },
  { from: /오카이도|大街道/, to: /마[쓰츠]야마\s*미[쓰츠]코시|미[쓰츠]코시\s*마[쓰츠]야마|松山三越/, minutes: 5, label: "도보 예상" },
  { from: /오카이도|大街道/, to: /고시키|五志喜|카도야|かどや/, minutes: 6, label: "도보 예상" },
  { from: /도고\s*맥주관|道後麦酒館/, to: /도고\s*온천\s*본관|道後温泉本館/, minutes: 5, label: "도보 예상" },
  { from: /도고\s*온천\s*본관|道後温泉本館|도고\s*맥주관|道後麦酒館/, to: /시키\s*기념\s*박물관|子規記念博物館/, minutes: 10, label: "도보 예상" },
  { from: /이시테지|石手寺/, to: /도고\s*(온천|맥주관)|道後温泉/, minutes: 20, label: "도보·버스 예상" },
  { from: /이시테지|石手寺/, to: /시키\s*기념\s*박물관|子規記念博物館/, minutes: 18, label: "도보·버스 예상" },
  // 가고시마 주요 구간 추정치
  { from: /텐몬칸|덴몬칸|天文館/, to: /레이메이칸|黎明館|가고시마\s*시립\s*미술관|근대문학관/, minutes: 12, label: "도보 예상" },
  { from: /텐몬칸|덴몬칸|天文館/, to: /아뮤\s*플라자|가고시마\s*중앙역|アミュプラザ/, minutes: 15, label: "전차 예상" },
  { from: /센간엔|센가인|仙巌園/, to: /이오월드|가고시마\s*수족관|いおワールド/, minutes: 20, label: "버스·차량 예상" },
  { from: /이오월드|가고시마\s*수족관|いおワールド/, to: /아뮤\s*플라자|アミュプラザ/, minutes: 20, label: "전차·도보 예상" },
  // 나고야 주요 구간 추정치
  { from: /나고야\s*성|名古屋城/, to: /오스\s*상점가|大須商店街/, minutes: 20, label: "지하철·도보 예상" },
  { from: /오아시스\s*21|オアシス21/, to: /나고야\s*TV\s*타워|미라이\s*타워|도쿠가와\s*미술관|도요타\s*산업기술\s*기념관/, minutes: 20, label: "지하철·도보 예상" },
  { from: /나고야\s*TV\s*타워|미라이\s*타워/, to: /오아시스\s*21|オアシス21/, minutes: 5, label: "도보 예상" },
  // 오사카 난바·도톤보리·신사이바시 주요 구간 추정치
  { from: /도톤보리|가미가타\s*우키요에|나미키자|쿠쿠루/, to: /난바|남바|몬자무기|몬자\s*산큐|모토무라\s*규카츠\s*난바/, minutes: 8, label: "도보 예상" },
  { from: /도톤보리|가미가타\s*우키요에|나미키자|쿠쿠루/, to: /신사이바시|다이마루\s*신사이바시|파르코/, minutes: 10, label: "도보 예상" },
  { from: /난바|남바|난바\s*파크스/, to: /신사이바시|다이마루\s*신사이바시|파르코/, minutes: 12, label: "도보·지하철 예상" },
  // 후쿠오카 주요 구간 추정치
  { from: /하카타|아뮤플라자\s*하카타/, to: /캐널시티|나카스|아시아\s*미술관|이치란|하나미도리/, minutes: 12, label: "도보·지하철 예상" },
  { from: /텐진|天神/, to: /나카스|캐널시티|아시아\s*미술관|이치란|오호리\s*공원/, minutes: 12, label: "도보·지하철 예상" },
];

export function travelTime(previous: Stop | undefined, next: Stop) {
  if (!previous || previous.date !== next.date) return null;
  const a = previous.place_name;
  const b = next.place_name;
  const leg = knownLegs.find(({ from, to }) => (from.test(a) && to.test(b)) || (from.test(b) && to.test(a)));
  if (leg) return { minutes: leg.minutes, label: leg.label ?? "도보 예상" };
  if (a === next.travel_from && b === next.travel_to && next.travel_minutes && a !== b) return { minutes: next.travel_minutes, label: "AI 이동 추정" };
  return null;
}

export function clockMinutes(time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}
