import React, { useCallback, useEffect, useMemo, useState } from "react";
import "../../styles/public-portal.css";
import {
  getDhakaTodayIso,
  loadPublicPortalSnapshot,
  loadSinglePublicArticle,
  PublicArticle,
  PublicPortalSnapshot,
} from "../../lib/publicPortalData";
import { ArticleDetailView } from "./ArticleDetailView";
import { EPaperPageView } from "./EPaperPageView";
import { PortalLayout } from "./PortalLayout";
import { PublicHomeView } from "./PublicHomeView";

interface ParsedLocation {
  pathname: string;
  category: string;
  query: string;
  epaperDate: string;
  articleId: string | null;
}

function parseBrowserLocation(): ParsedLocation {
  const url = new URL(window.location.href);
  const pathname = url.pathname;
  const category = url.searchParams.get("c")?.trim() || "";
  const query = url.searchParams.get("q")?.trim() || "";
  const epaperDate = url.searchParams.get("d")?.trim() || getDhakaTodayIso();
  const newsMatch = pathname.match(/^\/news\/([^/]+)\/?$/);
  const articleId = newsMatch ? decodeURIComponent(newsMatch[1]) : null;
  return { pathname, category, query, epaperDate, articleId };
}

export const PublicPortalRouter: React.FC = () => {
  const [loc, setLoc] = useState<ParsedLocation>(() => parseBrowserLocation());
  const [snapshot, setSnapshot] = useState<PublicPortalSnapshot | null>(null);
  const [detailArticle, setDetailArticle] = useState<PublicArticle | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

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
    if (!loc.articleId) {
      setDetailArticle(null);
      setDetailLoading(false);
      document.title = "দৈনিক ফটিকছড়ি প্রবাহ — Dainik Fatickchari Probaho";
      return;
    }

    const fromSnapshot = snapshot?.articles.find((a) => a.id === loc.articleId);
    if (fromSnapshot) {
      setDetailArticle(fromSnapshot);
      setDetailLoading(false);
      return;
    }

    let cancelled = false;
    setDetailLoading(true);
    loadSinglePublicArticle(loc.articleId)
      .then((loaded) => {
        if (!cancelled) {
          setDetailArticle(loaded);
          setDetailLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDetailArticle(null);
          setDetailLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [loc.articleId, snapshot]);

  const navigate = useCallback((href: string) => {
    if (href.startsWith("http://") || href.startsWith("https://")) {
      window.open(href, "_blank", "noopener,noreferrer");
      return;
    }
    const targetUrl = new URL(href, window.location.origin);
    window.history.pushState({}, "", `${targetUrl.pathname}${targetUrl.search}`);
    setLoc(parseBrowserLocation());
    window.scrollTo({ top: 0 });
  }, []);

  const activeNav = useMemo(() => {
    if (loc.pathname.startsWith("/epaper")) return "ই-পেপার";
    if (loc.category) return loc.category;
    if (detailArticle) return detailArticle.category;
    if (loc.query) return "";
    return "প্রচ্ছদ";
  }, [loc.pathname, loc.category, loc.query, detailArticle]);

  if (!snapshot) {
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
      </div>
    );
  }

  return (
    <PortalLayout
      settings={snapshot.settings}
      activeNav={activeNav}
      initialQuery={loc.query}
      onNavigate={navigate}
    >
      {loc.pathname.startsWith("/epaper") ? (
        <EPaperPageView
          articles={snapshot.articles}
          selectedDate={loc.epaperDate}
          settings={snapshot.settings}
          onNavigate={navigate}
        />
      ) : loc.articleId ? (
        detailLoading ? (
          <main className="fp-wrap fp-main">
            <div className="fp-empty-state">সংবাদ লোড হচ্ছে...</div>
          </main>
        ) : detailArticle ? (
          <ArticleDetailView
            article={detailArticle}
            relatedArticles={snapshot.articles.filter((a) => a.id !== detailArticle.id)}
            allArticles={snapshot.articles}
            articleAd={snapshot.ads.article}
            onNavigate={navigate}
          />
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
      ) : (
        <PublicHomeView
          snapshot={snapshot}
          categoryFilter={loc.category}
          searchQuery={loc.query}
          onNavigate={navigate}
        />
      )}
    </PortalLayout>
  );
};
