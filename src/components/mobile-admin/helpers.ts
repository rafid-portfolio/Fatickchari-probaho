import { SupabaseClient } from "@supabase/supabase-js";
import { AdminAdSlot } from "../../lib/supabaseClient";
import {
  ArticlePermalinkTarget,
  buildArticlePermalinkPath,
} from "../../lib/articlePermalink";

export const ADMIN_CATEGORIES = [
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

export function parseAdminCategories(raw?: string | null): string[] {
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
  return unique.length > 0 ? unique : [...ADMIN_CATEGORIES];
}

export const AD_SLOTS_ORDER: AdminAdSlot[] = ["top", "mid", "mid2", "article", "side", "side2"];

export const AD_SLOT_META: Record<
  AdminAdSlot,
  { title: string; hint: string; defaultWidth: number; defaultHeight: number }
> = {
  top: {
    title: "উপরের ব্যানার (Top)",
    hint: "প্রস্তাবিত মাপ: ৭২৮ × ৯০ পিক্সেল",
    defaultWidth: 728,
    defaultHeight: 90,
  },
  mid: {
    title: "মাঝের ব্যানার ১ (Mid)",
    hint: "প্রস্তাবিত মাপ: ৭২৮ × ৯০ পিক্সেল",
    defaultWidth: 728,
    defaultHeight: 90,
  },
  mid2: {
    title: "মাঝের ব্যানার ২ (Mid 2)",
    hint: "প্রস্তাবিত মাপ: ৭২৮ × ৯০ পিক্সেল",
    defaultWidth: 728,
    defaultHeight: 90,
  },
  article: {
    title: "খবরের ভেতরে (Article)",
    hint: "প্রস্তাবিত মাপ: ৩৩৬ × ২৮০ পিক্সেল",
    defaultWidth: 336,
    defaultHeight: 280,
  },
  side: {
    title: "সাইডবার ১ (Side)",
    hint: "প্রস্তাবিত মাপ: ৩০০ × ২৫০ পিক্সেল",
    defaultWidth: 300,
    defaultHeight: 250,
  },
  side2: {
    title: "সাইডবার ২ (Side 2)",
    hint: "প্রস্তাবিত মাপ: ৩০০ × ২৫০ পিক্সেল",
    defaultWidth: 300,
    defaultHeight: 250,
  },
};

const BANGLA_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];

export function toBanglaDigits(value: number | string): string {
  return String(value).replace(/\d/g, (d) => BANGLA_DIGITS[Number(d)] ?? d);
}

export function formatRelativeTimeBn(isoDate: string): string {
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "এইমাত্র";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${toBanglaDigits(diffMin)} মিনিট আগে`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${toBanglaDigits(diffHr)} ঘণ্টা আগে`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays <= 7) return `${toBanglaDigits(diffDays)} দিন আগে`;

  try {
    return new Intl.DateTimeFormat("bn-BD", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date(ts));
  } catch {
    return `${toBanglaDigits(diffDays)} দিন আগে`;
  }
}

export function isTodayLocal(isoDate: string): boolean {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export async function resizeImageToJpegBlob(
  file: File,
  maxDimension = 1600,
  quality = 0.82
): Promise<Blob> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("ছবি পড়া যায়নি"));
      image.src = objectUrl;
    });

    const naturalW = img.naturalWidth || img.width;
    const naturalH = img.naturalHeight || img.height;
    if (!naturalW || !naturalH) {
      throw new Error("ছবির মাপ সঠিক নয়");
    }

    const longest = Math.max(naturalW, naturalH);
    const scale = longest > maxDimension ? maxDimension / longest : 1;
    const targetW = Math.max(1, Math.round(naturalW * scale));
    const targetH = Math.max(1, Math.round(naturalH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("ছবি প্রক্রিয়া করা যায়নি");
    }

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), "image/jpeg", quality)
    );
    if (!blob) {
      throw new Error("ছবি রূপান্তর ব্যর্থ হয়েছে");
    }
    return blob;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadImageToMediaBucket(
  client: SupabaseClient,
  file: File,
  folder: "articles" | "ads"
): Promise<string> {
  const jpegBlob = await resizeImageToJpegBlob(file, 1600, 0.82);
  const filePath = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;

  const { error: uploadError } = await client.storage
    .from("media")
    .upload(filePath, jpegBlob, {
      contentType: "image/jpeg",
      cacheControl: "3600",
      upsert: false,
    });

  if (uploadError) {
    throw new Error(uploadError.message);
  }

  const { data } = client.storage.from("media").getPublicUrl(filePath);
  if (!data?.publicUrl) {
    throw new Error("ছবির লিংক পাওয়া যায়নি");
  }
  return data.publicUrl;
}

