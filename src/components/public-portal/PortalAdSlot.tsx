import React, { useEffect, useRef } from "react";
import { getSafeLink, PublicAd } from "../../lib/publicPortalData";

interface PortalAdSlotProps {
  ad?: PublicAd;
  wrapped?: boolean;
}

export const PortalAdSlot: React.FC<PortalAdSlotProps> = ({ ad, wrapped = false }) => {
  const boxRef = useRef<HTMLDivElement | HTMLAnchorElement | null>(null);

  const hasImage = Boolean(ad?.img);
  const hasText = Boolean(ad?.text);
  const visible = Boolean(ad && ad.active && (hasImage || hasText));

  useEffect(() => {
    if (!visible || !ad || !boxRef.current) return;
    const w = ad.w > 0 ? ad.w : 728;
    const h = ad.h > 0 ? ad.h : 90;
    boxRef.current.style.setProperty("--ad-max-w", `${w}px`);
    boxRef.current.style.setProperty("--ad-ratio", `${w} / ${h}`);
  }, [visible, ad]);

  if (!visible || !ad) {
    return null;
  }

  const safeHref = getSafeLink(ad.link);

  const content = hasImage ? (
    <>
      <img
        src={ad.img || ""}
        alt={ad.text || "বিজ্ঞাপন"}
        loading="lazy"
        referrerPolicy="no-referrer"
        draggable={false}
        className="fp-ad-img"
      />
      {ad.text && (
        <span className="fp-ad-img-caption">
          <span>{ad.text}</span>
          {ad.cta && <span className="fp-ad-cta-inline">{ad.cta}</span>}
        </span>
      )}
    </>
  ) : (
    <span className="fp-ad-text-inner">
      <span className="fp-ad-badge">বিজ্ঞাপন</span>
      <span className="fp-ad-text-copy">
        <strong className="fp-ad-text-title">{ad.text}</strong>
        {ad.subtext && <span className="fp-ad-text-sub">{ad.subtext}</span>}
      </span>
      <span className="fp-ad-text-cta">{ad.cta || "বিস্তারিত →"}</span>
    </span>
  );

  const className = hasImage ? "fp-ad-box" : "fp-ad-box fp-ad-box--text";

  const inner = safeHref ? (
    <a
      ref={(el) => {
        boxRef.current = el;
      }}
      href={safeHref}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      aria-label={ad.text || "বিজ্ঞাপন"}
    >
      {content}
    </a>
  ) : (
    <div
      ref={(el) => {
        boxRef.current = el;
      }}
      className={className}
    >
      {content}
    </div>
  );

  if (wrapped) {
    return <div className="fp-ad-wrap">{inner}</div>;
  }
  return inner;
};
