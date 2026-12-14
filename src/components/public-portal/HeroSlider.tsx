import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  formatRelativeBanglaTime,
  getArticlePermalinkPath,
  getExcerpt,
  PublicArticle,
} from "../../lib/publicPortalData";
import { parseVideoEmbedInfo } from "../../lib/videoUtils";
import { PortalPhoto } from "./PortalPhoto";

interface HeroSliderProps {
  slides: PublicArticle[];
  onNavigate: (href: string) => void;
}

export const HeroSlider: React.FC<HeroSliderProps> = ({ slides, onNavigate }) => {
  const [index, setIndex] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const count = slides.length;
  const trackRef = useRef<HTMLDivElement | null>(null);
  const sliderRef = useRef<HTMLDivElement | null>(null);
  const startXRef = useRef<number | null>(null);
  const dragDeltaRef = useRef(0);
  const didSwipeRef = useRef(false);
  const activeIndex = count > 0 ? index % count : 0;

  const applyTrackTransform = useCallback(
    (slideIdx: number, offsetPx: number, animate: boolean) => {
      const track = trackRef.current;
      if (!track) return;
      track.style.transition = animate
        ? "transform 0.34s cubic-bezier(0.22, 1, 0.36, 1)"
        : "none";
      track.style.transform = `translate3d(calc(${-slideIdx * 100}% + ${offsetPx}px), 0, 0)`;
    },
    []
  );

  useEffect(() => {
    applyTrackTransform(activeIndex, 0, true);
  }, [activeIndex, applyTrackTransform]);

  useEffect(() => {
    if (count <= 1 || isDragging) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % count);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [count, isDragging]);

  if (count === 0) return null;

  const activeSlide = slides[activeIndex];
  const activeHasPhoto = Boolean(activeSlide?.image_url);

  const goPrev = () => {
    setIndex((prev) => (prev - 1 + count) % count);
  };

  const goNext = () => {
    setIndex((prev) => (prev + 1) % count);
  };

  const beginDrag = (clientX: number, target: EventTarget | null) => {
    if (count <= 1) return;
    if (
      target instanceof HTMLElement &&
      target.closest(".fp-slide-dots, .fp-slide-arrow")
    ) {
      return;
    }
    startXRef.current = clientX;
    dragDeltaRef.current = 0;
    didSwipeRef.current = false;
    setIsDragging(true);
    applyTrackTransform(activeIndex, 0, false);
  };

  const moveDrag = (clientX: number) => {
    if (startXRef.current === null) return;
    const delta = clientX - startXRef.current;
    dragDeltaRef.current = delta;
    if (Math.abs(delta) > 14) {
      didSwipeRef.current = true;
    }
    applyTrackTransform(activeIndex, delta, false);
  };

  const finishDrag = () => {
    if (startXRef.current === null) return;
    const delta = dragDeltaRef.current;
    startXRef.current = null;
    dragDeltaRef.current = 0;
    setIsDragging(false);

    const width = sliderRef.current?.clientWidth || 320;
    const threshold = Math.min(48, Math.max(30, width * 0.12));

    if (delta <= -threshold) {
      setIndex((prev) => (prev + 1) % count);
    } else if (delta >= threshold) {
      setIndex((prev) => (prev - 1 + count) % count);
    } else {
      applyTrackTransform(activeIndex, 0, true);
    }

    if (didSwipeRef.current) {
      window.setTimeout(() => {
        didSwipeRef.current = false;
      }, 120);
    }
  };

  return (
    <div
      ref={sliderRef}
      className={`fp-slider ${activeHasPhoto ? "" : "fp-slider--editorial"} ${
        isDragging ? "fp-slider--dragging" : ""
      }`}
      onPointerDown={(e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        beginDrag(e.clientX, e.target);
      }}
      onPointerMove={(e) => {
        if (startXRef.current === null) return;
        moveDrag(e.clientX);
      }}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onPointerLeave={() => {
        if (startXRef.current !== null) finishDrag();
      }}
    >
      <div ref={trackRef} className="fp-slider-track">
        {slides.map((slide, idx) => {
          const href = getArticlePermalinkPath(slide);
          const hasPhoto = Boolean(slide.image_url);
          return (
            <div key={slide.id} className="fp-slide-item">
              <a
                href={href}
                draggable={false}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                    return;
                  }
                  e.preventDefault();
                  if (didSwipeRef.current) {
                    didSwipeRef.current = false;
                    return;
                  }
                  onNavigate(href);
                }}
                className="fp-slide-link"
              >
                {hasPhoto ? (
                  <>
                    <PortalPhoto
                      src={slide.image_url}
                      alt={slide.title}
                      eager={idx === 0}
                      isVideo={parseVideoEmbedInfo(slide.video_url).valid}
                    />
                    <span className="fp-photo-scrim" aria-hidden="true" />
                    <div className="fp-slide-caption">
                      <span className="fp-slide-cat">{slide.category}</span>
                      <h1 className="fp-slide-title">{slide.title}</h1>
                    </div>
                  </>
                ) : (
                  <div className="fp-slide-editorial-body">
                    <div className="fp-slide-editorial-top">
                      <span className="fp-slide-cat">{slide.category}</span>
                      <span className="fp-meta-time">
                        {formatRelativeBanglaTime(slide.created_at)}
                      </span>
                    </div>
                    <h1 className="fp-slide-editorial-title">{slide.title}</h1>
                    <p className="fp-slide-editorial-excerpt">
                      {getExcerpt(slide.body, 220)}
                    </p>
                    <span className="fp-slide-editorial-more">বিস্তারিত পড়ুন →</span>
                  </div>
                )}
              </a>
            </div>
          );
        })}
      </div>

      {count > 1 && (
        <>
          <button
            type="button"
            className={`fp-slide-arrow fp-slide-arrow--prev ${
              activeHasPhoto ? "" : "fp-slide-arrow--light-card"
            }`}
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
            aria-label="আগের সংবাদ"
          >
            ‹
          </button>
          <button
            type="button"
            className={`fp-slide-arrow fp-slide-arrow--next ${
              activeHasPhoto ? "" : "fp-slide-arrow--light-card"
            }`}
            onClick={(e) => {
              e.stopPropagation();
              goNext();
            }}
            aria-label="পরের সংবাদ"
          >
            ›
          </button>

          <div className="fp-slide-dots" role="tablist" aria-label="প্রধান সংবাদ স্লাইড">
            {slides.map((slide, idx) => (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={idx === activeIndex}
                aria-label={`স্লাইড ${idx + 1}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setIndex(idx);
                }}
                className={`fp-slide-dot ${
                  idx === activeIndex ? "fp-slide-dot--active" : ""
                } ${activeHasPhoto ? "" : "fp-slide-dot--dark"}`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
};
