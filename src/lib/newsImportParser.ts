export interface ParsedSmartNews {
  title: string;
  body: string;
  tags: string;
  hashtags: string[];
  categoryHint: string | null;
  firstUrl: string | null;
}

export interface CleanedNewsContent {
  title: string;
  body: string;
  tags: string;
  hashtags: string[];
  categoryHint: string | null;
}

const CATEGORY_KEYWORDS: Array<{ category: string; pattern: RegExp }> = [
  { category: "ফটিকছড়ি", pattern: /ফটিকছড়ি|ফটিকছড়ি|নাজিরহাট|ভুজপুর|নানুপুর|মাইজভান্ডার|fatickchari/i },
  { category: "চট্টগ্রাম", pattern: /চট্টগ্রাম|চট্টলা|chattogram|chittagong|কক্সবাজার|রাউজান|হাটহাজারী/i },
  { category: "খেলা", pattern: /ক্রিকেট|ফুটবল|বিশ্বকাপ|খেলা|টাইগার|ম্যাচ|গোল|উইকেট|বিপিএল|আইপিএল|sports|cricket|football/i },
  { category: "রাজনীতি", pattern: /নির্বাচন|বিএনপি|আওয়ামী|জামায়াত|সংসদ|রাজনীতি|প্রার্থী|সমাবেশ|দলীয়|politics/i },
  { category: "শিক্ষা", pattern: /পরীক্ষা|স্কুল|কলেজ|বিশ্ববিদ্যালয়|ভর্তি|শিক্ষার্থী|ফলাফল|এসএসসি|এইচএসসি|education/i },
  { category: "অর্থনীতি", pattern: /ব্যাংক|টাকা|ডলার|বাজার|দাম|বাণিজ্য|রপ্তানি|বাজেট|শেয়ার|economy|business/i },
  { category: "আন্তর্জাতিক", pattern: /যুক্তরাষ্ট্র|ভারত|পাকিস্তান|চীন|রাশিয়া|ইউক্রেন|ফিলিস্তিন|গাজা|জাতিসংঘ|ইসরায়েল|international|world/i },
  { category: "মতামত", pattern: /মতামত|কলাম|সম্পাদকীয়|বিশ্লেষণ|opinion/i },
];

const SEO_TOPIC_RULES: Array<{ tag: string; pattern: RegExp }> = [
  { tag: "#ফটিকছড়ি", pattern: /ফটিকছড়ি|ফটিকছড়ি|fatickchari/i },
  { tag: "#চট্টগ্রাম", pattern: /চট্টগ্রাম|চট্টলা|chattogram|chittagong/i },
  { tag: "#নাজিরহাট", pattern: /নাজিরহাট|nazirhat/i },
  { tag: "#ভুজপুর", pattern: /ভুজপুর|bhujpur/i },
  { tag: "#কাঞ্চননগর", pattern: /কাঞ্চননগর|kanchannagar/i },
  { tag: "#নানুপুর", pattern: /নানুপুর|nanupur/i },
  { tag: "#মাইজভান্ডার", pattern: /মাইজভান্ডার|maizbhandar/i },
  { tag: "#হাটহাজারী", pattern: /হাটহাজারী|hathazari/i },
  { tag: "#রাউজান", pattern: /রাউজান|raozan/i },
  { tag: "#বাংলাদেশ", pattern: /বাংলাদেশ|ঢাকা|জাতীয়|সরকার|bangladesh/i },
  { tag: "#দুর্ঘটনা", pattern: /দুর্ঘটনা|বিদ্যুৎস্পৃষ্ট|মৃত্যু|আহত|নিহত|অগ্নিকাণ্ড|আগুন/i },
  { tag: "#আইন_শৃঙ্খলা", pattern: /পুলিশ|থানা|ওসি|মামলা|গ্রেপ্তার|র‍্যাব|আদালত|অভিযান/i },
  { tag: "#খেলা", pattern: /ক্রিকেট|ফুটবল|খেলা|ম্যাচ|টুর্নামেন্ট|বিশ্বকাপ|বিপিএল/i },
  { tag: "#শিক্ষা", pattern: /স্কুল|কলেজ|মাদ্রাসা|বিশ্ববিদ্যালয়|শিক্ষা|পরীক্ষা|শিক্ষার্থী/i },
  { tag: "#রাজনীতি", pattern: /নির্বাচন|রাজনীতি|বিএনপি|জামায়াত|আওয়ামী|সমাবেশ|সংসদ/i },
  { tag: "#স্বাস্থ্য", pattern: /হাসপাতাল|চিকিৎসা|স্বাস্থ্য|ডাক্তার|ডেঙ্গু/i },
  { tag: "#কৃষি_ও_আবহাওয়া", pattern: /কৃষি|চাষ|বৃষ্টি|বন্যা|ঘূর্ণিঝড়|আবহাওয়া/i },
  { tag: "#অর্থনীতি", pattern: /ব্যাংক|টাকা|বাজার|দাম|বাণিজ্য|রপ্তানি|বাজেট/i },
  { tag: "#আন্তর্জাতিক", pattern: /যুক্তরাষ্ট্র|ভারত|পাকিস্তান|চীন|গাজা|জাতিসংঘ|আন্তর্জাতিক/i },
];

