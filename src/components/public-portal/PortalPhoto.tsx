import React, { useEffect, useState } from "react";
import { resolveMediaUrl } from "../../lib/publicPortalData";

interface PortalPhotoProps {
  src?: string | null;
  alt: string;
  eager?: boolean;
  isVideo?: boolean;
}

const VideoPlayBadge: React.FC = () => (
  <span className="fp-video-play-badge" aria-hidden="true">
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <polygon points="7 4 20 12 7 20 7 4" />
    </svg>
  </span>
);

export const PortalPhoto: React.FC<PortalPhotoProps> = ({
  src,
  alt,
  eager = false,
  isVideo = false,
}) => {
  const resolvedSrc = resolveMediaUrl(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  if (!resolvedSrc || failed) {
    return (
      <>
        <span className="fp-photo-blank" aria-hidden="true">
          <img
            src="/logo.png"
            alt=""
            draggable={false}
            className="fp-photo-blank-logo"
          />
        </span>
        {isVideo && <VideoPlayBadge />}
      </>
    );
  }

  return (
    <>
      <img
        src={resolvedSrc}
        alt={alt}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        draggable={false}
        referrerPolicy="no-referrer"
        className="fp-photo-img"
        onError={() => setFailed(true)}
      />
      {isVideo && <VideoPlayBadge />}
    </>
  );
};
