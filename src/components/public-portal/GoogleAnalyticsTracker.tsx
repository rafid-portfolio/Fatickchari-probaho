import React, { useEffect } from "react";
import { trackSiteVisitAnalytics } from "../../lib/publicPortalData";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __fpGaLoadedId?: string;
  }
}

export const DEFAULT_GTM_ID = "GTM-P99CKMGB";

interface GoogleAnalyticsTrackerProps {
  measurementId?: string;
  pagePath: string;
  pageTitle: string;
  article?: {
    id: string;
    title: string;
    category: string;
  } | null;
}

function resolveEnvGaId(): string {
  try {
    if (typeof import.meta !== "undefined") {
      const meta = import.meta as unknown as { env?: Record<string, string | undefined> };
      const viteGa = meta.env?.VITE_GA_MEASUREMENT_ID;
      if (viteGa) {
        return viteGa.trim().toUpperCase();
      }
    }
  } catch {
    // Ignore in Next.js server/client environments where import.meta.env differs
  }
  try {
    if (typeof process !== "undefined" && process.env?.NEXT_PUBLIC_GA_MEASUREMENT_ID) {
      return process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID.trim().toUpperCase();
    }
  } catch {
    // Ignore browser ReferenceError
  }
  return "";
}

function isValidGaId(id: string): boolean {
  return /^(G-[A-Z0-9]{4,}|GT-[A-Z0-9]{4,}|GTM-[A-Z0-9]{4,}|UA-\d+-\d+)$/i.test(
    id.trim()
  );
}

export const GoogleAnalyticsTracker: React.FC<GoogleAnalyticsTrackerProps> = ({
  measurementId,
  pagePath,
  pageTitle,
  article,
}) => {
  const configuredId = (measurementId || resolveEnvGaId() || "").trim().toUpperCase();
  const effectiveTagId = isValidGaId(configuredId) ? configuredId : DEFAULT_GTM_ID;

  // Record site-level visit when on homepage, category, or e-paper (articles record via trackArticleReadAnalytics)
  useEffect(() => {
    if (article?.id) return;
    trackSiteVisitAnalytics(pagePath || "/");
  }, [pagePath, article?.id]);

  // Dispatch pageviews & article events to GTM (GTM-P99CKMGB) and/or GA4 (gtag.js)
  useEffect(() => {
    if (!effectiveTagId || !isValidGaId(effectiveTagId)) return;
    if (typeof window === "undefined" || typeof document === "undefined") return;

    window.dataLayer = window.dataLayer || [];
    if (typeof window.gtag !== "function") {
      window.gtag = function gtag(...args: unknown[]) {
        window.dataLayer?.push(args);
      };
      window.gtag("js", new Date());
    }

    const isGtm = effectiveTagId.startsWith("GTM-");
    const targetSrc = isGtm
      ? `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(effectiveTagId)}`
      : `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(effectiveTagId)}`;

    const scriptId = "fp-ga4-gtag-script";
    const alreadyInHead = Array.from(document.querySelectorAll("script[src]")).some(
      (s) => (s as HTMLScriptElement).src.includes(`id=${encodeURIComponent(effectiveTagId)}`)
    );

    if (window.__fpGaLoadedId !== effectiveTagId && !alreadyInHead) {
      const existing = document.getElementById(scriptId);
      if (existing) existing.remove();

      const script = document.createElement("script");
      script.id = scriptId;
      script.async = true;
      script.src = targetSrc;
      document.head.appendChild(script);
    }
    window.__fpGaLoadedId = effectiveTagId;

    const cleanPath = pagePath || window.location.pathname + window.location.search;
    const cleanTitle = pageTitle || document.title;

    if (isGtm) {
      window.dataLayer.push({
        event: "page_view",
        page_path: cleanPath,
        page_title: cleanTitle,
      });
    } else {
      window.gtag("config", effectiveTagId, {
        page_path: cleanPath,
        page_title: cleanTitle,
      });
    }

    if (article?.id) {
      if (isGtm) {
        window.dataLayer.push({
          event: "article_read",
          article_id: article.id,
          article_title: article.title,
          article_category: article.category,
        });
      } else {
        window.gtag("event", "article_read", {
          article_id: article.id,
          article_title: article.title,
          article_category: article.category,
        });
      }
    }
  }, [effectiveTagId, pagePath, pageTitle, article?.id, article?.title, article?.category]);

  return null;
};
