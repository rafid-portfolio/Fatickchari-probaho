export interface ArticlePermalinkTarget {
  id: string | number;
  title?: string | null;
  category?: string | null;
}

const BASE62_ALPHABET =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const BASE62_LEN = 22;
const MAX_UUID_BIGINT = (1n << 128n) - 1n;

const BANGLA_DIGIT_ASCII: Record<string, string> = {
  "০": "0",
  "১": "1",
  "২": "2",
  "৩": "3",
  "৪": "4",
  "৫": "5",
  "৬": "6",
  "৭": "7",
  "৮": "8",
  "৯": "9",
};

const CATEGORY_SLUG_MAP: Record<string, string> = {
  "ফটিকছড়ি": "fatickchari",
  "ফটিকছড়ি": "fatickchari",
  "চট্টগ্রাম": "chattogram",
  "জাতীয়": "national",
  "জাতীয়": "national",
  "রাজনীতি": "politics",
  "শিক্ষা": "education",
  "খেলা": "sports",
  "খেলাধুলা": "sports",
  "অর্থনীতি": "economy",
  "বাণিজ্য": "business",
  "আন্তর্জাতিক": "international",
  "বিশ্ব": "world",
  "মতামত": "opinion",
  "বিজ্ঞান": "science",
  "প্রযুক্তি": "tech",
  "তথ্যপ্রযুক্তি": "tech",
  "স্বাস্থ্য": "health",
  "বিনোদন": "entertainment",
  "অপরাধ": "crime",
  "ধর্ম": "religion",
  "লাইফস্টাইল": "lifestyle",
  "সংবাদ": "news",
  "সর্বশেষ": "latest",
};

const PROPER_NOUN_REPLACEMENTS: Array<[RegExp, string]> = [
  [/ফটিকছড়িতে|ফটিকছড়িতে/g, " fatickcharite "],
  [/ফটিকছড়ির|ফটিকছড়ির/g, " fatickcharir "],
  [/ফটিকছড়ি|ফটিকছড়ি/g, " fatickchari "],
  [/চট্টগ্রামে/g, " chattograme "],
  [/চট্টগ্রামের/g, " chattogramer "],
  [/চট্টগ্রাম/g, " chattogram "],
  [/বাংলাদেশে/g, " bangladeshe "],
  [/বাংলাদেশের/g, " bangladesher "],
  [/বাংলাদেশ/g, " bangladesh "],
  [/নাজিরহাট/g, " nazirhat "],
  [/ভুজপুর/g, " bhujpur "],
  [/নানুপুর/g, " nanupur "],
  [/মাইজভান্ডার|মাইজভাণ্ডার/g, " maizbhandar "],
  [/কাঞ্চননগর/g, " kanchannagar "],
  [/সুন্দরপুর/g, " sundarpur "],
  [/হারুয়ালছড়ি|হারুয়ালছড়ি/g, " harualchari "],
  [/দাঁতমারা/g, " datmara "],
  [/পাইন্দং/g, " paindong "],
  [/বাগানবাজার/g, " baganbazar "],
  [/হাটহাজারী/g, " hathazari "],
  [/রাউজান/g, " rauzan "],
  [/কক্সবাজার/g, " coxsbazar "],
  [/ঢাকা/g, " dhaka "],
  [/সিলেট/g, " sylhet "],
  [/রাজশাহী/g, " rajshahi "],
  [/খুলনা/g, " khulna "],
  [/বরিশাল/g, " barishal "],
  [/রংপুর/g, " rangpur "],
  [/ময়মনসিংহ|ময়মনসিংহ/g, " mymensingh "],
  [/কুমিল্লা/g, " cumilla "],
];

const BANGLA_INDEPENDENT_VOWELS: Record<string, string> = {
  অ: "o",
  আ: "a",
  ই: "i",
  ঈ: "i",
  উ: "u",
  ঊ: "u",
  ঋ: "ri",
  এ: "e",
  ঐ: "oi",
  ও: "o",
  ঔ: "ou",
};

const BANGLA_VOWEL_SIGNS: Record<string, string> = {
  "া": "a",
  "ি": "i",
  "ী": "i",
  "ু": "u",
  "ূ": "u",
  "ৃ": "ri",
  "ে": "e",
  "ৈ": "oi",
  "ো": "o",
  "ৌ": "ou",
};