export const DEFAULT_PUBLIC_SITE_URL = "https://probaho-news.vercel.app";

function isNonPublicAdminOrLocalHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower === "localhost" ||
    lower === "127.0.0.1" ||
    lower === "0.0.0.0" ||
    lower.endsWith(".local") ||
    lower.includes("aistudio") ||
    lower.includes("googleusercontent") ||
    lower.includes("webcontainer") ||
    lower.endsWith(".run.app") ||
    lower.includes("admin")
  );
}

export function normalizeSiteBaseUrl(siteUrl?: string | null): string {
  const candidates: Array<string | undefined | null> = [siteUrl];
  try {
    if (typeof import.meta !== "undefined") {
      const meta = import.meta as unknown as { env?: Record<string, string | undefined> };
      candidates.push(meta.env?.VITE_SITE_URL);
    }
  } catch {
    // Ignore
  }
  if (typeof window !== "undefined" && window.location?.origin) {
    candidates.push(window.location.origin);
  }

  for (const rawItem of candidates) {
    const raw = String(rawItem || "").trim();
    if (!raw) continue;
    const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        if (!isNonPublicAdminOrLocalHost(parsed.hostname)) {
          return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
        }
      }
    } catch {
      // Try next candidate
    }
  }
  return DEFAULT_PUBLIC_SITE_URL;
}

export function buildArticlePermalink(
  articleOrId: string | number | ArticlePermalinkTarget,
  siteUrl?: string | null
): string {
  const path = buildArticlePermalinkPath(articleOrId);
  const base = normalizeSiteBaseUrl(siteUrl);
  return base ? `${base}${path}` : path;
}

export function normalizeAdminSettingsRows(
  rows: Record<string, unknown>[]
): {
  id: string;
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
  google_site_verification: string;
  emergency_services: string;
  ad_network_config: string;
  updated_at?: string;
} | null {
  if (!rows || rows.length === 0) return null;

  const defaultRow =
    rows.find((r) => String(r.id || "").trim() === "default") ||
    rows.find((r) => String(r.key || "").trim() === "default") ||
    rows[0];
  const defaultUpdatedTs = Date.parse(String(defaultRow?.updated_at || "")) || 0;

  const kvMap: Record<string, { value: string; updatedTs: number }> = {};
  for (const r of rows) {
    if ("key" in r && "value" in r) {
      const k = String(r.key || "").trim();
      if (k && k !== "default") {
        kvMap[k] = {
          value: String(r.value ?? ""),
          updatedTs: Date.parse(String(r.updated_at || "")) || 0,
        };
      }
    }
  }

  const pick = (field: string): string => {
    const colVal = String(defaultRow?.[field] ?? "").trim();
    const kvEntry = kvMap[field];
    const kvVal = kvEntry ? kvEntry.value.trim() : "";

    if (kvEntry && kvEntry.updatedTs > defaultUpdatedTs) {
      return kvVal || colVal;
    }
    if (colVal) return colVal;
    return kvVal;
  };

  return {
    id: String(defaultRow?.id || "default"),
    ticker: pick("ticker"),
    trending: pick("trending"),
    categories: pick("categories"),
    about: pick("about"),
    editor: pick("editor"),
    address: pick("address"),
    email: pick("email"),
    phone: pick("phone"),
    whatsapp: pick("whatsapp"),
    facebook: pick("facebook"),
    ga_measurement_id: pick("ga_measurement_id"),
    ga_property_id: pick("ga_property_id"),
    site_url: pick("site_url"),
    google_site_verification: pick("google_site_verification"),
    emergency_services: pick("emergency_services") || "[]",
    ad_network_config: pick("ad_network_config"),
    updated_at: String(defaultRow?.updated_at || "") || undefined,
  };
}

