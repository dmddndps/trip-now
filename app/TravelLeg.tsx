"use client";

import { useEffect, useState } from "react";
import { travelTime } from "@/lib/travel-time";
import { getPlaceInfo } from "@/lib/place-info";

type Stop = Parameters<typeof travelTime>[1];
type Estimate = { minutes: number; label: string };

export default function TravelLeg({
  previous,
  next,
  destination,
  itineraryId,
}: {
  previous?: Stop;
  next: Stop;
  destination: string;
  itineraryId?: number;
}) {
  const initialEstimate = travelTime(previous, next);
  const [fetched, setFetched] = useState<{ key: string; value: Estimate | null } | null>(null);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);

  const pairKey = previous && previous.date === next.date && previous.place_name !== next.place_name
    ? `${destination}::${previous.place_name}::${next.place_name}`
    : "";

  useEffect(() => {
    if (!pairKey || initialEstimate || !itineraryId) return;
    if (fetched?.key === pairKey) return;
    let active = true;
    setLoadingKey(pairKey);
    const params = new URLSearchParams({
      destination,
      from: previous!.place_name,
      to: next.place_name,
      itinerary_id: String(itineraryId),
    });
    fetch(`/api/travel-estimate?${params.toString()}`)
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        setFetched({ key: pairKey, value: data?.ok && data.estimate ? data.estimate : null });
      })
      .catch(() => {
        if (active) setFetched({ key: pairKey, value: null });
      })
      .finally(() => {
        if (active) setLoadingKey((prev) => (prev === pairKey ? null : prev));
      });
    return () => {
      active = false;
    };
  }, [pairKey, initialEstimate, itineraryId, destination, previous, next, fetched]);

  if (!previous || previous.date !== next.date || previous.place_name === next.place_name) return null;

  const estimate = initialEstimate ?? (fetched?.key === pairKey ? fetched.value : null);
  const isEstimating = !estimate && loadingKey === pairKey;
  const from = getPlaceInfo(previous.place_name, destination);
  const to = getPlaceInfo(next.place_name, destination);
  const url = new URL("https://www.google.com/maps/dir/");
  url.search = new URLSearchParams({ api: "1", origin: from.query, destination: to.query }).toString();

  return (
    <div className="ml-5 flex flex-wrap items-center gap-x-2 border-l border-dashed border-[#d1d5db] py-1.5 pl-4 text-xs text-[#6b7280]">
      <span>
        {estimate
          ? `${estimate.label} 약 ${estimate.minutes}분`
          : isEstimating
            ? "예상 이동시간 계산 중…"
            : "이동시간 확인 필요"}
      </span>
      {!from.isMock && !to.isMock && (
        <a href={url.toString()} target="_blank" rel="noopener noreferrer" className="font-medium text-[#0052ff] hover:underline">
          구간 길찾기 ↗
        </a>
      )}
    </div>
  );
}
