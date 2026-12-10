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
  created_at: string;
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
}

export interface PublicPortalSnapshot {
  articles: PublicArticle[];
  popularArticles: PublicArticle[];
  ads: Partial<Record<PublicAdSlot, PublicAd>>;
  settings: PublicSettings;
  fromSupabase: boolean;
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

export function getSafeLink(raw?: string | null): string {
  const val = (raw || "").trim();
  if (!val) return "";
  try {
    const u = new URL(val, "https://fatickchariprobaho.com");
    if (u.protocol === "http:" || u.protocol === "https:") {
      return val;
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
  ticker: [
    "ফটিকছড়ির ভুজপুর-বাগানবাজার সড়কের ১৮ কিলোমিটার সংস্কারকাজ শুরু",
    "নাজিরহাট বাজারে অগ্নিকাণ্ডে ক্ষতিগ্রস্ত ব্যবসায়ীদের মাঝে সহায়তা বিতরণ",
    "হালদা নদীতে প্রাকৃতিক মৎস্য প্রজনন রক্ষায় উপজেলা প্রশাসনের বিশেষ অভিযান",
    "বিবিরহাট ও নানুপুর বাজারে শীতকালীন সবজির বাম্পার সরবরাহ, দাম স্থিতিশীল",
    "ফটিকছড়ি সরকারি কলেজে নতুন বিজ্ঞান ভবনের নির্মাণকাজ শেষ পর্যায়ে",
    "দক্ষিণ ফটিকছড়ির ইউনিয়ন পরিষদগুলোতে ডিজিটাল ভূমি সেবা চালু",
  ].join("\n"),
  trending: "ফটিকছড়ি, নাজিরহাট, ভুজপুর, বিবিরহাট, হালদা নদী, চা বাগান",
  categories: PORTAL_CATEGORIES.join(", "),
  about:
    "দৈনিক ফটিকছড়ি প্রবাহ — ফটিকছড়ি, চট্টগ্রাম ও বাংলাদেশের সত্যনিষ্ঠ ও দায়িত্বশীল বাংলা অনলাইন সংবাদপত্র।",
  editor: "মো. রাফিদ আয়মান",
  address: "বিবিরহাট বাজার রোড, ফটিকছড়ি, চট্টগ্রাম-৪৩৫০",
  email: "editor@fatickchariprobaho.com",
  phone: "+৮৮০ ১৮১২-০০০৪৫৫",
  whatsapp: "+৮৮০ ১৮১২-০০০৪৫৫",
  facebook: "https://facebook.com",
};

function makeTimestamp(hoursAgo: number): string {
  return new Date(Date.now() - hoursAgo * 3600 * 1000).toISOString();
}

export const SAMPLE_ARTICLES: PublicArticle[] = [
  // ফটিকছড়ি (5+)
  {
    id: "fatick-1",
    title: "ভুজপুর-বাগানবাজার পাহাড়ি সড়কের ১৮ কিলোমিটার সংস্কারকাজ শুরু",
    body: "উত্তর ফটিকছড়ির ভুজপুর ও বাগানবাজার ইউনিয়নের দুর্গম পাহাড়ি সড়ক প্রশস্তকরণ ও কার্পেটিং কাজের আনুষ্ঠানিক উদ্বোধন করা হয়েছে।\n\nউপজেলা প্রকৌশল দপ্তর জানিয়েছে, নতুন ড্রেনেজ ও কালভার্ট নির্মাণের ফলে বর্ষা মৌসুমে পাহাড়ি ঢলে সড়ক ভাঙন রোধ হবে। এতে চা-বাগান ও সীমান্তবর্তী ইউনিয়নের দেড় লক্ষাধিক মানুষের জেলা শহরের সঙ্গে যোগাযোগ সহজ হবে।\n\nস্থানীয় বাসিন্দা ও ব্যবসায়ীরা নির্ধারিত সময়ের মধ্যে মানসম্মত কাজ সম্পন্ন করার দাবি জানিয়েছেন।",
    category: "ফটিকছড়ি",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(1),
  },
  {
    id: "fatick-2",
    title: "নাজিরহাট বাজারে নতুন অগ্নিনির্বাপণ জলাধার ও ফায়ার হাইড্র্যান্ট স্থাপন",
    body: "নাজিরহাট বাজারের ব্যবসায়ী ও ক্রেতাদের নিরাপত্তা নিশ্চিতে বাজারের তিনটি গুরুত্বপূর্ণ মোড়ে জরুরি পানির রিজার্ভার ও ফায়ার হাইড্র্যান্ট স্থাপনের কাজ শুরু হয়েছে।\n\nপৌরসভা ও উপজেলা প্রশাসনের যৌথ তদারকিতে আগামী দুই মাসের মধ্যে প্রতিটি গলিতে অগ্নিনিরাপত্তা সরঞ্জাম পৌঁছানো হবে বলে বাজার পরিচালনা কমিটি জানিয়েছে।",
    category: "ফটিকছড়ি",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(3),
  },
  {
    id: "fatick-3",
    title: "বিবিরহাট কাঁচাবাজারে শীতকালীন সবজির সরবরাহ বেড়েছে, স্বস্তি ক্রেতাদের",
    body: "ফটিকছড়ির পাইকারি ও খুচরা প্রাণকেন্দ্র বিবিরহাট বাজারে ধুরুং ও হারুয়ালছড়ি থেকে প্রতিদিন বিপুল পরিমাণ ফুলকপি, বাঁধাকপি, শিম ও টমেটো আসছে।\n\nসরবরাহ বাড়ায় গত সপ্তাহের তুলনায় প্রতি কেজি সবজিতে ১০ থেকে ২০ টাকা পর্যন্ত দাম কমেছে বলে জানিয়েছেন স্থানীয় ব্যবসায়ীরা।",
    category: "ফটিকছড়ি",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(5),
  },
  {
    id: "fatick-4",
    title: "দাঁতমারা ও কাঞ্চননগর ইউনিয়ন পরিষদে ডিজিটাল নাগরিক সেবা কেন্দ্র চালু",
    body: "জন্মনিবন্ধন, নাগরিক সনদ ও ভূমি সংক্রান্ত আবেদন দ্রুত নিষ্পত্তির জন্য ফটিকছড়ির দাঁতমারা ও কাঞ্চননগর ইউনিয়ন পরিষদে নতুন ডিজিটাল ডেস্ক চালু করা হয়েছে।\n\nএখন থেকে গ্রামীণ নাগরিকরা দালাল ছাড়া নির্ধারিত ফি-তে একদিনেই প্রয়োজনীয় সনদ সংগ্রহ করতে পারবেন।",
    category: "ফটিকছড়ি",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(7),
  },
  {
    id: "fatick-5",
    title: "ফটিকছড়ি সরকারি কলেজের নতুন একাডেমিক ভবনে শ্রেণি কার্যক্রম শুরু",
    body: "দীর্ঘ প্রতীক্ষার পর ফটিকছড়ি সরকারি কলেজের চারতলা নতুন বিজ্ঞান ও একাডেমিক ভবনে নিয়মিত পাঠদান শুরু হয়েছে। আধুনিক গবেষণাগার ও পাঠাগার যুক্ত হওয়ায় শিক্ষার্থীরা উচ্ছ্বাস প্রকাশ করেছেন।",
    category: "ফটিকছড়ি",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(9),
  },
  {
    id: "fatick-6",
    title: "হালদা নদীর নাজিরহাট পয়েন্টে মা-মাছ রক্ষায় মৎস্য বিভাগের টহল জোরদার",
    body: "প্রাকৃতিক মৎস্য প্রজনন ক্ষেত্র হালদা নদীর ফটিকছড়ি অংশে অবৈধ জাল ও বালু উত্তোলন বন্ধে নিয়মিত যৌথ অভিযান পরিচালিত হচ্ছে। নদী তীরবর্তী জেলেদের বিকল্প কর্মসংস্থানের তালিকাও হালনাগাদ করা হয়েছে।",
    category: "ফটিকছড়ি",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(11),
  },

  // চট্টগ্রাম (5+ for centered layout)
  {
    id: "ctg-1",
    title: "চট্টগ্রাম-খাগড়াছড়ি আঞ্চলিক মহাসড়কের চার লেন প্রকল্পে অগ্রগতি",
    body: "অক্সিজেন থেকে নাজিরহাট হয়ে হাটহাজারী-ফটিকছড়ি সংযোগ সড়কের প্রশস্তকরণ কাজ দ্রুতগতিতে এগিয়ে চলেছে। এর ফলে উত্তর চট্টগ্রামের সঙ্গে বন্দরনগরীর যানজট কমবে।\n\nসড়ক ও জনপথ বিভাগ জানিয়েছে, গুরুত্বপূর্ণ বাজার পয়েন্টগুলোতে ফুটওভার ব্রিজ ও আলাদা বাস-বে নির্মাণ করা হচ্ছে।",
    category: "চট্টগ্রাম",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(2),
  },
  {
    id: "ctg-2",
    title: "চট্টগ্রাম বন্দরের পতেঙ্গা টার্মিনালে পণ্য খালাস কার্যক্রম বেড়েছে",
    body: "নতুন ক্রেন ও স্বয়ংক্রিয় স্ক্যানার সংযোজনের ফলে চট্টগ্রাম বন্দরের নতুন টার্মিনালে কনটেইনার হ্যান্ডলিং গতিশীল হয়েছে। এতে ব্যবসায়ীদের পণ্য পরিবহন ব্যয় সাশ্রয় হচ্ছে।",
    category: "চট্টগ্রাম",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(6),
  },
  {
    id: "ctg-3",
    title: "নগরীর এম এ আজিজ স্টেডিয়াম চত্বরে বইমেলায় পাঠকদের ভিড়",
    body: "সাপ্তাহিক ছুটির দিনে চট্টগ্রামের বইমেলায় শিক্ষার্থী ও পরিবারের উপচে পড়া ভিড় লক্ষ্য করা গেছে। চট্টগ্রামের স্থানীয় ইতিহাস ও মুক্তিযুদ্ধভিত্তিক বইয়ে পাঠকদের আগ্রহ বেশি।",
    category: "চট্টগ্রাম",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(8),
  },
  {
    id: "ctg-4",
    title: "চট্টগ্রামের পাহাড়ি এলাকায় সুপেয় পানির নতুন প্রকল্প অনুমোদন",
    body: "চট্টগ্রাম জেলার উত্তরাঞ্চলের কয়েকটি উপজেলায় নিরাপদ পানির সংকট দূর করতে গভীর নলকূপ ও সৌরবিদ্যুৎচালিত পানি শোধনাগার স্থাপনের উদ্যোগ নেওয়া হয়েছে।",
    category: "চট্টগ্রাম",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(12),
  },
  {
    id: "ctg-5",
    title: "চট্টগ্রাম মেডিকেল কলেজ হাসপাতালে নতুন জরুরি ট্রমা ইউনিট উদ্বোধন",
    body: "সড়ক দুর্ঘটনায় আহত রোগীদের তাৎক্ষণিক চিকিৎসাসেবা দিতে চমেক হাসপাতালে আধুনিক যন্ত্রপাতি সমৃদ্ধ নতুন ট্রমা ইউনিট চালু করা হয়েছে।",
    category: "চট্টগ্রাম",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(15),
  },

  // খেলা (4+)
  {
    id: "sport-1",
    title: "ফটিকছড়ি উপজেলা গোল্ডকাপ ফুটবলে নাজিরহাট একাদশের দাপুটে জয়",
    body: "বিবিরহাট শেখ রাসেল মিনি স্টেডিয়ামে অনুষ্ঠিত সেমিফাইনাল ম্যাচে ভুজপুর স্পোর্টিং ক্লাবকে ২-০ গোলে হারিয়ে ফাইনালে উঠেছে নাজিরহাট একাদশ।\n\nম্যাচজুড়ে দারুণ নৈপুণ্য দেখিয়ে দর্শকদের করতালি কুড়িয়েছেন স্থানীয় তরুণ ফরোয়ার্ডরা।",
    category: "খেলা",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(4),
  },
  {
    id: "sport-2",
    title: "নানুপুর আন্তঃস্কুল ক্রিকেট টুর্নামেন্টে চ্যাম্পিয়ন রোসাংগিরী উচ্চ বিদ্যালয়",
    body: "টানটান উত্তেজনার ফাইনালে ১২ রানের জয় নিয়ে শিরোপা জিতে নিয়েছে রোসাংগিরী উচ্চ বিদ্যালয় ক্রিকেট দল।",
    category: "খেলা",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(10),
  },
  {
    id: "sport-3",
    title: "চট্টগ্রাম বিভাগীয় সাঁতার প্রতিযোগিতায় ফটিকছড়ির দুই কিশোরের পদক জয়",
    body: "স্বর্ণ ও রৌপ্য পদক জিতে জেলার মুখ উজ্জ্বল করেছে হালদা পাড়ের দুই তরুণ সাঁতারু। জেলা ক্রীড়া সংস্থা তাদের বৃত্তি প্রদানের ঘোষণা দিয়েছে।",
    category: "খেলা",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(14),
  },
  {
    id: "sport-4",
    title: "জাহেদুল ইসলাম স্মৃতি ব্যাডমিন্টন আসরে ৩২ দলের অংশগ্রহণ",
    body: "ধর্মপুর ইউনিয়ন মাঠে সপ্তাহব্যাপী নৈশ ব্যাডমিন্টন টুর্নামেন্টে উপজেলার বিভিন্ন প্রান্তের তরুণ খেলোয়াড়রা অংশ নিচ্ছেন।",
    category: "খেলা",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(18),
  },

  // জাতীয় (5)
  {
    id: "nat-1",
    title: "সারা দেশে গ্রামীণ সড়ক ও সেতু রক্ষণাবেক্ষণে বিশেষ বরাদ্দ অনুমোদন",
    body: "উপজেলা ও ইউনিয়ন পর্যায়ের ক্ষতিগ্রস্ত গ্রামীণ সড়ক দ্রুত সংস্কারের জন্য নতুন অর্থবছরের বিশেষ বরাদ্দ ছাড় করেছে সরকার।",
    category: "জাতীয়",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(5),
  },
  {
    id: "nat-2",
    title: "ডিজিটাল জন্মনিবন্ধন ও জাতীয় পরিচয়পত্র সংশোধন প্রক্রিয়া আরও সহজ হচ্ছে",
    body: "উপজেলা নির্বাচন অফিস ও ইউনিয়ন ডিজিটাল কেন্দ্রগুলোর মধ্যে সমন্বয় বাড়িয়ে সেবাগ্রহীতাদের ভোগান্তি কমানোর নির্দেশনা জারি হয়েছে।",
    category: "জাতীয়",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(13),
  },
  {
    id: "nat-3",
    title: "বোরো মৌসুমে সেচ সুবিধা বাড়াতে খাল পুনঃখনন কর্মসূচি শুরু",
    body: "দেশের বিভিন্ন জেলায় ভরাট হয়ে যাওয়া খাল ও জলাশয় খনন করে কৃষিজমিতে সেচ সুবিধা নিশ্চিত করার উদ্যোগ নেওয়া হয়েছে।",
    category: "জাতীয়",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(19),
  },
  {
    id: "nat-4",
    title: "প্রাথমিক বিদ্যালয়গুলোতে বই উৎসব ও নতুন পাঠাগার কর্নার চালু",
    body: "শিক্ষার্থীদের পাঠাভ্যাস গড়ে তুলতে প্রতিটি সরকারি প্রাথমিক বিদ্যালয়ে শিশুতোষ বইয়ের কর্নার স্থাপন করা হচ্ছে।",
    category: "জাতীয়",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(22),
  },
  {
    id: "nat-5",
    title: "রেলওয়ের পূর্বাঞ্চলে নতুন কোচ যুক্ত হচ্ছে, বাড়ছে যাত্রী সুবিধা",
    body: "চট্টগ্রাম-ঢাকা এবং দোহাজারী-নাজিরহাট রুটে যাত্রীদের স্বাচ্ছন্দ্য বাড়াতে আধুনিক কোচ সংযোজনের পরিকল্পনা নেওয়া হয়েছে।",
    category: "জাতীয়",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(26),
  },

  // রাজনীতি (5)
  {
    id: "pol-1",
    title: "উপজেলা উন্নয়ন সমন্বয় সভায় সড়ক ও বাজার ব্যবস্থাপনায় গুরুত্বারোপ",
    body: "ফটিকছড়ি উপজেলা পরিষদের মাসিক উন্নয়ন সমন্বয় সভায় যানজট নিরসন ও বাজারের পরিচ্ছন্নতা রক্ষায় একযোগে কাজ করার সিদ্ধান্ত নেওয়া হয়েছে।",
    category: "রাজনীতি",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(7),
  },
  {
    id: "pol-2",
    title: "স্থানীয় সরকার শক্তিশালীকরণে ইউনিয়ন পরিষদ বাজেট উন্মুক্ত করার আহ্বান",
    body: "জনগণের অংশগ্রহণ নিশ্চিত করতে প্রতিটি ইউনিয়নে উন্মুক্ত বাজেট অধিবেশন আয়োজনের ওপর গুরুত্ব দিয়েছেন জনপ্রতিনিধিরা।",
    category: "রাজনীতি",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(16),
  },
  {
    id: "pol-3",
    title: "বিবিরহাট-নাজিরহাট পৌর সেবার মানোন্নয়নে নাগরিক সংলাপ অনুষ্ঠিত",
    body: "পৌর এলাকার ড্রেনেজ ও সড়কবাতি সচল রাখতে নাগরিক প্রতিনিধিদের সঙ্গে মতবিনিময় সভা হয়েছে।",
    category: "রাজনীতি",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(21),
  },
  {
    id: "pol-4",
    title: "সুন্দরপুর ও পাইন্দংয়ে শান্তি ও সম্প্রীতি সমাবেশ",
    body: "সব শ্রেণি-পেশার মানুষের অংশগ্রহণে স্থানীয় উন্নয়ন ও সামাজিক সম্প্রীতি বজায় রাখার অঙ্গীকার করা হয়েছে।",
    category: "রাজনীতি",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(25),
  },
  {
    id: "pol-5",
    title: "তরুণ নেতৃত্ব বিকাশে উপজেলা পর্যায়ে কর্মশালা আয়োজন",
    body: "স্বেচ্ছাসেবী সংগঠন ও তরুণদের অংশগ্রহণে নাগরিক দায়িত্ববোধ বিষয়ক কর্মশালা অনুষ্ঠিত হয়েছে।",
    category: "রাজনীতি",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(30),
  },

  // আন্তর্জাতিক (5)
  {
    id: "intl-1",
    title: "মধ্যপ্রাচ্যে প্রবাসী বাংলাদেশি কর্মীদের নতুন শ্রমবাজার ও দক্ষতা সনদ সুবিধা",
    body: "ফটিকছড়ি ও চট্টগ্রামের হাজার হাজার প্রবাসীর জন্য বিদেশে দক্ষ কর্মী হিসেবে কাজের সুযোগ বাড়াতে ডিজিটাল সনদ যাচাই চালু হয়েছে।",
    category: "আন্তর্জাতিক",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(8),
  },
  {
    id: "intl-2",
    title: "আন্তর্জাতিক চা সম্মেলনে বাংলাদেশের প্রাকৃতিক চায়ের প্রশংসা",
    body: "চট্টগ্রাম ও সিলেটের চা বাগানগুলোতে পরিবেশবান্ধব উৎপাদন বাড়ানোয় আন্তর্জাতিক বাজারে রপ্তানির নতুন সম্ভাবনা তৈরি হয়েছে।",
    category: "আন্তর্জাতিক",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(17),
  },
  {
    id: "intl-3",
    title: "জলবায়ু পরিবর্তন মোকাবিলায় উপকূলীয় দেশগুলোর যৌথ তহবিল বৃদ্ধি",
    body: "নদীভাঙন ও ঘূর্ণিঝড়প্রবণ অঞ্চলের অবকাঠামো উন্নয়নে আন্তর্জাতিক সহায়তা বাড়ানোর বিষয়ে আলোচনা হয়েছে।",
    category: "আন্তর্জাতিক",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(23),
  },
  {
    id: "intl-4",
    title: "বিশ্ববাজারে জ্বালানি তেলের দামে স্থিতিশীলতা, কমছে পরিবহন ব্যয়",
    body: "আন্তর্জাতিক বাজারে অপরিশোধিত জ্বালানির দাম সহনীয় থাকায় আমদানি নির্ভর দেশগুলোর অর্থনীতিতে স্বস্তি ফিরছে।",
    category: "আন্তর্জাতিক",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(28),
  },
  {
    id: "intl-5",
    title: "এশিয়ায় প্রযুক্তি ও ক্ষুদ্র উদ্যোক্তা অর্থনীতিতে নতুন প্রবৃদ্ধি",
    body: "ডিজিটাল পেমেন্ট ও গ্রামীণ ই-কমার্স সম্প্রসারণের ফলে দক্ষিণ এশিয়ার তরুণ উদ্যোক্তারা নতুন কর্মসংস্থান তৈরি করছেন।",
    category: "আন্তর্জাতিক",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(33),
  },

  // শিক্ষা (5)
  {
    id: "edu-1",
    title: "ফটিকছড়ির মাধ্যমিক বিদ্যালয়গুলোতে বিজ্ঞান ও গণিত অলিম্পিয়াড অনুষ্ঠিত",
    body: "করোনেশন আদর্শ উচ্চ বিদ্যালয় প্রাঙ্গণে উপজেলার ৩৫টি বিদ্যালয়ের শিক্ষার্থীদের অংশগ্রহণে দিনব্যাপী বিজ্ঞান ও গণিত অলিম্পিয়াড সম্পন্ন হয়েছে।",
    category: "শিক্ষা",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(6),
  },
  {
    id: "edu-2",
    title: "নানুপুর লায়লা-কবির কলেজে উচ্চমাধ্যমিক শিক্ষার্থীদের নবীনবরণ",
    body: "ফটিকছড়ির ঐতিহ্যবাহী নানুপুর লায়লা-কবির কলেজের ২০২৬ শিক্ষাবর্ষের উচ্চমাধ্যমিক শ্রেণির নবাগত শিক্ষার্থীদের নবীনবরণ ও ওরিয়েন্টেশন অনুষ্ঠান উৎসবমুখর পরিবেশে সম্পন্ন হয়েছে।\n\nবৃহস্পতিবার (১০ ডিসেম্বর) সকালে কলেজ মিলনায়তনে আয়োজিত অনুষ্ঠানে প্রধান অতিথি ও শিক্ষকমণ্ডলী নবাগত শিক্ষার্থীদের ফুল দিয়ে বরণ করে নেন এবং নিয়মিত পাঠদানে মনোযোগী হওয়ার আহ্বান জানান।\n\nকলেজের অধ্যক্ষ তাঁর বক্তব্যে বলেন, পাঠ্যবইয়ের পাশাপাশি নৈতিক শিক্ষা, বিজ্ঞানচর্চা ও সহশিক্ষা কার্যক্রমে অংশগ্রহণের মাধ্যমে শিক্ষার্থীদের সুনাগরিক হিসেবে গড়ে তুলতে কলেজ প্রশাসন বদ্ধপরিকর। এ সময় অভিভাবক, স্থানীয় শিক্ষানুরাগী ও বিভিন্ন বিভাগের শিক্ষকবৃন্দ উপস্থিত ছিলেন।\n\nঅনুষ্ঠানের দ্বিতীয় পর্বে নবীন শিক্ষার্থীদের অংশগ্রহণে মনোজ্ঞ সাংস্কৃতিক পরিবেশনা অনুষ্ঠিত হয় এবং মেধাবী শিক্ষার্থীদের মাঝে শিক্ষাবৃত্তি ও বই বিতরণ করা হয়।",
    category: "শিক্ষা",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(15),
  },
  {
    id: "edu-3",
    title: "ভুজপুরের দুর্গম এলাকার প্রাথমিক বিদ্যালয়ে বিনামূল্যে শিক্ষা উপকরণ বিতরণ",
    body: "পাহাড়ি এলাকার দুই শতাধিক শিক্ষার্থীর হাতে খাতা, কলম ও স্কুলব্যাগ তুলে দিয়েছে স্থানীয় সামাজিক সংগঠন।",
    category: "শিক্ষা",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(20),
  },
  {
    id: "edu-4",
    title: "কারিগরি প্রশিক্ষণ কেন্দ্রে তরুণদের কম্পিউটার ও গ্রাফিক্স কোর্স শুরু",
    body: "বেকার যুবকদের আত্মকর্মসংস্থানের লক্ষ্যে ফটিকছড়ি কারিগরি প্রশিক্ষণ কেন্দ্রে নতুন ব্যাচের ভর্তি শুরু হয়েছে।",
    category: "শিক্ষা",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(24),
  },
  {
    id: "edu-5",
    title: "রৌশনহাট উচ্চ বিদ্যালয়ে বার্ষিক ক্রীড়া ও সাংস্কৃতিক পুরস্কার বিতরণ",
    body: "বিদ্যালয়ের মাঠে কৃতী শিক্ষার্থীদের হাতে পুরস্কার ও সনদপত্র তুলে দেওয়া হয়েছে।",
    category: "শিক্ষা",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(29),
  },

  // অর্থনীতি (5)
  {
    id: "econ-1",
    title: "ফটিকছড়ির চা বাগানগুলোতে রেকর্ড পরিমাণ চা-পাতা উৎপাদন",
    body: "অনুকূল আবহাওয়া ও সময়মতো বৃষ্টির কারণে কর্ণফুলী, কৈয়াছড়া ও বারমাসিয়া চা বাগানে এ বছর পাতা চয়নে নতুন রেকর্ড সৃষ্টি হয়েছে।\n\nচা প্রক্রিয়াজাতকরণ কারখানাগুলোতে বাড়তি শ্রমিকের কর্মসংস্থান তৈরি হয়েছে।",
    category: "অর্থনীতি",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(9),
  },
  {
    id: "econ-2",
    title: "নাজিরহাট ও বিবিরহাটে রেমিট্যান্স প্রবাহে চাঙা গ্রামীণ ব্যবসা-বাণিজ্য",
    body: "উপজেলার প্রবাসী পরিবারের পাঠানো অর্থে স্থানীয় ব্যাংক, আবাসন ও ক্ষুদ্র ব্যবসায় গতি বেড়েছে।",
    category: "অর্থনীতি",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(18),
  },
  {
    id: "econ-3",
    title: "রাবার বাগান ও বাঁশশিল্প ঘিরে ফটিকছড়িতে নতুন উদ্যোক্তাদের আগ্রহ",
    body: "দাতিয়ারা ও বাগানবাজার এলাকায় রাবার ও বাঁশজাত পণ্যের ক্ষুদ্র কারখানা থেকে প্রতি মাসে উল্লেখযোগ্য আয় হচ্ছে।",
    category: "অর্থনীতি",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(24),
  },
  {
    id: "econ-4",
    title: "মুরগি ও দুগ্ধ খামার স্থাপনে সহজ শর্তে কৃষি ঋণ পেলেন ৮০ খামারি",
    body: "স্থানীয় প্রাণিসম্পদ দপ্তরের পরামর্শে স্বল্প সুদে ঋণ নিয়ে খামার সম্প্রসারণ করছেন তরুণ উদ্যোক্তারা।",
    category: "অর্থনীতি",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(27),
  },
  {
    id: "econ-5",
    title: "কৃষিপণ্য সংরক্ষণে ফটিকছড়িতে আধুনিক হিমাগার নির্মাণের দাবি",
    body: "মৌসুমি ফসল ও সবজি ন্যায্যমূল্যে বিক্রির জন্য উপজেলায় একটি সরকারি-বেসরকারি হিমাগার স্থাপনের দাবি জানিয়েছেন কৃষকরা।",
    category: "অর্থনীতি",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(31),
  },

  // মতামত (5)
  {
    id: "op-1",
    title: "হালদা নদীর জীববৈচিত্র্য ও ফটিকছড়ির প্রাকৃতিক পরিবেশ বাঁচাতে করণীয়",
    body: "হালদা কেবল একটি নদী নয়, চট্টগ্রামের মিঠাপানির অন্যতম প্রধান উৎস ও প্রাকৃতিক মৎস্য প্রজনন ক্ষেত্র। ফটিকছড়ি অংশে খাল ও ছড়া দখলমুক্ত রাখা গেলে নদীর স্বাভাবিক প্রবাহ রক্ষা করা সম্ভব।\n\nএর জন্য প্রশাসনিক নজরদারির পাশাপাশি স্থানীয় জনগণের সচেতন অংশগ্রহণ জরুরি।",
    category: "মতামত",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(11),
  },
  {
    id: "op-2",
    title: "গ্রামীণ পাঠাগার আন্দোলন: বিবিরহাট ও ইউনিয়নগুলোতে বই পড়ার সংস্কৃতি",
    body: "প্রযুক্তির যুগে তরুণ প্রজন্মকে বইমুখী করতে প্রতিটি ইউনিয়নে একটি সক্রিয় গণপাঠাগার গড়ে তোলা সময়ের দাবি।",
    category: "মতামত",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(20),
  },
  {
    id: "op-3",
    title: "নাজিরহাট-বিবিরহাট বাজারের যানজট নিরসনে সমন্বিত ট্রাফিক পরিকল্পনা চাই",
    body: "সড়কের দুই পাশে অবৈধ পার্কিং ও ফুটপাত দখল বন্ধ করলে প্রতিদিন হাজারো যাত্রী ও শিক্ষার্থীর ভোগান্তি কমবে।",
    category: "মতামত",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(26),
  },
  {
    id: "op-4",
    title: "পাহাড়ি কৃষি ও পর্যটনে ফটিকছড়ির অমিত সম্ভাবনা",
    body: "চা বাগান, রাবার বাগান ও পাহাড়ি ঝরনাকে ঘিরে পরিকল্পিত ইকো-ট্যুরিজম গড়ে তোলা গেলে স্থানীয় অর্থনীতি সমৃদ্ধ হবে।",
    category: "মতামত",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(32),
  },
  {
    id: "op-5",
    title: "স্থানীয় সাংবাদিকতায় তথ্য যাচাই ও দায়িত্বশীলতার গুরুত্ব",
    body: "সামাজিক যোগাযোগমাধ্যমে গুজব প্রতিরোধে স্থানীয় সংবাদমাধ্যমগুলোর সঠিক ও যাচাইকৃত তথ্য পরিবেশন অত্যন্ত গুরুত্বপূর্ণ।",
    category: "মতামত",
    image_url: null,
    status: "published",
    created_at: makeTimestamp(36),
  },
];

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
    return {
      ticker: map.ticker ?? DEFAULT_SETTINGS.ticker,
      trending: map.trending ?? DEFAULT_SETTINGS.trending,
      categories: map.categories || DEFAULT_SETTINGS.categories,
      about: map.about || DEFAULT_SETTINGS.about,
      editor: map.editor || DEFAULT_SETTINGS.editor,
      address: map.address || DEFAULT_SETTINGS.address,
      email: map.email || DEFAULT_SETTINGS.email,
      phone: map.phone || DEFAULT_SETTINGS.phone,
      whatsapp: map.whatsapp || map.phone || DEFAULT_SETTINGS.whatsapp,
      facebook: map.facebook || DEFAULT_SETTINGS.facebook,
    };
  }

  // Support single-row schema: settings(id, ticker, trending, categories, about, editor, address, email, phone, whatsapp, facebook)
  const row = rows[0];
  const resolvedPhone = String(row.phone ?? "") || DEFAULT_SETTINGS.phone;
  return {
    ticker: String(row.ticker ?? "") || DEFAULT_SETTINGS.ticker,
    trending: String(row.trending ?? "") || DEFAULT_SETTINGS.trending,
    categories: String(row.categories ?? "").trim() || DEFAULT_SETTINGS.categories,
    about: String(row.about ?? "") || DEFAULT_SETTINGS.about,
    editor: String(row.editor ?? "") || DEFAULT_SETTINGS.editor,
    address: String(row.address ?? "") || DEFAULT_SETTINGS.address,
    email: String(row.email ?? "") || DEFAULT_SETTINGS.email,
    phone: resolvedPhone,
    whatsapp: String(row.whatsapp ?? "").trim() || resolvedPhone,
    facebook: String(row.facebook ?? "") || DEFAULT_SETTINGS.facebook,
  };
}

export async function loadPublicPortalSnapshot(): Promise<PublicPortalSnapshot> {
  if (!supabase) {
    return {
      articles: SAMPLE_ARTICLES,
      popularArticles: [...SAMPLE_ARTICLES].slice(0, 10),
      ads: {},
      settings: DEFAULT_SETTINGS,
      fromSupabase: false,
    };
  }

  try {
    // Deliberately omit `views` column in main list query so it works before views column exists
    const [articlesRes, adsRes, settingsRes] = await Promise.all([
      supabase
        .from("articles")
        .select("id,title,body,category,image_url,status,created_at")
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .limit(100),
      supabase.from("ads").select("*"),
      supabase.from("settings").select("*"),
    ]);

    const fetchedArticles =
      !articlesRes.error && Array.isArray(articlesRes.data)
        ? (articlesRes.data as PublicArticle[]).map((item) => ({
            ...item,
            image_url: resolveMediaUrl(item.image_url),
          }))
        : [];

    const hasRealArticles = fetchedArticles.length > 0;
    const articles = hasRealArticles ? fetchedArticles : SAMPLE_ARTICLES;

    // Separate safe query for "সর্বাধিক পঠিত" ordered by views desc
    let popularArticles: PublicArticle[] = articles.slice(0, 10);
    if (hasRealArticles) {
      const popRes = await supabase
        .from("articles")
        .select("id,title,body,category,image_url,status,created_at,views")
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
      fromSupabase: hasRealArticles,
    };
  } catch {
    return {
      articles: SAMPLE_ARTICLES,
      popularArticles: [...SAMPLE_ARTICLES].slice(0, 10),
      ads: {},
      settings: DEFAULT_SETTINGS,
      fromSupabase: false,
    };
  }
}

export async function loadSinglePublicArticle(id: string): Promise<PublicArticle | null> {
  const sampleMatch = SAMPLE_ARTICLES.find((a) => a.id === id);
  if (!supabase) {
    return sampleMatch || null;
  }

  try {
    const { data, error } = await supabase
      .from("articles")
      .select("id,title,body,category,image_url,status,created_at")
      .eq("id", id)
      .eq("status", "published")
      .maybeSingle();

    if (!error && data) {
      const row = data as PublicArticle;
      return {
        ...row,
        image_url: resolveMediaUrl(row.image_url),
      };
    }
    return sampleMatch || null;
  } catch {
    return sampleMatch || null;
  }
}
