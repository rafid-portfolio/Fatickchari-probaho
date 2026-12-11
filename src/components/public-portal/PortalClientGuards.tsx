import React, { useCallback, useEffect, useRef, useState } from "react";

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.hasAttribute("data-allow-copy") || target.closest("[data-allow-copy='true']")) {
    return true;
  }
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable;
}

export const PortalClientGuards: React.FC = () => {
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [bottomOffset, setBottomOffset] = useState(16);
  const [warningVisible, setWarningVisible] = useState(false);
  const hideTimerRef = useRef<number | null>(null);

  const showWarningToast = useCallback(() => {
    setWarningVisible(true);
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
    }
    hideTimerRef.current = window.setTimeout(() => {
      setWarningVisible(false);
      hideTimerRef.current = null;
    }, 2200);
  }, []);

  useEffect(() => {
    const checkBottom = () => {
      const docEl = document.documentElement;
      const scrollY = window.scrollY || docEl.scrollTop || 0;
      const viewportH = window.innerHeight || docEl.clientHeight || 0;
      const totalH = docEl.scrollHeight || 0;
      const isNearBottom = scrollY > 260 && viewportH + scrollY >= totalH - 360;
      setShowScrollTop(isNearBottom);

      const footer = document.querySelector<HTMLElement>(".fp-footer");
      if (footer) {
        const rect = footer.getBoundingClientRect();
        if (rect.top < viewportH) {
          setBottomOffset(Math.max(16, Math.round(viewportH - rect.top + 12)));
        } else {
          setBottomOffset(16);
        }
      } else {
        setBottomOffset(16);
      }
    };

    checkBottom();
    window.addEventListener("scroll", checkBottom, { passive: true });
    window.addEventListener("resize", checkBottom, { passive: true });
    return () => {
      window.removeEventListener("scroll", checkBottom);
      window.removeEventListener("resize", checkBottom);
    };
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.pathname.startsWith("/admin")) {
      return;
    }

    const handleContextMenu = (e: MouseEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      showWarningToast();
    };

    const handleCopyOrCut = (e: ClipboardEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      showWarningToast();
    };

    const handleSelectStart = (e: Event) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    };

    const handleDragStart = (e: DragEvent) => {
      const target = e.target;
      if (
        target instanceof HTMLImageElement ||
        (target instanceof HTMLElement && Boolean(target.closest(".fp-photo-box, img")))
      ) {
        e.preventDefault();
        showWarningToast();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = (e.key || "").toLowerCase();
      const mod = e.ctrlKey || e.metaKey;

      const isDevToolsCombo =
        e.key === "F12" ||
        (mod && e.shiftKey && (key === "i" || key === "j" || key === "c" || key === "k")) ||
        (mod && (key === "u" || key === "s"));

      const isCopyCombo =
        !isEditableTarget(e.target) &&
        mod &&
        (key === "c" || key === "x" || key === "a");

      if (isDevToolsCombo || isCopyCombo) {
        e.preventDefault();
        e.stopPropagation();
        showWarningToast();
      }
    };

    document.addEventListener("contextmenu", handleContextMenu);
    document.addEventListener("copy", handleCopyOrCut);
    document.addEventListener("cut", handleCopyOrCut);
    document.addEventListener("selectstart", handleSelectStart);
    document.addEventListener("dragstart", handleDragStart);
    window.addEventListener("keydown", handleKeyDown, true);

    return () => {
      document.removeEventListener("contextmenu", handleContextMenu);
      document.removeEventListener("copy", handleCopyOrCut);
      document.removeEventListener("cut", handleCopyOrCut);
      document.removeEventListener("selectstart", handleSelectStart);
      document.removeEventListener("dragstart", handleDragStart);
      window.removeEventListener("keydown", handleKeyDown, true);
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
    };
  }, [showWarningToast]);

  return (
    <>
      {showScrollTop && (
        <button
          type="button"
          className="fp-floating-top fp-no-print"
          style={{ bottom: `${bottomOffset}px` }}
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="উপরে যান"
          title="উপরে যান"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="18 15 12 9 6 15" />
          </svg>
        </button>
      )}

      {warningVisible && (
        <div className="fp-protect-toast fp-no-print" role="status" aria-live="polite">
          দুঃখিত, কপি করা যাবে না
        </div>
      )}
    </>
  );
};
