import React, { useMemo, useState } from "react";
import {
  formatDhakaDisplayDate,
  formatRelativeBanglaTime,
  getDhakaDateKey,
  getDhakaTodayIso,
  getExcerpt,
  PublicArticle,
  PublicSettings,
  toBanglaDigits,
} from "../../lib/publicPortalData";
import { PortalPhoto } from "./PortalPhoto";

type EPaperPageTab = "all" | "front" | "local" | "national";

interface EPaperPageViewProps {
  articles: PublicArticle[];
  selectedDate: string;
  settings?: PublicSettings;
  onNavigate: (href: string) => void;
}

const PAGE_TABS: Array<{ id: EPaperPageTab; label: string }> = [
  { id: "all", label: "সব পাতা (সম্পূর্ণ সংস্করণ)" },
  { id: "front", label: "পাতা ১ · প্রধান পাতা" },
  { id: "local", label: "পাতা ২ · ফটিকছড়ি ও চট্টগ্রাম" },
  { id: "national", label: "পাতা ৩ · জাতীয় ও অন্যান্য" },
];

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const base = new Date(`${isoDate}T12:00:00Z`);
  if (Number.isNaN(base.getTime())) return isoDate;
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toISOString().slice(0, 10);
}

export const EPaperPageView: React.FC<EPaperPageViewProps> = ({
  articles,
  selectedDate,
  settings,
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<EPaperPageTab>("all");
  const todayIso = getDhakaTodayIso();
  const activeDate = selectedDate || todayIso;
  const prevDate = shiftIsoDate(activeDate, -1);
  const nextDate = shiftIsoDate(activeDate, 1);
  const isTodayOrFuture = activeDate >= todayIso;

  const editionArticles = useMemo(() => {
    const exactMatches = articles.filter(
      (a) => getDhakaDateKey(a.created_at) === activeDate
    );
    return exactMatches.length > 0 ? exactMatches : articles.slice(0, 18);
  }, [articles, activeDate]);

  const pageArticles = useMemo(() => {
    if (activeTab === "front") {
      return editionArticles.slice(0, 8);
    }
    if (activeTab === "local") {
      const filtered = editionArticles.filter(
        (a) => a.category === "ফটিকছড়ি" || a.category === "চট্টগ্রাম"
      );
      return filtered.length > 0 ? filtered : editionArticles.slice(0, 6);
    }
    if (activeTab === "national") {
      const filtered = editionArticles.filter(
        (a) => a.category !== "ফটিকছড়ি" && a.category !== "চট্টগ্রাম"
      );
      return filtered.length > 0 ? filtered : editionArticles.slice(0, 6);
    }
    return editionArticles;
  }, [editionArticles, activeTab]);

  const lead = pageArticles[0] || null;
  const highlights = pageArticles.slice(1, 4);
  const rest = pageArticles.slice(4);
  const activeTabLabel =
    PAGE_TABS.find((tab) => tab.id === activeTab)?.label || "সম্পূর্ণ সংস্করণ";

  const handleLink = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(href);
  };

  return (
    <main className="fp-epaper-wrap">
      {/* Date & Print Bar */}
      <div className="fp-epaper-controls fp-no-print">
        <div className="fp-ep-date-group">
          <a
            href={`/epaper?d=${prevDate}`}
            onClick={(e) => handleLink(e, `/epaper?d=${prevDate}`)}
            className="fp-ep-btn"
            aria-label="আগের দিন"
          >
            ‹ আগের দিন
          </a>

          <input
            type="date"
            value={activeDate}
            max={todayIso}
            aria-label="তারিখ নির্বাচন"
            className="fp-ep-date-input"
            onChange={(e) => {
              const val = e.target.value;
              if (val) {
                onNavigate(`/epaper?d=${val}`);
              }
            }}
          />

          {isTodayOrFuture ? (
            <span
              className="fp-ep-btn fp-ep-btn--disabled"
              aria-disabled="true"
              aria-label="পরের দিন"
            >
              পরের দিন ›
            </span>
          ) : (
            <a
              href={`/epaper?d=${nextDate}`}
              onClick={(e) => handleLink(e, `/epaper?d=${nextDate}`)}
              className="fp-ep-btn"
              aria-label="পরের দিন"
            >
              পরের দিন ›
            </a>
          )}

          {activeDate !== todayIso && (
            <a
              href={`/epaper?d=${todayIso}`}
              onClick={(e) => handleLink(e, `/epaper?d=${todayIso}`)}
              className="fp-ep-btn"
            >
              আজকের সংখ্যা
            </a>
          )}
        </div>

        <button
          type="button"
          className="fp-ep-print-btn"
          onClick={() => window.print()}
        >
          প্রিন্ট / PDF সংরক্ষণ
        </button>
      </div>

      {/* Newspaper Page Switcher */}
      <div className="fp-ep-pages-nav fp-no-print" role="tablist" aria-label="ই-পেপার পাতা">
        {PAGE_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`fp-ep-page-tab ${
              activeTab === tab.id ? "fp-ep-page-tab--active" : ""
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Authentic Framed Broadsheet Newspaper Sheet */}
      <section className="fp-ep-sheet">
        <header className="fp-epaper-masthead">
          <img
            src="/logo.png"
            alt="দৈনিক ফটিকছড়ি প্রবাহ"
            draggable={false}
            className="fp-epaper-print-logo"
          />
          <h1 className="fp-epaper-title">ডিজিটাল ই-পেপার সংস্করণ</h1>
          <div className="fp-epaper-meta-bar">
            <span>
              <span className="fp-epaper-badge">মুদ্রিত রূপ</span> · ফটিকছড়ি, চট্টগ্রাম
            </span>
            <span>{formatDhakaDisplayDate(activeDate)}</span>
            <span>
              {activeTabLabel} · মোট {toBanglaDigits(pageArticles.length)}টি সংবাদ
            </span>
          </div>
        </header>

        {pageArticles.length === 0 ? (
          <div className="fp-empty-state">এই পাতায় কোনো প্রকাশিত সংবাদ পাওয়া যায়নি।</div>
        ) : (
          <>
            {/* Lead Story */}
            {lead && (
              <article className="fp-ep-lead">
                <a
                  href={`/news/${encodeURIComponent(lead.id)}`}
                  onClick={(e) => handleLink(e, `/news/${encodeURIComponent(lead.id)}`)}
                  className="fp-photo-box fp-ratio-16-10"
                >
                  <PortalPhoto src={lead.image_url} alt={lead.title} />
                </a>

                <div>
                  <span className="fp-ep-item-cat">{lead.category}</span>
                  <h2 className="fp-ep-lead-title">
                    <a
                      href={`/news/${encodeURIComponent(lead.id)}`}
                      onClick={(e) =>
                        handleLink(e, `/news/${encodeURIComponent(lead.id)}`)
                      }
                    >
                      {lead.title}
                    </a>
                  </h2>
                  <p className="fp-ep-item-body">{getExcerpt(lead.body, 360)}</p>
                  <div className="fp-ep-item-meta">
                    <span>{formatRelativeBanglaTime(lead.created_at)}</span>
                    <a
                      href={`/news/${encodeURIComponent(lead.id)}`}
                      onClick={(e) =>
                        handleLink(e, `/news/${encodeURIComponent(lead.id)}`)
                      }
                      className="fp-ep-read-more fp-no-print"
                    >
                      বিস্তারিত পড়ুন →
                    </a>
                  </div>
                </div>
              </article>
            )}

            {/* Secondary 3-Column Visual Strip */}
            {highlights.length > 0 && (
              <div className="fp-ep-highlights">
                {highlights.map((item) => {
                  const href = `/news/${encodeURIComponent(item.id)}`;
                  return (
                    <article key={item.id} className="fp-ep-highlight-card">
                      <a
                        href={href}
                        onClick={(e) => handleLink(e, href)}
                        className="fp-photo-box fp-ratio-16-10"
                      >
                        <PortalPhoto src={item.image_url} alt={item.title} />
                      </a>
                      <h3 className="fp-ep-highlight-title">
                        <a href={href} onClick={(e) => handleLink(e, href)}>
                          {item.title}
                        </a>
                      </h3>
                      <p className="fp-ep-item-body">{getExcerpt(item.body, 140)}</p>
                      <div className="fp-ep-item-meta">
                        <span className="fp-ep-item-cat">{item.category}</span>
                        <span>{formatRelativeBanglaTime(item.created_at)}</span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* Multi-Column Newspaper Body */}
            {rest.length > 0 && (
              <div className="fp-ep-columns">
                {rest.map((item) => {
                  const href = `/news/${encodeURIComponent(item.id)}`;
                  return (
                    <article key={item.id} className="fp-ep-item">
                      <span className="fp-ep-item-cat">{item.category}</span>
                      <h3 className="fp-ep-item-title">
                        <a href={href} onClick={(e) => handleLink(e, href)}>
                          {item.title}
                        </a>
                      </h3>
                      <p className="fp-ep-item-body">{getExcerpt(item.body, 240)}</p>
                      <div className="fp-ep-item-meta">
                        <span>{formatRelativeBanglaTime(item.created_at)}</span>
                        <a
                          href={href}
                          onClick={(e) => handleLink(e, href)}
                          className="fp-ep-read-more fp-no-print"
                        >
                          পড়ুন →
                        </a>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* Broadsheet Colophon */}
        <footer className="fp-ep-colophon">
          <span>
            দৈনিক ফটিকছড়ি প্রবাহ — ফটিকছড়ি ও চট্টগ্রামের সত্যনিষ্ঠ অনলাইন ও ই-পেপার সংস্করণ
          </span>
          {settings?.editor && <span>সম্পাদক ও প্রকাশক: {settings.editor}</span>}
        </footer>
      </section>
    </main>
  );
};