const BANGLA_CONSONANTS: Record<string, string> = {
  ক: "k",
  খ: "kh",
  গ: "g",
  ঘ: "gh",
  ঙ: "ng",
  চ: "ch",
  ছ: "chh",
  জ: "j",
  ঝ: "jh",
  ঞ: "n",
  ট: "t",
  ঠ: "th",
  ড: "d",
  ঢ: "dh",
  ণ: "n",
  ত: "t",
  থ: "th",
  দ: "d",
  ধ: "dh",
  ন: "n",
  প: "p",
  ফ: "f",
  ব: "b",
  ভ: "bh",
  ম: "m",
  য: "j",
  র: "r",
  ল: "l",
  শ: "sh",
  ষ: "sh",
  স: "s",
  হ: "h",
  ড়: "r",
  ঢ়: "rh",
  য়: "y",
  ৎ: "t",
  "ং": "ng",
  "ঃ": "h",
  "ঁ": "",
};

export function isCanonicalUuid(value?: string | number | null): boolean {
  const s = String(value ?? "").trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
}

export function encodeUuidToBase62(uuid: string): string | null {
  const clean = String(uuid || "").trim().toLowerCase();
  if (!isCanonicalUuid(clean)) return null;
  const hex = clean.replace(/-/g, "");
  let num = BigInt(`0x${hex}`);
  if (num === 0n) return "0".repeat(BASE62_LEN);

  let out = "";
  while (num > 0n) {
    const rem = Number(num % 62n);
    out = BASE62_ALPHABET[rem] + out;
    num = num / 62n;
  }
  return out.padStart(BASE62_LEN, "0");
}

export function decodeBase62ToUuid(token: string): string | null {
  const clean = String(token || "").trim();
  if (!/^[0-9A-Za-z]{22}$/.test(clean)) return null;

  let num = 0n;
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE62_ALPHABET.indexOf(clean[i]);
    if (idx < 0) return null;
    num = num * 62n + BigInt(idx);
  }
  if (num > MAX_UUID_BIGINT) return null;

  const hex = num.toString(16).padStart(32, "0");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function transliterateBanglaToSlug(raw: string, maxLength = 54): string {
  let text = String(raw || "")
    .normalize("NFC")
    .trim();
  if (!text) return "";

  for (const [pattern, replacement] of PROPER_NOUN_REPLACEMENTS) {
    text = text.replace(pattern, replacement);
  }

  let out = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (BANGLA_DIGIT_ASCII[ch]) {
      out += BANGLA_DIGIT_ASCII[ch];
      continue;
    }

    if (/[a-zA-Z0-9]/.test(ch)) {
      out += ch.toLowerCase();
      continue;
    }

    if (BANGLA_INDEPENDENT_VOWELS[ch]) {
      out += BANGLA_INDEPENDENT_VOWELS[ch];
      continue;
    }

    if (BANGLA_VOWEL_SIGNS[ch]) {
      out += BANGLA_VOWEL_SIGNS[ch];
      continue;
    }

    if (ch === "্" || ch === "\u200C" || ch === "\u200D") {
      continue;
    }

    if (ch === "য" && text[i + 1] === "়") {
      out += "y";
      i += 1;
      continue;
    }
    if (ch === "ড" && text[i + 1] === "়") {
      out += "r";
      i += 1;
      continue;
    }
    if (ch === "ঢ" && text[i + 1] === "়") {
      out += "rh";
      i += 1;
      continue;
    }

    const mappedCons = BANGLA_CONSONANTS[ch];
    if (mappedCons !== undefined) {
      out += mappedCons;
      const next = text[i + 1] || "";
      const isModifierAfter =
        next === "্" ||
        Boolean(BANGLA_VOWEL_SIGNS[next]) ||
        next === "ং" ||
        next === "ঃ" ||
        next === "ঁ" ||
        ch === "ং" ||
        ch === "ঃ" ||
        ch === "ঁ" ||
        ch === "ৎ";
      const nextIsBanglaConsonant = Boolean(next && BANGLA_CONSONANTS[next]);
      if (!isModifierAfter && nextIsBanglaConsonant) {
        out += "o";
      }
      continue;
    }

    out += "-";
  }

  const words = out
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .split("-")
    .filter(Boolean);

  if (words.length === 0) return "";

  let slug = "";
  for (const w of words) {
    if (!slug) {
      slug = w.length > maxLength ? w.slice(0, maxLength) : w;
      continue;
    }
    if (slug.length + 1 + w.length > maxLength) {
      break;
    }
    slug += `-${w}`;
  }
  return slug;
}

