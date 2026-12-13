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

function isPlaceholderImageUrl(rawUrl: string): boolean {
  const u = rawUrl.toLowerCase();
  return (
    u.includes("rsrc.php") ||
    u.includes("/images/fb_icon") ||
    u.includes("facebook.com/images/") ||
    u.includes("fbcdn.net/images/") ||
    u.includes("static.xx.fbcdn.net/assets") ||
    u.includes("fb_logo") ||
    u.endsWith(".svg")
  );
}

function unwrapFacebookLoginNext(urlStr: string): string | null {
  try {
    const u = new URL(urlStr);
    if (!isFacebookHostname(u.hostname)) return null;
    if (!u.pathname.includes("/login")) return null;
    const nextParam = u.searchParams.get("next");
    if (!nextParam) return null;
    const decoded = new URL(nextParam, "https://www.facebook.com");
    if (
      (decoded.protocol === "https:" || decoded.protocol === "http:") &&
      isFacebookHostname(decoded.hostname) &&
      !decoded.pathname.includes("/login")
    ) {
      decoded.hostname = "www.facebook.com";
      return decoded.toString();
    }
    return null;
  } catch {
    return null;
  }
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

  // Unwrap accidental facebook.com/login/?next=... links
  const loginNext = unwrapFacebookLoginNext(u.toString());
  if (loginNext) {
    u = new URL(loginNext);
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

function extractLinkImageSrc(html: string): string {
  const patterns = [
    /<link[^>]+rel=["']image_src["'][^>]+href=["']([^"']*)["'][^>]*>/i,
    /<link[^>]+href=["']([^"']*)["'][^>]+rel=["']image_src["'][^>]*>/i,
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m && m[1] && m[1].trim()) {
      return decodeHtmlEntities(m[1].trim());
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
    /"playable_video_thumbnail_url"\s*:\s*"((?:\\.|[^"\\]){10,1500})"/i,
    /"preferred_thumbnail"\s*:\s*\{"image"\s*:\s*\{"uri"\s*:\s*"((?:\\.|[^"\\]){10,1500})"/i,
    /"thumbnailImage"\s*:\s*\{"uri"\s*:\s*"((?:\\.|[^"\\]){10,1500})"/i,
    /"photo_image"\s*:\s*\{"uri"\s*:\s*"((?:\\.|[^"\\]){10,1500})"/i,
    /"viewer_image"\s*:\s*\{"uri"\s*:\s*"((?:\\.|[^"\\]){10,1500})"/i,
    /"full_picture"\s*:\s*"((?:\\.|[^"\\]){10,1500})"/i,
    /"og_image_url"\s*:\s*"((?:\\.|[^"\\]){10,1500})"/i,
    /"image"\s*:\s*\{"uri"\s*:\s*"(https?:\\\/\\\/scontent[^"]{10,1500})"/i,
  ];
  for (const re of imgPatterns) {
    const m = html.match(re);
    if (m && m[1]) {
      try {
        const decoded = decodeHtmlEntities(JSON.parse(`"${m[1]}"`) as string);
        if (decoded && /^https?:\/\//i.test(decoded) && !isPlaceholderImageUrl(decoded)) {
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
    if ((u.protocol === "https:" || u.protocol === "http:") && !isPlaceholderImageUrl(u.toString())) {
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

const FB_LOGIN_EXACT_RE =
  /^(?:log\s*in(?:\s+or\s+sign\s+up)?(?:\s+to\s+(?:view|facebook))?|log\s*into\s*facebook|facebook|facebook\s*[-–—|]\s*log\s*in.*|video|reels?|watch|error|redirecting\.{0,3})$/iu;

const FB_LOGIN_SUBSTRING_RE =
  /(?:log\s*into\s*facebook\s+to\s+start\s+sharing|see\s+posts,\s*photos\s+and\s+more\s+on\s+facebook|log\s*in\s+or\s+sign\s+up\s+to\s+view|create\s+an\s+account\s+or\s+log\s*into\s*facebook|connect\s+with\s+friends\s+and\s+the\s+world\s+around\s+you\s+on\s+facebook|you\s+must\s+log\s*in\s+to\s+continue|this\s+(?:content|video|facebook\s+post)\s+isn['’]?t\s+available|this\s+facebook\s+post\s+is\s+no\s+longer\s+available|facebook-এ\s*লগ\s*ইন\s*করুন|ফেসবুকে\s*লগ\s*ইন\s*করুন|বন্ধু,\s*পরিবার\s*(?:এবং|ও)\s*পরিচিত\s*ব্যক্তিদের\s*সাথে\s*যোগাযোগ|যোগাযোগ\s*এবং\s*শে[য়য়]ার\s*করা\s*শুরু\s*করতে|facebook-এ\s*পোস্ট,\s*ফটো|দেখার\s*জন্য\s*লগ\s*ইন\s*করুন|আরও\s*দেখতে\s*লগ\s*ইন\s*করুন|অ্যাকাউন্ট\s*তৈরি\s*করুন\s*বা\s*facebook|আপনার\s*facebook\s*অ্যাকাউন্ট|ব্রাউজারটি\s*সমর্থিত\s*ন[য়য়]|javascript\s+is\s+not\s+available)/iu;

function isFacebookBoilerplateText(text: string): boolean {
  const t = String(text || "").normalize("NFC").replace(/\s+/g, " ").trim();
  if (!t) return true;
  if (FB_LOGIN_EXACT_RE.test(t)) return true;
  if (FB_LOGIN_SUBSTRING_RE.test(t)) return true;
  return false;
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
  unwrappedNextUrl?: string | null;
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
    const unwrappedNextUrl = isFb ? unwrapFacebookLoginNext(finalUrl) : null;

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

    const pickClean = (val: string) =>
      isFb && isFacebookBoilerplateText(val) ? "" : val.trim();

    let candidateTitle = pickClean(jsonLd.title || ogTitle || "");
    if (!candidateTitle) {
      candidateTitle = pickClean(fallbackTitle);
    }

    let candidateBody =
      pickClean(jsonLd.body || "") ||
      pickClean(embedded.text || "") ||
      pickClean(extractedParagraphs || "") ||
      pickClean(ogDesc || "");

    if (isFb && isFacebookBoilerplateText(candidateTitle)) {
      candidateTitle = "";
    }
    if (isFb && isFacebookBoilerplateText(candidateBody)) {
      candidateBody = "";
    }

    const hasValidText = Boolean(candidateTitle || candidateBody);
    const ogImage = extractMetaContent(rawHtml, [
      "og:image:secure_url",
      "og:image:url",
      "og:image",
      "twitter:image",
      "twitter:image:src",
    ]);
    const linkImg = extractLinkImageSrc(rawHtml);
    const imageUrl =
      isFb && (isLoginRedirect || !hasValidText)
        ? null
        : resolveUrlMaybe(jsonLd.image || ogImage || embedded.image || linkImg, finalUrl);

    return {
      rawTitle: candidateTitle || candidateBody,
      rawBody: candidateBody || candidateTitle,
      imageUrl,
      finalUrl,
      isLoginGate: isLoginRedirect && !hasValidText,
      unwrappedNextUrl,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFacebookPluginFallback(urlStr: string): Promise<ExtractedHtmlNews | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const pluginUrl = `https://www.facebook.com/plugins/post.php?href=${encodeURIComponent(urlStr)}&show_text=true&width=500`;
    const resp = await fetch(pluginUrl, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "bn-BD,bn;q=0.9,en;q=0.8",
      },
    });
    if (!resp.ok) return null;
    const html = (await resp.text()).slice(0, 800_000);
    if (isFacebookBoilerplateText(stripHtmlTags(html.slice(0, 4000)))) {
      return null;
    }

    const pMatches = html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi);
    const parts: string[] = [];
    for (const m of pMatches) {
      const clean = stripHtmlTags(m[1]);
      if (clean && !isFacebookBoilerplateText(clean)) {
        parts.push(clean);
      }
      if (parts.length >= 12) break;
    }
    const text = parts.join("\n\n").trim();
    if (!text || isFacebookBoilerplateText(text)) return null;

    let imageUrl: string | null = null;
    const imgMatches = html.matchAll(/<img[^>]+src=["']([^"']+)["'][^>]*>/gi);
    for (const m of imgMatches) {
      const cand = decodeHtmlEntities(m[1] || "");
      if (
        /^https?:\/\/scontent/i.test(cand) &&
        !isPlaceholderImageUrl(cand) &&
        !/s\d{2}x\d{2}|p\d{2}x\d{2}/i.test(cand)
      ) {
        imageUrl = cand;
        break;
      }
    }

    return {
      rawTitle: text,
      rawBody: text,
      imageUrl,
      finalUrl: urlStr,
      isLoginGate: false,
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

async function fetchImageAsDataUrl(imageUrl: string, preferCrawlerUa: boolean): Promise<string | null> {
  let parsed: URL;
  try {
    parsed = new URL(imageUrl);
  } catch {
    return null;
  }
  if (
    (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
    isBlockedPrivateHost(parsed.hostname) ||
    isPlaceholderImageUrl(imageUrl)
  ) {
    return null;
  }

  const uaList = preferCrawlerUa
    ? [
        "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      ]
    : [
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
      ];

  for (const ua of uaList) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const resp = await fetch(imageUrl, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
        headers: {
          "User-Agent": ua,
          Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        },
      });
      if (!resp.ok) continue;

      const finalHost = (() => {
        try {
          return new URL(resp.url || imageUrl).hostname;
        } catch {
          return "";
        }
      })();
      if (isBlockedPrivateHost(finalHost)) return null;

      const contentType = (resp.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
      if (!contentType.startsWith("image/") || contentType.includes("svg")) {
        continue;
      }

      const contentLength = Number(resp.headers.get("content-length") || 0);
      if (contentLength > 2_500_000) {
        return null;
      }

      const buf = Buffer.from(await resp.arrayBuffer());
      if (buf.byteLength === 0 || buf.byteLength > 2_500_000) {
        continue;
      }

      return `data:${contentType};base64,${buf.toString("base64")}`;
    } catch {
      // Try next UA
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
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
    let extracted: ExtractedHtmlNews = {
      rawTitle: "",
      rawBody: "",
      imageUrl: null,
      finalUrl: targetUrl.toString(),
      isLoginGate: false,
    };

    const mergeExtracted = (next: ExtractedHtmlNews | null) => {
      if (!next) return;
      const cleanTitle = isFb && isFacebookBoilerplateText(next.rawTitle) ? "" : next.rawTitle;
      const cleanBody = isFb && isFacebookBoilerplateText(next.rawBody) ? "" : next.rawBody;
      if (!cleanTitle && !cleanBody) return;

      if (!extracted.rawTitle && cleanTitle) extracted.rawTitle = cleanTitle;
      if (!extracted.rawBody && cleanBody) extracted.rawBody = cleanBody;
      else if (cleanBody && cleanBody.length > extracted.rawBody.length + 20) {
        extracted.rawBody = cleanBody;
      }
      if (!extracted.imageUrl && next.imageUrl) extracted.imageUrl = next.imageUrl;
      if (next.finalUrl && !next.finalUrl.includes("/login")) extracted.finalUrl = next.finalUrl;
    };

    if (isFb) {
      const strategies: Array<Record<string, string>> = [
        {
          "User-Agent": "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
          Accept: "text/html,application/xhtml+xml",
          "Accept-Language": "bn-BD,bn;q=0.9,en;q=0.8",
        },
        {
          "User-Agent": "TelegramBot (like TwitterBot)",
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

      let resolvedCanonicalUrl: string | null = null;

      for (const hdrs of strategies) {
        const attempt = await fetchAndParseUrl(targetUrl.toString(), hdrs, true, 3200);
        if (attempt?.unwrappedNextUrl && !resolvedCanonicalUrl) {
          resolvedCanonicalUrl = attempt.unwrappedNextUrl;
        }
        mergeExtracted(attempt);
        if ((extracted.rawTitle || extracted.rawBody) && extracted.imageUrl) {
          break;
        }
      }

      // If /share/... redirected to /login/?next=<canonical_url>, try fetching that canonical URL directly
      if (
        resolvedCanonicalUrl &&
        resolvedCanonicalUrl !== targetUrl.toString() &&
        (!(extracted.rawTitle || extracted.rawBody) || !extracted.imageUrl)
      ) {
        for (const hdrs of strategies.slice(0, 2)) {
          const attempt = await fetchAndParseUrl(resolvedCanonicalUrl, hdrs, true, 3000);
          mergeExtracted(attempt);
          if ((extracted.rawTitle || extracted.rawBody) && extracted.imageUrl) {
            break;
          }
        }
      }

      if (!(extracted.rawTitle || extracted.rawBody) || !extracted.imageUrl) {
        const pluginUrl = resolvedCanonicalUrl || targetUrl.toString();
        const pluginRes = await fetchFacebookPluginFallback(pluginUrl);
        mergeExtracted(pluginRes);
      }

      if (!extracted.rawTitle || !extracted.imageUrl) {
        const micro = await fetchFacebookMicrolinkFallback(resolvedCanonicalUrl || targetUrl.toString());
        mergeExtracted(micro);
      }
    } else {
      const resNonFb = await fetchAndParseUrl(
        targetUrl.toString(),
        {
          "User-Agent": "Mozilla/5.0 (compatible; ProbahoNewsImporter/1.0)",
          Accept: "text/html,application/xhtml+xml",
          "Accept-Language": "bn-BD,bn;q=0.9,en;q=0.8",
        },
        false,
        5000
      );
      mergeExtracted(resNonFb);
    }

    if (
      (!extracted.rawTitle && !extracted.rawBody) ||
      (isFb &&
        isFacebookBoilerplateText(extracted.rawTitle) &&
        isFacebookBoilerplateText(extracted.rawBody))
    ) {
      res.status(200).json({
        ok: false,
        blockedByFacebook: isFb,
        error: isFb
          ? "Facebook এই লিংকে লগ-ইন পেজ দেখিয়েছে (নিরাপত্তা সীমা)। পোস্টের মূল লেখাটি কপি করে এই বক্সে পেস্ট করুন এবং ছবিটি কপি/গ্যালারি থেকে যোগ করুন — শিরোনাম, খবর ও হ্যাশট্যাগ অটো বসে যাবে!"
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

    const imageDataUrl = extracted.imageUrl
      ? await fetchImageAsDataUrl(extracted.imageUrl, isFb)
      : null;

    res.setHeader("Cache-Control", "no-store");
    res.status(200).json({
      ok: true,
      title: cleaned.title,
      body: cleaned.body,
      tags: cleaned.tags,
      image_url: extracted.imageUrl,
      image_data_url: imageDataUrl,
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
