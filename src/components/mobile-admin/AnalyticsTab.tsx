import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { User } from "firebase/auth";
import {
  AdminArticle,
  AdminDailyStat,
  AdminSettings,
  supabase,
} from "../../lib/supabaseClient";
import {
  cleanGa4PropertyId,
  fetchGa4AccountSummaries,
  fetchGa4FullReport,
  fetchGa4MeasurementIdForProperty,
  Ga4ApiError,
  Ga4LiveReport,
  Ga4PropertySummary,
} from "../../lib/googleAnalyticsApi";
import {
  getFirebaseProjectId,
  getGoogleAnalyticsAccessToken,
  googleAnalyticsSignIn,
  googleAnalyticsSignOut,
  initGoogleAnalyticsAuth,
  invalidateGoogleAnalyticsAccessToken,
  isGoogleAnalyticsAuthConfigured,
} from "../../lib/googleAnalyticsAuth";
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
  DEFAULT_PUBLIC_SITE_URL,
  formatShortDayBn,
  getDhakaTodayKey,
  isValidGaMeasurementId,
  normalizeSiteBaseUrl,
  shareArticleWithOneClick,
  toBanglaDigits,
} from "./helpers";

const DEFAULT_TAG_ID = "GTM-P99CKMGB";

interface AnalyticsTabProps {
  articles: AdminArticle[];
  dailyStats: AdminDailyStat[];
  settings: AdminSettings | null;
  analyticsSchemaReady: boolean;
  onSaved: () => Promise<void> | void;
  onRefresh: () => Promise<void> | void;
  onToast: (message: string) => void;
}

function formatDurationBn(totalSeconds: number): string {
  const sec = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  if (mins === 0) return `${toBanglaDigits(rem)} সেকেন্ড`;
  return `${toBanglaDigits(mins)} মি. ${toBanglaDigits(rem)} সে.`;
}