export function buildBanglaSeoSlug(
  text?: string | null,
  maxWords = 10,
  maxChars = 84
): string {
  const clean = String(text || "")
    .normalize("NFC")
    .replace(/['’"“”‘`.,!?।॥:;|/\\()[\]{}<>*@#$%^&+=~_–—]+/g, " ")
    .replace(/[^\u0980-\u09FFa-zA-Z0-9\s-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!clean) return "";

  const words = clean
    .split(/[\s-]+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 0 && !/^-+$/.test(w));

  if (words.length === 0) return "";

  let slug = "";
  let wordCount = 0;
  for (const w of words) {
    if (wordCount >= maxWords) break;
    if (!slug) {
      slug = w.length > maxChars ? w.slice(0, maxChars) : w;
      wordCount = 1;
      continue;
    }
    if (slug.length + 1 + w.length > maxChars) {
      break;
    }
    slug += `-${w}`;
    wordCount += 1;
  }

  return slug.replace(/^-+|-+$/g, "");
}

const CATEGORY_BANGLA_CANONICAL: Record<string, string> = {
  "ফটিকছড়ি": "ফটিকছড়ি",
  "ফটিকছড়ি": "ফটিকছড়ি",
  "চট্টগ্রাম": "চট্টগ্রাম",
  "জাতীয়": "জাতীয়",
  "জাতীয়": "জাতীয়",
  "রাজনীতি": "রাজনীতি",
  "শিক্ষা": "শিক্ষা",
  "খেলা": "খেলা",
  "খেলাধুলা": "খেলা",
  "অর্থনীতি": "অর্থনীতি",
  "বাণিজ্য": "অর্থনীতি",
  "আন্তর্জাতিক": "আন্তর্জাতিক",
  "বিশ্ব": "আন্তর্জাতিক",
  "মতামত": "মতামত",
  "বিজ্ঞান": "বিজ্ঞান",
  "প্রযুক্তি": "প্রযুক্তি",
  "তথ্যপ্রযুক্তি": "প্রযুক্তি",
  "স্বাস্থ্য": "স্বাস্থ্য",
  "বিনোদন": "বিনোদন",
  "অপরাধ": "অপরাধ",
  "ধর্ম": "ধর্ম",
  "লাইফস্টাইল": "লাইফস্টাইল",
  "সংবাদ": "সংবাদ",
  "সর্বশেষ": "সর্বশেষ",
  fatickchari: "ফটিকছড়ি",
  chattogram: "চট্টগ্রাম",
  national: "জাতীয়",
  politics: "রাজনীতি",
  education: "শিক্ষা",
  sports: "খেলা",
  economy: "অর্থনীতি",
  business: "অর্থনীতি",
  international: "আন্তর্জাতিক",
  world: "আন্তর্জাতিক",
  opinion: "মতামত",
  news: "সংবাদ",
};

export function getCategorySlug(category?: string | null): string {
  const clean = String(category || "")
    .normalize("NFC")
    .trim();
  if (!clean) return "";
  const lower = clean.toLowerCase();
  if (CATEGORY_BANGLA_CANONICAL[clean]) {
    return CATEGORY_BANGLA_CANONICAL[clean];
  }
  if (CATEGORY_BANGLA_CANONICAL[lower]) {
    return CATEGORY_BANGLA_CANONICAL[lower];
  }
  const bnSlug = buildBanglaSeoSlug(clean, 3, 28);
  if (bnSlug) return bnSlug;
  if (CATEGORY_SLUG_MAP[clean]) {
    return CATEGORY_SLUG_MAP[clean];
  }
  return transliterateBanglaToSlug(clean, 24);
}

export function safeDecodeUriSegment(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function extractArticleIdFromInput(raw?: string | number | null): string | null {
  const input = String(raw ?? "").trim();
  if (!input) return null;

  let pathCandidate = input;
  if (/^https?:\/\//i.test(input) || input.startsWith("/") || input.includes("?")) {
    try {
      const parsed = new URL(input, "https://localhost");
      const queryId =
        parsed.searchParams.get("id") ||
        parsed.searchParams.get("p") ||
        parsed.searchParams.get("news");
      if (queryId && queryId.trim()) {
        pathCandidate = queryId.trim();
      } else {
        pathCandidate = parsed.pathname;
      }
    } catch {
      pathCandidate = input.split(/[?#]/)[0];
    }
  } else {
    pathCandidate = input.split(/[?#]/)[0];
  }

  const decoded = safeDecodeUriSegment(pathCandidate)
    .replace(/\.html?$/i, "")
    .replace(/\/+$/, "")
    .trim();

  if (!decoded) return null;

  // 1. Direct UUID match anywhere (supports legacy /news/<uuid>, /news/<uuid>/<slug>, /article/<uuid>)
  const uuidMatch = decoded.match(
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i
  );
  if (uuidMatch) {
    return uuidMatch[0].toLowerCase();
  }

  const segments = decoded.split("/").filter(Boolean);
  if (segments.length === 0) return null;

  const lastSeg = segments[segments.length - 1];

  // 2. Direct 22-char lossless Base62 UUID token (/news/<token>)
  if (/^[0-9A-Za-z]{22}$/.test(lastSeg)) {
    const decodedUuid = decodeBase62ToUuid(lastSeg);
    if (decodedUuid) return decodedUuid;
  }

  // 3. Premium slug + Base62 UUID token (/news/<cat>/<bangla-slug>-<22charToken> or legacy Banglish slug)
  const trailingB62Match = lastSeg.match(/-([0-9A-Za-z]{22})$/);
  if (trailingB62Match?.[1]) {
    const decodedUuid = decodeBase62ToUuid(trailingB62Match[1]);
    if (decodedUuid) return decodedUuid;
  }

  // 4. Local Express server article ID (e.g. headline-slug-art-1765432109876 or /news/art-1765...)
  const expressArtMatch = lastSeg.match(/(?:^|-)(art-\d{4,})$/);
  if (expressArtMatch?.[1]) {
    return expressArtMatch[1];
  }

  // 5. Numeric DB ID (e.g. /news/42 or /news/ফটিকছড়ি/বাংলা-শিরোনাম-42)
  if (/^\d{1,20}$/.test(lastSeg)) {
    return lastSeg;
  }
  const trailingNumMatch = lastSeg.match(/-(\d{1,20})$/);
  if (trailingNumMatch?.[1]) {
    return trailingNumMatch[1];
  }

  const routeIdx = segments.findIndex(
    (seg) => seg.toLowerCase() === "news" || seg.toLowerCase() === "article"
  );
  if (routeIdx >= 0 && routeIdx + 1 < segments.length) {
    const firstAfterRoute = segments[routeIdx + 1];
    if (/^\d{1,20}$/.test(firstAfterRoute)) {
      return firstAfterRoute;
    }
    const b62AfterRoute = decodeBase62ToUuid(firstAfterRoute);
    if (b62AfterRoute) return b62AfterRoute;
    return firstAfterRoute;
  }

  return segments[0];
}

export function buildArticlePermalinkPath(
  input: string | number | ArticlePermalinkTarget
): string {
  let rawId: string;
  let title = "";
  let category = "";

  if (typeof input === "object" && input !== null) {
    rawId = String(input.id ?? "").trim();
    title = String(input.title ?? "").trim();
    category = String(input.category ?? "").trim();
  } else {
    rawId = String(input ?? "").trim();
  }

  const cleanId = extractArticleIdFromInput(rawId) || rawId;
  if (!cleanId) return "/";

  const compactToken = isCanonicalUuid(cleanId)
    ? encodeUuidToBase62(cleanId) || cleanId
    : cleanId;

  const titleSlug =
    buildBanglaSeoSlug(title, 10, 84) || transliterateBanglaToSlug(title, 64);
  const catSlug = getCategorySlug(category);

  if (titleSlug && catSlug) {
    return `/news/${catSlug}/${titleSlug}-${compactToken}`;
  }
  if (titleSlug) {
    return `/news/${titleSlug}-${compactToken}`;
  }
  return `/news/${encodeURIComponent(compactToken)}`;
}
