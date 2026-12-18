import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "../../styles/public-portal.css";
import {
  ArticleLookupStatus,
  DEFAULT_SETTINGS,
  extractArticleIdFromInput,
  getArticlePermalinkPath,
  getCanonicalSiteUrl,
  getDhakaTodayIso,
  loadPublicPortalSnapshot,
  loadSinglePublicArticleDetailed,
  PublicArticle,
  PublicPortalSnapshot,
  safeDecodeUriSegment,
} from "../../lib/publicPortalData";
import { ArticleDetailView } from "./ArticleDetailView";
import { EmergencyServicesView } from "./EmergencyServicesView";
import { EPaperPageView } from "./EPaperPageView";
import { GoogleAnalyticsTracker } from "./GoogleAnalyticsTracker";
import { PortalLayout } from "./PortalLayout";
import { PublicHomeView } from "./PublicHomeView";

interface ParsedLocation {
  pathname: string;
  fullPath: string;
  category: string;
  query: string;
  epaperDate: string;
  articleId: string | null;
}

function parseBrowserLocation(): ParsedLocation {
  const url = new URL(window.location.href);
  const pathname = url.pathname;
  const fullPath = `${url.pathname}${url.search}`;
  const category = url.searchParams.get("c")?.trim() || "";
  const query = url.searchParams.get("q")?.trim() || "";
  const epaperDate = url.searchParams.get("d")?.trim() || getDhakaTodayIso();

  let articleId: string | null = null;
  const newsMatch = pathname.match(/^\/(?:news|article)\/(.+)$/i);
  if (newsMatch && newsMatch[1]) {
    articleId = extractArticleIdFromInput(newsMatch[1]);
  } else {
    const queryArticleId =
      url.searchParams.get("id") ||
      url.searchParams.get("p") ||
      url.searchParams.get("news");
    if (queryArticleId) {
      articleId = extractArticleIdFromInput(queryArticleId);
    }
  }

  return { pathname, fullPath, category, query, epaperDate, articleId };
}

