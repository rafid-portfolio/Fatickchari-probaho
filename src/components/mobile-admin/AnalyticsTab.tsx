import React, { useEffect, useMemo, useState } from "react";
import {
  AdminArticle,
  AdminDailyStat,
  AdminSettings,
  supabase,
} from "../../lib/supabaseClient";
import {
  CheckIcon,
  CopyLinkIcon,
  ExternalLinkIcon,
  ShareIcon,
} from "./AdminIcons";
import {
  ANALYTICS_MIGRATION_SQL,
  buildArticlePermalink,
  copyTextToClipboard,
  formatShortDayBn,
  getDhakaTodayKey,
  isValidGaMeasurementId,
  shareArticleWithOneClick,
  toBanglaDigits,
} from "./helpers";

interface AnalyticsTabProps {
  articles: AdminArticle[];
  dailyStats: AdminDailyStat[];
  settings: AdminSettings | null;
  analyticsSchemaReady: boolean;
  onSaved: () => Promise<void> | void;
  onRefresh: () => Promise<void> | void;
  onToast: (message: string) => void;
}

export const AnalyticsTab: React.FC<AnalyticsTabProps> = ({
  articles,
  dailyStats,
  settings,
  analyticsSchemaReady,
  onSaved,
  onRefresh,
  onToast,
}) => {
  const [gaId, setGaId] = useState(settings?.ga_measurement_id || "");
  const [propertyId, setPropertyId] = useState(settings?.ga_property_id || "");
  const [siteUrl, setSiteUrl] = useState(settings?.site_url || "");
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showSql, setShowSql] = useState(false);

  useEffect(() => {
    setGaId(settings?.ga_measurement_id || "");
    setPropertyId(settings?.ga_property_id || "");
    setSiteUrl(settings?.site_url || "");
  }, [settings]);

  const savedGaId = (settings?.ga_measurement_id || "").trim().toUpperCase();
  const isGaConnected = isValidGaMeasurementId(savedGaId);
  const cleanPropId = (settings?.ga_property_id || "").replace(/\D/g, "");
  const gaDashboardHref = cleanPropId
    ? `https://analytics.google.com/analytics/web/#/p${cleanPropId}/reports/intelligenthome`
    : "https://analytics.google.com/analytics/web/";

  const summary = useMemo(() => {
    const published = articles.filter((a) => a.status === "published");
    const articleViews = articles.reduce((sum, a) => sum + Number(a.views || 0), 0);
    const articleReaders = articles.reduce((sum, a) => sum + Number(a.readers || 0), 0);
    const dailyViewsSum = dailyStats.reduce((sum, d) => sum + Number(d.views || 0), 0);
    const dailyReadersSum = dailyStats.reduce((sum, d) => sum + Number(d.readers || 0), 0);

    const todayKey = getDhakaTodayKey();
    const todayStat = dailyStats.find((d) => d.day === todayKey);

    const totalViews = Math.max(articleViews, dailyViewsSum);
    const totalReaders = Math.max(articleReaders, dailyReadersSum);
    const todayViews = Number(todayStat?.views || 0);
    const todayReaders = Number(todayStat?.readers || 0);

    const topStories = [...published]
      .sort((a, b) => Number(b.views || 0) - Number(a.views || 0))
      .slice(0, 10);

    const categoryMap = new Map<string, { count: number; views: number; readers: number }>();
    for (const item of published) {
      const prev = categoryMap.get(item.category) || { count: 0, views: 0, readers: 0 };
      prev.count += 1;
      prev.views += Number(item.views || 0);
      prev.readers += Number(item.readers || 0);
      categoryMap.set(item.category, prev);
    }
    const categories = Array.from(categoryMap.entries())
      .map(([name, info]) => ({ name, ...info }))
      .sort((a, b) => b.views - a.views || b.count - a.count);

    const maxCatViews = Math.max(1, ...categories.map((c) => c.views));

    const recent7 = [...dailyStats]
      .sort((a, b) => a.day.localeCompare(b.day))
      .slice(-7);
    const maxDayViews = Math.max(1, ...recent7.map((d) => Number(d.views || 0)));

    return {
      publishedCount: published.length,
      totalViews,
      totalReaders,
      todayViews,
      todayReaders,
      topStories,
      categories,
      maxCatViews,
      recent7,
      maxDayViews,
    };
  }, [articles, dailyStats]);

  const handleSaveGaSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;

    const cleanGa = gaId.trim().toUpperCase();
    const cleanProp = propertyId.replace(/\D/g, "").trim();
    const cleanSite = siteUrl.trim().replace(/\/+$/, "");

    if (cleanGa && !isValidGaMeasurementId(cleanGa)) {
      onToast("সঠিক Google Analytics ID দিন (যেমন: G-XXXXXXXXXX)");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        id: "default",
        ticker: settings?.ticker || "",
        trending: settings?.trending || "",
        categories: settings?.categories || "",
        about: settings?.about || "",
        editor: settings?.editor || "",
        address: settings?.address || "",
        email: settings?.email || "",
        phone: settings?.phone || "",
        whatsapp: settings?.whatsapp || "",
        facebook: settings?.facebook || "",
        ga_measurement_id: cleanGa,
        ga_property_id: cleanProp,
        site_url: cleanSite,
      };

      const { error } = await supabase
        .from("settings")
        .upsert(payload, { onConflict: "id" });

      if (error) {
        const msg = error.message || "";
        if (
          msg.includes("ga_measurement_id") ||
          msg.includes("ga_property_id") ||
          msg.includes("site_url")
        ) {
          setShowSql(true);
          onToast("প্রথমে সুপাবেজে নিচের SQL কোডটি একবার রান করুন");
          return;
        }
        throw new Error(msg);
      }

      await onSaved();
      onToast(
        cleanGa
          ? `Google Analytics (${cleanGa}) সংযুক্ত হয়েছে`
          : "অ্যানালিটিক্স সেটিংস সংরক্ষিত হয়েছে"
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : "সংযোগ সংরক্ষণ ব্যর্থ হয়েছে");
    } finally {
      setSaving(false);
    }
  };

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
      onToast("পরিসংখ্যান হালনাগাদ হয়েছে");
    } finally {
      setRefreshing(false);
    }
  };

  const handleCopyStoryLink = async (story: AdminArticle) => {
    const link = buildArticlePermalink(story.id, settings?.site_url);
    const ok = await copyTextToClipboard(link);
    if (ok) {
      setCopiedId(story.id);
      onToast("সংবাদের লিংক কপি হয়েছে");
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === story.id ? null : curr));
      }, 2000);
    } else {
      onToast("লিংক কপি করা যায়নি");
    }
  };

  const handleShareStory = async (story: AdminArticle) => {
    const result = await shareArticleWithOneClick(story, settings?.site_url);
    if (result === "copied") {
      onToast("শেয়ারের জন্য সংবাদের লিংক কপি হয়েছে");
    } else if (result === "shared") {
      onToast("সংবাদ শেয়ার সম্পন্ন");
    }
  };

  const handleCopySql = async () => {
    const ok = await copyTextToClipboard(ANALYTICS_MIGRATION_SQL);
    onToast(ok ? "SQL কোড কপি হয়েছে — Supabase SQL Editor-এ পেস্ট করে Run চাপুন" : "কপি করা যায়নি");
  };

  return (
    <div className="ma-stack">
      {/* 1. Google Analytics Connection Card */}
      <section className="ma-card">
        <div className="ma-ga-header">
          <div>
            <h2 className="ma-section-title">Google Analytics (GA4)</h2>
            <p className="ma-muted-note">
              সংযুক্ত করলে ওয়েবসাইটের প্রতিটি পাতা ও খবরের লাইভ পাঠক ও ভিউ গুগল অ্যানালিটিক্সে যুক্ত হবে।
            </p>
          </div>
          <span
            className={`ma-badge ${
              isGaConnected ? "ma-badge-published" : "ma-badge-draft"
            }`}
          >
            {isGaConnected ? "সংযুক্ত" : "সংযুক্ত নয়"}
          </span>
        </div>

        <form onSubmit={handleSaveGaSettings} className="ma-ga-form">
          <div className="ma-field">
            <label htmlFor="ga-measurement-id" className="ma-label">
              GA4 Measurement ID
            </label>
            <input
              id="ga-measurement-id"
              type="text"
              className="ma-input ma-mono-input"
              placeholder="G-XXXXXXXXXX"
              value={gaId}
              onChange={(e) => setGaId(e.target.value)}
            />
          </div>

          <div className="ma-field">
            <label htmlFor="ga-property-id" className="ma-label">
              GA4 Property ID (ঐচ্ছিক — সরাসরি রিপোর্ট খোলার জন্য)
            </label>
            <input
              id="ga-property-id"
              type="text"
              inputMode="numeric"
              className="ma-input ma-mono-input"
              placeholder="যেমন: 458123456"
              value={propertyId}
              onChange={(e) => setPropertyId(e.target.value)}
            />
          </div>

          <div className="ma-field">
            <label htmlFor="analytics-site-url" className="ma-label">
              মূল ওয়েবসাইটের ডোমেইন / লিংক (শেয়ারের পার্মালিংকের জন্য)
            </label>
            <input
              id="analytics-site-url"
              type="url"
              className="ma-input"
              placeholder={
                typeof window !== "undefined"
                  ? window.location.origin
                  : "https://yourwebsite.com"
              }
              value={siteUrl}
              onChange={(e) => setSiteUrl(e.target.value)}
            />
          </div>

          <div className="ma-ga-btn-row">
            <button type="submit" className="ma-btn-primary" disabled={saving}>
              {saving ? "সংরক্ষণ হচ্ছে..." : "সংযোগ সংরক্ষণ করুন"}
            </button>
            {isGaConnected && (
              <a
                href={gaDashboardHref}
                target="_blank"
                rel="noopener noreferrer"
                className="ma-btn-secondary ma-ga-open-btn"
              >
                <span>GA4 রিপোর্ট দেখুন</span>
                <ExternalLinkIcon />
              </a>
            )}
          </div>
        </form>
      </section>

      {/* 2. Reader & View Summary */}
      <div className="ma-section-header">
        <h2 className="ma-section-title">পাঠক ও ভিউ পরিসংখ্যান</h2>
        <button
          type="button"
          className="ma-link-btn"
          onClick={handleManualRefresh}
          disabled={refreshing}
        >
          {refreshing ? "লোড হচ্ছে..." : "রিফ্রেশ ↻"}
        </button>
      </div>

      <div className="ma-stats-grid">
        <div className="ma-stat-card">
          <div className="ma-stat-value ma-stat-value-red">
            {toBanglaDigits(summary.totalViews)}
          </div>
          <div className="ma-stat-label">মোট ভিউ</div>
        </div>
        <div className="ma-stat-card">
          <div className="ma-stat-value">{toBanglaDigits(summary.totalReaders)}</div>
          <div className="ma-stat-label">মোট পাঠক (পড়েছেন)</div>
        </div>
        <div className="ma-stat-card">
          <div className="ma-stat-value">{toBanglaDigits(summary.todayViews)}</div>
          <div className="ma-stat-label">আজকের ভিউ</div>
        </div>
        <div className="ma-stat-card">
          <div className="ma-stat-value">{toBanglaDigits(summary.todayReaders)}</div>
          <div className="ma-stat-label">আজকের পাঠক</div>
        </div>
      </div>

      {/* Optional DB Migration helper if older schema */}
      {(!analyticsSchemaReady || showSql) && (
        <section className="ma-card ma-sql-card">
          <div className="ma-ga-header">
            <h3 className="ma-ad-title">সুপাবেজ অ্যানালিটিক্স আপডেট (একবার করলেই হবে)</h3>
            <button
              type="button"
              className="ma-cat-reset-btn"
              onClick={() => setShowSql((prev) => !prev)}
            >
              {showSql ? "লুকান" : "SQL দেখুন"}
            </button>
          </div>
          <p className="ma-muted-note">
            সঠিক পাঠক সংখ্যা (কত জন পড়েছে), দৈনিক পরিসংখ্যান ও Google Analytics ID সংরক্ষণের জন্য নিচের SQL কোডটি Supabase SQL Editor-এ একবার রান করুন।
          </p>
          {showSql && (
            <pre className="ma-sql-pre">{ANALYTICS_MIGRATION_SQL}</pre>
          )}
          <button
            type="button"
            className="ma-btn-secondary ma-sql-copy-btn"
            onClick={handleCopySql}
          >
            <CopyLinkIcon />
            <span>SQL কোড কপি করুন</span>
          </button>
        </section>
      )}

      {/* 3. Last 7 Days Daily Views & Readers */}
      {summary.recent7.length > 0 && (
        <section className="ma-card">
          <h3 className="ma-ad-title">গত ৭ দিনের পাঠক ও ভিউ</h3>
          <div className="ma-day-bars">
            {summary.recent7.map((row) => {
              const pct = Math.max(
                6,
                Math.round((Number(row.views || 0) / summary.maxDayViews) * 100)
              );
              return (
                <div key={row.day} className="ma-day-row">
                  <div className="ma-day-top">
                    <span className="ma-day-label">{formatShortDayBn(row.day)}</span>
                    <span className="ma-day-numbers">
                      {toBanglaDigits(row.readers)} পাঠক · {toBanglaDigits(row.views)} ভিউ
                    </span>
                  </div>
                  <div className="ma-bar-track">
                    <div className="ma-bar-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. Top Viewed Stories with 1-click Copy & Share */}
      <section className="ma-card">
        <div className="ma-ga-header">
          <h3 className="ma-ad-title">সর্বাধিক পঠিত সংবাদ</h3>
          <span className="ma-muted-count">
            {toBanglaDigits(summary.publishedCount)}টি প্রকাশিত
          </span>
        </div>

        {summary.topStories.length === 0 ? (
          <p className="ma-muted-note">এখনো কোনো প্রকাশিত সংবাদ নেই।</p>
        ) : (
          <div className="ma-top-list">
            {summary.topStories.map((story, idx) => {
              const views = Number(story.views || 0);
              const readers = Number(story.readers || 0);
              const isCopied = copiedId === story.id;
              return (
                <div key={story.id} className="ma-top-item">
                  <div className="ma-top-rank">{toBanglaDigits(idx + 1)}</div>
                  <div className="ma-top-body">
                    <div className="ma-top-title">{story.title}</div>
                    <div className="ma-top-meta">
                      <span className="ma-top-stat-pill">
                        {toBanglaDigits(views)} ভিউ
                      </span>
                      <span className="ma-top-stat-pill">
                        {toBanglaDigits(readers)} পাঠক
                      </span>
                      <span>{story.category}</span>
                    </div>
                  </div>
                  <div className="ma-top-actions">
                    <button
                      type="button"
                      className={`ma-mini-action ${isCopied ? "ma-mini-action--done" : ""}`}
                      onClick={() => handleCopyStoryLink(story)}
                      aria-label="লিংক কপি"
                      title="লিংক কপি"
                    >
                      {isCopied ? <CheckIcon /> : <CopyLinkIcon />}
                    </button>
                    <button
                      type="button"
                      className="ma-mini-action"
                      onClick={() => handleShareStory(story)}
                      aria-label="শেয়ার"
                      title="শেয়ার"
                    >
                      <ShareIcon />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 5. Category Breakdown */}
      {summary.categories.length > 0 && (
        <section className="ma-card">
          <h3 className="ma-ad-title">বিভাগভিত্তিক ভিউ</h3>
          <div className="ma-day-bars">
            {summary.categories.map((cat) => {
              const pct = Math.max(
                4,
                Math.round((cat.views / summary.maxCatViews) * 100)
              );
              return (
                <div key={cat.name} className="ma-day-row">
                  <div className="ma-day-top">
                    <span className="ma-day-label">
                      {cat.name} ({toBanglaDigits(cat.count)}টি)
                    </span>
                    <span className="ma-day-numbers">
                      {toBanglaDigits(cat.readers)} পাঠক · {toBanglaDigits(cat.views)} ভিউ
                    </span>
                  </div>
                  <div className="ma-bar-track">
                    <div className="ma-bar-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
