"use client";

import { useId, useRef, useState } from "react";
import { getPlaceInfo } from "@/lib/place-info";
import PlaceLinks from "./PlaceLinks";

type PreviewData = {
  imageUrl: string | null;
  imageSource: string | null;
  wikiUrl: string | null;
  summary: string | null;
  summarySource: "curated" | "wikipedia" | "ai" | "fallback";
};

export default function PlaceDetails({ name, destination }: { name: string; destination: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const info = getPlaceInfo(name, destination);
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [loading, setLoading] = useState(false);
  const [imgBroken, setImgBroken] = useState(false);
  const fetchedRef = useRef(false);

  async function openModal() {
    dialog.current?.showModal();
    if (fetchedRef.current || info.isMock) return;
    fetchedRef.current = true;
    setLoading(true);
    try {
      const res = await fetch(`/api/place-preview?name=${encodeURIComponent(name)}&destination=${encodeURIComponent(destination)}`);
      const data = await res.json();
      if (res.ok && data.ok) {
        setPreview({
          imageUrl: data.imageUrl ?? null,
          imageSource: data.imageSource ?? null,
          wikiUrl: data.wikiUrl ?? null,
          summary: data.summary ?? null,
          summarySource: data.summarySource ?? "fallback",
        });
      }
    } catch {
      // 실패해도 기본 안내와 구글 지도 링크를 그대로 보여줘요.
    } finally {
      setLoading(false);
    }
  }

  const displaySummary = preview?.summary ?? info.note;
  const showImage = Boolean(preview?.imageUrl && !imgBroken);

  return (
    <>
      <button
        type="button"
        onClick={() => void openModal()}
        aria-haspopup="dialog"
        className="inline-flex min-h-[30px] items-center text-left text-[15px] font-bold text-[#111827] transition hover:text-[#0052ff] active:text-[#0040cc] focus-visible:rounded focus-visible:outline-2 focus-visible:outline-[#0052ff]"
      >
        <span>{name}</span><span className="ml-1 text-xs font-normal text-[#9ca3af]" aria-hidden="true">↗</span>
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}
        className="fixed inset-0 m-auto max-h-[88dvh] w-[calc(100%_-_32px)] max-w-md overflow-y-auto rounded-3xl border-0 bg-white p-0 text-[#191f28] shadow-2xl backdrop:bg-[#191f28]/35 backdrop:backdrop-blur-sm"
      >
        {/* 상단 대표 사진 영역 */}
        {loading && !preview && (
          <div className="flex h-44 w-full items-center justify-center bg-[#f2f4f6] text-xs font-medium text-[#6b7684]">
            장소 사진과 설명을 불러오고 있어요…
          </div>
        )}
        {showImage && (
          <div className="relative h-48 w-full overflow-hidden bg-[#f2f4f6]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={preview!.imageUrl!}
              alt={`${name} 대표 사진`}
              referrerPolicy="no-referrer"
              onError={() => setImgBroken(true)}
              className="h-full w-full object-cover"
            />
            {preview?.imageSource && (
              <span className="absolute bottom-2.5 right-2.5 rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-xs">
                사진 · {preview.imageSource}
              </span>
            )}
          </div>
        )}

        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="mb-1 text-xs font-semibold text-[#0052ff]">{destination} · 장소 살펴보기</p>
              <h2 id={titleId} className="text-xl font-extrabold tracking-tight text-[#111827]">
                {name}
                {info.canonicalName !== name && (
                  <span className="ml-2 text-sm font-medium text-[#6b7280]">({info.canonicalName})</span>
                )}
              </h2>
            </div>
            <button
              type="button"
              aria-label="장소 정보 닫기"
              onClick={() => dialog.current?.close()}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f2f4f6] text-base text-[#4e5968] hover:bg-[#e5e8eb] active:bg-[#d1d6db]"
            >
              ✕
            </button>
          </div>

          {(info.area || info.category || info.indoor !== undefined) && (
            <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
              {info.indoor !== undefined && (
                <span className={`rounded-full px-2.5 py-1 font-semibold ${info.indoor ? "bg-[#eef2ff] text-[#3b5bdb]" : "bg-[#fff4e6] text-[#d9480f]"}`}>
                  {info.indoor ? "실내" : "야외"}
                </span>
              )}
              {info.area && <span className="rounded-full bg-[#f2f4f6] px-2.5 py-1 text-[#4e5968]">{info.area}</span>}
              {info.category && <span className="rounded-full bg-[#f2f4f6] px-2.5 py-1 text-[#6b7684]">{info.category}</span>}
            </div>
          )}

          <p className="mt-4 text-sm leading-6 text-[#333d4b]">{displaySummary}</p>
          {preview?.summarySource === "ai" && (
            <p className="mt-1.5 text-[11px] text-[#8b95a1]">AI 기본 장소 소개예요. 실제 영업시간·가격·리뷰는 구글 지도에서 확인해 주세요.</p>
          )}
          {preview?.summarySource === "wikipedia" && (
            <p className="mt-1.5 text-[11px] text-[#8b95a1]">위키백과 개요를 바탕으로 보여드려요.</p>
          )}

          {info.fits && (
            <p className="mt-3 rounded-lg border border-[#dbeafe] bg-[#f8fbff] px-3 py-2 text-xs font-medium text-[#0052ff]">
              잘 맞는 여행 취향: {info.fits}
            </p>
          )}
          {info.caution && (
            <p className="mt-2.5 rounded-xl bg-[#fff7ed] px-3 py-2 text-xs leading-5 text-[#9a3412]">
              참고 안내: {info.caution}
            </p>
          )}

          {!loading && !showImage && !info.isMock && (
            <p className="mt-3 rounded-xl bg-[#f9fafb] px-3 py-2 text-xs text-[#6b7684]">
              공개 백과 대표 사진이 등록되지 않은 장소예요. 아래 구글 지도에서 최신 사진과 방문자 리뷰를 바로 보실 수 있어요.
            </p>
          )}

          <div className="mt-5"><PlaceLinks name={name} destination={destination} /></div>
          <p className="mt-4 text-xs leading-5 text-[#8b95a1]">
            실제 운영시간·휴무·예약 가능 여부와 최신 리뷰는 구글 지도와 공식 안내에서 확인해 주세요.
          </p>
          <div className="mt-3 flex flex-wrap gap-4">
            {info.sourceUrl && (
              <a href={info.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-[#0052ff] underline underline-offset-4">
                공식 장소 안내 보기 ↗
              </a>
            )}
            {preview?.wikiUrl && (
              <a href={preview.wikiUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-[#6b7684] underline underline-offset-4">
                위키백과 원문 ↗
              </a>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
