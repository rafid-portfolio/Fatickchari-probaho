import { supabase } from "./supabaseClient";

export const PORTAL_CATEGORIES = [
  "ফটিকছড়ি",
  "চট্টগ্রাম",
  "জাতীয়",
  "রাজনীতি",
  "শিক্ষা",
  "খেলা",
  "অর্থনীতি",
  "আন্তর্জাতিক",
  "মতামত",
] as const;

export type PortalCategory = (typeof PORTAL_CATEGORIES)[number];

export type PublicAdSlot = "top" | "mid" | "mid2" | "article" | "side" | "side2";

export interface PublicArticle {
  id: string;
  title: string;
  body: string;
  category: string;
  image_url: string | null;
  status: "published" | "draft";
  published_at?: string | null;
  created_at: string;
  updated_at?: string | null;
}

export interface PublicAd {
  slot: PublicAdSlot;
  w: number;
  h: number;
  img: string | null;
  text: string;
  subtext: string;
  cta: string;
  link: string;
  active: boolean;
}

export interface PublicSettings {
  ticker: string;
  trending: string;
  categories: string;
  about: string;
  editor: string;
  address: string;
  email: string;
  phone: string;
  whatsapp: string;
  facebook: string;
  ga_measurement_id: string;
  ga_property_id: string;
  site_url: string;
}

export interface PublicPortalSnapshot {
  articles: PublicArticle[];
  popularArticles: PublicArticle[];
  ads: Partial<Record<PublicAdSlot, PublicAd>>;
  settings: PublicSettings;
  fromSupabase: boolean;
  dbError: boolean;
  errorMessage: string | null;
}

export type ArticleLookupStatus =
  | "found"
  | "not_found"
  | "invalid_id"
  | "db_error"
  | "not_configured";

export interface ArticleLookupResult {
  status: ArticleLookupStatus;
  article: PublicArticle | null;
  errorMessage: string | null;
}

const BANGLA_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];

export function toBanglaDigits(value: number | string): string {
  return String(value).replace(/\d/g, (d) => BANGLA_DIGITS[Number(d)] ?? d);
}

export function getDhakaTodayIso(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value || "2026";
  const m = parts.find((p) => p.type === "month")?.value || "12";
  const d = parts.find((p) => p.type === "day")?.value || "10";
  return `${y}-${m}-${d}`;
}

export function getDhakaDateKey(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return getDhakaTodayIso();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const y = parts.find((p) => p.type === "year")?.value || "2026";
  const m = parts.find((p) => p.type === "month")?.value || "12";
  const d = parts.find((p) => p.type === "day")?.value || "10";
  return `${y}-${m}-${d}`;
}

