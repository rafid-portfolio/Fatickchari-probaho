import React, { useEffect, useRef, useState } from "react";
import { resolveMediaUrl } from "../../lib/publicPortalData";
import { parseVideoEmbedInfo } from "../../lib/videoUtils";
import { PortalPhoto } from "./PortalPhoto";

interface LazyVideoPlayerProps {
  videoUrl: string;
  thumbnailUrl?: string | null;
  title: string;
}

const DEFAULT_LANDSCAPE_RATIO = 16 / 9;
const DEFAULT_SHORTS_RATIO = 9 / 16;

function clampRatio(val: number): number | null {
  if (!Number.isFinite(val) || val < 0.35 || val > 2.6) return null;
  return Number(val.toFixed(4));
}

export const LazyVideoPlayer: React.FC<LazyVideoPlayerProps> = ({
  videoUrl,
  thumbnailUrl,
  title,
}) => {
  const [playing, setPlaying] = useState(false);
  const [detectedRatio, setDetectedRatio] = useState<number | null>(null);
  const [thumbRatio, setThumbRatio] = useState<number | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);

  const info = parseVideoEmbedInfo(videoUrl);
  const resolvedThumb = resolveMediaUrl(thumbnailUrl);

  // Reset measured ratio when videoUrl changes
  useEffect(() => {
    setDetectedRatio(null);
    setPlaying(false);
  }, [info.originalUrl]);

  // Fast local probe of the uploaded thumbnail's natural aspect ratio (0ms extra backend call)
  useEffect(() => {
    setThumbRatio(null);
    if (!resolvedThumb) return;
    let active = true;
    const img = new Image();
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    img.onload = () => {
      if (!active) return;
      const r = clampRatio(img.naturalWidth / Math.max(1, img.naturalHeight));
      if (r) setThumbRatio(r);
    };
    img.src = resolvedThumb;
    return () => {
      active = false;
    };
  }, [resolvedThumb]);

  // Fetch exact video dimensions (width/height) from YouTube oEmbed / Facebook plugin metadata
  useEffect(() => {
    if (!info.valid || !info.originalUrl) return;
    let active = true;
    const controller = new AbortController();

    fetch(`/api/video-meta?url=${encodeURIComponent(info.originalUrl)}`, {
      signal: controller.signal,
    })
      .then((resp) => (resp.ok ? resp.json() : null))
      .then((data: { ok?: boolean; aspectRatio?: number } | null) => {
        if (!active || !data?.ok || typeof data.aspectRatio !== "number") return;
        const r = clampRatio(data.aspectRatio);
        if (r) setDetectedRatio(r);
      })
      .catch(() => {
        // Fallback to thumbnail or safe default aspect ratio
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [info.valid, info.originalUrl]);

  // Also listen for dynamic resize/dimension messages emitted by Facebook video plugin iframe
  useEffect(() => {
    if (!playing || info.provider !== "facebook") return;
    const handleMessage = (event: MessageEvent) => {
      if (!event.origin || !/\.facebook\.com$/i.test(new URL(event.origin).hostname)) {
        return;
      }
      const frameWidth = frameRef.current?.clientWidth || 0;
      if (frameWidth < 120) return;

      let heightPx = 0;
      let widthPx = 0;
      const payload = event.data;

      if (typeof payload === "string") {
        if (payload.startsWith("{")) {
          try {
            const parsed = JSON.parse(payload) as Record<string, unknown>;
            heightPx = Number(parsed.height || parsed.h || 0);
            widthPx = Number(parsed.width || parsed.w || 0);
          } catch {
            // Ignore non-JSON postMessage strings
          }
        } else {
          const params = new URLSearchParams(payload.replace(/^.*\?/, ""));
          heightPx = Number(params.get("height") || 0);
          widthPx = Number(params.get("width") || 0);
        }
      } else if (payload && typeof payload === "object") {
        const obj = payload as Record<string, unknown>;
        heightPx = Number(obj.height || obj.h || 0);
        widthPx = Number(obj.width || obj.w || 0);
      }

      if (heightPx >= 100 && widthPx >= 100) {
        const r = clampRatio(widthPx / heightPx);
        if (r) setDetectedRatio(r);
      } else if (heightPx >= 100 && heightPx <= 1400) {
        const r = clampRatio(frameWidth / heightPx);
        if (r) setDetectedRatio(r);
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [playing, info.provider]);

  if (!info.valid) {
    return null;
  }

  // Only treat YouTube Shorts as portrait by default before probing;
  // Facebook /reel/ URLs often host 16:9 or 1:1 videos, so prefer measured ratio or thumbnail ratio.
  const activeRatio =
    detectedRatio ??
    thumbRatio ??
    (info.provider === "youtube" && info.isVertical
      ? DEFAULT_SHORTS_RATIO
      : DEFAULT_LANDSCAPE_RATIO);

  const isPortrait = activeRatio < 0.92;
  const isSquareLike = activeRatio >= 0.92 && activeRatio <= 1.15;
  const frameMaxWidth = isPortrait
    ? `${Math.min(420, Math.max(300, Math.round(620 * activeRatio)))}px`
    : isSquareLike
    ? "520px"
    : "100%";

  const wrapStyle = {
    "--fp-video-ratio": String(activeRatio),
    "--fp-video-maxw": frameMaxWidth,
  } as React.CSSProperties;

  if (!info.isEmbeddable || !info.embedUrl) {
    return (
      <div className="fp-video-player-wrap" style={wrapStyle}>
        <div ref={frameRef} className="fp-video-frame">
          <PortalPhoto src={thumbnailUrl} alt={title} eager />
          <div className="fp-video-poster-overlay">
            <a
              href={info.originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="fp-video-ext-btn"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <polygon points="6 4 20 12 6 20 6 4" />
              </svg>
              <span>Facebook-এ দেখুন</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fp-video-player-wrap" style={wrapStyle}>
      <div ref={frameRef} className="fp-video-frame">
        {playing ? (
          <iframe
            src={info.embedUrl}
            title={title}
            className="fp-video-iframe"
            allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share; fullscreen"
            allowFullScreen
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <button
            type="button"
            className="fp-video-poster-btn"
            onClick={() => setPlaying(true)}
            aria-label={`ভিডিও চালান: ${title}`}
          >
            <PortalPhoto src={thumbnailUrl} alt={title} eager />
            <span className="fp-video-poster-overlay">
              <span className="fp-video-play-circle" aria-hidden="true">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor">
                  <polygon points="7 4 20 12 7 20 7 4" />
                </svg>
              </span>
              <span className="fp-video-play-label">ভিডিও দেখুন</span>
            </span>
          </button>
        )}
      </div>

      {info.provider === "facebook" && (
        <div className="fp-video-footer-bar">
          <a
            href={info.originalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="fp-video-footer-link"
          >
            Facebook-এ দেখুন ↗
          </a>
        </div>
      )}
    </div>
  );
};
