import React, { useEffect, useState } from "react";
import { resolveMediaUrl } from "../../lib/publicPortalData";

interface PortalPhotoProps {
  src?: string | null;
  alt: string;
  eager?: boolean;
}

export const PortalPhoto: React.FC<PortalPhotoProps> = ({
  src,
  alt,
  eager = false,
}) => {
  const resolvedSrc = resolveMediaUrl(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  if (!resolvedSrc || failed) {
    return (
      <span className="fp-photo-blank" aria-hidden="true">
        <img
          src="/logo.png"
          alt=""
          draggable={false}
          className="fp-photo-blank-logo"
        />
      </span>
    );
  }

  return (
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
  );
};