export async function saveAdminSettingsToSupabase(
  client: SupabaseClient,
  fields: Record<string, string>
): Promise<{ usedFallback: boolean }> {
  let usedFallback = false;

  const existingRes = await client.from("settings").select("*").limit(30);
  const existingRows = (!existingRes.error && Array.isArray(existingRes.data)
    ? existingRes.data
    : []) as Record<string, unknown>[];

  const hasKvColumns =
    existingRows.length > 0 && "key" in existingRows[0] && "value" in existingRows[0];

  const sampleCols =
    existingRows.length > 0 ? new Set(Object.keys(existingRows[0])) : null;

  type SettingsWritePayload = {
    id?: string;
    key?: string;
    value?: string;
    ticker?: string;
    trending?: string;
    categories?: string;
    about?: string;
    editor?: string;
    address?: string;
    email?: string;
    phone?: string;
    whatsapp?: string;
    facebook?: string;
    ga_measurement_id?: string;
    ga_property_id?: string;
    site_url?: string;
    google_site_verification?: string;
    emergency_services?: string;
    ad_network_config?: string;
  };

  // Build row payload containing only columns that exist (if known)
  const rowPayload: SettingsWritePayload = { id: "default" };
  const mutablePayload = rowPayload as Record<string, string | undefined>;
  for (const [k, v] of Object.entries(fields)) {
    if (!sampleCols || sampleCols.has(k)) {
      mutablePayload[k] = v;
    } else {
      usedFallback = true;
    }
  }

  // Try updating or upserting the default row cleanly
  const defaultRowExists = existingRows.some(
    (r) => String(r.id || "").trim() === "default"
  );

  if (defaultRowExists) {
    const { error: updErr } = await client
      .from("settings")
      .update(rowPayload)
      .eq("id", "default");
    if (updErr) {
      throw new Error(updErr.message);
    }
  } else {
    const upsertPayload: SettingsWritePayload = hasKvColumns
      ? { key: "default", value: "", ...rowPayload }
      : rowPayload;
    const conflictTarget = hasKvColumns ? "key" : "id";
    const { error: upsErr } = await client
      .from("settings")
      .upsert(upsertPayload, { onConflict: conflictTarget });

    if (upsErr) {
      const msg = upsErr.message || "";
      if (msg.includes("unique") || msg.includes("exclusion") || msg.includes("constraint")) {
        const { error: insErr } = await client.from("settings").insert(upsertPayload);
        if (insErr) throw new Error(insErr.message);
      } else {
        throw new Error(msg);
      }
    }
  }

  // If hybrid key/value schema is present, also sync every field as key/value rows
  if (hasKvColumns) {
    const kvRows = Object.entries(fields).map(([key, value]) => ({
      key,
      value,
    }));
    const { error: kvErr } = await client
      .from("settings")
      .upsert(kvRows, { onConflict: "key" });
    if (kvErr) {
      for (const row of kvRows) {
        const exists = existingRows.some((r) => String(r.key || "") === row.key);
        if (exists) {
          await client.from("settings").update({ value: row.value }).eq("key", row.key);
        } else {
          await client.from("settings").insert(row);
        }
      }
    }
    usedFallback = false;
  }

  return { usedFallback };
}

export function extractArticleTagsMapFromSettings(
  rows: Record<string, unknown>[]
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const r of rows || []) {
    if ("key" in r && "value" in r) {
      const k = String(r.key || "").trim();
      if (k.startsWith("article_tags_")) {
        const aid = k.slice("article_tags_".length).trim();
        const val = String(r.value ?? "").trim();
        if (aid && val) {
          map[aid] = val;
        }
      }
    }
  }
  return map;
}