export function formatDhakaDisplayDate(dateStr?: string): string {
  const target = dateStr ? new Date(`${dateStr}T12:00:00+06:00`) : new Date();
  if (Number.isNaN(target.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("bn-BD", {
      timeZone: "Asia/Dhaka",
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(target);
  } catch {
    return getDhakaTodayIso();
  }
}

const BANGLA_MONTHS = [
  "বৈশাখ",
  "জ্যৈষ্ঠ",
  "আষাঢ়",
  "শ্রাবণ",
  "ভাদ্র",
  "আশ্বিন",
  "কার্তিক",
  "অগ্রহায়ণ",
  "পৌষ",
  "মাঘ",
  "ফাল্গুন",
  "চৈত্র",
] as const;

export function formatBanglaBongabdoDate(dateStr?: string): string {
  const iso = dateStr || getDhakaTodayIso();
  const [yStr, mStr, dStr] = iso.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (!y || !m || !d) return "";

  const isAfterPohelaBoishakh = m > 4 || (m === 4 && d >= 14);
  const banglaYear = isAfterPohelaBoishakh ? y - 593 : y - 594;
  const startGregYear = isAfterPohelaBoishakh ? y : y - 1;
  const falgunYear = startGregYear + 1;
  const isLeap =
    (falgunYear % 4 === 0 && falgunYear % 100 !== 0) || falgunYear % 400 === 0;
  const monthLengths = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, isLeap ? 30 : 29, 30];

  const startUtc = Date.UTC(startGregYear, 3, 14);
  const targetUtc = Date.UTC(y, m - 1, d);
  let remaining = Math.max(0, Math.floor((targetUtc - startUtc) / 86400000));

  let monthIndex = 0;
  while (monthIndex < 11 && remaining >= monthLengths[monthIndex]) {
    remaining -= monthLengths[monthIndex];
    monthIndex += 1;
  }

  const banglaDay = remaining + 1;
  return `${toBanglaDigits(banglaDay)} ${BANGLA_MONTHS[monthIndex]}, ${toBanglaDigits(banglaYear)} বঙ্গাব্দ`;
}

export function formatRelativeBanglaTime(isoDate: string): string {
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "এইমাত্র";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${toBanglaDigits(diffMin)} মিনিট আগে`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${toBanglaDigits(diffHr)} ঘণ্টা আগে`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay <= 7) return `${toBanglaDigits(diffDay)} দিন আগে`;

  try {
    return new Intl.DateTimeFormat("bn-BD", {
      timeZone: "Asia/Dhaka",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date(ts));
  } catch {
    return `${toBanglaDigits(diffDay)} দিন আগে`;
  }
}

export function getExcerpt(body: string, maxLength = 135): string {
  const clean = body.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, maxLength).trim()}...`;
}

export function isValidUuid(value?: string | null): boolean {
  if (!value) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value.trim()
  );
}

export function safeDecodeUriSegment(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function extractArticleIdFromInput(raw?: string | null): string | null {
  const input = String(raw || "").trim();
  if (!input) return null;

  const withoutQueryOrHash = input.split(/[?#]/)[0];
  const decoded = safeDecodeUriSegment(withoutQueryOrHash)
    .replace(/\.html?$/i, "")
    .replace(/\/+$/, "")
    .trim();

  if (!decoded) return null;

  const uuidMatch = decoded.match(
    /[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i
  );
  if (uuidMatch) {
    return uuidMatch[0].toLowerCase();
  }

  const segments = decoded.split("/").filter(Boolean);
  return segments.length > 0 ? segments[segments.length - 1] : null;
}

export const DEFAULT_PRODUCTION_SITE_URL = "https://probaho-news.vercel.app";

function isNonProductionPreviewHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower === "localhost" ||
    lower === "127.0.0.1" ||
    lower === "0.0.0.0" ||
    lower.endsWith(".local") ||
    lower.includes("aistudio") ||
    lower.includes("googleusercontent") ||
    lower.includes("webcontainer") ||
    lower.endsWith(".run.app")
  );
}

function normalizeCandidateOrigin(raw?: string | null): string | null {
  const val = String(raw || "").trim();
  if (!val) return null;
  const withProto = /^https?:\/\//i.test(val) ? val : `https://${val}`;
  try {
    const parsed = new URL(withProto);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (isNonProductionPreviewHost(parsed.hostname)) return null;
    return parsed.origin.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

function readEnvSiteUrl(): string | null {
  try {
    if (typeof import.meta !== "undefined") {
      const meta = import.meta as unknown as { env?: Record<string, string | undefined> };
      const viteUrl = normalizeCandidateOrigin(meta.env?.VITE_SITE_URL);
      if (viteUrl) return viteUrl;
    }
  } catch {
    // Ignore in Next.js runtime
  }
  try {
    if (typeof process !== "undefined" && process.env?.NEXT_PUBLIC_SITE_URL) {
      const nextUrl = normalizeCandidateOrigin(process.env.NEXT_PUBLIC_SITE_URL);
      if (nextUrl) return nextUrl;
    }
  } catch {
    // Ignore in browser
  }
  return null;
}

export function getCanonicalSiteUrl(siteUrlOverride?: string | null): string {
  const fromOverride = normalizeCandidateOrigin(siteUrlOverride);
  if (fromOverride) return fromOverride;

  const fromEnv = readEnvSiteUrl();
  if (fromEnv) return fromEnv;

  if (typeof window !== "undefined") {
    const fromBrowser = normalizeCandidateOrigin(window.location.origin);
    if (fromBrowser) return fromBrowser;
  }

  return DEFAULT_PRODUCTION_SITE_URL;
}

export function getArticlePermalinkPath(id: string): string {
  const cleanId = extractArticleIdFromInput(id) || id.trim();
  return `/news/${encodeURIComponent(cleanId)}`;
}

export function getArticleCanonicalUrl(
  id: string,
  siteUrlOverride?: string | null
): string {
  const origin = getCanonicalSiteUrl(siteUrlOverride);
  return `${origin}${getArticlePermalinkPath(id)}`;
}

export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function getSafeLink(raw?: string | null): string {
  const val = (raw || "").trim();
  if (!val) return "";
  if (val.startsWith("/")) {
    return val;
  }
  const normalized =
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(val)
      ? val
      : /^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(val)
      ? `https://${val}`
      : val;
  try {
    const u = new URL(normalized, "https://localhost");
    if (u.protocol === "http:" || u.protocol === "https:") {
      return normalized;
    }
    return "";
  } catch {
    return "";
  }
}

export function resolveMediaUrl(raw?: string | null): string | null {
  const val = String(raw || "").trim();
  if (!val) return null;
  if (
    val.startsWith("http://") ||
    val.startsWith("https://") ||
    val.startsWith("/") ||
    val.startsWith("data:") ||
    val.startsWith("blob:")
  ) {
    return val;
  }
  if (supabase) {
    const cleanPath = val.replace(/^\/+/, "").replace(/^media\//, "");
    const { data } = supabase.storage.from("media").getPublicUrl(cleanPath);
    if (data?.publicUrl) return data.publicUrl;
  }
  return val;
}

export function toAbsolutePublicUrl(
  raw?: string | null,
  siteUrlOverride?: string | null
): string | null {
  const resolved = resolveMediaUrl(raw);
  if (!resolved) return null;
  if (resolved.startsWith("https://") || resolved.startsWith("http://")) {
    return resolved;
  }
  if (resolved.startsWith("/")) {
    return `${getCanonicalSiteUrl(siteUrlOverride)}${resolved}`;
  }
  return null;
}

export function parseCategoriesList(raw?: string | null): string[] {
  const parts = String(raw || "")
    .split(/[\n,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
  const unique: string[] = [];
  for (const item of parts) {
    if (!unique.includes(item)) {
      unique.push(item);
    }
  }
  return unique.length > 0 ? unique : [...PORTAL_CATEGORIES];
}

export function buildWhatsAppHref(rawPhoneOrWhatsapp?: string | null): string {
  const trimmed = String(rawPhoneOrWhatsapp || "").trim();
  if (!trimmed) return "";
  if (/^https?:\/\/(wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com)\//i.test(trimmed)) {
    return trimmed;
  }
  const ascii = trimmed.replace(/[০-৯]/g, (ch) => {
    const idx = BANGLA_DIGITS.indexOf(ch);
    return idx >= 0 ? String(idx) : ch;
  });
  let digits = ascii.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  }
  if (digits.startsWith("0") && digits.length === 11) {
    digits = `88${digits}`;
  } else if (digits.length === 10 && digits.startsWith("1")) {
    digits = `880${digits}`;
  }
  return digits.length >= 8 ? `https://wa.me/${digits}` : "";
}

export const DEFAULT_SETTINGS: PublicSettings = {
  ticker: "",
  trending: "",
  categories: PORTAL_CATEGORIES.join(", "),
  about: "",
  editor: "",
  address: "",
  email: "",
  phone: "",
  whatsapp: "",
  facebook: "",
  ga_measurement_id: "",
  ga_property_id: "",
  site_url: "",
};

function normalizeAdRow(row: Record<string, unknown>): PublicAd | null {
  const slot = String(row.slot || "") as PublicAdSlot;
  if (!["top", "mid", "mid2", "article", "side", "side2"].includes(slot)) {
    return null;
  }
  const rawW = Number(row.w ?? row.width ?? 0);
  const rawH = Number(row.h ?? row.height ?? 0);
  const img = (row.img ?? row.image_url ?? null) as string | null;
  const text = String(row.title ?? row.text ?? "").trim();
  const subtext = String(row.subtitle ?? row.subtext ?? "").trim();
  const cta = String(row.cta_text ?? row.cta ?? "").trim();
  const link = String(row.link ?? "");
  const active = Boolean(row.active);

  return {
    slot,
    w: rawW > 0 ? rawW : slot === "side" || slot === "side2" ? 300 : slot === "article" ? 336 : 728,
    h: rawH > 0 ? rawH : slot === "side" || slot === "side2" ? 250 : slot === "article" ? 280 : 90,
    img: img && String(img).trim() ? String(img).trim() : null,
    text,
    subtext,
    cta,
    link,
    active,
  };
}

function normalizeSettingsRows(rows: Record<string, unknown>[]): PublicSettings {
  if (!rows || rows.length === 0) return DEFAULT_SETTINGS;

  // Support key-value row schema: settings(key, value)
  if ("key" in rows[0] && "value" in rows[0]) {
    const map: Record<string, string> = {};
    for (const r of rows) {
      const k = String(r.key || "").trim();
      if (k) map[k] = String(r.value ?? "");
    }
    const phone = String(map.phone ?? "").trim();
    return {
      ticker: String(map.ticker ?? ""),
      trending: String(map.trending ?? ""),
      categories: String(map.categories ?? "").trim() || DEFAULT_SETTINGS.categories,
      about: String(map.about ?? "").trim(),
      editor: String(map.editor ?? "").trim(),
      address: String(map.address ?? "").trim(),
      email: String(map.email ?? "").trim(),
      phone,
      whatsapp: String(map.whatsapp ?? "").trim() || phone,
      facebook: String(map.facebook ?? "").trim(),
      ga_measurement_id: String(map.ga_measurement_id ?? "").trim().toUpperCase(),
      ga_property_id: String(map.ga_property_id ?? "").trim(),
      site_url: String(map.site_url ?? "").trim(),
    };
  }

  // Support single-row schema: settings(id, ticker, trending, categories, about, editor, address, email, phone, whatsapp, facebook, ga_measurement_id, ga_property_id, site_url)
  const row = rows[0];
  const resolvedPhone = String(row.phone ?? "").trim();
  return {
    ticker: String(row.ticker ?? ""),
    trending: String(row.trending ?? ""),
    categories: String(row.categories ?? "").trim() || DEFAULT_SETTINGS.categories,
    about: String(row.about ?? "").trim(),
    editor: String(row.editor ?? "").trim(),
    address: String(row.address ?? "").trim(),
    email: String(row.email ?? "").trim(),
    phone: resolvedPhone,
    whatsapp: String(row.whatsapp ?? "").trim() || resolvedPhone,
    facebook: String(row.facebook ?? "").trim(),
    ga_measurement_id: String(row.ga_measurement_id ?? "").trim().toUpperCase(),
    ga_property_id: String(row.ga_property_id ?? "").trim(),
    site_url: String(row.site_url ?? "").trim(),
  };
}

export async function loadPublicPortalSnapshot(): Promise<PublicPortalSnapshot> {
  if (!supabase) {
    return {
      articles: [],
      popularArticles: [],
      ads: {},
      settings: DEFAULT_SETTINGS,
      fromSupabase: false,
      dbError: true,
      errorMessage: "Supabase সংযোগ কনফিগার করা হয়নি।",
    };
  }

  try {
    const [articlesRes, adsRes, settingsRes] = await Promise.all([
      supabase
        .from("articles")
        .select("id,title,body,category,image_url,status,published_at,created_at,updated_at")
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .limit(120),
      supabase.from("ads").select("*"),
      supabase.from("settings").select("*"),
    ]);

    const articles =
      !articlesRes.error && Array.isArray(articlesRes.data)
        ? (articlesRes.data as PublicArticle[]).map((item) => ({
            ...item,
            image_url: resolveMediaUrl(item.image_url),
          }))
        : [];

    // Separate safe query for "সর্বাধিক পঠিত" ordered by views desc
    let popularArticles: PublicArticle[] = articles.slice(0, 10);
    if (articles.length > 0) {
      const popRes = await supabase
        .from("articles")
        .select("id,title,body,category,image_url,status,published_at,created_at,updated_at,views")
        .eq("status", "published")
        .order("views", { ascending: false })
        .limit(10);
      if (!popRes.error && Array.isArray(popRes.data) && popRes.data.length > 0) {
        popularArticles = (popRes.data as PublicArticle[]).map((item) => ({
          ...item,
          image_url: resolveMediaUrl(item.image_url),
        }));
      }
    }

    const ads: Partial<Record<PublicAdSlot, PublicAd>> = {};
    if (!adsRes.error && Array.isArray(adsRes.data)) {
      for (const raw of adsRes.data as Record<string, unknown>[]) {
        const normalized = normalizeAdRow(raw);
        if (normalized) {
          normalized.img = resolveMediaUrl(normalized.img);
          ads[normalized.slot] = normalized;
        }
      }
    }

    const settings =
      !settingsRes.error && Array.isArray(settingsRes.data)
        ? normalizeSettingsRows(settingsRes.data as Record<string, unknown>[])
        : DEFAULT_SETTINGS;

    return {
      articles,
      popularArticles,
      ads,
      settings,
      fromSupabase: !articlesRes.error,
      dbError: Boolean(articlesRes.error),
      errorMessage: articlesRes.error ? articlesRes.error.message : null,
    };
  } catch (err) {
    return {
      articles: [],
      popularArticles: [],
      ads: {},
      settings: DEFAULT_SETTINGS,
      fromSupabase: false,
      dbError: true,
      errorMessage: err instanceof Error ? err.message : "Database connection failed",
    };
  }
}

export async function loadSinglePublicArticleDetailed(
  id: string
): Promise<ArticleLookupResult> {
  const cleanId = extractArticleIdFromInput(id);
  if (!cleanId || !isValidUuid(cleanId)) {
    return {
      status: "invalid_id",
      article: null,
      errorMessage: null,
    };
  }

  if (!supabase) {
    return {
      status: "not_configured",
      article: null,
      errorMessage: "Supabase সংযোগ কনফিগার করা হয়নি।",
    };
  }

  try {
    const { data, error } = await supabase
      .from("articles")
      .select("id,title,body,category,image_url,status,published_at,created_at,updated_at")
      .eq("id", cleanId)
      .eq("status", "published")
      .maybeSingle();

    if (error) {
      return {
        status: "db_error",
        article: null,
        errorMessage: error.message,
      };
    }

    if (!data) {
      return {
        status: "not_found",
        article: null,
        errorMessage: null,
      };
    }

    const row = data as PublicArticle;
    return {
      status: "found",
      article: {
        ...row,
        image_url: resolveMediaUrl(row.image_url),
      },
      errorMessage: null,
    };
  } catch (err) {
    return {
      status: "db_error",
      article: null,
      errorMessage: err instanceof Error ? err.message : "Database request failed",
    };
  }
}

export async function loadSinglePublicArticle(id: string): Promise<PublicArticle | null> {
  const res = await loadSinglePublicArticleDetailed(id);
  return res.article;
}

const recentTrackedViews = new Map<string, number>();

function checkAndMarkDailyStorage(key: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.localStorage.getItem(key)) {
      return false;
    }
    window.localStorage.setItem(key, "1");
    return true;
  } catch {
    return true;
  }
}

export async function trackArticleReadAnalytics(articleId: string): Promise<void> {
  if (!supabase || !isValidUuid(articleId)) return;

  const now = Date.now();
  const prevTs = recentTrackedViews.get(`article:${articleId}`) || 0;
  if (now - prevTs < 3000) return;
  recentTrackedViews.set(`article:${articleId}`, now);

  const today = getDhakaTodayIso();
  const isUniqueArticle = checkAndMarkDailyStorage(`fp_read_${today}_${articleId}`);
  const isUniqueSite = checkAndMarkDailyStorage(`fp_visitor_${today}`);

  try {
    const { error } = await supabase.rpc("record_article_read", {
      aid: articleId,
      is_unique_article: isUniqueArticle,
      is_unique_site: isUniqueSite,
    });
    if (error) {
      await Promise.resolve(supabase.rpc("inc_views", { aid: articleId })).catch(
        () => undefined
      );
    }
  } catch {
    await Promise.resolve(supabase.rpc("inc_views", { aid: articleId })).catch(
      () => undefined
    );
  }
}

export async function trackSiteVisitAnalytics(pageKey: string): Promise<void> {
  if (!supabase) return;

  const now = Date.now();
  const prevTs = recentTrackedViews.get(`page:${pageKey}`) || 0;
  if (now - prevTs < 3000) return;
  recentTrackedViews.set(`page:${pageKey}`, now);

  const today = getDhakaTodayIso();
  const isUniqueSite = checkAndMarkDailyStorage(`fp_visitor_${today}`);

  try {
    await supabase.rpc("record_site_visit", {
      is_unique_site: isUniqueSite,
    });
  } catch {
    // Gracefully ignore if SQL migration not yet run
  }
}
