interface VercelReq {
  method?: string;
  body?: unknown;
}

interface VercelRes {
  status: (code: number) => VercelRes;
  setHeader: (name: string, value: string) => void;
  json: (data: unknown) => void;
}

function isBlockedPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localhost")
  ) {
    return true;
  }
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  if (/^(fc|fd|fe80):/i.test(host)) return true;
  return false;
}

function isFacebookHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === "facebook.com" ||
    h.endsWith(".facebook.com") ||
    h === "fb.com" ||
    h.endsWith(".fb.com") ||
    h === "fb.watch"
  );
}

function normalizeTargetUrl(rawUrl: string): URL {
  let u = new URL(rawUrl.replace(/[\u200B-\u200F\uFEFF]/g, "").trim());
  const h = u.hostname.toLowerCase();

  // Unwrap Facebook outbound redirector l.facebook.com/l.php?u=...
  if ((h === "l.facebook.com" || h === "lm.facebook.com") && u.searchParams.get("u")) {
    try {
      const unwrapped = new URL(u.searchParams.get("u")!);
      if (unwrapped.protocol === "http:" || unwrapped.protocol === "https:") {
        u = unwrapped;
      }
    } catch {
      // Keep original if malformed
    }
  }

  // Upgrade mobile/basic Facebook links to www.facebook.com to minimize login-wall redirects
  const normHost = u.hostname.toLowerCase();
  if (
    normHost === "m.facebook.com" ||
    normHost === "mobile.facebook.com" ||
    normHost === "mbasic.facebook.com" ||
    normHost === "web.facebook.com" ||
    normHost === "touch.facebook.com"
  ) {
    u.hostname = "www.facebook.com";
  }

  return u;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function stripHtmlTags(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
  );
}

function extractMetaContent(html: string, keys: string[]): string {
  for (const key of keys) {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const patterns = [
      new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']*)["'][^>]*>`, "i"),
      new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${escaped}["'][^>]*>`, "i"),
    ];
    for (const re of patterns) {
      const m = html.match(re);
      if (m && m[1] && m[1].trim()) {
        return decodeHtmlEntities(m[1].trim());
      }
    }
  }
  return "";
}

function extractJsonLdNews(html: string): { title?: string; body?: string; image?: string } {
  const matches = html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const m of matches) {
    try {
      const raw = JSON.parse(m[1].trim());
      const items = Array.isArray(raw) ? raw : Array.isArray(raw?.["@graph"]) ? raw["@graph"] : [raw];
      for (const item of items) {
        if (!item || typeof item !== "object") continue;
        const typeStr = String(item["@type"] || "");
        if (/NewsArticle|Article|BlogPosting|ReportageNewsArticle/i.test(typeStr)) {
          const title = typeof item.headline === "string" ? decodeHtmlEntities(item.headline.trim()) : "";
          const body = typeof item.articleBody === "string" ? decodeHtmlEntities(item.articleBody.trim()) : "";
          let image = "";
          if (typeof item.image === "string") image = item.image;
          else if (Array.isArray(item.image) && typeof item.image[0] === "string") image = item.image[0];
          else if (item.image && typeof item.image.url === "string") image = item.image.url;
          if (title || body) return { title, body, image };
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return {};
}

function extractFacebookEmbeddedPost(html: string): { text: string; image: string } {
  let bestText = "";
  let bestImage = "";

  // Check JSON-encoded message/story blocks Facebook embeds in public SSR HTML
  const textPatterns = [
    /"comet_sections"[\s\S]{0,600}?"message"\s*:\s*\{"(?:__typename"[^}]*,)?\s*"text"\s*:\s*"((?:\\.|[^"\\]){12,6000})"/i,
    /"creation_story"[\s\S]{0,600}?"message"\s*:\s*\{"text"\s*:\s*"((?:\\.|[^"\\]){12,6000})"/i,
    /"message"\s*:\s*\{"text"\s*:\s*"((?:\\.|[^"\\]){15,6000})"/i,
  ];
  for (const re of textPatterns) {
    const m = html.match(re);
    if (m && m[1]) {
      try {
        const decoded = JSON.parse(`"${m[1]}"`) as string;
        if (decoded && decoded.trim().length > bestText.length) {
          bestText = decoded.trim();
        }
      } catch {
        // Ignore decode failure
      }
    }
  }

  const imgPatterns = [
    /"preferred_thumbnail"\s*:\s*\{"image"\s*:\s*\{"uri"\s*:\s*"((?:\\.|[^"\\]){10,1200})"/i,
    /"photo_image"\s*:\s*\{"uri"\s*:\s*"((?:\\.|[^"\\]){10,1200})"/i,
    /"full_picture"\s*:\s*"((?:\\.|[^"\\]){10,1200})"/i,
  ];
  for (const re of imgPatterns) {
    const m = html.match(re);
    if (m && m[1]) {
      try {
        const decoded = JSON.parse(`"${m[1]}"`) as string;
        if (decoded && /^https?:\/\//i.test(decoded)) {
          bestImage = decoded;
          break;
        }
      } catch {
        // Ignore decode failure
      }
    }
  }

  return { text: bestText, image: bestImage };
}

