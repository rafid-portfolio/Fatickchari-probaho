import React, { useEffect, useMemo, useRef } from "react";
import {
  buildBannerIframeSrcDoc,
  extractExternalScriptsFromSnippet,
  extractNativeContainerId,
  normalizeSafeSmartlinkUrl,
  parseAdNetworkConfig,
  parseBannerAtOptions,
} from "../../lib/adNetwork";

type SlotKind = "nativeBanner" | "banner320x50" | "banner300x250" | "smartlink";

interface AdNetworkSlotProps {
  rawConfig?: string | null;
  slot: SlotKind;
  wrapped?: boolean;
}

const SANDBOX_FLAGS =
  "allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms allow-top-navigation-by-user-activation";

const NativeBannerMount: React.FC<{ code: string }> = ({ code }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const containerId = useMemo(() => extractNativeContainerId(code), [code]);
  const scripts = useMemo(() => extractExternalScriptsFromSnippet(code), [code]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || scripts.length === 0) return;

    host.textContent = "";

    if (containerId) {
      const containerDiv = document.createElement("div");
      containerDiv.id = containerId;
      host.appendChild(containerDiv);
    }

    for (const s of scripts) {
      const el = document.createElement("script");
      el.type = "text/javascript";
      el.src = s.src;
      el.async = s.async !== false;
      if (s.defer) el.defer = true;
      if (s.dataCfAsync) {
        el.setAttribute("data-cfasync", s.dataCfAsync);
      }
      el.setAttribute("referrerpolicy", "no-referrer-when-downgrade");
      host.appendChild(el);
    }

    return () => {
      host.textContent = "";
    };
  }, [containerId, scripts]);

  if (scripts.length === 0) return null;

  return (
    <div className="fp-adnet-native-shell">
      <span className="fp-adnet-label">বিজ্ঞাপন</span>
      <div ref={hostRef} className="fp-adnet-native-inner" />
    </div>
  );
};

export const AdNetworkSlot: React.FC<AdNetworkSlotProps> = ({
  rawConfig,
  slot,
  wrapped = false,
}) => {
  const config = useMemo(() => parseAdNetworkConfig(rawConfig), [rawConfig]);

  let content: React.ReactNode = null;

  if (slot === "smartlink") {
    const unit = config.smartlink;
    const safeUrl = unit.enabled ? normalizeSafeSmartlinkUrl(unit.url) : null;
    if (safeUrl) {
      const label = (unit.label || "").trim() || "স্পনসরড অফার দেখুন";
      const sublabel = (unit.sublabel || "").trim() || "বিজ্ঞাপন";
      const cta = (unit.cta || "").trim() || "দেখুন →";
      content = (
        <a
          href={safeUrl}
          target="_blank"
          rel="noopener noreferrer sponsored"
          className="fp-ad-box fp-ad-box--text fp-adnet-smartlink"
          aria-label={label}
        >
          <span className="fp-ad-text-inner">
            <span className="fp-ad-badge">{sublabel}</span>
            <span className="fp-ad-text-copy">
              <strong className="fp-ad-text-title">{label}</strong>
            </span>
            <span className="fp-ad-text-cta">{cta}</span>
          </span>
        </a>
      );
    }
  } else if (slot === "banner320x50" || slot === "banner300x250") {
    const unit = config[slot];
    if (unit.enabled && unit.code.trim()) {
      const defaultW = slot === "banner320x50" ? 320 : 300;
      const defaultH = slot === "banner320x50" ? 50 : 250;
      const parsed = parseBannerAtOptions(unit.code, defaultW, defaultH);
      const w = parsed?.width || defaultW;
      const h = parsed?.height || defaultH;
      const srcDoc = buildBannerIframeSrcDoc(unit, w, h);
      if (srcDoc) {
        content = (
          <div className="fp-adnet-banner-shell">
            <span className="fp-adnet-label">বিজ্ঞাপন</span>
            <div className="fp-adnet-iframe-wrap">
              <iframe
                title={slot === "banner320x50" ? "বিজ্ঞাপন ব্যানার ৩২০×৫০" : "বিজ্ঞাপন ব্যানার ৩০০×২৫০"}
                srcDoc={srcDoc}
                width={w}
                height={h}
                scrolling="no"
                loading="lazy"
                sandbox={SANDBOX_FLAGS}
                referrerPolicy="no-referrer-when-downgrade"
                className="fp-adnet-iframe"
              />
            </div>
          </div>
        );
      }
    }
  } else if (slot === "nativeBanner") {
    const unit = config.nativeBanner;
    if (unit.enabled && extractExternalScriptsFromSnippet(unit.code).length > 0) {
      content = <NativeBannerMount code={unit.code} />;
    }
  }

  if (!content) return null;
  if (wrapped) {
    return <div className="fp-ad-wrap">{content}</div>;
  }
  return <>{content}</>;
};
