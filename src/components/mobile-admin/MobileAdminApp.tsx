import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Session } from "@supabase/supabase-js";
import "../../styles/mobile-admin.css";
import {
  AdminAd,
  AdminArticle,
  AdminDailyStat,
  AdminSettings,
  isSupabaseConfigured,
  supabase,
} from "../../lib/supabaseClient";
import {
  AdIcon,
  AnalyticsIcon,
  CheckIcon,
  CopyLinkIcon,
  ExternalLinkIcon,
  HomeIcon,
  ImagePlaceholderIcon,
  InstallIcon,
  NewsIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  ShareIcon,
  SignOutIcon,
} from "./AdminIcons";
import { AdminLoginScreen } from "./AdminLoginScreen";
import { AdsTab } from "./AdsTab";
import { AnalyticsTab } from "./AnalyticsTab";
import { SettingsTab } from "./SettingsTab";
import { StoryEditorSheet } from "./StoryEditorSheet";
import { FacebookPageImportModal } from "./FacebookPageImportModal";
import {
  buildArticlePermalink,
  copyTextToClipboard,
  extractArticleTagsMapFromSettings,
  formatRelativeTimeBn,
  getDhakaTodayKey,
  isTodayLocal,
  isValidGaMeasurementId,
  normalizeAdminSettingsRows,
  parseAdminCategories,
  shareArticleWithOneClick,
  toBanglaDigits,
  verifyAdminAllowlistAccess,
} from "./helpers";
import { usePWAInstall } from "./usePWAInstall";

const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
type SecurityGateState = "checking" | "verified" | "mfa_required";

type AdminTab = "home" | "news" | "analytics" | "ads" | "settings";
type StatusFilter = "all" | "published" | "draft";

const TAB_TITLES: Record<AdminTab, string> = {
  home: "হোম",
  news: "খবর",
  analytics: "পরিসংখ্যান",
  ads: "বিজ্ঞাপন",
  settings: "সেটিংস",
};