function pickBestProperty(list: Ga4PropertySummary[], preferredId: string): Ga4PropertySummary | null {
  if (list.length === 0) return null;
  if (preferredId) {
    const exact = list.find((p) => p.propertyId === preferredId);
    if (exact) return exact;
  }
  const byName = list.find((p) =>
    /probaho|প্রবাহ|fatickchari|ফটিকছড়ি/i.test(`${p.displayName} ${p.accountName}`)
  );
  return byName || list[0];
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
  const [gaId, setGaId] = useState(settings?.ga_measurement_id || DEFAULT_TAG_ID);
  const [propertyId, setPropertyId] = useState(settings?.ga_property_id || "");
  const [siteUrl, setSiteUrl] = useState(
    settings?.site_url || DEFAULT_PUBLIC_SITE_URL
  );
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showSql, setShowSql] = useState(false);
  const [showManualForm, setShowManualForm] = useState(false);

  // Google Analytics OAuth + Live Data API State
  const [gaUser, setGaUser] = useState<User | null>(null);
  const [gaToken, setGaToken] = useState<string | null>(() =>
    getGoogleAnalyticsAccessToken()
  );
  const [gaAuthLoading, setGaAuthLoading] = useState(false);
  const [gaProperties, setGaProperties] = useState<Ga4PropertySummary[]>([]);
  const [gaPropsLoading, setGaPropsLoading] = useState(false);
  const [gaRangeDays, setGaRangeDays] = useState<7 | 30>(7);
  const [gaReport, setGaReport] = useState<Ga4LiveReport | null>(null);
  const [gaReportLoading, setGaReportLoading] = useState(false);
  const [gaError, setGaError] = useState<string | null>(null);
  const [gaApiDisabled, setGaApiDisabled] = useState(false);
  const autoFetchTriggeredRef = useRef(false);

  useEffect(() => {
    setGaId(settings?.ga_measurement_id || DEFAULT_TAG_ID);
    setPropertyId(settings?.ga_property_id || "");
    setSiteUrl(settings?.site_url || DEFAULT_PUBLIC_SITE_URL);
  }, [settings]);

  useEffect(() => {
    const unsubscribe = initGoogleAnalyticsAuth(
      (user, token) => {
        setGaUser(user);
        setGaToken(token);
      },
      (user) => {
        setGaUser(user);
        setGaToken(null);
        setGaReport(null);
      }
    );
    return () => unsubscribe();
  }, []);

  const effectiveTagId = (settings?.ga_measurement_id || gaId || DEFAULT_TAG_ID)
    .trim()
    .toUpperCase();
  const isTagSavedInDb = Boolean(
    settings?.ga_measurement_id && isValidGaMeasurementId(settings.ga_measurement_id)
  );
  const cleanPropId = cleanGa4PropertyId(propertyId || settings?.ga_property_id);
  const gaDashboardHref = cleanPropId
    ? `https://analytics.google.com/analytics/web/#/p${cleanPropId}/reports/intelligenthome`
    : "https://analytics.google.com/analytics/web/";
  const firebaseProjectId = getFirebaseProjectId();

  const persistGaConfigToSupabase = useCallback(
    async (nextGaId: string, nextPropId: string, nextSiteUrl: string) => {
      if (!supabase) return false;
      const finalGa = (nextGaId || DEFAULT_TAG_ID).trim().toUpperCase();
      const finalSite = (nextSiteUrl || DEFAULT_PUBLIC_SITE_URL)
        .trim()
        .replace(/\/+$/, "");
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
        ga_measurement_id: finalGa,
        ga_property_id: cleanGa4PropertyId(nextPropId),
        site_url: finalSite,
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
          return false;
        }
        if (
          msg.includes("categories") ||
          msg.includes("whatsapp") ||
          msg.includes("trending")
        ) {
          const minimalPayload = {
            id: "default",
            ticker: settings?.ticker || "",
            about: settings?.about || "",
            editor: settings?.editor || "",
            address: settings?.address || "",
            email: settings?.email || "",
            phone: settings?.phone || "",
            facebook: settings?.facebook || "",
            ga_measurement_id: finalGa,
            ga_property_id: cleanGa4PropertyId(nextPropId),
            site_url: finalSite,
          };
          const retry = await supabase
            .from("settings")
            .upsert(minimalPayload, { onConflict: "id" });
          if (retry.error) throw new Error(retry.error.message);
          await onSaved();
          return true;
        }
        throw new Error(msg);
      }

      await onSaved();
      return true;
    },
    [onSaved, onToast, settings]
  );

  const loadGaPropertiesAndReport = useCallback(
    async (token: string, preferredPropId: string, days: 7 | 30, autoPersist = false) => {
      setGaError(null);
      setGaApiDisabled(false);
      setGaPropsLoading(true);
      let activePropId = cleanGa4PropertyId(preferredPropId);

      try {
        const list = await fetchGa4AccountSummaries(token);
        setGaProperties(list);
        const picked = pickBestProperty(list, activePropId);
        if (picked) {
          const switched = picked.propertyId !== activePropId;
          activePropId = picked.propertyId;
          setPropertyId(activePropId);

          if (autoPersist || switched || !settings?.ga_property_id) {
            const detectedGId = await fetchGa4MeasurementIdForProperty(token, activePropId);
            const nextTag =
              detectedGId && isValidGaMeasurementId(detectedGId)
                ? detectedGId
                : settings?.ga_measurement_id || DEFAULT_TAG_ID;
            setGaId(nextTag);
            await persistGaConfigToSupabase(
              nextTag,
              activePropId,
              settings?.site_url || DEFAULT_PUBLIC_SITE_URL
            ).catch(() => false);
          }
        }
      } catch (err) {
        if (err instanceof Ga4ApiError) {
          if (err.isUnauthorized) {
            invalidateGoogleAnalyticsAccessToken();
            setGaToken(null);
          }
          setGaApiDisabled(err.isApiDisabled);
          setGaError(err.message);
        } else {
          setGaError("Google Analytics প্রপার্টি তালিকা আনা যায়নি।");
        }
      } finally {
        setGaPropsLoading(false);
      }

      if (!activePropId) return;

      setGaReportLoading(true);
      try {
        const report = await fetchGa4FullReport(token, activePropId, days);
        setGaReport(report);
      } catch (err) {
        if (err instanceof Ga4ApiError) {
          if (err.isUnauthorized) {
            invalidateGoogleAnalyticsAccessToken();
            setGaToken(null);
          }
          setGaApiDisabled(err.isApiDisabled);
          setGaError(err.message);
        } else {
          setGaError("Google Analytics রিপোর্ট লোড করা যায়নি।");
        }
      } finally {
        setGaReportLoading(false);
      }
    },
    [persistGaConfigToSupabase, settings?.ga_measurement_id, settings?.ga_property_id, settings?.site_url]
  );

  const handleGoogleSignIn = async () => {
    setGaAuthLoading(true);
    setGaError(null);
    setGaApiDisabled(false);
    try {
      const res = await googleAnalyticsSignIn();
      if (res) {
        autoFetchTriggeredRef.current = true;
        setGaUser(res.user);
        setGaToken(res.accessToken);
        onToast("Google সংযুক্ত হয়েছে — স্বয়ংক্রিয়ভাবে সেটআপ হচ্ছে...");
        await loadGaPropertiesAndReport(
          res.accessToken,
          propertyId || settings?.ga_property_id || "",
          gaRangeDays,
          true
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Google সাইন-ইন সম্পন্ন করা যায়নি।";
      setGaError(msg);
      onToast(msg);
    } finally {
      setGaAuthLoading(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await googleAnalyticsSignOut();
    autoFetchTriggeredRef.current = false;
    setGaToken(null);
    setGaUser(null);
    setGaProperties([]);
    setGaReport(null);
    setGaError(null);
    setGaApiDisabled(false);
    onToast("Google সংযোগ বিচ্ছিন্ন করা হয়েছে");
  };

  const handleSelectGaProperty = async (nextPropId: string) => {
    const clean = cleanGa4PropertyId(nextPropId);
    setPropertyId(clean);
    if (!gaToken || !clean) return;

    setGaReportLoading(true);
    setGaError(null);
    setGaApiDisabled(false);
    try {
      const detectedMeasurementId = await fetchGa4MeasurementIdForProperty(
        gaToken,
        clean
      );
      const nextGaId =
        detectedMeasurementId && isValidGaMeasurementId(detectedMeasurementId)
          ? detectedMeasurementId
          : gaId || DEFAULT_TAG_ID;
      setGaId(nextGaId);

      const [report] = await Promise.all([
        fetchGa4FullReport(gaToken, clean, gaRangeDays),
        persistGaConfigToSupabase(nextGaId, clean, siteUrl).catch(() => false),
      ]);
      setGaReport(report);
      onToast("GA4 Property স্বয়ংক্রিয়ভাবে সংযুক্ত হয়েছে");
    } catch (err) {
      if (err instanceof Ga4ApiError) {
        if (err.isUnauthorized) {
          invalidateGoogleAnalyticsAccessToken();
          setGaToken(null);
        }
        setGaApiDisabled(err.isApiDisabled);
        setGaError(err.message);
      } else {
        setGaError("GA4 রিপোর্ট লোড করা যায়নি।");
      }
    } finally {
      setGaReportLoading(false);
    }
  };

  const handleOneClickSaveDefaults = async () => {
    setSaving(true);
    try {
      const ok = await persistGaConfigToSupabase(
        gaId || DEFAULT_TAG_ID,
        cleanPropId,
        siteUrl || DEFAULT_PUBLIC_SITE_URL
      );
      if (ok) {
        onToast("ওয়েবসাইট লিংক ও GTM ট্যাগ স্বয়ংক্রিয়ভাবে সংরক্ষিত হয়েছে");
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : "সংরক্ষণ ব্যর্থ হয়েছে");
    } finally {
      setSaving(false);
    }
  };

  const handleChangeRangeDays = async (days: 7 | 30) => {
    setGaRangeDays(days);
    if (!gaToken || !cleanPropId) return;
    setGaReportLoading(true);
    setGaError(null);
    try {
      const report = await fetchGa4FullReport(gaToken, cleanPropId, days);
      setGaReport(report);
    } catch (err) {
      if (err instanceof Ga4ApiError) {
        if (err.isUnauthorized) {
          invalidateGoogleAnalyticsAccessToken();
          setGaToken(null);
        }
        setGaApiDisabled(err.isApiDisabled);
        setGaError(err.message);
      }
    } finally {
      setGaReportLoading(false);
    }
  };

  useEffect(() => {
    if (
      gaToken &&
      cleanPropId &&
      !gaReport &&
      !gaReportLoading &&
      !gaPropsLoading &&
      !gaError &&
      !autoFetchTriggeredRef.current
    ) {
      autoFetchTriggeredRef.current = true;
      loadGaPropertiesAndReport(gaToken, cleanPropId, gaRangeDays);
    }
  }, [
    gaToken,
    cleanPropId,
    gaReport,
    gaReportLoading,
    gaPropsLoading,
    gaError,
    gaRangeDays,
    loadGaPropertiesAndReport,
  ]);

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

  const gaMaxDailyViews = useMemo(
    () => Math.max(1, ...(gaReport?.daily || []).map((d) => d.views)),
    [gaReport]
  );

  const handleSaveGaSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;

    const cleanGa = (gaId || DEFAULT_TAG_ID).trim().toUpperCase();
    const cleanProp = propertyId.replace(/\D/g, "").trim();
    const cleanSite = (siteUrl || DEFAULT_PUBLIC_SITE_URL)
      .trim()
      .replace(/\/+$/, "");

    if (cleanGa && !isValidGaMeasurementId(cleanGa)) {
      onToast("সঠিক Google Analytics / Tag ID দিন (যেমন: G-XXXXXXXXXX বা GTM-XXXXXXXX)");
      return;
    }

    setSaving(true);
    try {
      const ok = await persistGaConfigToSupabase(cleanGa, cleanProp, cleanSite);
      if (ok) {
        setShowManualForm(false);
        onToast(`Google Analytics (${cleanGa}) সংযুক্ত হয়েছে`);
      }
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
      if (gaToken && cleanPropId) {
        await loadGaPropertiesAndReport(gaToken, cleanPropId, gaRangeDays);
      }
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

  const handleCopyPathLink = async (pagePath: string) => {
    const base = normalizeSiteBaseUrl(settings?.site_url);
    const full = base ? `${base}${pagePath.startsWith("/") ? pagePath : `/${pagePath}`}` : pagePath;
    const ok = await copyTextToClipboard(full);
    onToast(ok ? "পাতার লিংক কপি হয়েছে" : "লিংক কপি করা যায়নি");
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
      {/* 1. Zero-Config Google Account Sign-In & Auto Setup */}
      <section className="ma-card">
        <div className="ma-ga-header">
          <div>
            <h2 className="ma-section-title">Google Analytics সহজ সেটআপ</h2>
            <p className="ma-muted-note">
              আলাদা কোনো কোড বা আইডি লিখতে হবে না। নিচের Google বাটনে একবার লগইন করলেই সব তথ্য নিজে থেকেই সেট হয়ে লাইভ রিপোর্ট দেখাবে।
            </p>
          </div>
          <span
            className={`ma-badge ${
              gaToken ? "ma-badge-published" : "ma-badge-draft"
            }`}
          >
            {gaToken ? "লাইভ যুক্ত" : "১ ক্লিকে যুক্ত"}
          </span>
        </div>

        {/* Ready-made Domain & GTM Tag Summary */}
        <div className="ma-auto-summary">
          <div className="ma-auto-row">
            <span className="ma-auto-k">ওয়েবসাইট:</span>
            <span className="ma-auto-v">{settings?.site_url || DEFAULT_PUBLIC_SITE_URL}</span>
          </div>
          <div className="ma-auto-row">
            <span className="ma-auto-k">সক্রিয় ট্যাগ:</span>
            <span className="ma-auto-v">{effectiveTagId}</span>
          </div>
          {cleanPropId && (
            <div className="ma-auto-row">
              <span className="ma-auto-k">GA4 Property:</span>
              <span className="ma-auto-v">{cleanPropId}</span>
            </div>
          )}
        </div>

        {!isTagSavedInDb && !gaToken && (
          <button
            type="button"
            className="ma-btn-secondary ma-auto-save-btn"
            onClick={handleOneClickSaveDefaults}
            disabled={saving}
          >
            {saving
              ? "সংরক্ষণ হচ্ছে..."
              : `প্রস্তুত সেটিংস সেভ করুন (${DEFAULT_TAG_ID})`}
          </button>
        )}

        {!isGoogleAnalyticsAuthConfigured() ? (
          <p className="ma-muted-note">
            Google ইন্টিগ্রেশন কনফিগারেশন পাওয়া যায়নি।
          </p>
        ) : !gaToken ? (
          <div className="ma-gsi-wrap">
            <button
              type="button"
              className="gsi-material-button"
              onClick={handleGoogleSignIn}
              disabled={gaAuthLoading}
            >
              <div className="gsi-material-button-state" />
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon" aria-hidden="true">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    style={{ display: "block", width: 20, height: 20 }}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                </div>
                <span className="gsi-material-button-contents">
                  {gaAuthLoading ? "অটো-সেটআপ হচ্ছে..." : "Sign in with Google"}
                </span>
              </div>
            </button>
          </div>
        ) : (
          <div className="ma-ga-connected-box">
            <div className="ma-ga-account-row">
              <div className="ma-ga-account-info">
                <div className="ma-ga-account-name">
                  {gaUser?.displayName || "Google Analytics অ্যাকাউন্ট"}
                </div>
                {gaUser?.email && (
                  <div className="ma-ga-account-email">{gaUser.email}</div>
                )}
              </div>
              <button
                type="button"
                className="ma-cat-reset-btn"
                onClick={handleGoogleSignOut}
              >
                সংযোগ বিচ্ছিন্ন
              </button>
            </div>

            {gaPropsLoading ? (
              <p className="ma-muted-note">আপনার প্রপার্টি খোঁজা হচ্ছে...</p>
            ) : gaProperties.length > 0 ? (
              <div className="ma-field ma-ga-prop-field">
                <label htmlFor="ga-property-select" className="ma-label">
                  আপনার ওয়েবসাইট / GA4 Property
                </label>
                <select
                  id="ga-property-select"
                  className="ma-input"
                  value={cleanPropId}
                  onChange={(e) => handleSelectGaProperty(e.target.value)}
                >
                  <option value="">প্রপার্টি বেছে নিন...</option>
                  {gaProperties.map((prop) => (
                    <option key={prop.propertyId} value={prop.propertyId}>
                      {prop.displayName} ({prop.accountName})
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div className="ma-ga-range-row">
              <div className="ma-chips-row">
                <button
                  type="button"
                  className={`ma-chip ${gaRangeDays === 7 ? "ma-chip-active" : ""}`}
                  onClick={() => handleChangeRangeDays(7)}
                >
                  গত ৭ দিন
                </button>
                <button
                  type="button"
                  className={`ma-chip ${gaRangeDays === 30 ? "ma-chip-active" : ""}`}
                  onClick={() => handleChangeRangeDays(30)}
                >
                  গত ৩০ দিন
                </button>
              </div>
              <button
                type="button"
                className="ma-link-btn"
                onClick={() =>
                  loadGaPropertiesAndReport(gaToken, cleanPropId, gaRangeDays)
                }
                disabled={gaReportLoading || gaPropsLoading}
              >
                {gaReportLoading ? "লোড হচ্ছে..." : "লাইভ রিফ্রেশ ↻"}
              </button>
            </div>
          </div>
        )}

        {gaError && (
          <div className="ma-error-box ma-ga-error-box">
            <p className="ma-ga-error-text">{gaError}</p>
            {gaApiDisabled && firebaseProjectId && (
              <div className="ma-ga-enable-links">
                <a
                  href={`https://console.cloud.google.com/apis/library/analyticsdata.googleapis.com?project=${encodeURIComponent(firebaseProjectId)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ma-cat-reset-btn"
                >
                  ১. Analytics Data API চালু করুন ↗
                </a>
                <a
                  href={`https://console.cloud.google.com/apis/library/analyticsadmin.googleapis.com?project=${encodeURIComponent(firebaseProjectId)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ma-cat-reset-btn"
                >
                  ২. Analytics Admin API চালু করুন ↗
                </a>
              </div>
            )}
          </div>
        )}

        <div className="ma-manual-toggle-row">
          <button
            type="button"
            className="ma-link-btn ma-manual-toggle-btn"
            onClick={() => setShowManualForm((prev) => !prev)}
          >
            {showManualForm
              ? "ম্যানুয়াল সেটিংস লুকান ▲"
              : "অ্যাডভান্সড / ম্যানুয়াল আইডি পরিবর্তন করুন ▼"}
          </button>
          <a
            href={gaDashboardHref}
            target="_blank"
            rel="noopener noreferrer"
            className="ma-link-btn ma-manual-toggle-btn"
          >
            GA4 খুলুন <ExternalLinkIcon />
          </a>
        </div>

        {showManualForm && (
          <form onSubmit={handleSaveGaSettings} className="ma-ga-form ma-manual-form-divider">
            <div className="ma-field">
              <label htmlFor="ga-measurement-id" className="ma-label">
                GA4 Measurement ID / GTM Tag ID
              </label>
              <input
                id="ga-measurement-id"
                type="text"
                className="ma-input ma-mono-input"
                placeholder="GTM-P99CKMGB বা G-XXXXXXXXXX"
                value={gaId}
                onChange={(e) => setGaId(e.target.value)}
              />
            </div>

            <div className="ma-field">
              <label htmlFor="ga-property-id" className="ma-label">
                GA4 Property ID (ঐচ্ছিক)
              </label>
              <input
                id="ga-property-id"
                type="text"
                inputMode="numeric"
                className="ma-input ma-mono-input"
                placeholder="অটোমেটিক চলে আসবে"
                value={propertyId}
                onChange={(e) => setPropertyId(e.target.value)}
              />
            </div>

            <div className="ma-field">
              <label htmlFor="analytics-site-url" className="ma-label">
                মূল ওয়েবসাইটের ডোমেইন / লিংক
              </label>
              <input
                id="analytics-site-url"
                type="url"
                className="ma-input"
                placeholder={DEFAULT_PUBLIC_SITE_URL}
                value={siteUrl}
                onChange={(e) => setSiteUrl(e.target.value)}
              />
            </div>

            <button type="submit" className="ma-btn-primary" disabled={saving}>
              {saving ? "সংরক্ষণ হচ্ছে..." : "সংযোগ সংরক্ষণ করুন"}
            </button>
          </form>
        )}
      </section>

      {/* Live GA4 Metrics Report when fetched */}
      {gaToken && gaReport && (
        <>
          <div className="ma-section-header">
            <h2 className="ma-section-title">
              Google Analytics লাইভ রিপোর্ট (গত {toBanglaDigits(gaReport.rangeDays)} দিন)
            </h2>
            <span className="ma-muted-count">ID: {gaReport.propertyId}</span>
          </div>

          <div className="ma-stats-grid">
            <div className="ma-stat-card">
              <div className="ma-stat-value ma-stat-value-green">
                {toBanglaDigits(gaReport.realtimeActiveUsers)}
              </div>
              <div className="ma-stat-label">এখন সক্রিয় পাঠক (লাইভ)</div>
            </div>
            <div className="ma-stat-card">
              <div className="ma-stat-value ma-stat-value-red">
                {toBanglaDigits(gaReport.totalViews)}
              </div>
              <div className="ma-stat-label">GA4 মোট পেজভিউ</div>
            </div>
            <div className="ma-stat-card">
              <div className="ma-stat-value">
                {toBanglaDigits(gaReport.totalActiveUsers)}
              </div>
              <div className="ma-stat-label">GA4 সক্রিয় পাঠক</div>
            </div>
            <div className="ma-stat-card">
              <div className="ma-stat-value">
                {toBanglaDigits(gaReport.totalSessions)}
              </div>
              <div className="ma-stat-label">
                সেশন · গড় {formatDurationBn(gaReport.avgEngagementSeconds)}
              </div>
            </div>
          </div>

          {gaReport.daily.length > 0 && (
            <section className="ma-card">
              <h3 className="ma-ad-title">Google Analytics দৈনিক ভিউ ও পাঠক</h3>
              <div className="ma-day-bars">
                {gaReport.daily.slice(-10).map((row) => {
                  const pct = Math.max(
                    4,
                    Math.round((row.views / gaMaxDailyViews) * 100)
                  );
                  return (
                    <div key={row.day} className="ma-day-row">
                      <div className="ma-day-top">
                        <span className="ma-day-label">
                          {formatShortDayBn(row.day)}
                        </span>
                        <span className="ma-day-numbers">
                          {toBanglaDigits(row.activeUsers)} পাঠক ·{" "}
                          {toBanglaDigits(row.views)} ভিউ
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

          {gaReport.topPages.length > 0 && (
            <section className="ma-card">
              <h3 className="ma-ad-title">GA4 অনুযায়ী সর্বাধিক দেখা পাতা</h3>
              <div className="ma-top-list">
                {gaReport.topPages.map((pg, idx) => (
                  <div key={`${pg.path}-${idx}`} className="ma-top-item">
                    <div className="ma-top-rank">{toBanglaDigits(idx + 1)}</div>
                    <div className="ma-top-body">
                      <div className="ma-top-title">{pg.title || pg.path}</div>
                      <div className="ma-top-meta">
                        <span className="ma-top-stat-pill">
                          {toBanglaDigits(pg.views)} ভিউ
                        </span>
                        <span className="ma-top-stat-pill">
                          {toBanglaDigits(pg.activeUsers)} পাঠক
                        </span>
                        <span className="ma-mono-path">{pg.path}</span>
                      </div>
                    </div>
                    <div className="ma-top-actions">
                      <button
                        type="button"
                        className="ma-mini-action"
                        onClick={() => handleCopyPathLink(pg.path)}
                        aria-label="পাতার লিংক কপি"
                        title="পাতার লিংক কপি"
                      >
                        <CopyLinkIcon />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* 2. Supabase Internal Reader & View Summary (Always works automatically without login) */}
      <div className="ma-section-header">
        <h2 className="ma-section-title">পোর্টাল পাঠক ও ভিউ পরিসংখ্যান</h2>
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
