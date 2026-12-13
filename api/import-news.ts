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
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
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

  const rawUrl = String(bodyObj.url || "").trim();
  if (!rawUrl) {
    res.status(400).json({ ok: false, error: "একটি বৈধ লিংক দিন।" });
    return;
  }

  let targetUrl: URL;
  try {
    targetUrl = new URL(rawUrl);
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
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);

  try {
    const response = await fetch(targetUrl.toString(), {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": isFb
          ? "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)"
          : "Mozilla/5.0 (compatible; ProbahoNewsImporter/1.0)",
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "bn-BD,bn;q=0.9,en;q=0.8",
      },
    });

    const finalUrl = response.url || targetUrl.toString();
    const isLoginRedirect =
      finalUrl.includes("facebook.com/login") ||
      finalUrl.includes("facebook.com/checkpoint");

    const rawHtml = (await response.text()).slice(0, 1_500_000);

    if (
      isFb &&
      (isLoginRedirect ||
        !response.ok ||
        /<title>\s*(?:Log in|Log into Facebook|Facebook)\s*<\/title>/i.test(rawHtml))
    ) {
      res.status(200).json({
        ok: false,
        blockedByFacebook: true,
        error:
          "Facebook নিরাপত্তা কারণে সরাসরি লিংক থেকে পোস্ট পড়তে দেয়নি। অনুগ্রহ করে Facebook থেকে পোস্টের লেখা কপি করে এই বক্সেই পেস্ট করুন — সাথে সাথেই শিরোনাম ও খবর বসে যাবে!",
      });
      return;
    }

    const jsonLd = extractJsonLdNews(rawHtml);
    const ogTitle = extractMetaContent(rawHtml, ["og:title", "twitter:title"]);
    const htmlTitleMatch = rawHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const fallbackTitle = htmlTitleMatch ? stripHtmlTags(htmlTitleMatch[1]) : "";
    const rawTitle = (jsonLd.title || ogTitle || fallbackTitle).trim();

    const ogDesc = extractMetaContent(rawHtml, [
      "og:description",
      "description",
      "twitter:description",
    ]);
    const extractedParagraphs = isFb ? "" : extractArticleParagraphs(rawHtml);
    const rawBody = (jsonLd.body || extractedParagraphs || ogDesc || "").trim();
    const cleaned = cleanImportedServerPayload(rawTitle, rawBody);

    const ogImage = extractMetaContent(rawHtml, [
      "og:image:secure_url",
      "og:image",
      "twitter:image",
    ]);
    const imageUrl = resolveUrlMaybe(jsonLd.image || ogImage, finalUrl);

    if (!cleaned.title && !cleaned.body) {
      res.status(200).json({
        ok: false,
        blockedByFacebook: isFb,
        error: isFb
          ? "Facebook পোস্টের লেখা পাওয়া যায়নি। পোস্টের লেখাটি কপি করে এখানে পেস্ট করুন।"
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
      image_url: imageUrl,
      source_url: finalUrl,
    });
  } catch {
    res.status(200).json({
      ok: false,
      blockedByFacebook: isFb,
      error: isFb
        ? "Facebook লিংক থেকে সরাসরি তথ্য আনা যায়নি। পোস্টের লেখাটি কপি করে এই বক্সেই পেস্ট করুন।"
        : "লিংকটি লোড করা যায়নি। লেখাটি কপি করে এখানে পেস্ট করতে পারেন।",
    });
  } finally {
    clearTimeout(timer);
  }
}
