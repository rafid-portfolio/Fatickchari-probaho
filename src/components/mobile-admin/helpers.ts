import { SupabaseClient } from "@supabase/supabase-js";
import { AdminAdSlot } from "../../lib/supabaseClient";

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

export function normalizeSiteBaseUrl(siteUrl?: string | null): string {
  const raw = String(siteUrl || "").trim();
  if (raw) {
    const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        if (
          parsed.hostname === "localhost" ||
          parsed.hostname === "127.0.0.1" ||
          parsed.hostname.endsWith(".run.app")
        ) {
          return DEFAULT_PUBLIC_SITE_URL;
        }
        return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
      }
    } catch {
      // Fallback to production URL
    }
  }
  return DEFAULT_PUBLIC_SITE_URL;
}

export function buildArticlePermalink(articleId: string, siteUrl?: string | null): string {
  const cleanId = encodeURIComponent(articleId.trim());
  const base = normalizeSiteBaseUrl(siteUrl);
  return base ? `${base}/news/${cleanId}` : `/news/${cleanId}`;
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
  article: { id: string; title: string },
  siteUrl?: string | null
): Promise<"shared" | "copied" | "failed"> {
  const url = buildArticlePermalink(article.id, siteUrl);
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
  to authenticated using (auth.role() = 'authenticated');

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

