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
