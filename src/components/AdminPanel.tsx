import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Archive,
  Check,
  Download,
  ExternalLink,
  FileText,
  FolderKanban,
  Image as ImageIcon,
  LayoutDashboard,
  Lock,
  LogOut,
  Megaphone,
  MessageSquareQuote,
  Plus,
  Search,
  Settings,
  Trash2,
  Tv,
  Upload,
} from "lucide-react";
import {
  AdPlacement,
  Advertisement,
  CategoryItem,
  NewsArticle,
  OpinionItem,
  PhotoGalleryItem,
  PortalData,
  SiteSettings,
} from "../types/portal";
import { getSafeImageSrc } from "../utils/url";

interface AdminPanelProps {
  apiBaseUrl?: string;
  showBackToWebsite?: boolean;
  onBackToWebsite?: () => void;
  onDataChanged?: () => void;
}

type AdminTab =
  | "overview"
  | "articles"
  | "categories"
  | "ads"
  | "opinions_photos"
  | "settings"
  | "export_zips";

const AD_PLACEMENTS: Array<{ value: AdPlacement; label: string }> = [
  { value: "top_banner", label: "উপরের ব্যানার বিজ্ঞাপন (Top Strip)" },
  { value: "mid_leaderboard_728", label: "বিজ্ঞাপন ৭২৮×৯০ (চট্টগ্রাম-এর নিচে)" },
  { value: "mid_rect_336", label: "বিজ্ঞাপন ৩৩৬×২৮০ (খেলা-র নিচে)" },
  { value: "article_inline", label: "খবরের ভেতরের বিজ্ঞাপন (Article Page)" },
];