export const PublicPortalRouter: React.FC = () => {
  const [loc, setLoc] = useState<ParsedLocation>(() => parseBrowserLocation());
  const [snapshot, setSnapshot] = useState<PublicPortalSnapshot | null>(null);
  const [detailArticle, setDetailArticle] = useState<PublicArticle | null>(null);
  const [detailStatus, setDetailStatus] = useState<ArticleLookupStatus>("found");
  const [detailLoading, setDetailLoading] = useState<boolean>(() =>
    Boolean(parseBrowserLocation().articleId)
  );
  const [retryCounter, setRetryCounter] = useState(0);
  const loadedArticleIdRef = useRef<string | null>(null);

  const refreshSnapshot = useCallback(async () => {
    const next = await loadPublicPortalSnapshot();
    setSnapshot(next);
  }, []);

  useEffect(() => {
    refreshSnapshot();
  }, [refreshSnapshot]);

  useEffect(() => {
    const onPopState = () => {
      setLoc(parseBrowserLocation());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const verificationCode = snapshot?.settings.google_site_verification?.trim();
    if (verificationCode) {
      let gscMeta = document.querySelector<HTMLMetaElement>('meta[name="google-site-verification"]');
      if (!gscMeta) {
        gscMeta = document.createElement("meta");
        gscMeta.name = "google-site-verification";
        document.head.appendChild(gscMeta);
      }
      gscMeta.content = verificationCode;
    }

    if (!loc.articleId) {
      loadedArticleIdRef.current = null;
      setDetailArticle(null);
      setDetailStatus("found");
      setDetailLoading(false);

      const siteOrigin = getCanonicalSiteUrl(snapshot?.settings.site_url);
      const isEpaper = loc.pathname.startsWith("/epaper");
      const decodedPath = safeDecodeUriSegment(loc.pathname);
      const isEmergency =
        loc.pathname === "/emergency" ||
        loc.pathname.startsWith("/emergency/") ||
        decodedPath.startsWith("/জরুরি-সেবা");
      const title = isEpaper
        ? "ই-পেপার — দৈনিক ফটিকছড়ি প্রবাহ"
        : isEmergency
        ? "জরুরি সেবা — দৈনিক ফটিকছড়ি প্রবাহ"
        : loc.category
        ? `${loc.category} — দৈনিক ফটিকছড়ি প্রবাহ`
        : loc.query
        ? `অনুসন্ধান: ${loc.query} — দৈনিক ফটিকছড়ি প্রবাহ`
        : "দৈনিক ফটিকছড়ি প্রবাহ — Dainik Fatickchari Probaho";
      const description = isEpaper
        ? "দৈনিক ফটিকছড়ি প্রবাহ ই-পেপার — প্রতিদিনের পাতা ও শীর্ষ সংবাদ।"
        : isEmergency
        ? "দৈনিক ফটিকছড়ি প্রবাহ জরুরি সেবা — ফটিকছড়ি ও চট্টগ্রামের প্রয়োজনীয় জরুরি যোগাযোগ নম্বর।"
        : loc.category
        ? `${loc.category} বিষয়ক সর্বশেষ সংবাদ ও বিশ্লেষণ — দৈনিক ফটিকছড়ি প্রবাহ।`
        : "দৈনিক ফটিকছড়ি প্রবাহ — ফটিকছড়ি, চট্টগ্রাম ও বাংলাদেশের সর্বশেষ সংবাদ, রাজনীতি, অর্থনীতি, খেলা ও বিশ্লেষণ।";
      const canonical = isEpaper
        ? `${siteOrigin}/epaper`
        : isEmergency
        ? `${siteOrigin}/emergency`
        : loc.category
        ? `${siteOrigin}/?c=${encodeURIComponent(loc.category)}`
        : `${siteOrigin}/`;

      document.title = title;
      const setMeta = (attr: "name" | "property", key: string, content: string) => {
        let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
        if (!el) {
          el = document.createElement("meta");
          el.setAttribute(attr, key);
          document.head.appendChild(el);
        }
        el.content = content;
      };
      setMeta("name", "description", description);
      setMeta("name", "robots", loc.query ? "noindex, follow" : "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1");
      setMeta("property", "og:type", "website");
      setMeta("property", "og:title", title);
      setMeta("property", "og:description", description);
      setMeta("property", "og:url", canonical);
      setMeta("property", "og:image", `${siteOrigin}/logo.png`);
      setMeta("name", "twitter:title", title);
      setMeta("name", "twitter:description", description);
      setMeta("name", "twitter:image", `${siteOrigin}/logo.png`);

      const encodedCanonical = encodeURI(canonical);
      let canonicalLink = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
      if (!canonicalLink) {
        canonicalLink = document.createElement("link");
        canonicalLink.setAttribute("rel", "canonical");
        document.head.appendChild(canonicalLink);
      }
      canonicalLink.setAttribute("href", encodedCanonical);

      const setHreflang = (lang: string, href: string) => {
        let link = document.querySelector<HTMLLinkElement>(`link[rel="alternate"][hreflang="${lang}"]`);
        if (!link) {
          link = document.createElement("link");
          link.setAttribute("rel", "alternate");
          link.setAttribute("hreflang", lang);
          document.head.appendChild(link);
        }
        link.setAttribute("href", href);
      };
      setHreflang("bn-BD", encodedCanonical);
      setHreflang("bn", encodedCanonical);
      setHreflang("x-default", encodedCanonical);
      return;
    }

    const fromSnapshot = snapshot?.articles.find(
      (a) => String(a.id) === String(loc.articleId)
    );
    if (fromSnapshot) {
      loadedArticleIdRef.current = String(fromSnapshot.id);
      setDetailArticle(fromSnapshot);
      setDetailStatus("found");
      setDetailLoading(false);
      return;
    }

    let cancelled = false;
    const isSameLoaded = loadedArticleIdRef.current === String(loc.articleId);
    if (!isSameLoaded) {
      setDetailArticle(null);
      setDetailLoading(true);
    }
    loadSinglePublicArticleDetailed(loc.articleId)
      .then((res) => {
        if (!cancelled) {
          loadedArticleIdRef.current = res.article ? String(res.article.id) : null;
          setDetailArticle(res.article);
          setDetailStatus(res.status);
          setDetailLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          loadedArticleIdRef.current = null;
          setDetailArticle(null);
          setDetailStatus("db_error");
          setDetailLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [loc.articleId, loc.pathname, loc.category, loc.query, snapshot, retryCounter]);

  useEffect(() => {
    if (!loc.articleId || !detailArticle) return;
    const canonicalPath = getArticlePermalinkPath(detailArticle);
    if (
      canonicalPath &&
      safeDecodeUriSegment(window.location.pathname) !== safeDecodeUriSegment(canonicalPath)
    ) {
      window.history.replaceState({}, "", canonicalPath);
      setLoc((prev) =>
        safeDecodeUriSegment(prev.pathname) === safeDecodeUriSegment(canonicalPath) &&
        safeDecodeUriSegment(prev.fullPath) === safeDecodeUriSegment(canonicalPath)
          ? prev
          : { ...prev, pathname: canonicalPath, fullPath: canonicalPath }
      );
    }
  }, [loc.articleId, detailArticle]);

  const navigate = useCallback((href: string) => {
    if (href.startsWith("mailto:") || href.startsWith("tel:")) {
      window.location.href = href;
      return;
    }
    if (href.startsWith("http://") || href.startsWith("https://")) {
      try {
        const parsed = new URL(href);
        if (parsed.origin !== window.location.origin) {
          window.open(href, "_blank", "noopener,noreferrer");
          return;
        }
        window.history.pushState({}, "", `${parsed.pathname}${parsed.search}`);
        setLoc(parseBrowserLocation());
        window.scrollTo({ top: 0 });
        return;
      } catch {
        window.open(href, "_blank", "noopener,noreferrer");
        return;
      }
    }
    const targetUrl = new URL(href, window.location.origin);
    window.history.pushState({}, "", `${targetUrl.pathname}${targetUrl.search}`);
    setLoc(parseBrowserLocation());
    window.scrollTo({ top: 0 });
  }, []);

  const isEmergencyRoute = useMemo(() => {
    const decoded = safeDecodeUriSegment(loc.pathname);
    return (
      loc.pathname === "/emergency" ||
      loc.pathname.startsWith("/emergency/") ||
      decoded.startsWith("/জরুরি-সেবা")
    );
  }, [loc.pathname]);

  const activeNav = useMemo(() => {
    if (loc.pathname.startsWith("/epaper")) return "ই-পেপার";
    if (isEmergencyRoute) return "জরুরি সেবা";
    if (loc.category) return loc.category;
    if (detailArticle) return detailArticle.category;
    if (loc.query) return "";
    return "প্রচ্ছদ";
  }, [loc.pathname, isEmergencyRoute, loc.category, loc.query, detailArticle]);

  const effectiveSettings = snapshot?.settings || DEFAULT_SETTINGS;
  const pageTitle = detailArticle
    ? `${detailArticle.title} — দৈনিক ফটিকছড়ি প্রবাহ`
    : loc.pathname.startsWith("/epaper")
    ? "ই-পেপার — দৈনিক ফটিকছড়ি প্রবাহ"
    : isEmergencyRoute
    ? "জরুরি সেবা — দৈনিক ফটিকছড়ি প্রবাহ"
    : loc.category
    ? `${loc.category} — দৈনিক ফটিকছড়ি প্রবাহ`
    : "দৈনিক ফটিকছড়ি প্রবাহ — Dainik Fatickchari Probaho";

  if (!snapshot && !loc.articleId) {
    return (
      <div className="fp-portal">
        <header className="fp-header">
          <div className="fp-wrap fp-header-inner">
            <div />
            <div className="fp-header-center">
              <img
                src="/logo.png"
                alt="দৈনিক ফটিকছড়ি প্রবাহ"
                className="fp-logo-img"
              />
            </div>
            <div />
          </div>
        </header>
        <main className="fp-wrap fp-main">
          <div className="fp-empty-state">সংবাদ লোড হচ্ছে...</div>
        </main>
      </div>
    );
  }

  return (
    <PortalLayout
      settings={effectiveSettings}
      activeNav={activeNav}
      initialQuery={loc.query}
      onNavigate={navigate}
    >
      <GoogleAnalyticsTracker
        measurementId={effectiveSettings.ga_measurement_id}
        pagePath={loc.fullPath}
        pageTitle={pageTitle}
        article={
          detailArticle
            ? {
                id: detailArticle.id,
                title: detailArticle.title,
                category: detailArticle.category,
              }
            : null
        }
      />

      {loc.pathname.startsWith("/epaper") ? (
        <EPaperPageView
          articles={snapshot?.articles || []}
          selectedDate={loc.epaperDate}
          settings={effectiveSettings}
          onNavigate={navigate}
        />
      ) : isEmergencyRoute ? (
        <EmergencyServicesView
          settings={effectiveSettings}
          onNavigate={navigate}
        />
      ) : loc.articleId ? (
        detailLoading && !detailArticle ? (
          <main className="fp-wrap fp-main">
            <div className="fp-empty-state">সংবাদ লোড হচ্ছে...</div>
          </main>
        ) : detailArticle ? (
          <ArticleDetailView
            article={detailArticle}
            relatedArticles={(snapshot?.articles || []).filter(
              (a) => String(a.id) !== String(detailArticle.id)
            )}
            allArticles={snapshot?.articles || []}
            articleAd={snapshot?.ads.article}
            adNetworkConfig={effectiveSettings.ad_network_config}
            siteUrl={effectiveSettings.site_url}
            onNavigate={navigate}
          />
        ) : detailStatus === "db_error" || detailStatus === "not_configured" ? (
          <main className="fp-wrap fp-main">
            <div className="fp-empty-state">
              <p className="fp-empty-title">
                সংযোগ সমস্যার কারণে সংবাদটি লোড করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।
              </p>
              <div className="fp-empty-actions">
                <button
                  type="button"
                  onClick={() => setRetryCounter((n) => n + 1)}
                  className="fp-empty-back-btn"
                >
                  পুনরায় চেষ্টা করুন
                </button>
                <a
                  href="/"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate("/");
                  }}
                  className="fp-empty-back-btn fp-empty-back-btn--outline"
                >
                  প্রচ্ছদে ফিরে যান
                </a>
              </div>
            </div>
          </main>
        ) : (
          <main className="fp-wrap fp-main">
            <div className="fp-empty-state">
              <p className="fp-empty-title">সংবাদটি খুঁজে পাওয়া যায়নি।</p>
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  navigate("/");
                }}
                className="fp-empty-back-btn"
              >
                ← প্রচ্ছদে ফিরে যান
              </a>
            </div>
          </main>
        )
      ) : snapshot ? (
        <PublicHomeView
          snapshot={snapshot}
          categoryFilter={loc.category}
          searchQuery={loc.query}
          onNavigate={navigate}
          onRetry={refreshSnapshot}
        />
      ) : null}
    </PortalLayout>
  );
};