function extractArticleParagraphs(html: string): string {
  const articleMatch = html.match(/<article[\s\S]*?<\/article>/i);
  const scope = articleMatch ? articleMatch[0] : html;
  const paragraphs: string[] = [];
  const pMatches = scope.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi);
  for (const m of pMatches) {
    const clean = stripHtmlTags(m[1]);
    if (clean.length >= 35 && !/cookie|privacy|subscribe|copyright|সর্বস্বত্ব/i.test(clean)) {
      paragraphs.push(clean);
    }
    if (paragraphs.length >= 25) break;
  }
  return paragraphs.join("\n\n");
}

function resolveUrlMaybe(candidate: string, base: string): string | null {
  const val = String(candidate || "").trim();
  if (!val) return null;
  try {
    const u = new URL(val, base);
    if (u.protocol === "https:" || u.protocol === "http:") {
      return u.toString();
    }
    return null;
  } catch {
    return null;
  }
}

const FB_METRIC_PREFIX_RE =
  /^(?:[\d.,০-৯]+\s*[KkMmBb]?\s*(?:টি\s*)?(?:ভিউ|দেখেছেন|প্রতিক্রিয়া|প্রতিক্রিয়া|রিঅ্যাক্ট|লাইক|মন্তব্য|কমেন্ট|শেয়ার|শেয়ার|ফলোয়ার|views?|reactions?|likes?|comments?|shares?|plays?)(?:\s*[·•,|/&-]\s*[\d.,০-৯]+\s*[KkMmBb]?\s*(?:টি\s*)?(?:ভিউ|দেখেছেন|প্রতিক্রিয়া|প্রতিক্রিয়া|রিঅ্যাক্ট|লাইক|মন্তব্য|কমেন্ট|শেয়ার|শেয়ার|ফলোয়ার|views?|reactions?|likes?|comments?|shares?|plays?))*)\s*[|•·\-–—:]\s*/iu;

const TRAILING_BRAND_SUFFIX_RE =
  /\s*[|\-–—]\s*(?:Facebook|ফেসবুক|Facebook Watch|Reels?|দৈনিক ফটিকছড়ি প্রবাহ|দৈনিক ফটিকছড়ি প্রবাহ|Dainik Fatickchari Probaho|Fatickchari Probaho|Prothom Alo|প্রথম আলো|Daily Star|The Daily Star|Jugantor|যুগান্তর|Kaler Kantho|কালের কণ্ঠ|Samakal|সমকাল|Ittefaq|ইত্তেফাক|bdnews24(?:\.com)?|Bangla Tribune|Somoy News|Jamuna TV)\s*$/iu;

const NOISE_ONLY_LINE_RE =
  /^(?:দৈনিক ফটিকছড়ি প্রবাহ|দৈনিক ফটিকছড়ি প্রবাহ|Dainik Fatickchari Probaho|Fatickchari Probaho|Facebook|ফেসবুক|See more\.?|See less\.?|আরও দেখুন\.?|আরও পড়ুন\.?|আরও পড়ুন\.?|বিস্তারিত দেখুন\.?|বিস্তারিত পড়ুন\.?|Follow|ফলো করুন|Like|Comment|Share|Log in|Sign up|Watch more)$/iu;

