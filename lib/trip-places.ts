import db from "@/lib/db";
import { curatedPlacesFor, isBroadPlaceName, matchesPlaceName, closureOn } from "@/lib/places";
import type { Place } from "@/lib/places";

export function getCandidatePlaces(): Place[] {
  const trip = db.prepare("SELECT destination FROM trips WHERE trip_id=1").get() as { destination: string } | undefined;
  if (!trip) return [];
  const curated = curatedPlacesFor(trip.destination);
  const indoor = db.prepare("SELECT DISTINCT place_name,place_category FROM itinerary WHERE trip_id=1 AND is_outdoor=0 AND place_category IN ('관광','맛집','쇼핑')")
    .all() as { place_name: string; place_category: string }[];
  const result = [...curated];
  for (const item of indoor) {
    if (!result.some((place) => place.name === item.place_name) && !isBroadPlaceName(item.place_name, trip.destination) && !/모의/.test(item.place_name)) {
      result.push({ name: item.place_name, category: item.place_category, area: trip.destination, indoor: true, note: "현재 여행 일정에 등록한 실내 장소. 실제 지점·운영정보는 지도에서 확인해 주세요." });
    }
  }
  return result;
}

export function getAvailableCandidatePlaces(date?: string): Place[] {
  const trip = db.prepare("SELECT start_date,end_date FROM trips WHERE trip_id=1").get() as {start_date:string;end_date:string}|undefined;
  const scheduled = db.prepare("SELECT place_name FROM itinerary WHERE trip_id=1").all() as { place_name: string }[];
  return getCandidatePlaces().filter((place) => place.indoor && !/모의/.test(place.name) &&
    !(date ? closureOn(place,date) : place.closedPeriods?.some(p=>trip && p.from<=trip.end_date && trip.start_date<=p.to)) &&
    !scheduled.some((item) => !isBroadPlaceName(item.place_name) && matchesPlaceName(place, item.place_name)));
}