const NOISE_HASHTAG_RE =
  /^(?:reels?|reelsfb|reelsvideo|fbb?|viral(?:post)?|trending|trend|fyp|foryou(?:page)?|explore(?:page)?|video|videos|watch|shorts?|follow|like|share|subscribe|newsfeed)$/i;

function isCleanSeoHashtag(rawTag: string): boolean {
  const clean = String(rawTag || "").trim().replace(/^#+/, "");
  if (!clean || clean.length < 2 || clean.length > 48) return false;
  if (/^(?:[0-9]{1,5}|[0-9a-f]{6})$/i.test(clean)) return false;
  if (NOISE_HASHTAG_RE.test(clean)) return false;
  return true;
}

function sliceBanglaAtWordBoundary(text: string, maxLen = 115): string {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  const sub = clean.slice(0, maxLen);
  const lastSpace = sub.lastIndexOf(" ");
  return (lastSpace > 24 ? sub.slice(0, lastSpace) : sub).replace(/[|,:\-–—]+$/, "").trim();
}

const FB_METRIC_PREFIX_RE =
  /^(?:[\d.,০-৯]+\s*[KkMmBb]?\s*(?:টি\s*)?(?:ভিউ|দেখেছেন|প্রতিক্রিয়া|প্রতিক্রিয়া|রিঅ্যাক্ট|লাইক|মন্তব্য|কমেন্ট|শেয়ার|শেয়ার|ফলোয়ার|views?|reactions?|likes?|comments?|shares?|plays?)(?:\s*[·•,|/&-]\s*[\d.,০-৯]+\s*[KkMmBb]?\s*(?:টি\s*)?(?:ভিউ|দেখেছেন|প্রতিক্রিয়া|প্রতিক্রিয়া|রিঅ্যাক্ট|লাইক|মন্তব্য|কমেন্ট|শেয়ার|শেয়ার|ফলোয়ার|views?|reactions?|likes?|comments?|shares?|plays?))*)\s*[|•·\-–—:]\s*/iu;

const TRAILING_BRAND_SUFFIX_RE =
  /\s*[|\-–—]\s*(?:Facebook|ফেসবুক|Facebook Watch|Reels?|দৈনিক ফটিকছড়ি প্রবাহ|দৈনিক ফটিকছড়ি প্রবাহ|Dainik Fatickchari Probaho|Fatickchari Probaho|Prothom Alo|প্রথম আলো|Daily Star|The Daily Star|Jugantor|যুগান্তর|Kaler Kantho|কালের কণ্ঠ|Samakal|সমকাল|Ittefaq|ইত্তেফাক|bdnews24(?:\.com)?|Bangla Tribune|Somoy News|Jamuna TV)\s*$/iu;

const NOISE_ONLY_LINE_RE =
  /^(?:দৈনিক ফটিকছড়ি প্রবাহ|দৈনিক ফটিকছড়ি প্রবাহ|Dainik Fatickchari Probaho|Fatickchari Probaho|Facebook|ফেসবুক|See more\.?|See less\.?|আরও দেখুন\.?|আরও পড়ুন\.?|আরও পড়ুন\.?|বিস্তারিত দেখুন\.?|বিস্তারিত পড়ুন\.?|Follow|ফলো করুন|Like|Comment|Share|Send|Copy link|Log in|Sign up|Watch more|Most relevant|Top comments|All reactions:?|Active)$/iu;

const FB_TIMESTAMP_OR_UI_LINE_RE =
  /^(?:just now|এইমাত্র|yesterday(?:\s+at\s+[\d:]+\s*(?:am|pm)?)?|গতকাল(?:\s+[\d০-৯:]+)?|[\d০-৯]+\s*(?:sec|secs|second|seconds|min|mins|minute|minutes|hr|hrs|hour|hours|day|days|wk|wks|week|weeks|mo|mos|month|months|yr|yrs|year|years)(?:\s+ago)?|[\d০-৯]+\s*(?:সেকেন্ড|মিনিট|ঘণ্টা|ঘন্টা|দিন|সপ্তাহ|মাস|বছর)\s*(?:আগে|পূর্বে)|[\d০-৯]+\s*[smhdwy]|(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+[\d০-৯]{1,2}(?:,\s*[\d০-৯]{4})?(?:\s+at\s+[\d:]+\s*(?:am|pm)?)?|[\d০-৯]{1,2}\s+(?:january|february|march|april|may|june|july|august|september|october|november|december)(?:\s+[\d০-৯]{4})?(?:\s+at\s+[\d:]+\s*(?:am|pm)?)?|[\d.,০-৯]+\s*[KkMmBb]?\s*(?:টি\s*)?(?:ভিউ|দেখেছেন|প্রতিক্রিয়া|প্রতিক্রিয়া|রিঅ্যাক্ট|লাইক|মন্তব্য|কমেন্ট|শেয়ার|শেয়ার|views?|reactions?|likes?|comments?|shares?|plays?)|[\d.,০-৯]+[KkMm]?)$/iu;

const FB_LOGIN_BOILERPLATE_EXACT_RE =
  /^(?:log\s*in(?:\s+or\s+sign\s+up)?(?:\s+to\s+(?:view|facebook))?|log\s*into\s*facebook|facebook|facebook\s*[-–—|]\s*log\s*in.*|video|reels?|watch|error|redirecting\.{0,3})$/iu;

const FB_LOGIN_BOILERPLATE_SUB_RE =
  /(?:log\s*into\s*facebook\s+to\s+start\s+sharing|see\s+posts,\s*photos\s+and\s+more\s+on\s+facebook|log\s*in\s+or\s+sign\s+up\s+to\s+view|create\s+an\s+account\s+or\s+log\s*into\s+facebook|connect\s+with\s+friends\s+and\s+the\s+world\s+around\s+you\s+on\s+facebook|you\s+must\s+log\s*in\s+to\s+continue|this\s+(?:content|video|facebook\s+post)\s+isn['’]?t\s+available|this\s+facebook\s+post\s+is\s+no\s+longer\s+available|facebook-এ\s*লগ\s*ইন\s*করুন|ফেসবুকে\s*লগ\s*ইন\s*করুন|বন্ধু,\s*পরিবার\s*(?:এবং|ও)\s*পরিচিত\s*ব্যক্তিদের\s*সাথে\s*যোগাযোগ|যোগাযোগ\s*এবং\s*শে(?:য়|\u09DF)ার\s*করা\s*শুরু\s*করতে|facebook-এ\s*পোস্ট,\s*ফটো|দেখার\s*জন্য\s*লগ\s*ইন\s*করুন|আরও\s*দেখতে\s*লগ\s*ইন\s*করুন|অ্যাকাউন্ট\s*তৈরি\s*করুন\s*বা\s*facebook|আপনার\s*facebook\s*অ্যাকাউন্ট|ব্রাউজারটি\s*সমর্থিত\s*ন(?:য়|\u09DF))/iu;

const SYSTEM_IMPORT_NOTICE_RE =
  /(?:facebook\s*এই\s*লিংকে\s*লগ-?ইন\s*পেজ\s*দেখি(?:য়|\u09DF)েছে|নিরাপত্তা\s*সীমা\)|facebook\s*নিরাপত্তা\s*কারণে\s*সরাসরি\s*লিংক|পোস্টের\s*মূল\s*লেখাটি\s*কপি\s*করে\s*এই\s*বক্সে\s*পেস্ট\s*করুন|পোস্টের\s*লেখাটি\s*কপি\s*করে\s*(?:এই\s*বক্সে|এখানে)\s*পেস্ট\s*করুন|শিরোনাম,\s*খবর\s*ও\s*হ্যাশট্যাগ\s*(?:অটো\s*)?বসে\s*যাবে|শিরোনাম,\s*ছবি\s*ও\s*হ্যাশট্যাগ\s*বসেছে|facebook\s*পুরো\s*বিস্তারিত\s*দে(?:য়|\u09DF)নি|পোস্টের\s*লেখা\s*গুছি(?:য়|\u09DF)ে\s*শিরোনাম|লিংক\s*থেকে\s*অপ্র(?:য়|\u09DF)োজনী(?:য়|\u09DF)\s*লেখা\s*বাদ\s*দি(?:য়|\u09DF)ে|এটি\s*facebook-এর\s*লগ-?ইন\s*লেখা|এটি\s*আমাদের\s*সিস্টেমের\s*(?:বার্তা|নির্দেশনা)|অননুমোদিত\s*অনুরোধ।\s*দয়া\s*করে\s*অ্যাডমিন|সেশনের\s*মেয়াদ\s*শেষ\s*হয়েছে।\s*আবার\s*লগইন|লিংকটি\s*লোড\s*করা\s*যা(?:য়|\u09DF)নি।\s*পোস্টের\s*লেখাটি)/iu;

export function isSystemImportNotice(text: string): boolean {
  const t = String(text || "").normalize("NFC").replace(/\s+/g, " ").trim();
  if (!t) return false;
  return SYSTEM_IMPORT_NOTICE_RE.test(t);
}

export function isFacebookLoginBoilerplate(text: string): boolean {
  const t = String(text || "").normalize("NFC").replace(/\s+/g, " ").trim();
  if (!t) return false;
  return (
    FB_LOGIN_BOILERPLATE_EXACT_RE.test(t) ||
    FB_LOGIN_BOILERPLATE_SUB_RE.test(t) ||
    SYSTEM_IMPORT_NOTICE_RE.test(t)
  );
}

export function detectCategoryFromText(text: string, allowedCategories: string[]): string | null {
  const hay = String(text || "");
  if (!hay.trim()) return null;

  for (const rule of CATEGORY_KEYWORDS) {
    if (rule.pattern.test(hay)) {
      const matched = allowedCategories.find((c) => c === rule.category);
      if (matched) return matched;
    }
  }
  return null;
}

export function isSingleHttpUrl(raw: string): boolean {
  const trimmed = String(raw || "")
    .replace(/[\u200B-\u200F\uFEFF]/g, "")
    .trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  return /^https?:\/\/[^\s]+$/i.test(trimmed);
}

export function isFacebookUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    const host = u.hostname.toLowerCase();
    return (
      host === "facebook.com" ||
      host.endsWith(".facebook.com") ||
      host === "fb.com" ||
      host.endsWith(".fb.com") ||
      host === "fb.watch"
    );
  } catch {
    return false;
  }
}

export function extractHashtagsFromText(text: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  const matches = String(text || "").matchAll(/#([\p{L}\p{M}\p{N}_]{1,60})/gu);
  for (const m of matches) {
    const rawTag = m[1]?.trim();
    if (!rawTag || !isCleanSeoHashtag(rawTag)) continue;
    const normalized = `#${rawTag}`;
    const key = normalized.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(normalized);
    }
  }
  return result;
}

export function parseHashtagTokens(raw?: string | null): string[] {
  const value = String(raw || "").trim();
  if (!value) return [];

  const seen = new Set<string>();
  const result: string[] = [];
  const parts = value
    .split(/[\n,]+|(?=#)/)
    .map((item) => item.trim().replace(/^#+/, "").replace(/\s+/g, " "))
    .filter(Boolean);

  for (const part of parts) {
    // Handle space-separated tokens when they don't start with #
    const subParts = part.includes(" ") && value.includes("#") ? part.split(/\s+/) : [part];
    for (const sub of subParts) {
      const clean = sub.replace(/^#+/, "").trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        result.push(clean);
      }
    }
  }
  return result;
}

export function formatHashtagsString(tags: string[]): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of tags) {
    const clean = String(item || "").trim().replace(/^#+/, "");
    if (!clean) continue;
    const formatted = `#${clean}`;
    const key = formatted.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(formatted);
    }
  }
  return out.join(" ");
}

export function suggestSeoHashtags(params: {
  title?: string;
  body?: string;
  category?: string;
  existingTags?: string;
}): string {
  const existing = parseHashtagTokens(params.existingTags)
    .filter((t) => isCleanSeoHashtag(t))
    .map((t) => `#${t.replace(/\s+/g, "_")}`);
  const seen = new Set(existing.map((t) => t.toLowerCase()));
  const out = [...existing];

  const hay = `${params.title || ""}\n${params.body || ""}\n${params.category || ""}`;

  if (params.category && params.category.trim()) {
    const catTag = `#${params.category.trim().replace(/\s+/g, "_")}`;
    if (!seen.has(catTag.toLowerCase())) {
      seen.add(catTag.toLowerCase());
      out.push(catTag);
    }
  }

  for (const rule of SEO_TOPIC_RULES) {
    if (out.length >= 6) break;
    if (rule.pattern.test(hay) && !seen.has(rule.tag.toLowerCase())) {
      seen.add(rule.tag.toLowerCase());
      out.push(rule.tag);
    }
  }

  for (const fallback of ["#ফটিকছড়ি", "#চট্টগ্রাম", "#বাংলাদেশ", "#সর্বশেষ_সংবাদ"]) {
    if (out.length >= 5) break;
    if (!seen.has(fallback.toLowerCase())) {
      seen.add(fallback.toLowerCase());
      out.push(fallback);
    }
  }

  return out.join(" ");
}

function stripNoiseFromBlock(raw: string): string {
  let text = String(raw || "")
    .replace(/\r\n/g, "\n")
    .replace(/[\u200B\u200E\u200F\uFEFF]/g, "")
    .trim();

  for (let i = 0; i < 3; i++) {
    const next = text.replace(FB_METRIC_PREFIX_RE, "").trim();
    if (next === text) break;
    text = next;
  }

  text = text.replace(TRAILING_BRAND_SUFFIX_RE, "").trim();

  const rawLines = text.split("\n");
  const cleanLines: string[] = [];

  for (let line of rawLines) {
    line = line.trim();
    if (!line) continue;

    for (let i = 0; i < 2; i++) {
      const next = line.replace(FB_METRIC_PREFIX_RE, "").trim();
      if (next === line) break;
      line = next;
    }

    line = line
      .replace(TRAILING_BRAND_SUFFIX_RE, "")
      // Strip inline hashtags so they go cleanly to the SEO hashtag box instead of cluttering text
      .replace(/#[\p{L}\p{M}\p{N}_]{1,60}/gu, " ")
      .replace(/\s*(?:See more|See less|আরও দেখুন|আরও পড়ুন|আরও পড়ুন)\s*$/iu, "")
      .replace(/^\s*(?:বিস্তারিত|খবর|সংবাদ)\s*[:：\-–—]\s*/iu, "")
      .replace(/\s*[|•·]+\s*$/g, "")
      .replace(/^\s*[|•·]+\s*/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();

    if (!line) continue;
    if (NOISE_ONLY_LINE_RE.test(line)) continue;
    if (FB_TIMESTAMP_OR_UI_LINE_RE.test(line)) continue;
    if (/^https?:\/\/(?:www\.|m\.|l\.)?(?:facebook\.com|fb\.watch|fb\.com)\/\S+$/i.test(line)) {
      continue;
    }
    if (/^[|\-–—·•.,:;!?*#\s]+$/u.test(line)) continue;

    cleanLines.push(line);
  }

  return cleanLines.join("\n").trim();
}

export function cleanImportedNewsContent(params: {
  rawTitle?: string;
  rawBody?: string;
  allowedCategories?: string[];
}): CleanedNewsContent {
  const allowed = params.allowedCategories || [];
  const rawTitle = String(params.rawTitle || "");
  const rawBody = String(params.rawBody || "");

  const hashtags = extractHashtagsFromText(`${rawTitle}\n${rawBody}`);
  const cleanedTitleBlock = stripNoiseFromBlock(rawTitle);
  const cleanedBodyBlock = stripNoiseFromBlock(rawBody);

  const titleLines = cleanedTitleBlock
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const bodyLines = cleanedBodyBlock
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  let headline = "";
  const extraBodyLines: string[] = [];

  if (titleLines.length > 0) {
    const first = titleLines[0]
      .replace(/^(?:🔴|⚡|🚨|📢|📰|📌|✅|▶️|👉|▪️|•|\*|-)+\s*/u, "")
      .trim();

    if (first.length <= 150) {
      headline = first;
      extraBodyLines.push(...titleLines.slice(1));
    } else {
      const sentenceMatch = first.match(/^(.{18,140}?[।?!.])\s+([\s\S]+)$/);
      if (sentenceMatch) {
        headline = sentenceMatch[1].trim();
        extraBodyLines.push(sentenceMatch[2].trim(), ...titleLines.slice(1));
      } else {
        headline = sliceBanglaAtWordBoundary(first, 115);
        extraBodyLines.push(first, ...titleLines.slice(1));
      }
    }
  } else if (bodyLines.length > 0) {
    const first = bodyLines[0]
      .replace(/^(?:🔴|⚡|🚨|📢|📰|📌|✅|▶️|👉|▪️|•|\*|-)+\s*/u, "")
      .trim();

    if (first.length <= 150) {
      headline = first;
    } else {
      const sentenceMatch = first.match(/^(.{18,140}?[।?!.])\s+([\s\S]+)$/);
      headline = sentenceMatch ? sentenceMatch[1].trim() : sliceBanglaAtWordBoundary(first, 115);
    }
  }

  const normalizeCompare = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();
  const headlineKey = normalizeCompare(headline);

  let finalParagraphs = [...bodyLines];
  if (finalParagraphs.length === 0 && extraBodyLines.length > 0) {
    finalParagraphs = [...extraBodyLines];
  } else if (extraBodyLines.length > 0) {
    const existingSet = new Set(finalParagraphs.map(normalizeCompare));
    for (const extra of extraBodyLines) {
      const extraKey = normalizeCompare(extra);
      if (!extraKey || extraKey === headlineKey || existingSet.has(extraKey)) continue;
      if (finalParagraphs.some((p) => normalizeCompare(p).includes(extraKey))) continue;
      finalParagraphs.push(extra);
      existingSet.add(extraKey);
    }
  }

  if (finalParagraphs.length > 1 && headlineKey && normalizeCompare(finalParagraphs[0]) === headlineKey) {
    finalParagraphs = finalParagraphs.slice(1);
  }

  const finalBody = finalParagraphs.length > 0 ? finalParagraphs.join("\n\n") : headline;
  const categoryHint = detectCategoryFromText(
    `${headline}\n${finalBody}\n${hashtags.join(" ")}`,
    allowed
  );

  const tags = suggestSeoHashtags({
    title: headline,
    body: finalBody,
    category: categoryHint || undefined,
    existingTags: formatHashtagsString(hashtags),
  });

  return {
    title: headline,
    body: finalBody,
    tags,
    hashtags: parseHashtagTokens(tags).map((t) => `#${t}`),
    categoryHint,
  };
}

export function parsePastedNewsText(
  rawText: string,
  allowedCategories: string[] = []
): ParsedSmartNews {
  const normalized = String(rawText || "")
    .replace(/\r\n/g, "\n")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .trim();

  const urlMatch = normalized.match(/https?:\/\/[^\s<>()]+/i);
  const firstUrl = urlMatch ? urlMatch[0] : null;

  const hashtags = extractHashtagsFromText(normalized);
  const cleanedText = stripNoiseFromBlock(normalized);
  const lines = cleanedText
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => Boolean(line) && !/^https?:\/\/\S+$/i.test(line));

  let title = "";
  let bodyLines: string[] = [];

  if (lines.length > 0) {
    const first = lines[0]
      .replace(/^(?:🔴|⚡|🚨|📢|📰|📌|✅|▶️|👉|▪️|•|\*|-)+\s*/u, "")
      .trim();

    if (first.length <= 150) {
      title = first;
      bodyLines = lines.slice(1);
    } else {
      const sentenceMatch = first.match(/^(.{18,140}?[।?!.])\s+([\s\S]+)$/);
      if (sentenceMatch) {
        title = sentenceMatch[1].trim();
        bodyLines = [sentenceMatch[2].trim(), ...lines.slice(1)];
      } else {
        title = sliceBanglaAtWordBoundary(first, 115);
        bodyLines = [first, ...lines.slice(1)];
      }
    }
  }

  const body = bodyLines.length > 0 ? bodyLines.join("\n\n") : title;
  const categoryHint = detectCategoryFromText(
    `${title}\n${body}\n${hashtags.join(" ")}`,
    allowedCategories
  );
  const tags =
    title || body || hashtags.length > 0
      ? suggestSeoHashtags({
          title,
          body,
          category: categoryHint || undefined,
          existingTags: formatHashtagsString(hashtags),
        })
      : "";

  return {
    title,
    body,
    tags,
    hashtags: tags ? parseHashtagTokens(tags).map((t) => `#${t}`) : hashtags,
    categoryHint,
    firstUrl,
  };
}

export interface BulkPageParsedPost {
  externalId: string;
  title: string;
  body: string;
  tags: string;
  categoryHint: string | null;
  imageUrl: string | null;
  sourceUrl: string | null;
  publishedAt: string | null;
}

const FB_FEED_PAGE_HEADER_RE =
  /^(?:দৈনিক ফটিকছড়ি প্রবাহ|দৈনিক ফটিকছড়ি প্রবাহ|Dainik Fatickchari Probaho|Fatickchari Probaho)\s*(?:·.*)?$/iu;

const FB_FEED_UI_NOISE_RE =
  /^(?:home|posts|about|mentions|reviews|followers|photos|videos|reels|events|more|intro|details|see all|see more|see less|আরও দেখুন|আরও পড়ুন|আরও পড়ুন|page\s*·.*|.*followers?.*following|.*\btalking about this\b.*|write a comment\.{0,3}|মন্তব্য লিখুন\.{0,3}|view more comments.*|view \d+ more comments.*|most relevant|newest|all comments|create new account|forgot password\??|meta ©.*|privacy\s*·\s*terms.*|sponsored|suggested for you|live|reels and short videos|not yet rated.*|always open|message|whatsapp|send message|call now|learn more|follow|following|liked|invite friends)$/iu;

const FB_FEED_ACTION_WORD_RE =
  /^(?:like|comment|share|send|copy link|লাইক|মন্তব্য|শেয়ার|শেয়ার)$/iu;

export function parseBulkFacebookFeedText(
  rawText: string,
  allowedCategories: string[] = []
): BulkPageParsedPost[] {
  const normalized = String(rawText || "")
    .replace(/\r\n/g, "\n")
    .replace(/[\u200B\u200E\u200F\uFEFF]/g, "")
    .trim();
  if (!normalized) return [];

  const lines = normalized.split("\n").map((l) => l.trim());
  const chunks: string[][] = [];
  let current: string[] = [];

  const flushChunk = () => {
    const cleanedLines = current.filter(Boolean);
    if (cleanedLines.length > 0) {
      chunks.push(cleanedLines);
    }
    current = [];
  };

  let consecutiveActions = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;

    // Explicit separator lines
    if (/^(?:[-=*_]{3,})$/.test(line)) {
      flushChunk();
      consecutiveActions = 0;
      continue;
    }

    // Page name header marks the start of a new post if current chunk already has real content
    if (FB_FEED_PAGE_HEADER_RE.test(line)) {
      if (current.join(" ").length >= 45) {
        flushChunk();
      }
      consecutiveActions = 0;
      continue;
    }

    // Action bar cluster (Like / Comment / Share) ends a post
    if (FB_FEED_ACTION_WORD_RE.test(line)) {
      consecutiveActions += 1;
      if (consecutiveActions >= 2 && current.join(" ").length >= 45) {
        flushChunk();
        consecutiveActions = 0;
      }
      continue;
    }
    consecutiveActions = 0;

    // Strip sidebar / feed navigation / reaction count chrome
    if (FB_FEED_UI_NOISE_RE.test(line)) continue;
    if (FB_TIMESTAMP_OR_UI_LINE_RE.test(line)) {
      const looksLikeTimeLine = /(?:ago|yesterday|just now|এইমাত্র|গতকাল|আগে|পূর্বে|january|february|march|april|may|june|july|august|september|october|november|december|\d+\s*[smhdwy]$)/i.test(
        line
      );
      if (looksLikeTimeLine && current.join(" ").length >= 60) {
        flushChunk();
      }
      continue;
    }
    if (isFacebookLoginBoilerplate(line) || isSystemImportNotice(line)) continue;
    if (/^https?:\/\/(?:www\.|m\.|mbasic\.|l\.)?(?:facebook\.com|fb\.watch|fb\.com)\/\S+$/i.test(line)) {
      continue;
    }

    current.push(line);
  }
  flushChunk();

  const seenTitles = new Set<string>();
  const results: BulkPageParsedPost[] = [];

  for (let idx = 0; idx < chunks.length; idx++) {
    const chunkText = chunks[idx].join("\n").trim();
    if (chunkText.length < 30) continue;

    const cleaned = cleanImportedNewsContent({
      rawTitle: chunkText,
      rawBody: chunkText,
      allowedCategories,
    });

    if (!cleaned.title || cleaned.title.length < 10) continue;
    if (!cleaned.body || cleaned.body.length < 18) continue;

    const key = cleaned.title.replace(/\s+/g, " ").trim().toLowerCase();
    if (seenTitles.has(key)) continue;
    seenTitles.add(key);

    results.push({
      externalId: `bulk-${idx}-${key.slice(0, 24)}`,
      title: cleaned.title,
      body: cleaned.body,
      tags: cleaned.tags,
      categoryHint: cleaned.categoryHint,
      imageUrl: null,
      sourceUrl: null,
      publishedAt: null,
    });
  }

  return results;
}