const FB_LOGIN_BOILERPLATE_RE =
  /^(?:log\s*in(?:\s+or\s+sign\s+up)?(?:\s+to\s+(?:view|facebook))?|log\s*into\s*facebook|facebook|video|reels?|error|redirecting\.{0,3}|see posts, photos and more on facebook\.?|you must log in to continue\.?|this content isn['’]?t available.*|this video isn['’]?t available.*|দেখার জন্য লগ ইন করুন.*|facebook-এ লগ ইন করুন.*|facebook-এ পোস্ট, ফটো.*|আপনার Facebook অ্যাকাউন্ট.*|আরও দেখতে লগ ইন করুন.*)$/iu;

function isFacebookBoilerplateText(text: string): boolean {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  if (!t) return true;
  return FB_LOGIN_BOILERPLATE_RE.test(t);
}

function extractHashtagsServer(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const matches = String(text || "").matchAll(/#([\p{L}\p{M}\p{N}_]{1,60})/gu);
  for (const m of matches) {
    const rawTag = m[1]?.trim();
    if (!rawTag || /^(?:[0-9]{1,5}|[0-9a-f]{6})$/i.test(rawTag)) continue;
    const tag = `#${rawTag}`;
    const key = tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(tag);
    }
  }
  return out;
}

function stripNoiseServer(raw: string): string {
  let text = String(raw || "")
    .replace(/\r\n/g, "\n")
    .replace(/[\u200B-\u200F\uFEFF]/g, "")
    .trim();

  for (let i = 0; i < 3; i++) {
    const next = text.replace(FB_METRIC_PREFIX_RE, "").trim();
    if (next === text) break;
    text = next;
  }

  text = text.replace(TRAILING_BRAND_SUFFIX_RE, "").trim();

  const cleanLines: string[] = [];
  for (let line of text.split("\n")) {
    line = line.trim();
    if (!line) continue;

    for (let i = 0; i < 2; i++) {
      const next = line.replace(FB_METRIC_PREFIX_RE, "").trim();
      if (next === line) break;
      line = next;
    }

    line = line
      .replace(TRAILING_BRAND_SUFFIX_RE, "")
      .replace(/#[\p{L}\p{M}\p{N}_]{1,60}/gu, " ")
      .replace(/\s*[|•·]+\s*$/g, "")
      .replace(/^\s*[|•·]+\s*/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();

    if (!line) continue;
    if (NOISE_ONLY_LINE_RE.test(line)) continue;
    if (/^[|\-–—·•.,:;!?*#\s]+$/u.test(line)) continue;
    cleanLines.push(line);
  }

  return cleanLines.join("\n").trim();
}

function cleanImportedServerPayload(rawTitle: string, rawBody: string): {
  title: string;
  body: string;
  tags: string;
} {
  const hashtags = extractHashtagsServer(`${rawTitle}\n${rawBody}`);
  const titleLines = stripNoiseServer(rawTitle)
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const bodyLines = stripNoiseServer(rawBody)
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
    const first = bodyLines[0];
    if (first.length <= 150) {
      headline = first;
    } else {
      const sentenceMatch = first.match(/^(.{18,140}?[।?!.])\s+([\s\S]+)$/);
      headline = sentenceMatch ? sentenceMatch[1].trim() : `${first.slice(0, 110).trim()}...`;
    }
  }

  const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();
  const hKey = norm(headline);
  let paragraphs = [...bodyLines];
  if (paragraphs.length === 0 && extraBodyLines.length > 0) {
    paragraphs = [...extraBodyLines];
  } else if (extraBodyLines.length > 0) {
    const seen = new Set(paragraphs.map(norm));
    for (const extra of extraBodyLines) {
      if (!seen.has(norm(extra)) && norm(extra) !== hKey) {
        paragraphs.push(extra);
      }
    }
  }
  if (paragraphs.length > 1 && hKey && norm(paragraphs[0]) === hKey) {
    paragraphs = paragraphs.slice(1);
  }

  return {
    title: headline,
    body: paragraphs.length > 0 ? paragraphs.join("\n\n") : headline,
    tags: hashtags.join(" "),
  };
}

interface ExtractedHtmlNews {
  rawTitle: string;
  rawBody: string;
  imageUrl: string | null;
  finalUrl: string;
  isLoginGate: boolean;
}

async function fetchAndParseUrl(
  urlStr: string,
  headers: Record<string, string>,
  isFb: boolean,
  timeoutMs: number
): Promise<ExtractedHtmlNews | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(urlStr, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers,
    });

    const finalUrl = response.url || urlStr;
    const isLoginRedirect =
      finalUrl.includes("facebook.com/login") ||
      finalUrl.includes("facebook.com/checkpoint");

    if (!response.ok && response.status >= 400) {
      return null;
    }

    const rawHtml = (await response.text()).slice(0, 1_500_000);
    const jsonLd = extractJsonLdNews(rawHtml);
    const ogTitle = extractMetaContent(rawHtml, ["og:title", "twitter:title"]);
    const htmlTitleMatch = rawHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const fallbackTitle = htmlTitleMatch ? stripHtmlTags(htmlTitleMatch[1]) : "";
    const ogDesc = extractMetaContent(rawHtml, [
      "og:description",
      "description",
      "twitter:description",
    ]);

    const embedded = isFb ? extractFacebookEmbeddedPost(rawHtml) : { text: "", image: "" };
    const extractedParagraphs = isFb ? "" : extractArticleParagraphs(rawHtml);

    let candidateTitle = (jsonLd.title || ogTitle || "").trim();
    if (!candidateTitle && !isFacebookBoilerplateText(fallbackTitle)) {
      candidateTitle = fallbackTitle.trim();
    }
    let candidateBody = (jsonLd.body || embedded.text || extractedParagraphs || ogDesc || "").trim();

    if (isFb && isFacebookBoilerplateText(candidateTitle)) {
      candidateTitle = "";
    }
    if (isFb && isFacebookBoilerplateText(candidateBody)) {
      candidateBody = "";
    }

    const ogImage = extractMetaContent(rawHtml, [
      "og:image:secure_url",
      "og:image",
      "twitter:image",
    ]);
    const imageUrl = resolveUrlMaybe(jsonLd.image || embedded.image || ogImage, finalUrl);

    return {
      rawTitle: candidateTitle || candidateBody,
      rawBody: candidateBody || candidateTitle,
      imageUrl,
      finalUrl,
      isLoginGate: isLoginRedirect && !candidateTitle && !candidateBody,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFacebookMicrolinkFallback(urlStr: string): Promise<ExtractedHtmlNews | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const resp = await fetch(
      `https://api.microlink.io/?url=${encodeURIComponent(urlStr)}`,
      { signal: controller.signal }
    );
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      status?: string;
      data?: {
        title?: string;
        description?: string;
        url?: string;
        image?: { url?: string };
      };
    };
    const data = json?.data;
    if (!data) return null;

    let title = decodeHtmlEntities(String(data.title || "").trim());
    let desc = decodeHtmlEntities(String(data.description || "").trim());
    if (isFacebookBoilerplateText(title)) title = "";
    if (isFacebookBoilerplateText(desc)) desc = "";
    if (!title && !desc) return null;

    const imageUrl = resolveUrlMaybe(String(data.image?.url || ""), data.url || urlStr);
    return {
      rawTitle: title || desc,
      rawBody: desc || title,
      imageUrl,
      finalUrl: data.url || urlStr,
      isLoginGate: false,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Method not allowed" });
    return;
  }

  let bodyObj: Record<string, unknown> = {};
  if (typeof req.body === "string") {
    try {
      bodyObj = JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      bodyObj = {};
    }
  } else if (req.body && typeof req.body === "object") {
    bodyObj = req.body as Record<string, unknown>;
  }

  const rawUrl = String(bodyObj.url || "")
    .replace(/[\u200B-\u200F\uFEFF]/g, "")
    .trim();
  if (!rawUrl) {
    res.status(400).json({ ok: false, error: "একটি বৈধ লিংক দিন।" });
    return;
  }

  let targetUrl: URL;
  try {
    targetUrl = normalizeTargetUrl(rawUrl);
  } catch {
    res.status(400).json({ ok: false, error: "লিংকটি সঠিক নয়।" });
    return;
  }

  if (targetUrl.protocol !== "http:" && targetUrl.protocol !== "https:") {
    res.status(400).json({ ok: false, error: "শুধুমাত্র http/https লিংক গ্রহণযোগ্য।" });
    return;
  }

  if (isBlockedPrivateHost(targetUrl.hostname)) {
    res.status(400).json({ ok: false, error: "এই লিংকটি অনুমোদিত নয়।" });
    return;
  }

  const isFb = isFacebookHostname(targetUrl.hostname);

  try {
    let extracted: ExtractedHtmlNews | null = null;

    if (isFb) {
      const strategies: Array<Record<string, string>> = [
        {
          "User-Agent": "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
          Accept: "text/html,application/xhtml+xml",
          "Accept-Language": "bn-BD,bn;q=0.9,en;q=0.8",
        },
        {
          "User-Agent": "WhatsApp/2.24.21.79 A",
          Accept: "text/html,application/xhtml+xml",
          "Accept-Language": "bn-BD,bn;q=0.9,en;q=0.8",
        },
        {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "bn-BD,bn;q=0.9,en;q=0.8",
          "Sec-Fetch-Dest": "document",
          "Sec-Fetch-Mode": "navigate",
          "Sec-Fetch-Site": "none",
          "Upgrade-Insecure-Requests": "1",
        },
      ];

      for (const hdrs of strategies) {
        const attempt = await fetchAndParseUrl(targetUrl.toString(), hdrs, true, 3800);
        if (attempt && (attempt.rawTitle || attempt.rawBody)) {
          extracted = attempt;
          break;
        }
        if (attempt && !extracted) {
          extracted = attempt;
        }
      }

      if (!extracted || (!extracted.rawTitle && !extracted.rawBody)) {
        const micro = await fetchFacebookMicrolinkFallback(targetUrl.toString());
        if (micro && (micro.rawTitle || micro.rawBody)) {
          extracted = micro;
        }
      }
    } else {
      extracted = await fetchAndParseUrl(
        targetUrl.toString(),
        {
          "User-Agent": "Mozilla/5.0 (compatible; ProbahoNewsImporter/1.0)",
          Accept: "text/html,application/xhtml+xml",
          "Accept-Language": "bn-BD,bn;q=0.9,en;q=0.8",
        },
        false,
        5500
      );
    }

    if (!extracted || (!extracted.rawTitle && !extracted.rawBody)) {
      res.status(200).json({
        ok: false,
        blockedByFacebook: isFb,
        error: isFb
          ? "এই Facebook পোস্টটি পাবলিক নয় বা লগ-ইন ছাড়া দেখা যাচ্ছে না। পোস্টের লেখাটি কপি করে এই বক্সেই পেস্ট করুন — সাথে সাথেই শিরোনাম, খবর ও হ্যাশট্যাগ বসে যাবে!"
          : "এই লিংক থেকে খবরের লেখা পাওয়া যায়নি। অনুগ্রহ করে লেখাটি কপি করে পেস্ট করুন।",
      });
      return;
    }

    const cleaned = cleanImportedServerPayload(extracted.rawTitle, extracted.rawBody);

    if (!cleaned.title && !cleaned.body) {
      res.status(200).json({
        ok: false,
        blockedByFacebook: isFb,
        error: isFb
          ? "Facebook পোস্টের লেখাটি কপি করে এই বক্সে পেস্ট করুন — সাথে সাথেই শিরোনাম, খবর ও হ্যাশট্যাগ বসে যাবে!"
          : "এই লিংক থেকে খবরের লেখা পাওয়া যায়নি। অনুগ্রহ করে লেখাটি কপি করে পেস্ট করুন।",
      });
      return;
    }

    res.setHeader("Cache-Control", "no-store");
    res.status(200).json({
      ok: true,
      title: cleaned.title,
      body: cleaned.body,
      tags: cleaned.tags,
      image_url: extracted.imageUrl,
      source_url: extracted.finalUrl,
    });
  } catch {
    res.status(200).json({
      ok: false,
      blockedByFacebook: isFb,
      error: isFb
        ? "Facebook লিংক থেকে সরাসরি তথ্য আনা যায়নি। পোস্টের লেখাটি কপি করে এই বক্সেই পেস্ট করুন।"
        : "লিংকটি লোড করা যায়নি। লেখাটি কপি করে এখানে পেস্ট করতে পারেন।",
    });
  }
}