export async function saveArticleTagsToSettings(
  client: SupabaseClient,
  articleId: string | number,
  tagsValue: string
): Promise<void> {
  const cleanId = String(articleId ?? "").trim();
  if (!cleanId) return;
  const tagKey = `article_tags_${cleanId}`;
  const cleanVal = tagsValue.trim();

  try {
    const checkRes = await client.from("settings").select("*").limit(5);
    const rows = (!checkRes.error && Array.isArray(checkRes.data)
      ? checkRes.data
      : []) as Record<string, unknown>[];
    const hasKvColumns = rows.length > 0 && "key" in rows[0] && "value" in rows[0];
    if (!hasKvColumns) return;

    if (!cleanVal) {
      await client.from("settings").delete().eq("key", tagKey);
      return;
    }

    const { error } = await client
      .from("settings")
      .upsert({ key: tagKey, value: cleanVal }, { onConflict: "key" });
    if (error) {
      const existing = await client.from("settings").select("key").eq("key", tagKey).maybeSingle();
      if (existing.data) {
        await client.from("settings").update({ value: cleanVal }).eq("key", tagKey);
      } else {
        await client.from("settings").insert({ key: tagKey, value: cleanVal });
      }
    }
  } catch {
    // Gracefully ignore if settings table lacks key/value schema
  }
}

export function extractArticleVideosMapFromSettings(
  rows: Record<string, unknown>[]
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const r of rows || []) {
    if ("key" in r && "value" in r) {
      const k = String(r.key || "").trim();
      if (k.startsWith("article_video_")) {
        const aid = k.slice("article_video_".length).trim();
        const val = String(r.value ?? "").trim();
        if (aid && val) {
          map[aid] = val;
        }
      }
    }
  }
  return map;
}

export async function saveArticleVideoToSettings(
  client: SupabaseClient,
  articleId: string | number,
  videoUrl: string
): Promise<void> {
  const cleanId = String(articleId ?? "").trim();
  if (!cleanId) return;
  const videoKey = `article_video_${cleanId}`;
  const cleanVal = videoUrl.trim();

  try {
    const checkRes = await client.from("settings").select("*").limit(5);
    const rows = (!checkRes.error && Array.isArray(checkRes.data)
      ? checkRes.data
      : []) as Record<string, unknown>[];
    const hasKvColumns = rows.length > 0 && "key" in rows[0] && "value" in rows[0];
    if (!hasKvColumns) return;

    if (!cleanVal) {
      await client.from("settings").delete().eq("key", videoKey);
      return;
    }

    const { error } = await client
      .from("settings")
      .upsert({ key: videoKey, value: cleanVal }, { onConflict: "key" });
    if (error) {
      const existing = await client.from("settings").select("key").eq("key", videoKey).maybeSingle();
      if (existing.data) {
        await client.from("settings").update({ value: cleanVal }).eq("key", videoKey);
      } else {
        await client.from("settings").insert({ key: videoKey, value: cleanVal });
      }
    }
  } catch {
    // Gracefully ignore if settings table lacks key/value schema
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  if (
    typeof navigator !== "undefined" &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === "function"
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall back to execCommand
    }
  }
  if (typeof document !== "undefined") {
    const temp = document.createElement("textarea");
    temp.value = text;
    temp.setAttribute("readonly", "");
    temp.style.position = "fixed";
    temp.style.top = "-9999px";
    temp.style.left = "-9999px";
    temp.style.opacity = "0";
    document.body.appendChild(temp);
    temp.focus();
    temp.select();
    temp.setSelectionRange(0, text.length);
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    document.body.removeChild(temp);
    return ok;
  }
  return false;
}

export async function shareArticleWithOneClick(
  article: { id: string | number; title: string; category?: string | null },
  siteUrl?: string | null
): Promise<"shared" | "copied" | "failed"> {
  const url = encodeURI(buildArticlePermalink(article, siteUrl));
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({
        title: article.title,
        text: article.title,
        url,
      });
      return "shared";
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return "failed";
      }
    }
  }
  const copied = await copyTextToClipboard(url);
  return copied ? "copied" : "failed";
}

export function isValidGaMeasurementId(raw?: string | null): boolean {
  const val = String(raw || "").trim();
  if (!val) return false;
  return /^(G-[A-Z0-9]{4,}|GT-[A-Z0-9]{4,}|GTM-[A-Z0-9]{4,}|UA-\d+-\d+)$/i.test(val);
}

