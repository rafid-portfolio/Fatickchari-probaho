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
  { tag: "#চট্টগ্রাম", pattern: /চট্টগ্রাম|chattogram|chittagong/i },
  { tag: "#নাজিরহাট", pattern: /নাজিরহাট|nazirhat/i },
  { tag: "#ভুজপুর", pattern: /ভুজপুর|bhujpur/i },
  { tag: "#মাইজভান্ডার", pattern: /মাইজভান্ডার|maizbhandar/i },
  { tag: "#হাটহাজারী", pattern: /হাটহাজারী|hathazari/i },
  { tag: "#বাংলাদেশ", pattern: /বাংলাদেশ|ঢাকা|জাতীয়|সরকার|bangladesh/i },
  { tag: "#খেলা", pattern: /ক্রিকেট|ফুটবল|খেলা|ম্যাচ|টুর্নামেন্ট/i },
  { tag: "#শিক্ষা", pattern: /স্কুল|কলেজ|মাদ্রাসা|শিক্ষা|পরীক্ষা/i },
  { tag: "#রাজনীতি", pattern: /নির্বাচন|রাজনীতি|বিএনপি|জামায়াত|সমাবেশ/i },
];

const FB_METRIC_PREFIX_RE =
  /^(?:[\d.,০-৯]+\s*[KkMmBb]?\s*(?:টি\s*)?(?:ভিউ|দেখেছেন|প্রতিক্রিয়া|প্রতিক্রিয়া|রিঅ্যাক্ট|লাইক|মন্তব্য|কমেন্ট|শেয়ার|শেয়ার|ফলোয়ার|views?|reactions?|likes?|comments?|shares?|plays?)(?:\s*[·•,|/&-]\s*[\d.,০-৯]+\s*[KkMmBb]?\s*(?:টি\s*)?(?:ভিউ|দেখেছেন|প্রতিক্রিয়া|প্রতিক্রিয়া|রিঅ্যাক্ট|লাইক|মন্তব্য|কমেন্ট|শেয়ার|শেয়ার|ফলোয়ার|views?|reactions?|likes?|comments?|shares?|plays?))*)\s*[|•·\-–—:]\s*/iu;

const TRAILING_BRAND_SUFFIX_RE =
  /\s*[|\-–—]\s*(?:Facebook|ফেসবুক|Facebook Watch|Reels?|দৈনিক ফটিকছড়ি প্রবাহ|দৈনিক ফটিকছড়ি প্রবাহ|Dainik Fatickchari Probaho|Fatickchari Probaho|Prothom Alo|প্রথম আলো|Daily Star|The Daily Star|Jugantor|যুগান্তর|Kaler Kantho|কালের কণ্ঠ|Samakal|সমকাল|Ittefaq|ইত্তেফাক|bdnews24(?:\.com)?|Bangla Tribune|Somoy News|Jamuna TV)\s*$/iu;

const NOISE_ONLY_LINE_RE =
  /^(?:দৈনিক ফটিকছড়ি প্রবাহ|দৈনিক ফটিকছড়ি প্রবাহ|Dainik Fatickchari Probaho|Fatickchari Probaho|Facebook|ফেসবুক|See more\.?|See less\.?|আরও দেখুন\.?|আরও পড়ুন\.?|আরও পড়ুন\.?|বিস্তারিত দেখুন\.?|বিস্তারিত পড়ুন\.?|Follow|ফলো করুন|Like|Comment|Share|Log in|Sign up|Watch more)$/iu;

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
    if (!rawTag) continue;
    // Skip pure numeric IDs or 6-char hex color codes
    if (/^(?:[0-9]{1,5}|[0-9a-f]{6})$/i.test(rawTag)) continue;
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
  const existing = parseHashtagTokens(params.existingTags).map((t) => `#${t}`);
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

  for (const fallback of ["#ফটিকছড়ি", "#চট্টগ্রাম", "#সর্বশেষ_সংবাদ"]) {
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
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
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
      .replace(/\s*[|•·]+\s*$/g, "")
      .replace(/^\s*[|•·]+\s*/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();

    if (!line) continue;
    if (NOISE_ONLY_LINE_RE.test(line)) continue;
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
        headline = `${first.slice(0, 110).trim()}...`;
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
      headline = sentenceMatch ? sentenceMatch[1].trim() : `${first.slice(0, 110).trim()}...`;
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
      if (!existingSet.has(normalizeCompare(extra)) && normalizeCompare(extra) !== headlineKey) {
        finalParagraphs.push(extra);
      }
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

  const tags =
    hashtags.length > 0
      ? formatHashtagsString(hashtags)
      : suggestSeoHashtags({
          title: headline,
          body: finalBody,
          category: categoryHint || undefined,
        });

  return {
    title: headline,
    body: finalBody,
    tags,
    hashtags,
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
        title = `${first.slice(0, 110).trim()}...`;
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
    hashtags.length > 0
      ? formatHashtagsString(hashtags)
      : title || body
      ? suggestSeoHashtags({
          title,
          body,
          category: categoryHint || undefined,
        })
      : "";

  return {
    title,
    body,
    tags,
    hashtags,
    categoryHint,
    firstUrl,
  };
}
