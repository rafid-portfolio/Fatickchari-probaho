import React, { useState } from "react";
import { parseVideoEmbedInfo } from "../../lib/videoUtils";
import { PortalPhoto } from "./PortalPhoto";

interface LazyVideoPlayerProps {
  videoUrl: string;
  thumbnailUrl?: string | null;
  title: string;
}

export const LazyVideoPlayer: React.FC<LazyVideoPlayerProps> = ({
  videoUrl,
  thumbnailUrl,
  title,
}) => {
  const [playing, setPlaying] = useState(false);
  const info = parseVideoEmbedInfo(videoUrl);

  if (!info.valid) {
    return null;
  }

  const frameClass = `fp-video-frame${info.isVertical ? " fp-video-frame--vertical" : ""}`;

  if (!info.isEmbeddable || !info.embedUrl) {
    return (
      <div className="fp-video-player-wrap">
        <div className={frameClass}>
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
    <div className="fp-video-player-wrap">
      <div className={frameClass}>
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