export function getDhakaTodayKey(): string {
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

export function formatShortDayBn(isoDay: string): string {
  const target = new Date(`${isoDay}T12:00:00+06:00`);
  if (Number.isNaN(target.getTime())) return isoDay;
  try {
    return new Intl.DateTimeFormat("bn-BD", {
      timeZone: "Asia/Dhaka",
      day: "numeric",
      month: "short",
    }).format(target);
  } catch {
    return isoDay;
  }
}

export function isSafeHttpUrlInput(raw?: string | null, allowEmpty = true): boolean {
  const val = String(raw || "").trim();
  if (!val) return allowEmpty;
  if (val.startsWith("//")) return false;
  try {
    const parsed = new URL(val);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function getAllowedAdminEmailsFromEnv(): string[] {
  try {
    const metaEnv = (
      import.meta as unknown as { env?: Record<string, string | undefined> }
    )?.env;
    const raw = String(
      metaEnv?.VITE_ADMIN_EMAIL ||
        (typeof process !== "undefined" ? process.env?.NEXT_PUBLIC_ADMIN_EMAIL : "") ||
        ""
    ).trim();
    if (!raw) return [];
    return raw
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function isEmailAllowedByEnv(email?: string | null): boolean {
  const allowed = getAllowedAdminEmailsFromEnv();
  if (allowed.length === 0) return true;
  const normalized = String(email || "").trim().toLowerCase();
  return Boolean(normalized && allowed.includes(normalized));
}

export async function verifyAdminAllowlistAccess(
  client: SupabaseClient,
  userEmail?: string | null
): Promise<{ allowed: boolean; lockedInDb: boolean; error?: string }> {
  const normalized = String(userEmail || "").trim().toLowerCase();
  if (!normalized) {
    return { allowed: false, lockedInDb: false, error: "অ্যাডমিন ইমেইল পাওয়া যায়নি।" };
  }
  if (!isEmailAllowedByEnv(normalized)) {
    return {
      allowed: false,
      lockedInDb: true,
      error: "এই অ্যাকাউন্টটি অ্যাডমিন হিসেবে অনুমোদিত নয়।",
    };
  }
  try {
    const { data, error } = await client
      .from("admin_users")
      .select("email")
      .limit(10);
    if (error) {
      // admin_users table not created yet — rely on env allowlist & Supabase Auth
      return { allowed: true, lockedInDb: false };
    }
    const rows = Array.isArray(data) ? data : [];
    if (rows.length === 0) {
      return { allowed: true, lockedInDb: false };
    }
    const matched = rows.some(
      (r) => String((r as { email?: string }).email || "").trim().toLowerCase() === normalized
    );
    if (!matched) {
      return {
        allowed: false,
        lockedInDb: true,
        error: "এই অ্যাকাউন্টটি অনুমোদিত অ্যাডমিন তালিকায় নেই।",
      };
    }
    return { allowed: true, lockedInDb: true };
  } catch {
    return { allowed: true, lockedInDb: false };
  }
}

export const ADMIN_SECURITY_LOCK_SQL = `create table if not exists public.admin_users (
  email text primary key,
  role text not null default 'admin' check (role in ('admin')),
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
drop policy if exists "Admins can view own admin record" on public.admin_users;
create policy "Admins can view own admin record"
  on public.admin_users for select
  to authenticated
  using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

create or replace function public.is_admin_user()
returns boolean language sql stable security definer set search_path = public as $$
  select
    auth.role() = 'authenticated'
    and (
      not exists (select 1 from public.admin_users)
      or exists (
        select 1 from public.admin_users au
        where lower(au.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      )
    );
$$;
grant execute on function public.is_admin_user() to anon, authenticated;

create or replace function public.claim_initial_admin()
returns text language plpgsql security definer set search_path = public as $$
declare
  caller_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
begin
  if auth.role() <> 'authenticated' or caller_email = '' then
    raise exception 'Authentication required';
  end if;
  lock table public.admin_users in share row exclusive mode;
  if exists (select 1 from public.admin_users) then
    if exists (select 1 from public.admin_users where lower(email) = caller_email) then
      return caller_email;
    end if;
    raise exception 'Admin allowlist is already locked to another account';
  end if;
  insert into public.admin_users (email, role) values (caller_email, 'admin');
  return caller_email;
end; $$;
grant execute on function public.claim_initial_admin() to authenticated;

drop policy if exists "Authenticated editor can read daily stats" on public.site_daily_stats;
create policy "Authenticated editor can read daily stats"
  on public.site_daily_stats for select to authenticated using (public.is_admin_user());

drop policy if exists "Public can read published articles" on public.articles;
create policy "Public can read published articles"
  on public.articles for select using (status = 'published' or public.is_admin_user());
drop policy if exists "Authenticated editor can insert articles" on public.articles;
create policy "Authenticated editor can insert articles"
  on public.articles for insert to authenticated with check (public.is_admin_user());
drop policy if exists "Authenticated editor can update articles" on public.articles;
create policy "Authenticated editor can update articles"
  on public.articles for update to authenticated using (public.is_admin_user()) with check (public.is_admin_user());
drop policy if exists "Authenticated editor can delete articles" on public.articles;
create policy "Authenticated editor can delete articles"
  on public.articles for delete to authenticated using (public.is_admin_user());

drop policy if exists "Public can read active ads" on public.ads;
create policy "Public can read active ads"
  on public.ads for select using (active = true or public.is_admin_user());
drop policy if exists "Authenticated editor can manage ads" on public.ads;
create policy "Authenticated editor can manage ads"
  on public.ads for all to authenticated using (public.is_admin_user()) with check (public.is_admin_user());

drop policy if exists "Authenticated editor can update settings" on public.settings;
create policy "Authenticated editor can update settings"
  on public.settings for all to authenticated using (public.is_admin_user()) with check (public.is_admin_user());

drop policy if exists "Authenticated editor can upload media" on storage.objects;
create policy "Authenticated editor can upload media"
  on storage.objects for insert to authenticated with check (bucket_id = 'media' and public.is_admin_user());
drop policy if exists "Authenticated editor can update media" on storage.objects;
create policy "Authenticated editor can update media"
  on storage.objects for update to authenticated using (bucket_id = 'media' and public.is_admin_user());
drop policy if exists "Authenticated editor can delete media" on storage.objects;
create policy "Authenticated editor can delete media"
  on storage.objects for delete to authenticated using (bucket_id = 'media' and public.is_admin_user());`;

export const ANALYTICS_MIGRATION_SQL = `alter table public.articles add column if not exists views bigint not null default 0;
alter table public.articles add column if not exists readers bigint not null default 0;
alter table public.settings add column if not exists ga_measurement_id text not null default '';
alter table public.settings add column if not exists ga_property_id text not null default '';
alter table public.settings add column if not exists site_url text not null default '';

create table if not exists public.site_daily_stats (
  day date primary key,
  views bigint not null default 0,
  readers bigint not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.site_daily_stats enable row level security;
drop policy if exists "Authenticated editor can read daily stats" on public.site_daily_stats;
create policy "Authenticated editor can read daily stats"
  on public.site_daily_stats for select
  to authenticated using (public.is_admin_user());

create or replace function public.record_article_read(
  aid uuid,
  is_unique_article boolean default true,
  is_unique_site boolean default false
) returns void language plpgsql security definer set search_path = public as $$
declare
  dhaka_day date := (now() at time zone 'Asia/Dhaka')::date;
begin
  update public.articles
  set views = coalesce(views, 0) + 1,
      readers = coalesce(readers, 0) + (case when is_unique_article then 1 else 0 end)
  where id = aid and status = 'published';

  if found then
    insert into public.site_daily_stats (day, views, readers)
    values (dhaka_day, 1, case when is_unique_site then 1 else 0 end)
    on conflict (day) do update
    set views = public.site_daily_stats.views + 1,
        readers = public.site_daily_stats.readers + (case when is_unique_site then 1 else 0 end),
        updated_at = now();
  end if;
end; $$;
grant execute on function public.record_article_read(uuid, boolean, boolean) to anon, authenticated;

create or replace function public.record_site_visit(
  is_unique_site boolean default false
) returns void language plpgsql security definer set search_path = public as $$
declare
  dhaka_day date := (now() at time zone 'Asia/Dhaka')::date;
begin
  insert into public.site_daily_stats (day, views, readers)
  values (dhaka_day, 1, case when is_unique_site then 1 else 0 end)
  on conflict (day) do update
  set views = public.site_daily_stats.views + 1,
      readers = public.site_daily_stats.readers + (case when is_unique_site then 1 else 0 end),
      updated_at = now();
end; $$;
grant execute on function public.record_site_visit(boolean) to anon, authenticated;`;