async function compressImageFile(file: File, maxWidth = 1100): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas unavailable"));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = () => reject(new Error("Invalid image file."));
      if (typeof reader.result === "string") {
        img.src = reader.result;
      } else {
        reject(new Error("Failed to read image."));
      }
    };
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.readAsDataURL(file);
  });
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  apiBaseUrl = "",
  showBackToWebsite = false,
  onBackToWebsite,
  onDataChanged,
}) => {
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<{
    loaded: boolean;
    configuredViaEnv: boolean;
    initialized: boolean;
  }>({ loaded: false, configuredViaEnv: false, initialized: true });

  const [passwordInput, setPasswordInput] = useState("");
  const [confirmPasswordInput, setConfirmPasswordInput] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [portal, setPortal] = useState<PortalData | null>(null);
  const [loadingPortal, setLoadingPortal] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Article filters & editor
  const [articleSearch, setArticleSearch] = useState("");
  const [articleCatFilter, setArticleCatFilter] = useState("all");
  const [editingArticle, setEditingArticle] = useState<NewsArticle | null>(null);

  // Category form
  const [newCatName, setNewCatName] = useState("");
  const [newCatSlug, setNewCatSlug] = useState("");

  // Ad editor
  const [editingAd, setEditingAd] = useState<Advertisement | null>(null);

  // Opinion & Photo forms
  const [newOpinion, setNewOpinion] = useState<Partial<OpinionItem>>({
    type: "opinion",
    title: "",
    authorName: "",
    authorRole: "",
    excerpt: "",
    content: "",
    imageUrl: "",
  });
  const [newPhoto, setNewPhoto] = useState<Partial<PhotoGalleryItem>>({
    title: "",
    caption: "",
    imageUrl: "",
  });

  // Settings form
  const [settingsDraft, setSettingsDraft] = useState<SiteSettings | null>(null);
  const [trendingDraft, setTrendingDraft] = useState("");

  // ZIP export status
  const [downloadingZip, setDownloadingZip] = useState<"website" | "admin" | null>(null);

  const notify = (msg: string) => {
    setErrorMessage(null);
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 3500);
  };

  const notifyError = (msg: string) => {
    setStatusMessage(null);
    setErrorMessage(msg);
  };

  const fetchAuthStatus = useCallback(async () => {
    try {
      const res = await fetch(`${apiBaseUrl}/api/admin/auth-status`);
      const data = await res.json();
      setAuthStatus({
        loaded: true,
        configuredViaEnv: Boolean(data.configuredViaEnv),
        initialized: Boolean(data.initialized),
      });
    } catch {
      setAuthStatus({ loaded: true, configuredViaEnv: false, initialized: true });
    }
  }, [apiBaseUrl]);

  const fetchAdminPortal = useCallback(
    async (token: string) => {
      setLoadingPortal(true);
      try {
        const res = await fetch(`${apiBaseUrl}/api/admin/portal`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          setAuthToken(null);
          return;
        }
        const data = (await res.json()) as PortalData;
        setPortal(data);
        setSettingsDraft(data.settings);
        setTrendingDraft(data.settings.trendingTopics.join(", "));
      } catch (err) {
        notifyError(err instanceof Error ? err.message : "Failed to load CMS data.");
      } finally {
        setLoadingPortal(false);
      }
    },
    [apiBaseUrl]
  );

  useEffect(() => {
    fetchAuthStatus();
  }, [fetchAuthStatus]);

  useEffect(() => {
    if (authToken) {
      fetchAdminPortal(authToken);
    }
  }, [authToken, fetchAdminPortal]);

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (passwordInput.length < 6) {
      setAuthError("পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।");
      return;
    }
    if (passwordInput !== confirmPasswordInput) {
      setAuthError("দুটি পাসওয়ার্ড মেলেনি।");
      return;
    }
    setAuthLoading(true);
    try {
      const res = await fetch(`${apiBaseUrl}/api/admin/bootstrap`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Setup failed.");
      setAuthToken(data.token);
      setPasswordInput("");
      setConfirmPasswordInput("");
      await fetchAuthStatus();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Failed to initialize password.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await fetch(`${apiBaseUrl}/api/admin/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invalid credentials.");
      setAuthToken(data.token);
      setPasswordInput("");
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setAuthLoading(false);
    }
  };

  const authedFetch = async (path: string, options: RequestInit = {}) => {
    if (!authToken) throw new Error("Not authenticated.");
    const res = await fetch(`${apiBaseUrl}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`,
        ...(options.headers || {}),
      },
    });
    if (res.status === 401) {
      setAuthToken(null);
      throw new Error("Session expired. Please sign in again.");
    }
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Operation failed.");
    }
    return data;
  };

  const reloadAll = async () => {
    if (authToken) {
      await fetchAdminPortal(authToken);
    }
    onDataChanged?.();
  };

  const handleSaveArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingArticle) return;
    try {
      const isNew = !portal?.articles.some((a) => a.id === editingArticle.id);
      if (isNew) {
        await authedFetch("/api/admin/articles", {
          method: "POST",
          body: JSON.stringify(editingArticle),
        });
        notify("নতুন সংবাদ প্রকাশিত/সংরক্ষিত হয়েছে।");
      } else {
        await authedFetch(`/api/admin/articles/${encodeURIComponent(editingArticle.id)}`, {
          method: "PUT",
          body: JSON.stringify(editingArticle),
        });
        notify("সংবাদ আপডেট হয়েছে।");
      }
      setEditingArticle(null);
      await reloadAll();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Could not save article.");
    }
  };

  const handleDeleteArticle = async (id: string) => {
    try {
      await authedFetch(`/api/admin/articles/${encodeURIComponent(id)}`, { method: "DELETE" });
      notify("সংবাদ মুছে ফেলা হয়েছে।");
      await reloadAll();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Failed to delete article.");
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim() || !newCatSlug.trim()) return;
    try {
      await authedFetch("/api/admin/categories", {
        method: "POST",
        body: JSON.stringify({ nameBn: newCatName.trim(), slug: newCatSlug.trim() }),
      });
      setNewCatName("");
      setNewCatSlug("");
      notify("নতুন ক্যাটাগরি যোগ হয়েছে।");
      await reloadAll();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Failed to add category.");
    }
  };

  const handleToggleCategory = async (cat: CategoryItem) => {
    try {
      await authedFetch(`/api/admin/categories/${encodeURIComponent(cat.id)}`, {
        method: "PUT",
        body: JSON.stringify({ visible: !cat.visible }),
      });
      await reloadAll();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Failed to update category.");
    }
  };

  const handleDeleteCategory = async (id: string) => {
    try {
      await authedFetch(`/api/admin/categories/${encodeURIComponent(id)}`, { method: "DELETE" });
      notify("ক্যাটাগরি মুছে ফেলা হয়েছে।");
      await reloadAll();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Failed to delete category.");
    }
  };

  const handleSaveAd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAd) return;
    try {
      const isNew = !portal?.ads.some((ad) => ad.id === editingAd.id);
      if (isNew) {
        await authedFetch("/api/admin/ads", {
          method: "POST",
          body: JSON.stringify(editingAd),
        });
        notify("নতুন বিজ্ঞাপন যোগ হয়েছে।");
      } else {
        await authedFetch(`/api/admin/ads/${encodeURIComponent(editingAd.id)}`, {
          method: "PUT",
          body: JSON.stringify(editingAd),
        });
        notify("বিজ্ঞাপন আপডেট হয়েছে।");
      }
      setEditingAd(null);
      await reloadAll();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Failed to save ad.");
    }
  };

  const handleToggleAd = async (ad: Advertisement) => {
    try {
      await authedFetch(`/api/admin/ads/${encodeURIComponent(ad.id)}`, {
        method: "PUT",
        body: JSON.stringify({ active: !ad.active }),
      });
      await reloadAll();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Failed to toggle ad.");
    }
  };

  const handleDeleteAd = async (id: string) => {
    try {
      await authedFetch(`/api/admin/ads/${encodeURIComponent(id)}`, { method: "DELETE" });
      notify("বিজ্ঞাপন মুছে ফেলা হয়েছে।");
      await reloadAll();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Failed to delete ad.");
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsDraft) return;
    try {
      const trendingTopics = trendingDraft
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      await authedFetch("/api/admin/settings", {
        method: "PUT",
        body: JSON.stringify({ ...settingsDraft, trendingTopics }),
      });
      notify("সাইট সেটিংস ও লাইভ টিভি তথ্য আপডেট হয়েছে।");
      await reloadAll();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Failed to update settings.");
    }
  };

  const handleAddOpinion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOpinion.title?.trim()) return;
    try {
      await authedFetch("/api/admin/opinions", {
        method: "POST",
        body: JSON.stringify(newOpinion),
      });
      setNewOpinion({
        type: "opinion",
        title: "",
        authorName: "",
        authorRole: "",
        excerpt: "",
        content: "",
        imageUrl: "",
      });
      notify("মুক্তমত যোগ হয়েছে।");
      await reloadAll();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Failed to add opinion.");
    }
  };

  const handleDeleteOpinion = async (id: string) => {
    try {
      await authedFetch(`/api/admin/opinions/${encodeURIComponent(id)}`, { method: "DELETE" });
      await reloadAll();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Failed to delete opinion.");
    }
  };

  const handleAddPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPhoto.title?.trim() || !newPhoto.imageUrl?.trim()) return;
    try {
      await authedFetch("/api/admin/photos", {
        method: "POST",
        body: JSON.stringify(newPhoto),
      });
      setNewPhoto({ title: "", caption: "", imageUrl: "" });
      notify("ছবিঘরে নতুন ছবি যোগ হয়েছে।");
      await reloadAll();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Failed to add photo.");
    }
  };

  const handleDeletePhoto = async (id: string) => {
    try {
      await authedFetch(`/api/admin/photos/${encodeURIComponent(id)}`, { method: "DELETE" });
      await reloadAll();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Failed to delete photo.");
    }
  };

  const handleDownloadZip = async (target: "website" | "admin") => {
    if (!authToken || downloadingZip) return;
    setDownloadingZip(target);
    setErrorMessage(null);
    try {
      const endpoint =
        target === "website"
          ? "/api/admin/export/website-zip"
          : "/api/admin/export/admin-zip";
      const res = await fetch(`${apiBaseUrl}${endpoint}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || "ZIP তৈরি করতে সমস্যা হয়েছে।");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download =
        target === "website"
          ? "dainik-fatickchari-probaho-website.zip"
          : "dainik-fatickchari-probaho-admin-panel.zip";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify(
        target === "website"
          ? "Website আলাদা ZIP ফাইল ডাউনলোড শুরু হয়েছে।"
          : "Admin Panel আলাদা ZIP ফাইল ডাউনলোড শুরু হয়েছে।"
      );
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Download failed.");
    } finally {
      setDownloadingZip(null);
    }
  };

  const filteredArticles = useMemo(() => {
    if (!portal) return [];
    const q = articleSearch.trim().toLowerCase();
    return portal.articles.filter((a) => {
      if (articleCatFilter !== "all" && a.categorySlug !== articleCatFilter) return false;
      if (q) {
        return `${a.title} ${a.author} ${a.district}`.toLowerCase().includes(q);
      }
      return true;
    });
  }, [portal, articleSearch, articleCatFilter]);

  const metrics = useMemo(() => {
    if (!portal) {
      return { total: 0, published: 0, breaking: 0, activeAds: 0, adClicks: 0, views: 0 };
    }
    return {
      total: portal.articles.length,
      published: portal.articles.filter((a) => a.status === "published").length,
      breaking: portal.articles.filter((a) => a.isBreaking).length,
      activeAds: portal.ads.filter((a) => a.active).length,
      adClicks: portal.ads.reduce((acc, ad) => acc + ad.clicks, 0),
      views: portal.articles.reduce((acc, a) => acc + a.views, 0),
    };
  }, [portal]);

  // Auth Gate
  if (!authToken) {
    const needsSetup = authStatus.loaded && !authStatus.configuredViaEnv && !authStatus.initialized;

    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-center items-center p-4">
        <div className="w-full max-w-md bg-white border border-slate-200 p-8 shadow-sm">
          <div className="flex items-center gap-3 pb-5 border-b border-slate-200">
            <div className="h-10 w-10 flex items-center justify-center bg-[#991B1B] text-white">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-serif text-xl font-bold text-slate-900">
                দৈনিক ফটিকছড়ি প্রবাহ
              </h1>
              <p className="text-xs text-slate-500">
                {needsSetup ? "প্রথমবার অ্যাডমিন পাসওয়ার্ড সেটআপ" : "স্বতন্ত্র অ্যাডমিন কন্ট্রোল প্যানেল"}
              </p>
            </div>
          </div>

          {!authStatus.loaded ? (
            <p className="py-8 text-center text-sm text-slate-500">সার্ভার যাচাই করা হচ্ছে...</p>
          ) : needsSetup ? (
            <form onSubmit={handleBootstrap} className="mt-6 space-y-4">
              <p className="text-xs leading-relaxed text-slate-600 bg-slate-50 border border-slate-200 p-3">
                নিরাপত্তার জন্য অ্যাডমিন প্যানেলের প্রথম পাসওয়ার্ড সেট করুন। এটি সার্ভারে এনক্রিপ্টেড (scrypt) অবস্থায় সংরক্ষিত হবে।
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  নতুন অ্যাডমিন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)
                </label>
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  required
                  className="w-full border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#991B1B]"
                  placeholder="••••••••"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  পাসওয়ার্ড নিশ্চিত করুন
                </label>
                <input
                  type="password"
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  required
                  className="w-full border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#991B1B]"
                  placeholder="••••••••"
                />
              </div>
              {authError && <p className="text-xs text-red-700">{authError}</p>}
              <button
                type="submit"
                disabled={authLoading}
                className="w-full bg-[#991B1B] text-white py-2.5 text-sm font-semibold hover:bg-[#7F1D1D] disabled:opacity-50 cursor-pointer"
              >
                {authLoading ? "সেটআপ হচ্ছে..." : "পাসওয়ার্ড সংরক্ষণ ও প্রবেশ করুন"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  অ্যাডমিন পাসকোড / পাসওয়ার্ড
                </label>
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  required
                  className="w-full border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#991B1B]"
                  placeholder="আপনার অ্যাডমিন পাসওয়ার্ড দিন"
                />
              </div>
              {authError && <p className="text-xs text-red-700">{authError}</p>}
              <button
                type="submit"
                disabled={authLoading}
                className="w-full bg-[#991B1B] text-white py-2.5 text-sm font-semibold hover:bg-[#7F1D1D] disabled:opacity-50 cursor-pointer"
              >
                {authLoading ? "যাচাই হচ্ছে..." : "অ্যাডমিন প্যানেলে প্রবেশ করুন"}
              </button>
            </form>
          )}

          {showBackToWebsite && onBackToWebsite && (
            <button
              type="button"
              onClick={onBackToWebsite}
              className="mt-5 w-full border border-slate-300 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              মূল নিউজ ওয়েবসাইটে ফিরে যান
            </button>
          )}
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: AdminTab; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: "overview", label: "ড্যাশবোর্ড", icon: LayoutDashboard },
    { id: "articles", label: "সংবাদ ব্যবস্থাপনা", icon: FileText },
    { id: "categories", label: "ক্যাটাগরি", icon: FolderKanban },
    { id: "ads", label: "বিজ্ঞাপন (Ads)", icon: Megaphone },
    { id: "opinions_photos", label: "মুক্তমত ও ছবিঘর", icon: MessageSquareQuote },
    { id: "settings", label: "সাইট তথ্য ও লাইভ", icon: Settings },
    { id: "export_zips", label: "আলাদা ZIP ডাউনলোড", icon: Archive },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Left Sidebar (250px) */}
      <aside className="w-full lg:w-[250px] shrink-0 bg-[#0F172A] text-slate-200 flex flex-col justify-between">
        <div>
          <div className="px-5 py-5 border-b border-slate-800">
            <div className="font-serif text-lg font-bold text-white">
              ফটিকছড়ি প্রবাহ
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Separate Admin CMS Panel
            </div>
          </div>

          <nav className="p-3 space-y-1 flex lg:flex-col overflow-x-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer w-full text-left ${
                    active
                      ? "bg-[#991B1B] text-white"
                      : "text-slate-300 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="hidden lg:block p-4 border-t border-slate-800 space-y-2">
          {showBackToWebsite && onBackToWebsite && (
            <button
              type="button"
              onClick={onBackToWebsite}
              className="w-full inline-flex items-center justify-center gap-2 border border-slate-700 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>লাইভ ওয়েবসাইট দেখুন</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setAuthToken(null)}
            className="w-full inline-flex items-center justify-center gap-2 bg-slate-800 py-2 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>লগআউট</span>
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract */}
        <header className="bg-white border-b border-slate-200 px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs text-slate-500">
            Admin Console <span className="mx-1.5">/</span>
            <span className="font-semibold text-slate-900">
              {navItems.find((n) => n.id === activeTab)?.label}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setActiveTab("articles");
                setEditingArticle({
                  id: `art-${Date.now()}`,
                  title: "",
                  summary: "",
                  content: "",
                  categorySlug: portal?.categories[0]?.slug || "fatickchari",
                  district: "চট্টগ্রাম",
                  author: "নিজস্ব প্রতিবেদক",
                  imageUrl: "",
                  videoUrl: "",
                  publishedAt: new Date().toISOString(),
                  views: 0,
                  status: "published",
                  isBreaking: false,
                  isFeatured: false,
                });
              }}
              className="inline-flex items-center gap-1.5 bg-[#991B1B] text-white px-3.5 py-2 text-xs font-semibold hover:bg-[#7F1D1D] cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>নতুন সংবাদ লিখুন</span>
            </button>
            {showBackToWebsite && onBackToWebsite && (
              <button
                type="button"
                onClick={onBackToWebsite}
                className="lg:hidden inline-flex items-center gap-1.5 border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                ওয়েবসাইট
              </button>
            )}
          </div>
        </header>

        <main className="p-6 space-y-6 flex-1">
          {statusMessage && (
            <div className="flex items-center gap-2 border border-emerald-300 bg-emerald-50 text-emerald-900 px-4 py-2.5 text-xs font-medium">
              <Check className="h-4 w-4 text-emerald-700 shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}
          {errorMessage && (
            <div className="border border-red-300 bg-red-50 text-red-800 px-4 py-2.5 text-xs font-medium">
              {errorMessage}
            </div>
          )}

          {loadingPortal && !portal ? (
            <div className="py-12 text-center text-sm text-slate-500">তথ্য লোড হচ্ছে...</div>
          ) : (
            <>
              {/* OVERVIEW TAB */}
              {activeTab === "overview" && portal && (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                    {[
                      { label: "মোট সংবাদ", value: metrics.total },
                      { label: "প্রকাশিত", value: metrics.published },
                      { label: "ব্রেকিং টিকার", value: metrics.breaking },
                      { label: "সক্রিয় বিজ্ঞাপন", value: metrics.activeAds },
                      { label: "বিজ্ঞাপন ক্লিক", value: metrics.adClicks },
                      { label: "মোট পাঠক ভিউ", value: metrics.views.toLocaleString("en-US") },
                    ].map((stat) => (
                      <div key={stat.label} className="bg-white border border-slate-200 p-4">
                        <div className="text-[11px] font-medium text-slate-500">{stat.label}</div>
                        <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                          {stat.value}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Quick ZIP Package Highlight */}
                  <div className="bg-white border border-slate-200 p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                    <div>
                      <h2 className="font-serif text-lg font-bold text-slate-900">
                        আলাদা Website ZIP এবং আলাদা Admin Panel ZIP ডাউনলোড করুন
                      </h2>
                      <p className="mt-1 text-xs text-slate-600 max-w-2xl">
                        আপনার বর্তমান সব নিউজ, বিজ্ঞাপন ও সেটিংসসহ পাবলিক ওয়েবসাইট এবং এই অ্যাডমিন প্যানেল সম্পূর্ণ আলাদা ২টি প্রজেক্ট ZIP হিসেবে এক্সপোর্ট করে আলাদা হোস্টিংয়ে চালাতে পারবেন।
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDownloadZip("website")}
                        disabled={downloadingZip !== null}
                        className="inline-flex items-center gap-1.5 bg-slate-900 text-white px-4 py-2 text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>
                          {downloadingZip === "website" ? "তৈরি হচ্ছে..." : "Website ZIP"}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadZip("admin")}
                        disabled={downloadingZip !== null}
                        className="inline-flex items-center gap-1.5 bg-[#991B1B] text-white px-4 py-2 text-xs font-semibold hover:bg-[#7F1D1D] disabled:opacity-50 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>
                          {downloadingZip === "admin" ? "তৈরি হচ্ছে..." : "Admin Panel ZIP"}
                        </span>
                      </button>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200">
                    <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-slate-900">সাম্প্রতিক সংবাদসমূহ</h3>
                      <button
                        type="button"
                        onClick={() => setActiveTab("articles")}
                        className="text-xs font-semibold text-[#991B1B] hover:underline cursor-pointer"
                      >
                        সবগুলো পরিচালনা করুন
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                          <tr>
                            <th className="px-4 py-2.5 font-medium">শিরোনাম</th>
                            <th className="px-4 py-2.5 font-medium">বিভাগ</th>
                            <th className="px-4 py-2.5 font-medium">অবস্থা</th>
                            <th className="px-4 py-2.5 font-medium text-right">ভিউ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {portal.articles.slice(0, 6).map((art) => (
                            <tr key={art.id} className="hover:bg-slate-50">
                              <td className="px-4 py-2.5 font-medium text-slate-900 max-w-md truncate">
                                {art.title}
                              </td>
                              <td className="px-4 py-2.5 text-slate-600">{art.categorySlug}</td>
                              <td className="px-4 py-2.5">
                                <span
                                  className={`font-semibold ${
                                    art.status === "published"
                                      ? "text-emerald-700"
                                      : "text-amber-700"
                                  }`}
                                >
                                  {art.status === "published" ? "প্রকাশিত" : "খসড়া"}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                                {art.views}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* ARTICLES TAB */}
              {activeTab === "articles" && portal && (
                <div className="space-y-5">
                  {editingArticle ? (
                    <form
                      onSubmit={handleSaveArticle}
                      className="bg-white border border-slate-200 p-6 space-y-4"
                    >
                      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                        <h2 className="font-serif text-lg font-bold">
                          {portal.articles.some((a) => a.id === editingArticle.id)
                            ? "সংবাদ সম্পাদনা করুন"
                            : "নতুন সংবাদ যুক্ত করুন"}
                        </h2>
                        <button
                          type="button"
                          onClick={() => setEditingArticle(null)}
                          className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                        >
                          বাতিল
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="md:col-span-2">
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            সংবাদের শিরোনাম *
                          </label>
                          <input
                            type="text"
                            required
                            value={editingArticle.title}
                            onChange={(e) =>
                              setEditingArticle({ ...editingArticle, title: e.target.value })
                            }
                            className="w-full border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#991B1B]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            বিভাগ / ক্যাটাগরি
                          </label>
                          <select
                            value={editingArticle.categorySlug}
                            onChange={(e) =>
                              setEditingArticle({
                                ...editingArticle,
                                categorySlug: e.target.value,
                              })
                            }
                            className="w-full border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:border-[#991B1B]"
                          >
                            {portal.categories.map((cat) => (
                              <option key={cat.id} value={cat.slug}>
                                {cat.nameBn} ({cat.slug})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            জেলা / অঞ্চল
                          </label>
                          <input
                            type="text"
                            value={editingArticle.district}
                            onChange={(e) =>
                              setEditingArticle({ ...editingArticle, district: e.target.value })
                            }
                            className="w-full border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#991B1B]"
                            placeholder="চট্টগ্রাম / ঢাকা / ফটিকছড়ি"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            প্রতিবেদক / লেখক
                          </label>
                          <input
                            type="text"
                            value={editingArticle.author}
                            onChange={(e) =>
                              setEditingArticle({ ...editingArticle, author: e.target.value })
                            }
                            className="w-full border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#991B1B]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            অবস্থা (Status)
                          </label>
                          <select
                            value={editingArticle.status}
                            onChange={(e) =>
                              setEditingArticle({
                                ...editingArticle,
                                status: e.target.value as "published" | "draft",
                              })
                            }
                            className="w-full border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:border-[#991B1B]"
                          >
                            <option value="published">প্রকাশিত (Published)</option>
                            <option value="draft">খসড়া (Draft)</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            ছবির URL অথবা ফাইল আপলোড
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={editingArticle.imageUrl}
                              onChange={(e) =>
                                setEditingArticle({ ...editingArticle, imageUrl: e.target.value })
                              }
                              placeholder="https://... বা লোকাল আপলোড করুন"
                              className="flex-1 border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:border-[#991B1B]"
                            />
                            <label className="inline-flex items-center gap-1 border border-slate-300 px-3 py-2 text-xs font-semibold cursor-pointer hover:bg-slate-50 shrink-0">
                              <Upload className="h-3.5 w-3.5" />
                              <span>আপলোড</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={async (ev) => {
                                  const file = ev.target.files?.[0];
                                  if (!file) return;
                                  try {
                                    const dataUrl = await compressImageFile(file);
                                    setEditingArticle((prev) =>
                                      prev ? { ...prev, imageUrl: dataUrl } : prev
                                    );
                                  } catch (err) {
                                    notifyError(
                                      err instanceof Error ? err.message : "Image upload failed"
                                    );
                                  }
                                }}
                              />
                            </label>
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            ইউটিউব ভিডিও লিংক (ঐচ্ছিক)
                          </label>
                          <input
                            type="text"
                            value={editingArticle.videoUrl}
                            onChange={(e) =>
                              setEditingArticle({ ...editingArticle, videoUrl: e.target.value })
                            }
                            placeholder="https://www.youtube.com/watch?v=..."
                            className="w-full border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:border-[#991B1B]"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            সংক্ষিপ্ত সারসংক্ষেপ (Summary)
                          </label>
                          <textarea
                            rows={2}
                            value={editingArticle.summary}
                            onChange={(e) =>
                              setEditingArticle({ ...editingArticle, summary: e.target.value })
                            }
                            className="w-full border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#991B1B]"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            বিস্তারিত সংবাদ *
                          </label>
                          <textarea
                            rows={6}
                            required
                            value={editingArticle.content}
                            onChange={(e) =>
                              setEditingArticle({ ...editingArticle, content: e.target.value })
                            }
                            className="w-full border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#991B1B]"
                          />
                        </div>

                        <div className="md:col-span-2 flex flex-wrap gap-6 pt-1">
                          <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editingArticle.isBreaking}
                              onChange={(e) =>
                                setEditingArticle({
                                  ...editingArticle,
                                  isBreaking: e.target.checked,
                                })
                              }
                            />
                            <span>শিরোনাম টিকার (Breaking News)-এ দেখান</span>
                          </label>
                          <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editingArticle.isFeatured}
                              onChange={(e) =>
                                setEditingArticle({
                                  ...editingArticle,
                                  isFeatured: e.target.checked,
                                })
                              }
                            />
                            <span>প্রথম পাতার লিড ক্যারোসেলে (Featured) দেখান</span>
                          </label>
                        </div>
                      </div>

                      <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                        <button
                          type="button"
                          onClick={() => setEditingArticle(null)}
                          className="border border-slate-300 px-4 py-2 text-xs font-semibold cursor-pointer"
                        >
                          বাতিল
                        </button>
                        <button
                          type="submit"
                          className="bg-[#991B1B] text-white px-5 py-2 text-xs font-semibold hover:bg-[#7F1D1D] cursor-pointer"
                        >
                          সংরক্ষণ করুন
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="bg-white border border-slate-200 p-4 flex flex-col sm:flex-row gap-3 items-center justify-between">
                        <div className="flex flex-1 gap-3 w-full">
                          <div className="relative flex-1 max-w-sm">
                            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
                            <input
                              type="text"
                              value={articleSearch}
                              onChange={(e) => setArticleSearch(e.target.value)}
                              placeholder="শিরোনাম বা জেলা দিয়ে খুঁজুন..."
                              className="w-full border border-slate-300 pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:border-[#991B1B]"
                            />
                          </div>
                          <select
                            value={articleCatFilter}
                            onChange={(e) => setArticleCatFilter(e.target.value)}
                            className="border border-slate-300 px-3 py-1.5 text-xs bg-white focus:outline-none"
                          >
                            <option value="all">সকল বিভাগ</option>
                            {portal.categories.map((c) => (
                              <option key={c.id} value={c.slug}>
                                {c.nameBn}
                              </option>
                            ))}
                          </select>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setEditingArticle({
                              id: `art-${Date.now()}`,
                              title: "",
                              summary: "",
                              content: "",
                              categorySlug: portal.categories[0]?.slug || "fatickchari",
                              district: "চট্টগ্রাম",
                              author: "নিজস্ব প্রতিবেদক",
                              imageUrl: "",
                              videoUrl: "",
                              publishedAt: new Date().toISOString(),
                              views: 0,
                              status: "published",
                              isBreaking: false,
                              isFeatured: false,
                            })
                          }
                          className="inline-flex items-center gap-1.5 bg-[#991B1B] text-white px-3.5 py-2 text-xs font-semibold cursor-pointer shrink-0"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>নতুন সংবাদ</span>
                        </button>
                      </div>

                      <div className="bg-white border border-slate-200 overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                            <tr>
                              <th className="px-4 py-3 font-medium">শিরোনাম</th>
                              <th className="px-4 py-3 font-medium">বিভাগ</th>
                              <th className="px-4 py-3 font-medium">ট্যাগ</th>
                              <th className="px-4 py-3 font-medium text-right">ভিউ</th>
                              <th className="px-4 py-3 font-medium text-right">অ্যাকশন</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {filteredArticles.map((art) => (
                              <tr key={art.id} className="hover:bg-slate-50">
                                <td className="px-4 py-3 max-w-md">
                                  <div className="font-semibold text-slate-900 truncate">
                                    {art.title}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {art.author} · {art.district}
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-slate-700">{art.categorySlug}</td>
                                <td className="px-4 py-3 text-[11px] text-slate-600">
                                  {[
                                    art.status === "published" ? "Published" : "Draft",
                                    art.isBreaking ? "Breaking" : null,
                                    art.isFeatured ? "Hero" : null,
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </td>
                                <td className="px-4 py-3 text-right font-mono tabular-nums">
                                  {art.views}
                                </td>
                                <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => setEditingArticle(art)}
                                    className="text-xs font-semibold text-slate-700 hover:text-[#991B1B] cursor-pointer"
                                  >
                                    সম্পাদনা
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteArticle(art.id)}
                                    aria-label="মুছুন"
                                    className="text-slate-400 hover:text-red-700 cursor-pointer align-middle"
                                  >
                                    <Trash2 className="h-3.5 w-3.5 inline" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* CATEGORIES TAB */}
              {activeTab === "categories" && portal && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <form
                    onSubmit={handleAddCategory}
                    className="lg:col-span-4 bg-white border border-slate-200 p-5 space-y-4 h-fit"
                  >
                    <h2 className="font-serif text-base font-bold">নতুন ক্যাটাগরি যোগ করুন</h2>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        বাংলা নাম (যেমন: কৃষি)
                      </label>
                      <input
                        type="text"
                        required
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        className="w-full border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        ইংরেজি Slug (যেমন: agriculture)
                      </label>
                      <input
                        type="text"
                        required
                        value={newCatSlug}
                        onChange={(e) => setNewCatSlug(e.target.value)}
                        className="w-full border border-slate-300 px-3 py-2 text-sm font-mono"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full bg-[#991B1B] text-white py-2 text-xs font-semibold cursor-pointer"
                    >
                      ক্যাটাগরি যোগ করুন
                    </button>
                  </form>

                  <div className="lg:col-span-8 bg-white border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                        <tr>
                          <th className="px-4 py-3">ক্রম</th>
                          <th className="px-4 py-3">বিভাগের নাম</th>
                          <th className="px-4 py-3">Slug</th>
                          <th className="px-4 py-3">মেনুতে দৃশ্যমান</th>
                          <th className="px-4 py-3 text-right">মুছুন</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {portal.categories.map((cat) => (
                          <tr key={cat.id}>
                            <td className="px-4 py-3 font-mono tabular-nums">{cat.order}</td>
                            <td className="px-4 py-3 font-semibold">{cat.nameBn}</td>
                            <td className="px-4 py-3 font-mono text-slate-500">{cat.slug}</td>
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                onClick={() => handleToggleCategory(cat)}
                                className={`px-2.5 py-1 text-[11px] font-semibold border cursor-pointer ${
                                  cat.visible
                                    ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                                    : "border-slate-300 bg-slate-100 text-slate-600"
                                }`}
                              >
                                {cat.visible ? "দৃশ্যমান" : "লুকানো"}
                              </button>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => handleDeleteCategory(cat.id)}
                                className="text-slate-400 hover:text-red-700 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5 inline" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ADS TAB */}
              {activeTab === "ads" && portal && (
                <div className="space-y-5">
                  {editingAd ? (
                    <form
                      onSubmit={handleSaveAd}
                      className="bg-white border border-slate-200 p-6 space-y-4"
                    >
                      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                        <h2 className="font-serif text-lg font-bold">বিজ্ঞাপন কনফিগারেশন</h2>
                        <button
                          type="button"
                          onClick={() => setEditingAd(null)}
                          className="text-xs font-semibold text-slate-500 cursor-pointer"
                        >
                          বাতিল
                        </button>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold mb-1">বিজ্ঞাপনের শিরোনাম *</label>
                          <input
                            type="text"
                            required
                            value={editingAd.title}
                            onChange={(e) => setEditingAd({ ...editingAd, title: e.target.value })}
                            className="w-full border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1">প্রতিষ্ঠান / স্পন্সর *</label>
                          <input
                            type="text"
                            required
                            value={editingAd.sponsorName}
                            onChange={(e) =>
                              setEditingAd({ ...editingAd, sponsorName: e.target.value })
                            }
                            className="w-full border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1">অবস্থান (Placement)</label>
                          <select
                            value={editingAd.placement}
                            onChange={(e) =>
                              setEditingAd({
                                ...editingAd,
                                placement: e.target.value as AdPlacement,
                              })
                            }
                            className="w-full border border-slate-300 px-3 py-2 text-sm bg-white"
                          >
                            {AD_PLACEMENTS.map((p) => (
                              <option key={p.value} value={p.value}>
                                {p.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1">টার্গেট লিংক (URL)</label>
                          <input
                            type="text"
                            value={editingAd.targetUrl}
                            onChange={(e) =>
                              setEditingAd({ ...editingAd, targetUrl: e.target.value })
                            }
                            placeholder="https://..."
                            className="w-full border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                        <div className="md:col-span-2">
                          <label className="block text-xs font-semibold mb-1">
                            ব্যানার ছবির URL অথবা আপলোড (খালি রাখলে টেক্সট ব্যানার দেখাবে)
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={editingAd.imageUrl}
                              onChange={(e) =>
                                setEditingAd({ ...editingAd, imageUrl: e.target.value })
                              }
                              className="flex-1 border border-slate-300 px-3 py-2 text-xs"
                            />
                            <label className="inline-flex items-center gap-1 border border-slate-300 px-3 py-2 text-xs font-semibold cursor-pointer">
                              <Upload className="h-3.5 w-3.5" />
                              <span>ব্যানার আপলোড</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={async (ev) => {
                                  const file = ev.target.files?.[0];
                                  if (!file) return;
                                  const url = await compressImageFile(file, 1200);
                                  setEditingAd((prev) =>
                                    prev ? { ...prev, imageUrl: url } : prev
                                  );
                                }}
                              />
                            </label>
                          </div>
                        </div>
                        <div className="md:col-span-2">
                          <label className="block text-xs font-semibold mb-1">বিস্তারিত বার্তা / ট্যাগলাইন</label>
                          <textarea
                            rows={2}
                            value={editingAd.tagline}
                            onChange={(e) =>
                              setEditingAd({ ...editingAd, tagline: e.target.value })
                            }
                            className="w-full border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
                        <button
                          type="button"
                          onClick={() => setEditingAd(null)}
                          className="border border-slate-300 px-4 py-2 text-xs font-semibold cursor-pointer"
                        >
                          বাতিল
                        </button>
                        <button
                          type="submit"
                          className="bg-[#991B1B] text-white px-5 py-2 text-xs font-semibold cursor-pointer"
                        >
                          বিজ্ঞাপন সংরক্ষণ করুন
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="flex items-center justify-between bg-white border border-slate-200 p-4">
                        <p className="text-xs text-slate-600">
                          ওয়েবসাইটের প্রতিটি অ্যাড স্লট এখান থেকে লাইভ নিয়ন্ত্রণ ও পরিবর্তন করুন।
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            setEditingAd({
                              id: `ad-${Date.now()}`,
                              title: "",
                              sponsorName: "",
                              placement: "top_banner",
                              imageUrl: "",
                              targetUrl: "https://example.com",
                              tagline: "",
                              active: true,
                              clicks: 0,
                              updatedAt: new Date().toISOString(),
                            })
                          }
                          className="inline-flex items-center gap-1.5 bg-[#991B1B] text-white px-3.5 py-2 text-xs font-semibold cursor-pointer shrink-0"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>নতুন বিজ্ঞাপন</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {portal.ads.map((ad) => (
                          <div key={ad.id} className="bg-white border border-slate-200 p-4 space-y-3">
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <div className="text-[11px] font-mono text-slate-500">
                                  {ad.placement}
                                </div>
                                <h3 className="font-serif text-base font-bold text-slate-900">
                                  {ad.title}
                                </h3>
                                <div className="text-xs text-slate-500">{ad.sponsorName}</div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleToggleAd(ad)}
                                className={`px-2.5 py-1 text-[11px] font-semibold border cursor-pointer shrink-0 ${
                                  ad.active
                                    ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                                    : "border-slate-300 bg-slate-100 text-slate-600"
                                }`}
                              >
                                {ad.active ? "সক্রিয়" : "বন্ধ"}
                              </button>
                            </div>
                            {getSafeImageSrc(ad.imageUrl) && (
                              <img
                                src={getSafeImageSrc(ad.imageUrl)}
                                alt={ad.title}
                                className="h-24 w-full object-cover border border-slate-200"
                              />
                            )}
                            <p className="text-xs text-slate-600 line-clamp-2">{ad.tagline}</p>
                            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                              <span className="font-mono text-slate-500 tabular-nums">
                                মোট ক্লিক: {ad.clicks}
                              </span>
                              <div className="space-x-3">
                                <button
                                  type="button"
                                  onClick={() => setEditingAd(ad)}
                                  className="font-semibold text-slate-700 hover:text-[#991B1B] cursor-pointer"
                                >
                                  সম্পাদনা
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAd(ad.id)}
                                  className="text-red-600 hover:underline cursor-pointer"
                                >
                                  মুছুন
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* OPINIONS & PHOTOS TAB */}
              {activeTab === "opinions_photos" && portal && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-white border border-slate-200 p-5 space-y-5">
                    <h2 className="font-serif text-lg font-bold border-b border-slate-200 pb-2">
                      মুক্তমত ও মুখোমুখি ব্যবস্থাপনা
                    </h2>
                    <form onSubmit={handleAddOpinion} className="space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={newOpinion.type}
                          onChange={(e) =>
                            setNewOpinion({
                              ...newOpinion,
                              type: e.target.value as "opinion" | "interview",
                            })
                          }
                          className="border border-slate-300 px-3 py-2 text-xs bg-white"
                        >
                          <option value="opinion">মুক্তমত</option>
                          <option value="interview">মুখোমুখি</option>
                        </select>
                        <input
                          type="text"
                          placeholder="লেখকের নাম"
                          required
                          value={newOpinion.authorName || ""}
                          onChange={(e) =>
                            setNewOpinion({ ...newOpinion, authorName: e.target.value })
                          }
                          className="border border-slate-300 px-3 py-2 text-xs"
                        />
                      </div>
                      <input
                        type="text"
                        placeholder="শিরোনাম *"
                        required
                        value={newOpinion.title || ""}
                        onChange={(e) => setNewOpinion({ ...newOpinion, title: e.target.value })}
                        className="w-full border border-slate-300 px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="পদবি / পরিচয়"
                        value={newOpinion.authorRole || ""}
                        onChange={(e) =>
                          setNewOpinion({ ...newOpinion, authorRole: e.target.value })
                        }
                        className="w-full border border-slate-300 px-3 py-2 text-xs"
                      />
                      <textarea
                        rows={3}
                        placeholder="সম্পূর্ণ লেখা..."
                        required
                        value={newOpinion.content || ""}
                        onChange={(e) => setNewOpinion({ ...newOpinion, content: e.target.value })}
                        className="w-full border border-slate-300 px-3 py-2 text-xs"
                      />
                      <button
                        type="submit"
                        className="bg-[#991B1B] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
                      >
                        মুক্তমত যোগ করুন
                      </button>
                    </form>

                    <div className="divide-y divide-slate-200 border-t border-slate-200 pt-2">
                      {portal.opinions.map((op) => (
                        <div key={op.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{op.title}</div>
                            <div className="text-slate-500">{op.authorName}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteOpinion(op.id)}
                            className="text-red-600 hover:underline shrink-0 cursor-pointer"
                          >
                            মুছুন
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 p-5 space-y-5">
                    <h2 className="font-serif text-lg font-bold border-b border-slate-200 pb-2 flex items-center gap-2">
                      <ImageIcon className="h-4 w-4 text-[#991B1B]" />
                      <span>ছবিঘর ব্যবস্থাপনা</span>
                    </h2>
                    <form onSubmit={handleAddPhoto} className="space-y-3">
                      <input
                        type="text"
                        required
                        placeholder="ছবির শিরোনাম *"
                        value={newPhoto.title || ""}
                        onChange={(e) => setNewPhoto({ ...newPhoto, title: e.target.value })}
                        className="w-full border border-slate-300 px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="ক্যাপশন"
                        value={newPhoto.caption || ""}
                        onChange={(e) => setNewPhoto({ ...newPhoto, caption: e.target.value })}
                        className="w-full border border-slate-300 px-3 py-2 text-xs"
                      />
                      <div className="flex gap-2">
                        <input
                          type="text"
                          required
                          placeholder="ছবির URL বা আপলোড করুন *"
                          value={newPhoto.imageUrl || ""}
                          onChange={(e) => setNewPhoto({ ...newPhoto, imageUrl: e.target.value })}
                          className="flex-1 border border-slate-300 px-3 py-2 text-xs"
                        />
                        <label className="border border-slate-300 px-3 py-2 text-xs font-semibold cursor-pointer shrink-0">
                          আপলোড
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={async (ev) => {
                              const f = ev.target.files?.[0];
                              if (!f) return;
                              const url = await compressImageFile(f);
                              setNewPhoto((prev) => ({ ...prev, imageUrl: url }));
                            }}
                          />
                        </label>
                      </div>
                      <button
                        type="submit"
                        className="bg-[#991B1B] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
                      >
                        ছবি যোগ করুন
                      </button>
                    </form>

                    <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                      {portal.photos.map((ph) => (
                        <div key={ph.id} className="border border-slate-200 p-2 text-xs space-y-1.5">
                          {getSafeImageSrc(ph.imageUrl) && (
                            <img
                              src={getSafeImageSrc(ph.imageUrl)}
                              alt={ph.title}
                              className="aspect-[4/3] w-full object-cover"
                            />
                          )}
                          <div className="font-semibold truncate">{ph.title}</div>
                          <button
                            type="button"
                            onClick={() => handleDeletePhoto(ph.id)}
                            className="text-red-600 hover:underline cursor-pointer"
                          >
                            মুছুন
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* SETTINGS & LIVE TV TAB */}
              {activeTab === "settings" && settingsDraft && (
                <form
                  onSubmit={handleSaveSettings}
                  className="bg-white border border-slate-200 p-6 space-y-6"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                    <h2 className="font-serif text-lg font-bold">
                      চ্যানেলের সকল তথ্য, লাইভ টিভি ও যোগাযোগ সেটিংস
                    </h2>
                    <button
                      type="submit"
                      className="bg-[#991B1B] text-white px-5 py-2 text-xs font-semibold cursor-pointer"
                    >
                      সেটিংস সংরক্ষণ করুন
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div>
                      <label className="block font-semibold mb-1">চ্যানেলের নাম (বাংলা)</label>
                      <input
                        type="text"
                        value={settingsDraft.channelNameBn}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, channelNameBn: e.target.value })
                        }
                        className="w-full border border-slate-300 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">চ্যানেলের নাম (English)</label>
                      <input
                        type="text"
                        value={settingsDraft.channelNameEn}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, channelNameEn: e.target.value })
                        }
                        className="w-full border border-slate-300 px-3 py-2"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block font-semibold mb-1">ট্যাগলাইন / স্লোগান</label>
                      <input
                        type="text"
                        value={settingsDraft.taglineBn}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, taglineBn: e.target.value })
                        }
                        className="w-full border border-slate-300 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">তারিখ বার্তা (টপ বার)</label>
                      <input
                        type="text"
                        value={settingsDraft.bengaliDateText}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, bengaliDateText: e.target.value })
                        }
                        className="w-full border border-slate-300 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">সম্পাদক ও প্রকাশক</label>
                      <input
                        type="text"
                        value={settingsDraft.editorName}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, editorName: e.target.value })
                        }
                        className="w-full border border-slate-300 px-3 py-2"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block font-semibold mb-1">কার্যালয়ের ঠিকানা</label>
                      <input
                        type="text"
                        value={settingsDraft.officeAddress}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, officeAddress: e.target.value })
                        }
                        className="w-full border border-slate-300 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">ফোন নম্বর</label>
                      <input
                        type="text"
                        value={settingsDraft.phone}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, phone: e.target.value })
                        }
                        className="w-full border border-slate-300 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">ইমেইল</label>
                      <input
                        type="email"
                        value={settingsDraft.email}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, email: e.target.value })
                        }
                        className="w-full border border-slate-300 px-3 py-2"
                      />
                    </div>

                    <div className="md:col-span-2 pt-3 border-t border-slate-200 flex items-center gap-2 font-bold text-slate-900">
                      <Tv className="h-4 w-4 text-[#991B1B]" />
                      <span>লাইভ টিভি ও ট্রেন্ডিং নিয়ন্ত্রণ</span>
                    </div>

                    <div>
                      <label className="block font-semibold mb-1">লাইভ টিভি শিরোনাম</label>
                      <input
                        type="text"
                        value={settingsDraft.liveTvTitle}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, liveTvTitle: e.target.value })
                        }
                        className="w-full border border-slate-300 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">লাইভ YouTube URL</label>
                      <input
                        type="text"
                        value={settingsDraft.liveTvYoutubeUrl}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, liveTvYoutubeUrl: e.target.value })
                        }
                        className="w-full border border-slate-300 px-3 py-2"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block font-semibold mb-1">
                        ট্রেন্ডিং টপিকসমূহ (কমা দিয়ে আলাদা করুন)
                      </label>
                      <input
                        type="text"
                        value={trendingDraft}
                        onChange={(e) => setTrendingDraft(e.target.value)}
                        className="w-full border border-slate-300 px-3 py-2"
                      />
                    </div>

                    <div className="md:col-span-2 flex flex-wrap gap-6">
                      <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settingsDraft.liveTvActive}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, liveTvActive: e.target.checked })
                          }
                        />
                        <span>হোমপেজে লাইভ টিভি উইজেট দেখান</span>
                      </label>
                      <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settingsDraft.showTicker}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, showTicker: e.target.checked })
                          }
                        />
                        <span>ব্রেকিং নিউজ শিরোনাম টিকার দেখান</span>
                      </label>
                    </div>
                  </div>
                </form>
              )}

              {/* EXPORT TWO SEPARATE ZIPS TAB */}
              {activeTab === "export_zips" && (
                <div className="space-y-6">
                  <div className="bg-white border border-slate-200 p-6">
                    <h2 className="font-serif text-xl font-bold text-slate-900">
                      সম্পূর্ণ আলাদা ২টি প্রজেক্ট ZIP ডাউনলোড
                    </h2>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600 max-w-3xl">
                      আপনার চাহিদা অনুযায়ী মূল নিউজ ওয়েবসাইট এবং অ্যাডমিন প্যানেল সম্পূর্ণ আলাদা দুটি ডিপ্লয়যোগ্য প্রজেক্ট হিসেবে ডাউনলোড করতে পারবেন। Website ZIP-এ থাকবে ফুল-স্ট্যাক Express + React ওয়েবসাইট ও আপনার বর্তমান ডাটাবেস; আর Admin Panel ZIP-এ থাকবে সম্পূর্ণ আলাদা React Admin CMS অ্যাপ যা <code className="font-mono bg-slate-100 px-1">VITE_API_BASE_URL</code> দিয়ে ওয়েবসাইটের API-এর সাথে যুক্ত হবে।
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-white border border-slate-200 p-6 flex flex-col justify-between space-y-5">
                      <div>
                        <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                          Package 01 · Public Portal + Backend API
                        </div>
                        <h3 className="mt-1 font-serif text-xl font-bold text-slate-900">
                          dainik-fatickchari-probaho-website.zip
                        </h3>
                        <ul className="mt-4 space-y-2 text-xs text-slate-600">
                          <li>• সম্পূর্ণ বাংলা নিউজ পোর্টাল (হিরো, লাইভ টিভি, মানচিত্র, বিজ্ঞাপন, ভিডিও)</li>
                          <li>• ফুল-স্ট্যাক Express সার্ভার (`server.ts`) ও REST API</li>
                          <li>• আপনার বর্তমান সব নিউজ, ক্যাটাগরি ও বিজ্ঞাপন (`portal-db.json`)</li>
                          <li>• কোনো অ্যাডমিন UI কোড পাবলিক ওয়েবসাইটে নেই</li>
                        </ul>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadZip("website")}
                        disabled={downloadingZip !== null}
                        className="w-full inline-flex items-center justify-center gap-2 bg-slate-900 text-white py-3 text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                      >
                        <Download className="h-4 w-4" />
                        <span>
                          {downloadingZip === "website"
                            ? "Website ZIP তৈরি হচ্ছে..."
                            : "Download Website ZIP"}
                        </span>
                      </button>
                    </div>

                    <div className="bg-white border border-slate-200 p-6 flex flex-col justify-between space-y-5">
                      <div>
                        <div className="text-[11px] font-mono uppercase tracking-wider text-[#991B1B]">
                          Package 02 · Standalone Admin CMS
                        </div>
                        <h3 className="mt-1 font-serif text-xl font-bold text-slate-900">
                          dainik-fatickchari-probaho-admin-panel.zip
                        </h3>
                        <ul className="mt-4 space-y-2 text-xs text-slate-600">
                          <li>• সম্পূর্ণ আলাদা React + Vite + Tailwind অ্যাডমিন প্যানেল</li>
                          <li>• নিউজ, ক্যাটাগরি, বিজ্ঞাপন, ছবিঘর, মুক্তমত ও সাইট সেটিংস নিয়ন্ত্রণ</li>
                          <li>• আলাদা ডোমেইন বা পোর্টে (`VITE_API_BASE_URL`) ডিপ্লয়যোগ্য</li>
                          <li>• সুরক্ষিত Bearer টোকেন এবং scrypt পাসওয়ার্ড অথেনটিকেশন</li>
                        </ul>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadZip("admin")}
                        disabled={downloadingZip !== null}
                        className="w-full inline-flex items-center justify-center gap-2 bg-[#991B1B] text-white py-3 text-xs font-semibold hover:bg-[#7F1D1D] disabled:opacity-50 cursor-pointer"
                      >
                        <Download className="h-4 w-4" />
                        <span>
                          {downloadingZip === "admin"
                            ? "Admin Panel ZIP তৈরি হচ্ছে..."
                            : "Download Admin Panel ZIP"}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
};