export const MobileAdminApp: React.FC = () => {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(!isSupabaseConfigured);
  const [securityGate, setSecurityGate] = useState<SecurityGateState>("checking");
  const [adminLockedInDb, setAdminLockedInDb] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<AdminTab>(() => {
    try {
      const saved = window.localStorage.getItem("fp_admin_active_tab_v1");
      if (saved === "home" || saved === "news" || saved === "analytics" || saved === "ads" || saved === "settings") {
        return saved;
      }
    } catch {
      // Ignore storage error
    }
    return "home";
  });

  const [articles, setArticles] = useState<AdminArticle[]>([]);
  const [dailyStats, setDailyStats] = useState<AdminDailyStat[]>([]);
  const [analyticsSchemaReady, setAnalyticsSchemaReady] = useState<boolean>(true);
  const [ads, setAds] = useState<AdminAd[]>([]);
  const [settings, setSettings] = useState<AdminSettings | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [editorOpen, setEditorOpen] = useState<boolean>(() => {
    try {
      const raw = window.localStorage.getItem("fp_admin_editor_open_v1");
      if (raw) {
        const parsed = JSON.parse(raw) as { open?: boolean; articleId?: string | null };
        return Boolean(parsed?.open && !parsed?.articleId);
      }
    } catch {
      // Ignore storage error
    }
    return false;
  });
  const [editingArticle, setEditingArticle] = useState<AdminArticle | null>(null);
  const [fbPageModalOpen, setFbPageModalOpen] = useState(false);

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const securityGateRef = useRef<SecurityGateState>("checking");
  const verifiedUserIdRef = useRef<string | null>(null);
  const loadedUserIdRef = useRef<string | null>(null);
  const restoredEditCheckedRef = useRef<boolean>(false);

  useEffect(() => {
    securityGateRef.current = securityGate;
  }, [securityGate]);

  useEffect(() => {
    try {
      window.localStorage.setItem("fp_admin_active_tab_v1", activeTab);
    } catch {
      // Ignore storage error
    }
  }, [activeTab]);

  useEffect(() => {
    try {
      if (editorOpen) {
        window.localStorage.setItem(
          "fp_admin_editor_open_v1",
          JSON.stringify({ open: true, articleId: editingArticle?.id || null })
        );
      } else {
        window.localStorage.removeItem("fp_admin_editor_open_v1");
      }
    } catch {
      // Ignore storage error
    }
  }, [editorOpen, editingArticle]);

  const showToast = useCallback((message: string) => {
    setToastMsg(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const { canInstall, promptInstall } = usePWAInstall(showToast);

  const verifySessionSecurity = useCallback(
    async (activeSession: Session | null, options?: { silent?: boolean }) => {
      if (!supabase || !activeSession) {
        verifiedUserIdRef.current = null;
        securityGateRef.current = "checking";
        setSecurityGate("checking");
        return;
      }
      const userId = activeSession.user?.id || "";
      const alreadyVerifiedSameUser =
        Boolean(userId) &&
        verifiedUserIdRef.current === userId &&
        securityGateRef.current === "verified";

      if (!options?.silent && !alreadyVerifiedSameUser) {
        securityGateRef.current = "checking";
        setSecurityGate("checking");
      }
      try {
        const allowCheck = await verifyAdminAllowlistAccess(
          supabase,
          activeSession.user?.email
        );
        if (!allowCheck.allowed) {
          verifiedUserIdRef.current = null;
          loadedUserIdRef.current = null;
          await supabase.auth.signOut();
          setSession(null);
          showToast(allowCheck.error || "অননুমোদিত অ্যাকাউন্ট লগআউট করা হয়েছে");
          return;
        }
        setAdminLockedInDb(allowCheck.lockedInDb);

        const [factorsRes, aalRes] = await Promise.all([
          supabase.auth.mfa.listFactors(),
          supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
        ]);
        const hasVerifiedTotp = (factorsRes.data?.totp || []).some(
          (f) => f.status === "verified"
        );
        if (hasVerifiedTotp && aalRes.data?.currentLevel !== "aal2") {
          verifiedUserIdRef.current = null;
          securityGateRef.current = "mfa_required";
          setSecurityGate("mfa_required");
          return;
        }

        verifiedUserIdRef.current = userId || null;
        securityGateRef.current = "verified";
        setSecurityGate("verified");
      } catch {
        verifiedUserIdRef.current = userId || null;
        securityGateRef.current = "verified";
        setSecurityGate("verified");
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }

    let mounted = true;
    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!mounted) return;
        const s = data.session ?? null;
        setSession(s);
        if (s) {
          await verifySessionSecurity(s);
        }
        if (mounted) setAuthReady(true);
      })
      .catch(() => {
        if (!mounted) return;
        setAuthReady(true);
      });

    const { data: authListener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!nextSession) {
        verifiedUserIdRef.current = null;
        loadedUserIdRef.current = null;
        securityGateRef.current = "checking";
        setSession(null);
        setSecurityGate("checking");
        setAdminLockedInDb(false);
        return;
      }

      const nextUserId = nextSession.user?.id || "";
      const isSameVerifiedUser =
        Boolean(nextUserId) &&
        verifiedUserIdRef.current === nextUserId &&
        securityGateRef.current === "verified";

      if (event === "TOKEN_REFRESHED" || isSameVerifiedUser) {
        // Keep current UI & editor intact when Supabase silently refreshes tokens on tab focus
        return;
      }

      setSession(nextSession);
      void verifySessionSecurity(nextSession);
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [verifySessionSecurity]);

  const sessionUserId = session?.user?.id || null;

  const loadAllData = useCallback(async () => {
    if (!supabase || !sessionUserId || securityGate !== "verified") return;
    setLoadingData(true);
    try {
      const [articlesRes, adsRes, settingsRes, dailyRes] = await Promise.all([
        supabase
          .from("articles")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase.from("ads").select("*"),
        supabase.from("settings").select("*"),
        supabase
          .from("site_daily_stats")
          .select("*")
          .order("day", { ascending: false })
          .limit(30),
      ]);

      if (articlesRes.error) throw new Error(articlesRes.error.message);
      if (adsRes.error) throw new Error(adsRes.error.message);
      if (settingsRes.error) throw new Error(settingsRes.error.message);

      const settingsRows = (settingsRes.data as Record<string, unknown>[]) || [];
      const articleTagsMap = extractArticleTagsMapFromSettings(settingsRows);
      const loadedArticles = ((articlesRes.data as AdminArticle[]) || []).map((item) => {
        const sid = String(item.id);
        return {
          ...item,
          id: sid,
          tags: item.tags || articleTagsMap[sid] || "",
        };
      });
      const loadedSettings = normalizeAdminSettingsRows(settingsRows);
      const loadedDaily =
        !dailyRes.error && Array.isArray(dailyRes.data)
          ? (dailyRes.data as AdminDailyStat[])
          : [];

      const hasKvSupport =
        settingsRows.length > 0 && "key" in settingsRows[0] && "value" in settingsRows[0];
      const hasSettingsGa = Boolean(
        hasKvSupport || (settingsRows[0] && "ga_measurement_id" in settingsRows[0])
      );
      const hasReadersCol =
        loadedArticles.length === 0 || "readers" in loadedArticles[0];
      setAnalyticsSchemaReady(!dailyRes.error && hasSettingsGa && hasReadersCol);

      setArticles(loadedArticles);
      setDailyStats(loadedDaily);
      setAds((adsRes.data as AdminAd[]) || []);
      setSettings(loadedSettings);

      if (!restoredEditCheckedRef.current) {
        restoredEditCheckedRef.current = true;
        try {
          const rawOpen = window.localStorage.getItem("fp_admin_editor_open_v1");
          if (rawOpen) {
            const parsed = JSON.parse(rawOpen) as { open?: boolean; articleId?: string | null };
            if (parsed?.open && parsed?.articleId) {
              const found = loadedArticles.find((a) => String(a.id) === String(parsed.articleId));
              if (found) {
                setEditingArticle(found);
                setEditorOpen(true);
              }
            }
          }
        } catch {
          // Ignore storage error
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "তথ্য লোড করা যায়নি");
    } finally {
      setLoadingData(false);
    }
  }, [sessionUserId, securityGate, showToast]);

  useEffect(() => {
    if (sessionUserId && securityGate === "verified" && loadedUserIdRef.current !== sessionUserId) {
      loadedUserIdRef.current = sessionUserId;
      loadAllData();
    }
  }, [sessionUserId, securityGate, loadAllData]);

  // Auto-logout after 30 minutes of inactivity to protect left-open devices
  useEffect(() => {
    if (!session || securityGate !== "verified" || !supabase) return;
    let idleTimer: number | null = null;
    const resetIdleTimer = () => {
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(async () => {
        if (!supabase) return;
        await supabase.auth.signOut();
        setArticles([]);
        setDailyStats([]);
        setAds([]);
        setSettings(null);
        setEditorOpen(false);
        showToast("নিরাপত্তার জন্য নিষ্ক্রিয় সেশন স্বয়ংক্রিয়ভাবে লগআউট হয়েছে");
      }, IDLE_TIMEOUT_MS);
    };

    const events: Array<keyof WindowEventMap> = [
      "pointerdown",
      "keydown",
      "touchstart",
      "scroll",
    ];
    events.forEach((ev) => window.addEventListener(ev, resetIdleTimer, { passive: true }));
    resetIdleTimer();

    return () => {
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      events.forEach((ev) => window.removeEventListener(ev, resetIdleTimer));
    };
  }, [session, securityGate, showToast]);

  const handleSignOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setArticles([]);
    setDailyStats([]);
    setAds([]);
    setSettings(null);
    setEditorOpen(false);
  };

  const openNewStory = () => {
    setEditingArticle(null);
    setEditorOpen(true);
  };

  const openEditStory = (article: AdminArticle) => {
    setEditingArticle(article);
    setEditorOpen(true);
  };

  const handleQuickCopyLink = async (story: AdminArticle) => {
    const permalink = buildArticlePermalink(story, settings?.site_url);
    const ok = await copyTextToClipboard(encodeURI(permalink));
    if (ok) {
      setCopiedId(story.id);
      showToast("সংবাদের লিংক কপি হয়েছে");
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === story.id ? null : curr));
      }, 2000);
    } else {
      showToast("লিংক কপি করা যায়নি");
    }
  };

  const handleQuickShare = async (story: AdminArticle) => {
    const result = await shareArticleWithOneClick(story, settings?.site_url);
    if (result === "copied") {
      showToast("শেয়ারের জন্য সংবাদের লিংক কপি হয়েছে");
    } else if (result === "shared") {
      showToast("সংবাদ শেয়ার সম্পন্ন");
    }
  };

  const stats = useMemo(() => {
    const total = articles.length;
    const published = articles.filter((a) => a.status === "published").length;
    const draft = articles.filter((a) => a.status === "draft").length;
    const today = articles.filter((a) => isTodayLocal(a.created_at)).length;

    const articleViews = articles.reduce((sum, a) => sum + Number(a.views || 0), 0);
    const articleReaders = articles.reduce((sum, a) => sum + Number(a.readers || 0), 0);
    const dailyViews = dailyStats.reduce((sum, d) => sum + Number(d.views || 0), 0);
    const dailyReaders = dailyStats.reduce((sum, d) => sum + Number(d.readers || 0), 0);

    const todayKey = getDhakaTodayKey();
    const todayStat = dailyStats.find((d) => d.day === todayKey);

    return {
      total,
      published,
      draft,
      today,
      totalViews: Math.max(articleViews, dailyViews),
      totalReaders: Math.max(articleReaders, dailyReaders),
      todayViews: Number(todayStat?.views || 0),
    };
  }, [articles, dailyStats]);

  const recentStories = useMemo(() => articles.slice(0, 5), [articles]);
  const activeCategories = useMemo(
    () => parseAdminCategories(settings?.categories),
    [settings?.categories]
  );

  const filteredStories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return articles.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.body.toLowerCase().includes(q)
      );
    });
  }, [articles, searchQuery, statusFilter]);

  const gaMeasurementId = (settings?.ga_measurement_id || "").trim().toUpperCase();
  const isGaConnected = isValidGaMeasurementId(gaMeasurementId);

  if (!authReady || (session && securityGate === "checking")) {
    return (
      <div className="mobile-admin-root ma-login-page">
        <div className="ma-login-top-band">
          <h1 className="ma-login-top-title">দৈনিক ফটিকছড়ি প্রবাহ</h1>
          <p className="ma-login-top-sub">নিরাপত্তা ও সেশন যাচাই হচ্ছে...</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return <AdminLoginScreen onSuccess={() => void verifySessionSecurity(session)} />;
  }

  if (securityGate === "mfa_required") {
    return (
      <AdminLoginScreen
        initialMfaRequired
        mfaUserEmail={session.user?.email || ""}
        onSuccess={() => void verifySessionSecurity(session)}
      />
    );
  }

  const renderStoryRow = (story: AdminArticle) => {
    const isPublished = story.status === "published";
    const permalink = buildArticlePermalink(story, settings?.site_url);
    const isCopied = copiedId === story.id;
    const viewCount = Number(story.views || 0);
    const readerCount = Number(story.readers || 0);

    return (
      <div key={story.id} className="ma-story-card">
        <button
          type="button"
          className="ma-story-item ma-story-item-inner"
          onClick={() => openEditStory(story)}
        >
          {story.image_url ? (
            <img src={story.image_url} alt={story.title} className="ma-story-thumb" />
          ) : (
            <div className="ma-story-thumb-empty" aria-hidden="true">
              <ImagePlaceholderIcon />
            </div>
          )}
          <div className="ma-story-content">
            <h3 className="ma-story-title">{story.title}</h3>
            <div className="ma-story-meta">
              <span
                className={`ma-badge ${
                  isPublished ? "ma-badge-published" : "ma-badge-draft"
                }`}
              >
                {isPublished ? "প্রকাশিত" : "খসড়া"}
              </span>
              <span>{story.category}</span>
              <span>{formatRelativeTimeBn(story.created_at)}</span>
              {isPublished && (
                <span className="ma-story-views">
                  {toBanglaDigits(viewCount)} ভিউ · {toBanglaDigits(readerCount)} পাঠক
                </span>
              )}
            </div>
          </div>
        </button>

        {isPublished && (
          <div className="ma-story-quickbar">
            <button
              type="button"
              className={`ma-quick-btn ${isCopied ? "ma-quick-btn--copied" : ""}`}
              onClick={() => handleQuickCopyLink(story)}
            >
              {isCopied ? <CheckIcon /> : <CopyLinkIcon />}
              <span>{isCopied ? "কপি হয়েছে" : "লিংক কপি"}</span>
            </button>
            <button
              type="button"
              className="ma-quick-btn"
              onClick={() => handleQuickShare(story)}
            >
              <ShareIcon />
              <span>শেয়ার</span>
            </button>
            <a
              href={permalink}
              target="_blank"
              rel="noopener noreferrer"
              className="ma-quick-btn"
            >
              <ExternalLinkIcon />
              <span>দেখুন</span>
            </a>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="mobile-admin-root">
      <header className="ma-appbar">
        <div className="ma-appbar-inner">
          <div className="ma-appbar-left">
            <div className="ma-appbar-logo" aria-hidden="true">
              <img
                src="/assets/aistudio/97579625_140228637580291_7350438005678538752_n_3ec9ea5a.jpg"
                alt=""
                className="ma-appbar-logo-img"
              />
            </div>
            <h1 className="ma-appbar-title">{TAB_TITLES[activeTab]}</h1>
          </div>

          <div className="ma-appbar-actions">
            {canInstall && (
              <button
                type="button"
                className="ma-install-chip"
                onClick={promptInstall}
              >
                <InstallIcon />
                <span>অ্যাপ ইনস্টল</span>
              </button>
            )}
            <button
              type="button"
              className="ma-icon-btn-light"
              onClick={handleSignOut}
              aria-label="লগআউট করুন"
              title="লগআউট"
            >
              <SignOutIcon />
            </button>
          </div>
        </div>
      </header>

      <main className="ma-main">
        {activeTab === "home" && (
          <div className="ma-stack">
            <button
              type="button"
              className="ma-btn-primary"
              onClick={openNewStory}
            >
              <PlusIcon />
              <span>নতুন খবর লিখুন</span>
            </button>

            <button
              type="button"
              className="ma-btn-secondary"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                borderColor: "rgba(24, 119, 242, 0.35)",
                color: "#1877f2",
                fontWeight: 700,
              }}
              onClick={() => setFbPageModalOpen(true)}
            >
              <span>Facebook পেজ থেকে সব খবর (১ ক্লিক)</span>
            </button>

            <button
              type="button"
              className="ma-ga-status-banner"
              onClick={() => setActiveTab("analytics")}
            >
              <div className="ma-ga-status-left">
                <span
                  className={`ma-ga-dot ${isGaConnected ? "ma-ga-dot--on" : ""}`}
                  aria-hidden="true"
                />
                <span>
                  {isGaConnected
                    ? `Google Analytics সংযুক্ত (${gaMeasurementId})`
                    : "Google Analytics সংযুক্ত করুন ও পাঠক পরিসংখ্যান দেখুন"}
                </span>
              </div>
              <span className="ma-ga-status-arrow">বিস্তারিত ›</span>
            </button>

            <div className="ma-stats-grid">
              <div className="ma-stat-card">
                <div className="ma-stat-value ma-stat-value-red">
                  {toBanglaDigits(stats.totalViews)}
                </div>
                <div className="ma-stat-label">মোট ভিউ</div>
              </div>
              <div className="ma-stat-card">
                <div className="ma-stat-value">
                  {toBanglaDigits(stats.totalReaders)}
                </div>
                <div className="ma-stat-label">মোট পাঠক (পড়েছেন)</div>
              </div>
              <div className="ma-stat-card">
                <div className="ma-stat-value">{toBanglaDigits(stats.published)}</div>
                <div className="ma-stat-label">প্রকাশিত খবর</div>
              </div>
              <div className="ma-stat-card">
                <div className="ma-stat-value">{toBanglaDigits(stats.todayViews)}</div>
                <div className="ma-stat-label">আজকের ভিউ</div>
              </div>
              <div className="ma-stat-card">
                <div className="ma-stat-value">{toBanglaDigits(stats.total)}</div>
                <div className="ma-stat-label">মোট খবর ({toBanglaDigits(stats.today)}টি আজ)</div>
              </div>
              <div className="ma-stat-card">
                <div className="ma-stat-value">{toBanglaDigits(stats.draft)}</div>
                <div className="ma-stat-label">খসড়া</div>
              </div>
            </div>

            <div className="ma-section-header">
              <h2 className="ma-section-title">সাম্প্রতিক খবর</h2>
              <button
                type="button"
                className="ma-link-btn"
                onClick={() => setActiveTab("news")}
              >
                সব দেখুন
              </button>
            </div>

            {loadingData && articles.length === 0 ? (
              <div className="ma-empty-card">খবর লোড হচ্ছে...</div>
            ) : recentStories.length === 0 ? (
              <div className="ma-empty-card">এখনো কোনো খবর লেখা হয়নি।</div>
            ) : (
              <div className="ma-story-list">
                {recentStories.map(renderStoryRow)}
              </div>
            )}
          </div>
        )}

        {activeTab === "news" && (
          <div className="ma-stack">
            <button
              type="button"
              className="ma-btn-secondary"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                borderColor: "rgba(24, 119, 242, 0.35)",
                color: "#1877f2",
                fontWeight: 700,
              }}
              onClick={() => setFbPageModalOpen(true)}
            >
              <span>Facebook পেজ থেকে সব খবর (১ ক্লিক)</span>
            </button>

            <div className="ma-search-wrap">
              <span className="ma-search-icon" aria-hidden="true">
                <SearchIcon />
              </span>
              <input
                type="search"
                className="ma-search-input"
                placeholder="খবর খুঁজুন..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="ma-chips-row">
              <button
                type="button"
                className={`ma-chip ${statusFilter === "all" ? "ma-chip-active" : ""}`}
                onClick={() => setStatusFilter("all")}
              >
                সব
              </button>
              <button
                type="button"
                className={`ma-chip ${statusFilter === "published" ? "ma-chip-active" : ""}`}
                onClick={() => setStatusFilter("published")}
              >
                প্রকাশিত
              </button>
              <button
                type="button"
                className={`ma-chip ${statusFilter === "draft" ? "ma-chip-active" : ""}`}
                onClick={() => setStatusFilter("draft")}
              >
                খসড়া
              </button>
            </div>

            {loadingData && articles.length === 0 ? (
              <div className="ma-empty-card">খবর লোড হচ্ছে...</div>
            ) : filteredStories.length === 0 ? (
              <div className="ma-empty-card">কোনো খবর পাওয়া যায়নি।</div>
            ) : (
              <div className="ma-story-list">
                {filteredStories.map(renderStoryRow)}
              </div>
            )}
          </div>
        )}

        {activeTab === "analytics" && (
          <AnalyticsTab
            articles={articles}
            dailyStats={dailyStats}
            settings={settings}
            analyticsSchemaReady={analyticsSchemaReady}
            onSaved={loadAllData}
            onRefresh={loadAllData}
            onToast={showToast}
          />
        )}

        {activeTab === "ads" && (
          <AdsTab ads={ads} onSaved={loadAllData} onToast={showToast} />
        )}

        {activeTab === "settings" && (
          <SettingsTab
            settings={settings}
            userEmail={session.user?.email || ""}
            adminLockedInDb={adminLockedInDb}
            onAdminLocked={() => setAdminLockedInDb(true)}
            onSaved={loadAllData}
            onToast={showToast}
            onSignedOut={() => {
              setArticles([]);
              setDailyStats([]);
              setAds([]);
              setSettings(null);
              setEditorOpen(false);
            }}
          />
        )}
      </main>

      {(activeTab === "home" || activeTab === "news") && !editorOpen && (
        <button
          type="button"
          className="ma-fab"
          onClick={openNewStory}
          aria-label="নতুন খবর তৈরি করুন"
        >
          <PlusIcon />
        </button>
      )}

      <nav className="ma-tabbar" aria-label="প্রধান নেভিগেশন">
        <div className="ma-tabbar-inner ma-tabbar-inner-5">
          <button
            type="button"
            className={`ma-tab-btn ${activeTab === "home" ? "ma-tab-btn-active" : ""}`}
            onClick={() => setActiveTab("home")}
          >
            <HomeIcon />
            <span>হোম</span>
          </button>
          <button
            type="button"
            className={`ma-tab-btn ${activeTab === "news" ? "ma-tab-btn-active" : ""}`}
            onClick={() => setActiveTab("news")}
          >
            <NewsIcon />
            <span>খবর</span>
          </button>
          <button
            type="button"
            className={`ma-tab-btn ${activeTab === "analytics" ? "ma-tab-btn-active" : ""}`}
            onClick={() => setActiveTab("analytics")}
          >
            <AnalyticsIcon />
            <span>পরিসংখ্যান</span>
          </button>
          <button
            type="button"
            className={`ma-tab-btn ${activeTab === "ads" ? "ma-tab-btn-active" : ""}`}
            onClick={() => setActiveTab("ads")}
          >
            <AdIcon />
            <span>বিজ্ঞাপন</span>
          </button>
          <button
            type="button"
            className={`ma-tab-btn ${activeTab === "settings" ? "ma-tab-btn-active" : ""}`}
            onClick={() => setActiveTab("settings")}
          >
            <SettingsIcon />
            <span>সেটিংস</span>
          </button>
        </div>
      </nav>

      {editorOpen && (
        <StoryEditorSheet
          article={editingArticle}
          categories={activeCategories}
          siteUrl={settings?.site_url}
          onClose={() => setEditorOpen(false)}
          onSaved={async (msg) => {
            await loadAllData();
            showToast(msg);
          }}
          onToast={showToast}
        />
      )}

      {fbPageModalOpen && (
        <FacebookPageImportModal
          existingArticles={articles}
          categories={activeCategories}
          defaultFacebookUrl={settings?.facebook}
          onClose={() => setFbPageModalOpen(false)}
          onSaved={async (msg) => {
            await loadAllData();
            showToast(msg);
          }}
          onToast={showToast}
        />
      )}

      {toastMsg && (
        <div
          className={`ma-toast ${editorOpen ? "ma-toast-sheet-open" : ""}`}
          role="status"
          aria-live="polite"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
};
