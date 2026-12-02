import { getPlaceInfo } from "@/lib/place-info";

export default function PlaceLinks({ name, destination }: { name: string; destination: string }) {
  const info = getPlaceInfo(name, destination);
  if (info.isMock) return <p className="text-xs text-[#b45309]">모의 장소 · 실제 가게를 먼저 정해 주세요</p>;
  return (
    <div className="flex flex-wrap gap-2 text-xs font-semibold">
      <a href={info.mapsUrl!} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-[#dbeafe] bg-white px-2.5 py-1.5 text-[#0052ff] transition hover:bg-[#eef4ff]">구글 지도 · 리뷰·사진 ↗</a>
      <a href={info.youtubeUrl!} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-[#e5e8eb] bg-white px-2.5 py-1.5 text-[#4b5563] transition hover:bg-[#f9fafb]">유튜브 검색 ↗</a>
    </div>
  );
}
