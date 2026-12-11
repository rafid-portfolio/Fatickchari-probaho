import React, { useEffect } from "react";
import { trackSiteVisitAnalytics } from "../../lib/publicPortalData";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __fpGaLoadedId?: string;
  }
}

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
  return /^(G-[A-Z0-9]{4,}|GT-[A-Z0-9]{4,}|UA-\d+-\d+)$/i.test(id.trim());
}

export const GoogleAnalyticsTracker: React.FC<GoogleAnalyticsTrackerProps> = ({
  measurementId,
  pagePath,
  pageTitle,
  article,
}) => {
  const effectiveGaId = (measurementId || resolveEnvGaId() || "").trim().toUpperCase();

  // Record site-level visit when on homepage, category, or e-paper (articles record via trackArticleReadAnalytics)
  useEffect(() => {
    if (article?.id) return;
    trackSiteVisitAnalytics(pagePath || "/");
  }, [pagePath, article?.id]);

  // Inject and dispatch real Google Analytics 4 (gtag.js)
  useEffect(() => {
    if (!effectiveGaId || !isValidGaId(effectiveGaId)) return;
    if (typeof window === "undefined" || typeof document === "undefined") return;

    window.dataLayer = window.dataLayer || [];
    if (typeof window.gtag !== "function") {
      window.gtag = function gtag(...args: unknown[]) {
        window.dataLayer?.push(args);
      };
      window.gtag("js", new Date());
    }

    const scriptId = "fp-ga4-gtag-script";
    if (window.__fpGaLoadedId !== effectiveGaId) {
      const existing = document.getElementById(scriptId);
      if (existing) existing.remove();

      const script = document.createElement("script");
      script.id = scriptId;
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(effectiveGaId)}`;
      document.head.appendChild(script);
      window.__fpGaLoadedId = effectiveGaId;
    }

    window.gtag("config", effectiveGaId, {
      page_path: pagePath || window.location.pathname + window.location.search,
      page_title: pageTitle || document.title,
    });

    if (article?.id) {
      window.gtag("event", "article_read", {
        article_id: article.id,
        article_title: article.title,
        article_category: article.category,
      });
    }
  }, [effectiveGaId, pagePath, pageTitle, article?.id, article?.title, article?.category]);

  return null;
};
