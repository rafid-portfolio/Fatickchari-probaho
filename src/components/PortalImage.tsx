import React, { useState } from "react";
import { Newspaper } from "lucide-react";
import { getSafeImageSrc } from "../utils/url";

interface PortalImageProps {
  src?: string;
  alt: string;
  className?: string;
  label?: string;
}

export const PortalImage: React.FC<PortalImageProps> = ({
  src,
  alt,
  className = "",
  label,
}) => {
  const [errored, setErrored] = useState(false);
  const safeSrc = getSafeImageSrc(src || "");

  if (!safeSrc || errored) {
    return (
      <div
        role="img"
        aria-label={alt}
        onContextMenu={(e) => e.preventDefault()}
        className={`relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#fff5f5] via-white to-[#f6f6f7] border border-[#e8e8e8] p-4 text-center select-none ${className}`}
      >
        <Newspaper className="h-6 w-6 text-[#e60000] mb-1.5 opacity-80" />
        <span className="text-[12px] font-medium text-[#6b6b73] line-clamp-2 max-w-[200px]">
          {label || alt}
        </span>
      </div>
    );
  }

  return (
    <div
      className="relative overflow-hidden select-none bg-[#f5f5f6]"
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
    >
      <img
        src={safeSrc}
        alt={alt}
        loading="lazy"
        decoding="async"
        draggable={false}
        referrerPolicy="no-referrer"
        onError={() => setErrored(true)}
        onContextMenu={(e) => e.preventDefault()}
        onDragStart={(e) => e.preventDefault()}
        className={`block bg-[#f5f5f6] pointer-events-none select-none ${className}`}
      />
      <div
        aria-hidden="true"
        onContextMenu={(e) => e.preventDefault()}
        onDragStart={(e) => e.preventDefault()}
        className="absolute inset-0 z-10 bg-transparent"
      />
    </div>
  );
};
