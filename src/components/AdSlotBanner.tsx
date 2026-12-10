import React from "react";
import { ExternalLink } from "lucide-react";
import { AdPlacement, Advertisement } from "../types/portal";
import { getSafeHref, getSafeImageSrc } from "../utils/url";

interface AdSlotBannerProps {
  ads: Advertisement[];
  placement: AdPlacement;
  apiBaseUrl?: string;
  className?: string;
}

export const AdSlotBanner: React.FC<AdSlotBannerProps> = ({
  ads,
  placement,
  apiBaseUrl = "",
  className = "",
}) => {
  const activeAd = ads.find((ad) => ad.placement === placement && ad.active);
  if (!activeAd) return null;

  const safeImg = getSafeImageSrc(activeAd.imageUrl);
  const safeTarget = getSafeHref(activeAd.targetUrl);

  const handleTrackClick = () => {
    fetch(`${apiBaseUrl}/api/public/ads/${encodeURIComponent(activeAd.id)}/click`, {
      method: "POST",
    }).catch(() => {});
  };

  const isSquare = placement === "mid_rect_336";

  return (
    <div
      className={`${isSquare ? "mx-auto max-w-[360px]" : "w-full"} ${className}`}
      onContextMenu={(e) => e.preventDefault()}
    >
      <a
        href={safeTarget}
        target={safeTarget !== "#" ? "_blank" : undefined}
        rel={safeTarget !== "#" ? "noopener noreferrer" : undefined}
        onClick={(e) => {
          handleTrackClick();
          if (safeTarget === "#") e.preventDefault();
        }}
        className={`group block border border-[#e60000]/35 bg-[#fff5f5] rounded-md overflow-hidden transition-colors hover:border-[#e60000] ${
          isSquare ? "p-6 text-center min-h-[220px] flex flex-col items-center justify-center" : "px-5 py-4"
        }`}
      >
        {safeImg ? (
          <div className="relative select-none w-full">
            <img
              src={safeImg}
              alt={activeAd.title}
              loading="lazy"
              draggable={false}
              referrerPolicy="no-referrer"
              className={`w-full object-cover pointer-events-none select-none ${
                isSquare ? "aspect-[6/5]" : "max-h-[100px]"
              }`}
            />
            <div aria-hidden="true" className="absolute inset-0 z-10 bg-transparent" />
            <span className="mt-1 inline-block text-[11px] text-[#6b6b73]">
              বিজ্ঞাপন · {activeAd.sponsorName}
            </span>
          </div>
        ) : (
          <div
            className={`flex ${
              isSquare
                ? "flex-col items-center gap-2.5"
                : "flex-col sm:flex-row sm:items-center justify-between gap-3"
            }`}
          >
            <div className="min-w-0">
              <div className="text-[11px] text-[#6b6b73]">
                বিজ্ঞাপন · {activeAd.sponsorName}
              </div>
              <h4
                className={`font-serif font-bold text-[#e60000] leading-snug mt-0.5 ${
                  isSquare ? "text-xl" : "text-base sm:text-lg"
                }`}
              >
                {activeAd.title}
              </h4>
              {activeAd.tagline && (
                <p className="mt-1 text-xs sm:text-sm text-[#17171a] leading-relaxed">
                  {activeAd.tagline}
                </p>
              )}
            </div>
            <span className="inline-flex min-h-[44px] items-center gap-1.5 shrink-0 bg-[#e60000] text-white px-4 py-2 text-xs font-semibold rounded-sm group-hover:bg-[#b80000] transition-colors">
              <span>বিস্তারিত</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </span>
          </div>
        )}
      </a>
    </div>
  );
};
