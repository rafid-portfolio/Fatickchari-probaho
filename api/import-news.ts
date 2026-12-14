import crypto from "crypto";
import dns from "dns/promises";
import net from "net";

interface VercelReq {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
  ip?: string;
  socket?: { remoteAddress?: string };
}

interface VercelRes {
  status: (code: number) => VercelRes;
  setHeader: (name: string, value: string) => void;
  json: (data: unknown) => void;
}

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQ = 25;
const importRateMap = new Map<string, number[]>();

function getEnvVar(key: string): string {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  return (proc?.env?.[key] || "").trim();
}

function getHeaderSingle(req: VercelReq, name: string): string {
  const raw = req.headers?.[name] ?? req.headers?.[name.toLowerCase()];
  if (Array.isArray(raw)) return String(raw[0] || "").trim();
  return String(raw || "").trim();
}

function getClientIp(req: VercelReq): string {
  const xff = getHeaderSingle(req, "x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return req.ip || req.socket?.remoteAddress || "unknown";
}

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const prev = importRateMap.get(key) || [];
  const recent = prev.filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_REQ) {
    importRateMap.set(key, recent);
    return false;
  }
  recent.push(now);
  importRateMap.set(key, recent);
  if (importRateMap.size > 500) {
    for (const [k, list] of importRateMap.entries()) {
      if (list.every((ts) => now - ts >= RATE_WINDOW_MS)) {
        importRateMap.delete(k);
      }
    }
  }
  return true;
}

function isBlockedIpAddress(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, "").replace(/^::ffff:/i, "").toLowerCase();
  if (!clean) return true;
  if (clean === "::1" || clean === "::" || /^(fc|fd|fe80):/i.test(clean)) return true;
  if (net.isIPv4(clean)) {
    const parts = clean.split(".").map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224
    ) {
      return true;
    }
  }
  return false;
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
  if (net.isIP(host)) {
    return isBlockedIpAddress(host);
  }
  return false;
}

async function assertSafeOutboundUrl(urlStr: string): Promise<URL> {
  const parsed = new URL(urlStr);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Unsupported protocol");
  }
  if (isBlockedPrivateHost(parsed.hostname)) {
    throw new Error("Blocked host");
  }
  try {
    const records = await dns.lookup(parsed.hostname, { all: true });
    for (const rec of records) {
      if (isBlockedIpAddress(rec.address)) {
        throw new Error("Blocked resolved IP");
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("Blocked")) {
      throw err;
    }
    // Allow if DNS lookup is mocked/handled by environment fetch
  }
  return parsed;
}

async function safeFetchWithRedirectMeta(
  urlStr: string,
  init: RequestInit,
  maxRedirects = 7
): Promise<{ response: Response; lastNonLoginUrl: string | null }> {
  let currentUrl = urlStr;
  let lastNonLoginUrl: string | null = null;
  const recordHop = (candidate: string) => {
    try {
      const u = new URL(candidate);
      if (u.pathname.includes("/login") || u.pathname.includes("/checkpoint")) return;
      if (!lastNonLoginUrl || !/\/share\/|fb\.watch/i.test(candidate)) {
        lastNonLoginUrl = candidate;
      }
    } catch {
      // Ignore malformed URL
    }
  };
  recordHop(currentUrl);

  for (let hop = 0; hop <= maxRedirects; hop++) {
    await assertSafeOutboundUrl(currentUrl);
    const resp = await fetch(currentUrl, {
      ...init,
      redirect: "manual",
    });
    if (resp.status >= 300 && resp.status < 400) {
      const loc = resp.headers.get("location");
      if (!loc) return { response: resp, lastNonLoginUrl };
      const nextUrl = new URL(loc, currentUrl).toString();
      await assertSafeOutboundUrl(nextUrl);
      recordHop(nextUrl);
      currentUrl = nextUrl;
      continue;
    }
    if (!resp.url) {
      Object.defineProperty(resp, "url", { value: currentUrl, configurable: true });
    }
    return { response: resp, lastNonLoginUrl };
  }
  throw new Error("Too many redirects");
}

async function safeFetchWithRedirectCheck(
  urlStr: string,
  init: RequestInit,
  maxRedirects = 7
): Promise<Response> {
  const { response } = await safeFetchWithRedirectMeta(urlStr, init, maxRedirects);
  return response;
}

async function verifyAdminRequestAuth(req: VercelReq): Promise<{ ok: boolean; status: number; error?: string }> {
  const authHeader = getHeaderSingle(req, "authorization");
  if (!authHeader.startsWith("Bearer ")) {
    return { ok: false, status: 401, error: "অননুমোদিত অনুরোধ। দয়া করে অ্যাডমিন প্যানেলে লগইন করুন।" };
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    return { ok: false, status: 401, error: "অবৈধ সেশন টোকেন।" };
  }

  // Allow server HMAC session token if SESSION_SECRET is present
  const sessionSecret = getEnvVar("SESSION_SECRET");
  if (sessionSecret.length >= 16 && token.includes(".") && token.split(".").length === 2) {
    const [payload, sig] = token.split(".");
    const expectedSig = crypto.createHmac("sha256", sessionSecret).update(payload).digest("base64url");
    const a = Buffer.from(sig, "utf8");
    const b = Buffer.from(expectedSig, "utf8");
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      try {
        const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
          role?: string;
          exp?: number;
        };
        if (decoded.exp && decoded.exp > Date.now() && decoded.role === "admin") {
          return { ok: true, status: 200 };
        }
      } catch {
        // Fall through to Supabase JWT verification
      }
    }
  }

  const sbUrl = (getEnvVar("VITE_SUPABASE_URL") || getEnvVar("NEXT_PUBLIC_SUPABASE_URL")).replace(/\/+$/, "");
  const sbKey = getEnvVar("VITE_SUPABASE_ANON_KEY") || getEnvVar("NEXT_PUBLIC_SUPABASE_ANON_KEY");

  if (!sbUrl || !sbKey) {
    // Allow local dev fallback only if neither Supabase nor Express auth is configured
    return { ok: false, status: 401, error: "অ্যাডমিন যাচাইকরণ কনফিগার করা নেই।" };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const resp = await fetch(`${sbUrl}/auth/v1/user`, {
        method: "GET",
        headers: {
          apikey: sbKey,
          Authorization: `Bearer ${token}`,
        },
        signal: controller.signal,
      });
      if (!resp.ok) {
        return { ok: false, status: 401, error: "সেশনের মেয়াদ শেষ হয়েছে। আবার লগইন করুন।" };
      }
      const userData = (await resp.json()) as { email?: string; role?: string };
      const userEmail = String(userData?.email || "").trim().toLowerCase();
      if (!userEmail) {
        return { ok: false, status: 403, error: "অবৈধ অ্যাডমিন অ্যাকাউন্ট।" };
      }

      const allowRaw =
        getEnvVar("ADMIN_EMAIL") ||
        getEnvVar("ALLOWED_ADMIN_EMAILS") ||
        getEnvVar("VITE_ADMIN_EMAIL");
      if (allowRaw) {
        const allowed = allowRaw
          .split(",")
          .map((e) => e.trim().toLowerCase())
          .filter(Boolean);
        if (allowed.length > 0 && !allowed.includes(userEmail)) {
          return { ok: false, status: 403, error: "এই ইমেইলটি অ্যাডমিন হিসেবে অনুমোদিত নয়।" };
        }
      }

      // Check database admin_users allowlist using caller's JWT if table exists
      const allowRes = await fetch(
        `${sbUrl}/rest/v1/admin_users?select=email&limit=10`,
        {
          method: "GET",
          headers: {
            apikey: sbKey,
            Authorization: `Bearer ${token}`,
          },
          signal: controller.signal,
        }
      ).catch(() => null);
      if (allowRes && allowRes.ok) {
        const rows = (await allowRes.json()) as Array<{ email?: string }>;
        if (Array.isArray(rows) && rows.length > 0) {
          const matched = rows.some(
            (r) => String(r.email || "").trim().toLowerCase() === userEmail
          );
          if (!matched) {
            return { ok: false, status: 403, error: "এই অ্যাকাউন্টটির অ্যাডমিন অনুমতি নেই।" };
          }
        }
      }

      return { ok: true, status: 200 };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return { ok: false, status: 401, error: "অ্যাডমিন যাচাই করা যায়নি।" };
  }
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
    let curr = urlStr;
    for (let depth = 0; depth < 3; depth++) {
      const u = new URL(curr);
      if (!isFacebookHostname(u.hostname)) return depth > 0 ? curr : null;
      const isSharer = u.pathname.includes("/sharer");
      const isLogin = u.pathname.includes("/login");
      if (!isLogin && !isSharer) {
        return depth > 0 ? curr : null;
      }
      const nextParam =
        u.searchParams.get("next") ||
        (isSharer ? u.searchParams.get("u") : null) ||
        u.searchParams.get("share_url");
      if (!nextParam) return null;
      const decoded = new URL(nextParam, "https://www.facebook.com");
      if (
        (decoded.protocol === "https:" || decoded.protocol === "http:") &&
        isFacebookHostname(decoded.hostname)
      ) {
        decoded.hostname = "www.facebook.com";
        curr = decoded.toString();
        if (!decoded.pathname.includes("/login") && !decoded.pathname.includes("/sharer")) {
          return curr;
        }
      } else {
        return null;
      }
    }
    return null;
  } catch {
    return null;
  }
}

function normalizeTargetUrl(rawUrl: string): URL {
  let u = new URL(rawUrl.replace(/[\u200B-\u200F\uFEFF]/g, "").trim());
  const h = u.hostname.toLowerCase();

  // Unwrap Facebook outbound redirector l.facebook.com/l.php?u=... or sharer.php?u=...
  if (
    (h === "l.facebook.com" || h === "lm.facebook.com" || u.pathname.includes("/sharer")) &&
    u.searchParams.get("u")
  ) {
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
  return String(input || "")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&rsquo;|&lsquo;/gi, "'")
    .replace(/&ldquo;|&rdquo;/gi, '"')
    .replace(/&ndash;/gi, "–")
    .replace(/&mdash;/gi, "—")
    .replace(/&hellip;/gi, "…")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      if (Number.isInteger(code) && code > 0 && code <= 0x10ffff) {
        try {
          return String.fromCodePoint(code);
        } catch {
          return "";
        }
      }
      return "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      if (Number.isInteger(code) && code > 0 && code <= 0x10ffff) {
        try {
          return String.fromCodePoint(code);
        } catch {
          return "";
        }
      }
      return "";
    });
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

function stripHtmlTagsPreserveBreaks(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(?:p|div|li|h[1-6]|blockquote|section)>/gi, "\n\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/[ \t\f\v]+/g, " ")
      .replace(/ *\n */g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  );
}

function cleanFacebookCanonicalUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    if (!isFacebookHostname(u.hostname)) return rawUrl;
    const h = u.hostname.toLowerCase();
    if (
      h === "m.facebook.com" ||
      h === "mbasic.facebook.com" ||
      h === "web.facebook.com" ||
      h === "mobile.facebook.com" ||
      h === "touch.facebook.com"
    ) {
      u.hostname = "www.facebook.com";
    }
    for (const param of [
      "fbclid",
      "mibextid",
      "rdid",
      "ref",
      "refsrc",
      "sfnsn",
      "share_url",
      "wtsid",
      "_rdr",
    ]) {
      u.searchParams.delete(param);
    }
    for (const key of Array.from(u.searchParams.keys())) {
      if (key.startsWith("__cft__") || key.startsWith("__tn__") || key.startsWith("utm_")) {
        u.searchParams.delete(key);
      }
    }
    return u.toString();
  } catch {
    return rawUrl;
  }
}

function extractCanonicalUrlFromHtml(html: string, baseUrl: string): string | null {
  const ogUrl = extractMetaContent(html, ["og:url", "twitter:url"]);
  const canonicalMatch =
    html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["'][^>]*>/i) ||
    html.match(/<link[^>]+href=["']([^"']*)["'][^>]+rel=["']canonical["'][^>]*>/i);
  const raw = ogUrl || (canonicalMatch?.[1] ? decodeHtmlEntities(canonicalMatch[1].trim()) : "");
  if (!raw) return null;
  try {
    const resolved = new URL(raw, baseUrl);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") return null;
    if (resolved.pathname.includes("/login") || resolved.pathname.includes("/checkpoint")) {
      return null;
    }
    return cleanFacebookCanonicalUrl(resolved.toString());
  } catch {
    return null;
  }
}

function extractBalancedTagBlocks(
  html: string,
  openTagRe: RegExp,
  tagName: string,
  maxBlocks = 8
): string[] {
  const blocks: string[] = [];
  const tagRe = new RegExp(`<(\\/?)${tagName}\\b[^>]*>`, "gi");
  let match: RegExpExecArray | null;
  while ((match = openTagRe.exec(html)) !== null) {
    const startIdx = match.index + match[0].length;
    tagRe.lastIndex = startIdx;
    let depth = 1;
    let endIdx = Math.min(html.length, startIdx + 200_000);
    let tagMatch: RegExpExecArray | null;
    while ((tagMatch = tagRe.exec(html)) !== null) {
      if (tagMatch[1] === "/") {
        depth -= 1;
        if (depth === 0) {
          endIdx = tagMatch.index;
          break;
        }
      } else if (!tagMatch[0].endsWith("/>")) {
        depth += 1;
      }
      if (tagMatch.index - startIdx > 250_000) break;
    }
    blocks.push(html.slice(startIdx, endIdx));
    if (blocks.length >= maxBlocks) break;
  }
  return blocks;
}

function extractPostMessageContainerHtml(html: string): string | null {
  const openTagRe =
    /<div\b[^>]*(?:class=["'][^"']*(?:userContent|_5pbx|post_message|story_body_container)[^"']*["']|data-testid=["']post[-_]message["']|data-ad-(?:comet-)?preview=["']message["'])[^>]*>/gi;
  const blocks = extractBalancedTagBlocks(html, openTagRe, "div", 6);
  let best: string | null = null;
  let bestLen = 0;
  for (const b of blocks) {
    const txtLen = stripHtmlTags(b).length;
    if (txtLen > bestLen) {
      best = b;
      bestLen = txtLen;
    }
  }
  return best;
}

function stripFacebookHiddenEllipsis(html: string): string {
  return html
    .replace(
      /<span[^>]+class=["'][^"']*text_exposed_hide[^"']*["'][^>]*>[^<]*(?:<span[^>]*>[^<]*<\/span>[^<]*)*<\/span>/gi,
      ""
    )
    .replace(/<span[^>]+class=["'][^"']*see_more_link[^"']*["'][^>]*>[\s\S]*?<\/span>/gi, "")
    .replace(/<a[^>]+class=["'][^"']*see_more_link[^"']*["'][^>]*>[\s\S]*?<\/a>/gi, "");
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

function extractMetaTagsList(html: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const addRaw = (raw: string) => {
    for (const part of String(raw || "").split(/[,;|]+/)) {
      const clean = decodeHtmlEntities(part).trim().replace(/^#+/, "");
      if (!clean || clean.length < 2 || clean.length > 48) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(clean);
      }
    }
  };

  const tagPatterns = [
    /<meta[^>]+(?:property|name)=["'](?:article:tag|news_keywords|keywords)["'][^>]+content=["']([^"']*)["'][^>]*>/gi,
    /<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["'](?:article:tag|news_keywords|keywords)["'][^>]*>/gi,
  ];
  for (const re of tagPatterns) {
    for (const m of html.matchAll(re)) {
      if (m[1]) addRaw(m[1]);
    }
  }
  return out;
}

function extractJsonLdNews(html: string): {
  title?: string;
  body?: string;
  description?: string;
  image?: string;
  keywords?: string[];
} {
  let bestTitle = "";
  let bestBody = "";
  let bestDesc = "";
  let bestImage = "";
  const kwSet = new Set<string>();
  const keywords: string[] = [];

  const matches = html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const m of matches) {
    try {
      const raw = JSON.parse(m[1].trim());
      const items = Array.isArray(raw) ? raw : Array.isArray(raw?.["@graph"]) ? raw["@graph"] : [raw];
      for (const item of items) {
        if (!item || typeof item !== "object") continue;
        const typeVal = item["@type"];
        const typeStr = Array.isArray(typeVal) ? typeVal.join(" ") : String(typeVal || "");
        const isArticleType = /NewsArticle|Article|BlogPosting|ReportageNewsArticle|SocialMediaPosting/i.test(typeStr);
        const isWebPageType = /WebPage/i.test(typeStr);
        if (!isArticleType && !isWebPageType) continue;

        const titleCand =
          typeof item.headline === "string"
            ? decodeHtmlEntities(item.headline.trim())
            : typeof item.name === "string" && isArticleType
            ? decodeHtmlEntities(item.name.trim())
            : "";
        const bodyCand =
          typeof item.articleBody === "string" ? decodeHtmlEntities(item.articleBody.trim()) : "";
        const descCand =
          typeof item.description === "string" ? decodeHtmlEntities(item.description.trim()) : "";

        if (titleCand && (!bestTitle || isArticleType)) {
          bestTitle = titleCand;
        }
        if (bodyCand && bodyCand.length > bestBody.length) {
          bestBody = bodyCand;
        }
        if (descCand && descCand.length > bestDesc.length) {
          bestDesc = descCand;
        }

        if (!bestImage) {
          if (typeof item.image === "string") bestImage = item.image;
          else if (Array.isArray(item.image) && typeof item.image[0] === "string") bestImage = item.image[0];
          else if (Array.isArray(item.image) && item.image[0] && typeof item.image[0].url === "string")
            bestImage = item.image[0].url;
          else if (item.image && typeof item.image.url === "string") bestImage = item.image.url;
        }

        const rawKws = Array.isArray(item.keywords)
          ? item.keywords.map((k: unknown) => decodeHtmlEntities(String(k || "").trim()))
          : typeof item.keywords === "string"
          ? item.keywords.split(/[,;]+/).map((k: string) => decodeHtmlEntities(k.trim()))
          : [];
        for (const k of rawKws) {
          if (k && !kwSet.has(k.toLowerCase())) {
            kwSet.add(k.toLowerCase());
            keywords.push(k);
          }
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return {
    title: bestTitle || undefined,
    body: bestBody || undefined,
    description: bestDesc || undefined,
    image: bestImage || undefined,
    keywords,
  };
}

function extractNextDataNews(html: string): { title?: string; body?: string; image?: string } {
  const m = html.match(/<script[^>]+id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!m?.[1]) return {};
  try {
    const parsed = JSON.parse(m[1].trim()) as unknown;
    let bestTitle = "";
    let bestImage = "";
    const textChunks: string[] = [];
    const seenChunk = new Set<string>();

    const addChunk = (raw: string) => {
      const text = stripHtmlTagsPreserveBreaks(raw).trim();
      if (text.length < 25) return;
      const key = text.toLowerCase();
      if (!seenChunk.has(key)) {
        seenChunk.add(key);
        textChunks.push(text);
      }
    };

    const walk = (node: unknown, depth: number) => {
      if (!node || typeof node !== "object" || depth > 14) return;
      if (Array.isArray(node)) {
        for (let i = 0; i < node.length && i < 120; i++) {
          walk(node[i], depth + 1);
        }
        return;
      }
      const rec = node as Record<string, unknown>;
      if (!bestTitle && typeof rec.headline === "string" && rec.headline.trim().length > 10) {
        bestTitle = decodeHtmlEntities(rec.headline.trim());
      }
      if (
        typeof rec.type === "string" &&
        /text|paragraph|html/i.test(rec.type) &&
        typeof rec.text === "string"
      ) {
        addChunk(rec.text);
      }
      if (typeof rec.articleBody === "string") {
        addChunk(rec.articleBody);
      }
      if (typeof rec.content === "string" && /<p\b/i.test(rec.content)) {
        addChunk(rec.content);
      }
      if (!bestImage && typeof rec["hero-image-s3-key"] === "string") {
        const s3 = rec["hero-image-s3-key"].trim();
        if (/^https?:\/\//i.test(s3)) bestImage = s3;
      }
      for (const v of Object.values(rec)) {
        if (v && typeof v === "object") walk(v, depth + 1);
      }
    };
    walk(parsed, 0);
    const body = textChunks.join("\n\n").trim();
    return {
      title: bestTitle || undefined,
      body: body.length >= 80 ? body : undefined,
      image: bestImage || undefined,
    };
  } catch {
    return {};
  }
}

function extractJsonObjectLiteralAt(source: string, braceStartIdx: number, maxScan = 80_000): string | null {
  if (source[braceStartIdx] !== "{") return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  const limit = Math.min(source.length, braceStartIdx + maxScan);
  for (let i = braceStartIdx; i < limit; i++) {
    const ch = source[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        return source.slice(braceStartIdx, i + 1);
      }
    }
  }
  return null;
}

function extractFacebookEmbeddedPost(html: string): { text: string; image: string } {
  let bestText = "";
  let bestPriority = 0;
  let bestImage = "";

  const considerText = (raw: string, priority: number) => {
    const clean = String(raw || "").trim();
    if (clean.length < 20 || isFacebookBoilerplateText(clean)) return;
    const curTruncated = /(\.\.\.|…)\s*$/.test(bestText);
    const nextTruncated = /(\.\.\.|…)\s*$/.test(clean);
    const isLongerUpgrade =
      !nextTruncated &&
      (curTruncated ||
        (bestText.length < 100 && clean.length > bestText.length + 25) ||
        clean.length > bestText.length + 60);
    if (
      priority > bestPriority ||
      (priority === bestPriority && clean.length > bestText.length) ||
      isLongerUpgrade
    ) {
      bestText = clean;
      bestPriority = priority;
    }
  };

  const considerImage = (raw: string) => {
    if (bestImage) return;
    const clean = decodeHtmlEntities(String(raw || "").trim());
    if (
      clean &&
      /^https?:\/\//i.test(clean) &&
      !isPlaceholderImageUrl(clean) &&
      !/s\d{2}x\d{2}|p\d{2}x\d{2}/i.test(clean)
    ) {
      bestImage = clean;
    }
  };

  // 1. Parse Facebook <script type="application/json"> Relay SSR payloads cleanly
  const scriptMatches = html.matchAll(
    /<script[^>]+type=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi
  );
  for (const sm of scriptMatches) {
    const rawJson = sm[1]?.trim();
    if (!rawJson || rawJson.length < 30 || rawJson.length > 2_500_000) continue;
    try {
      const parsed = JSON.parse(rawJson) as unknown;
      const walk = (node: unknown, depth: number, inStory: boolean, inComments: boolean) => {
        if (!node || typeof node !== "object" || depth > 45) return;
        if (Array.isArray(node)) {
          for (let i = 0; i < node.length && i < 250; i++) {
            walk(node[i], depth + 1, inStory, inComments);
          }
          return;
        }
        const rec = node as Record<string, unknown>;

        if (!inComments) {
          for (const msgKey of ["message", "story_message", "text_with_entities"]) {
            const val = rec[msgKey];
            if (typeof val === "string") {
              considerText(val, inStory ? 2 : 1);
            } else if (val && typeof val === "object" && typeof (val as Record<string, unknown>).text === "string") {
              considerText(String((val as Record<string, unknown>).text), inStory ? 2 : 1);
            }
          }
          for (const descKey of ["caption", "description"]) {
            const val = rec[descKey];
            if (val && typeof val === "object" && typeof (val as Record<string, unknown>).text === "string") {
              considerText(String((val as Record<string, unknown>).text), inStory ? 1 : 0);
            }
          }
        }

        if (typeof rec.playable_video_thumbnail_url === "string") {
          considerImage(rec.playable_video_thumbnail_url);
        }
        if (typeof rec.full_picture === "string") {
          considerImage(rec.full_picture);
        }
        if (typeof rec.og_image_url === "string") {
          considerImage(rec.og_image_url);
        }
        for (const imgKey of ["preferred_thumbnail", "thumbnailImage", "photo_image", "viewer_image"]) {
          const holder = rec[imgKey] as Record<string, unknown> | undefined;
          if (holder && typeof holder === "object") {
            const directUri = holder.uri;
            const nestedUri = (holder.image as Record<string, unknown> | undefined)?.uri;
            if (typeof directUri === "string") considerImage(directUri);
            if (typeof nestedUri === "string") considerImage(nestedUri);
          }
        }
        if (
          rec.image &&
          typeof rec.image === "object" &&
          typeof (rec.image as Record<string, unknown>).uri === "string"
        ) {
          const uri = String((rec.image as Record<string, unknown>).uri);
          if (/scontent|fbcdn/i.test(uri)) considerImage(uri);
        }

        for (const [k, v] of Object.entries(rec)) {
          if (!v || typeof v !== "object") continue;
          const nextInComments =
            inComments ||
            /^(?:comments|display_comments|comment_list_renderer|comment_rendering_instance|top_level_comments|feedback|ufi_renderer)$/i.test(
              k
            );
          const nextInStory =
            inStory || /^(?:comet_sections|creation_story|story|attached_story)$/i.test(k);
          walk(v, depth + 1, nextInStory, nextInComments);
        }
      };
      walk(parsed, 0, false, false);
    } catch {
      // Ignore non-JSON script blocks
    }
  }

  // 2. Balanced JSON-object fallback for inline JS / non-strict JSON payloads (handles ranges:[{...}] before "text")
  const msgOpenRe = /"(?:message|story_message|text_with_entities)"\s*:\s*\{/gi;
  let msgCount = 0;
  for (const m of html.matchAll(msgOpenRe)) {
    if (msgCount++ > 80) break;
    const braceIdx = m.index !== undefined ? m.index + m[0].length - 1 : -1;
    if (braceIdx < 0) continue;
    const objLiteral = extractJsonObjectLiteralAt(html, braceIdx, 60_000);
    if (!objLiteral) continue;
    try {
      const obj = JSON.parse(objLiteral) as { text?: unknown };
      if (typeof obj?.text === "string") {
        considerText(obj.text, 2);
      }
    } catch {
      // Ignore non-JSON snippet
    }
  }

  // 3. Static/mbasic HTML fallback inside <div data-ft> / post_message / _5pbx / userContent / story_body_container
  if (!bestText || /(?:\.\.\.|…)\s*$/.test(bestText)) {
    const bodyHtml = extractPostMessageContainerHtml(html);
    if (bodyHtml) {
      const cleanedHtml = stripFacebookHiddenEllipsis(bodyHtml);
      const txt = stripHtmlTagsPreserveBreaks(cleanedHtml);
      considerText(txt, 2);
    }
  }

  if (!bestImage) {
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
          considerImage(JSON.parse(`"${m[1]}"`) as string);
        } catch {
          // Ignore decode failure
        }
      }
    }
  }

  return { text: bestText, image: bestImage };
}

const ARTICLE_PARA_NOISE_RE =
  /(?:cookie|privacy\s*policy|terms\s*of\s*use|subscribe|all\s*rights\s*reserved|সর্বস্বত্ব|^(?:আরও\s*(?:পড়ুন|পড়ুন|দেখুন)|read\s*more|related\s*(?:news|stories)|শেয়ার\s*করুন)\b|আরও\s*পড়ুন\s*:|আরও\s*পড়ুন\s*:|আরও\s*দেখুন\s*:|আমাদের\s*(?:সাথে|সঙ্গে)\s*থাকুন|ফলো\s*করুন|নিউজলেটার|কপিরাইট)/i;

function extractParagraphsFromContainer(scopeHtml: string, minShortLen = 20): string {
  const cleaned = scopeHtml.replace(
    /<(?:nav|header|footer|aside|form|script|style|noscript|svg|button|select|iframe|figcaption)\b[^>]*>[\s\S]*?<\/(?:nav|header|footer|aside|form|script|style|noscript|svg|button|select|iframe|figcaption)>/gi,
    " "
  );
  const seen = new Set<string>();
  const paragraphs: string[] = [];
  const pushPara = (raw: string) => {
    const clean = raw.replace(/\s+/g, " ").trim();
    if (!clean) return;
    const isSentence = /[।?!.]$/.test(clean) && clean.length >= 12;
    if (clean.length < minShortLen && !isSentence) return;
    if (ARTICLE_PARA_NOISE_RE.test(clean)) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      paragraphs.push(clean);
    }
  };

  for (const m of cleaned.matchAll(/<(?:p|blockquote|h[2-4])\b[^>]*>([\s\S]*?)<\/(?:p|blockquote|h[2-4])>/gi)) {
    pushPara(stripHtmlTags(m[1]));
    if (paragraphs.length >= 60) break;
  }

  const totalLen = paragraphs.reduce((acc, p) => acc + p.length, 0);
  if (paragraphs.length < 2 && totalLen < 140) {
    const withoutTitle = cleaned.replace(/<h1\b[^>]*>[\s\S]*?<\/h1>/gi, " ");
    const lines = stripHtmlTagsPreserveBreaks(withoutTitle)
      .split(/\n+/)
      .map((l) => l.trim())
      .filter((l) => l.length >= Math.max(minShortLen, 24));
    for (const line of lines) {
      pushPara(line);
      if (paragraphs.length >= 60) break;
    }
  }

  return paragraphs.join("\n\n");
}

function extractArticleParagraphs(html: string): string {
  const candidates: Array<{ text: string; boost: number }> = [];

  // 1. Semantic article-body containers (divs/sections common across Bangla portals & WordPress)
  const semanticRe =
    /<(div|section)\b[^>]*(?:itemprop=["']articleBody["']|(?:class|id)=["'][^"']*(?:article[-_]?body|article[-_]?content|story[-_]?content|story[-_]?body|story[-_]?details|news[-_]?(?:details|body|content|text|description)|details[-_]?body|post[-_]?content|post[-_]?body|entry[-_]?content|entry[-_]?body|content[-_]?details|td[-_]?post[-_]?content|tdb[-_]?single[-_]?content|single[-_]?(?:post[-_]?)?content)[^"']*["'])[^>]*>/gi;
  for (const tagName of ["div", "section"] as const) {
    const tagSpecificRe = new RegExp(
      semanticRe.source.replace("<(div|section)", `<${tagName}`),
      "gi"
    );
    const blocks = extractBalancedTagBlocks(html, tagSpecificRe, tagName, 8);
    for (const b of blocks) {
      const text = extractParagraphsFromContainer(b, 18);
      if (text.length >= 60) candidates.push({ text, boost: 120 });
    }
  }

  // Combine Prothom Alo / modern portal multi-card story-element-text blocks if present
  const storyElementBlocks = extractBalancedTagBlocks(
    html,
    /<div\b[^>]*class=["'][^"']*story-element-text[^"']*["'][^>]*>/gi,
    "div",
    40
  );
  if (storyElementBlocks.length >= 2) {
    const combinedText = extractParagraphsFromContainer(storyElementBlocks.join("\n"), 18);
    if (combinedText.length >= 80) candidates.push({ text: combinedText, boost: 160 });
  }

  // 2. ALL <article> blocks (avoids picking a sidebar/ticker <article> teaser over the main article)
  const articleBlocks = extractBalancedTagBlocks(html, /<article\b[^>]*>/gi, "article", 12);
  for (const b of articleBlocks) {
    const text = extractParagraphsFromContainer(b, 18);
    if (text.length >= 60) candidates.push({ text, boost: 100 });
  }

  // 3. ALL <main> blocks
  const mainBlocks = extractBalancedTagBlocks(html, /<main\b[^>]*>/gi, "main", 4);
  for (const b of mainBlocks) {
    const text = extractParagraphsFromContainer(b, 20);
    if (text.length >= 60) candidates.push({ text, boost: 60 });
  }

  // 4. Body fallback only if semantic/article/main blocks did not yield substantial text
  if (candidates.every((c) => c.text.length < 180)) {
    const bodyMatch = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
    const fallbackText = extractParagraphsFromContainer(bodyMatch ? bodyMatch[1] : html, 34);
    if (fallbackText.length >= 80) candidates.push({ text: fallbackText, boost: 0 });
  }

  if (candidates.length === 0) return "";
  candidates.sort((a, b) => b.text.length + b.boost - (a.text.length + a.boost));
  return candidates[0].text;
}

function isBotChallengeHtml(html: string): boolean {
  const headSample = html.slice(0, 12_000);
  return (
    /<title>\s*(?:just a moment|attention required|access denied|checking your browser|security check)/i.test(
      headSample
    ) ||
    /cf-browser-verification|__cf_chl_|enable javascript and cookies to continue/i.test(headSample)
  );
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
  /^(?:দৈনিক ফটিকছড়ি প্রবাহ|দৈনিক ফটিকছড়ি প্রবাহ|Dainik Fatickchari Probaho|Fatickchari Probaho|Facebook|ফেসবুক|See more\.?|See less\.?|আরও দেখুন\.?|আরও পড়ুন\.?|আরও পড়ুন\.?|বিস্তারিত দেখুন\.?|বিস্তারিত পড়ুন\.?|Follow|ফলো করুন|Like|Comment|Share|Send|Copy link|Log in|Sign up|Watch more|Most relevant|Top comments|All reactions:?|Active)$/iu;

const FB_TIMESTAMP_OR_UI_LINE_RE =
  /^(?:just now|এইমাত্র|yesterday(?:\s+at\s+[\d:]+\s*(?:am|pm)?)?|গতকাল(?:\s+[\d০-৯:]+)?|[\d০-৯]+\s*(?:sec|secs|second|seconds|min|mins|minute|minutes|hr|hrs|hour|hours|day|days|wk|wks|week|weeks|mo|mos|month|months|yr|yrs|year|years)(?:\s+ago)?|[\d০-৯]+\s*(?:সেকেন্ড|মিনিট|ঘণ্টা|ঘন্টা|দিন|সপ্তাহ|মাস|বছর)\s*(?:আগে|পূর্বে)|[\d০-৯]+\s*[smhdwy]|(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+[\d০-৯]{1,2}(?:,\s*[\d০-৯]{4})?(?:\s+at\s+[\d:]+\s*(?:am|pm)?)?|[\d০-৯]{1,2}\s+(?:january|february|march|april|may|june|july|august|september|october|november|december)(?:\s+[\d০-৯]{4})?(?:\s+at\s+[\d:]+\s*(?:am|pm)?)?|[\d.,০-৯]+\s*[KkMmBb]?\s*(?:টি\s*)?(?:ভিউ|দেখেছেন|প্রতিক্রিয়া|প্রতিক্রিয়া|রিঅ্যাক্ট|লাইক|মন্তব্য|কমেন্ট|শেয়ার|শেয়ার|views?|reactions?|likes?|comments?|shares?|plays?)|[\d.,০-৯]+[KkMm]?)$/iu;

const FB_LOGIN_EXACT_RE =
  /^(?:log\s*in(?:\s+or\s+sign\s+up)?(?:\s+to\s+(?:view|facebook))?|log\s*into\s*facebook|facebook|facebook\s*[-–—|]\s*log\s*in.*|video|reels?|watch|error|redirecting\.{0,3}|sorry,?\s*something\s+went\s+wrong\.?|page\s+isn['’]?t\s+available\.?)$/iu;

const FB_LOGIN_SUBSTRING_RE =
  /(?:log\s*into\s*facebook\s+to\s+start\s+sharing|see\s+posts,\s*photos\s+and\s+more\s+on\s+facebook|log\s*in\s+or\s+sign\s+up\s+to\s+view|create\s+an\s+account\s+or\s+log\s*into\s+facebook|connect\s+with\s+friends\s+and\s+the\s+world\s+around\s+you\s+on\s+facebook|you\s+must\s+log\s*in\s+to\s+continue|this\s+(?:content|video|facebook\s+post)\s+isn['’]?t\s+available|this\s+facebook\s+post\s+is\s+no\s+longer\s+available|facebook-এ\s*লগ\s*ইন\s*করুন|ফেসবুকে\s*লগ\s*ইন\s*করুন|বন্ধু,\s*পরিবার\s*(?:এবং|ও)\s*পরিচিত\s*ব্যক্তিদের\s*সাথে\s*যোগাযোগ|যোগাযোগ\s*এবং\s*শে(?:য়|\u09DF)ার\s*করা\s*শুরু\s*করতে|facebook-এ\s*পোস্ট,\s*ফটো|দেখার\s*জন্য\s*লগ\s*ইন\s*করুন|আরও\s*দেখতে\s*লগ\s*ইন\s*করুন|অ্যাকাউন্ট\s*তৈরি\s*করুন\s*বা\s*facebook|আপনার\s*facebook\s*অ্যাকাউন্ট|ব্রাউজারটি\s*সমর্থিত\s*ন(?:য়|\u09DF)|javascript\s+is\s+not\s+available)/iu;

function isFacebookBoilerplateText(text: string): boolean {
  const t = String(text || "").normalize("NFC").replace(/\s+/g, " ").trim();
  if (!t) return true;
  if (FB_LOGIN_EXACT_RE.test(t)) return true;
  if (FB_LOGIN_SUBSTRING_RE.test(t)) return true;
  return false;
}

const NOISE_SEO_HASHTAG_RE =
  /^(?:reels?|reelsfb|reelsvideo|fbb?|viral(?:post)?|trending|trend|fyp|foryou(?:page)?|explore(?:page)?|video|videos|watch|shorts?|follow|like|share|subscribe|newsfeed)$/i;

const SERVER_SEO_TOPIC_RULES: Array<{ tag: string; pattern: RegExp }> = [
  { tag: "#ফটিকছড়ি", pattern: /ফটিকছড়ি|ফটিকছড়ি|fatickchari/i },
  { tag: "#চট্টগ্রাম", pattern: /চট্টগ্রাম|চট্টলা|chattogram|chittagong/i },
  { tag: "#নাজিরহাট", pattern: /নাজিরহাট|nazirhat/i },
  { tag: "#ভুজপুর", pattern: /ভুজপুর|bhujpur/i },
  { tag: "#কাঞ্চননগর", pattern: /কাঞ্চননগর|kanchannagar/i },
  { tag: "#মাইজভান্ডার", pattern: /মাইজভান্ডার|maizbhandar/i },
  { tag: "#হাটহাজারী", pattern: /হাটহাজারী|hathazari/i },
  { tag: "#রাউজান", pattern: /রাউজান|raozan/i },
  { tag: "#বাংলাদেশ", pattern: /বাংলাদেশ|ঢাকা|জাতীয়|সরকার|bangladesh/i },
  { tag: "#দুর্ঘটনা", pattern: /দুর্ঘটনা|বিদ্যুৎস্পৃষ্ট|মৃত্যু|আহত|নিহত|অগ্নিকাণ্ড|আগুন/i },
  { tag: "#আইন_শৃঙ্খলা", pattern: /পুলিশ|থানা|ওসি|মামলা|গ্রেপ্তার|র‍্যাব|আদালত|অভিযান/i },
  { tag: "#শিক্ষা", pattern: /স্কুল|কলেজ|মাদ্রাসা|বিশ্ববিদ্যালয়|শিক্ষা|পরীক্ষা|শিক্ষার্থী/i },
  { tag: "#খেলা", pattern: /ক্রিকেট|ফুটবল|খেলা|ম্যাচ|টুর্নামেন্ট|বিশ্বকাপ|বিপিএল/i },
  { tag: "#রাজনীতি", pattern: /নির্বাচন|রাজনীতি|বিএনপি|জামায়াত|আওয়ামী|সমাবেশ|সংসদ/i },
  { tag: "#স্বাস্থ্য", pattern: /হাসপাতাল|চিকিৎসা|স্বাস্থ্য|ডাক্তার|ডেঙ্গু/i },
  { tag: "#কৃষি_ও_আবহাওয়া", pattern: /কৃষি|চাষ|বৃষ্টি|বন্যা|ঘূর্ণিঝড়|আবহাওয়া/i },
  { tag: "#অর্থনীতি", pattern: /ব্যাংক|টাকা|বাজার|দাম|বাণিজ্য|রপ্তানি|বাজেট/i },
  { tag: "#আন্তর্জাতিক", pattern: /যুক্তরাষ্ট্র|ভারত|পাকিস্তান|চীন|গাজা|জাতিসংঘ|আন্তর্জাতিক/i },
];

function isUsefulSeoTag(rawTag: string): boolean {
  const clean = String(rawTag || "").trim().replace(/^#+/, "");
  if (!clean || clean.length < 2 || clean.length > 45) return false;
  if (/^(?:[0-9]{1,5}|[0-9a-f]{6})$/i.test(clean)) return false;
  if (NOISE_SEO_HASHTAG_RE.test(clean)) return false;
  return true;
}

function extractHashtagsServer(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const matches = String(text || "").matchAll(/#([\p{L}\p{M}\p{N}_]{1,60})/gu);
  for (const m of matches) {
    const rawTag = m[1]?.trim();
    if (!rawTag || !isUsefulSeoTag(rawTag)) continue;
    const tag = `#${rawTag}`;
    const key = tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(tag);
    }
  }
  return out;
}

function sliceHeadlineAtWordBoundary(text: string, maxLen = 125): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  const sub = clean.slice(0, maxLen);
  const lastSpace = sub.lastIndexOf(" ");
  return (lastSpace > 24 ? sub.slice(0, lastSpace) : sub).replace(/[|,:\-–—]+$/, "").trim();
}

function buildServerSeoTags(title: string, body: string, existingTags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of existingTags) {
    const clean = String(t || "").trim().replace(/^#+/, "").replace(/\s+/g, "_");
    if (!isUsefulSeoTag(clean)) continue;
    const tag = `#${clean}`;
    const key = tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(tag);
    }
  }
  const hay = `${title}\n${body}`;
  for (const rule of SERVER_SEO_TOPIC_RULES) {
    if (out.length >= 6) break;
    if (rule.pattern.test(hay) && !seen.has(rule.tag.toLowerCase())) {
      seen.add(rule.tag.toLowerCase());
      out.push(rule.tag);
    }
  }
  for (const fb of ["#ফটিকছড়ি", "#চট্টগ্রাম", "#বাংলাদেশ", "#সর্বশেষ_সংবাদ"]) {
    if (out.length >= 5) break;
    if (!seen.has(fb.toLowerCase())) {
      seen.add(fb.toLowerCase());
      out.push(fb);
    }
  }
  return out.slice(0, 7);
}

function stripNoiseServer(raw: string): string {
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
      .replace(/\s*(?:See more|See less|আরও দেখুন|আরও পড়ুন|আরও পড়ুন)\s*$/iu, "")
      .replace(/^\s*(?:বিস্তারিত|খবর|সংবাদ)\s*[:：\-–—]\s*/iu, "")
      .replace(/\s*[|•·]+\s*$/g, "")
      .replace(/^\s*[|•·]+\s*/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();

    if (!line) continue;
    if (NOISE_ONLY_LINE_RE.test(line)) continue;
    if (FB_TIMESTAMP_OR_UI_LINE_RE.test(line)) continue;
    if (/^[|\-–—·•.,:;!?*#\s]+$/u.test(line)) continue;
    cleanLines.push(line);
  }

  return cleanLines.join("\n").trim();
}

function cleanImportedServerPayload(
  rawTitle: string,
  rawBody: string,
  metaKeywords: string[] = []
): {
  title: string;
  body: string;
  tags: string;
} {
  const inlineHashtags = extractHashtagsServer(`${rawTitle}\n${rawBody}`);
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
    if (first.length <= 145) {
      headline = first;
      extraBodyLines.push(...titleLines.slice(1));
    } else {
      const sentenceMatch = first.match(/^(.{18,140}?[।?!.])\s+([\s\S]+)$/);
      if (sentenceMatch) {
        headline = sentenceMatch[1].trim();
        extraBodyLines.push(sentenceMatch[2].trim(), ...titleLines.slice(1));
      } else {
        headline = sliceHeadlineAtWordBoundary(first, 115);
        extraBodyLines.push(first, ...titleLines.slice(1));
      }
    }
  } else if (bodyLines.length > 0) {
    const first = bodyLines[0];
    if (first.length <= 145) {
      headline = first;
    } else {
      const sentenceMatch = first.match(/^(.{18,140}?[।?!.])\s+([\s\S]+)$/);
      headline = sentenceMatch ? sentenceMatch[1].trim() : sliceHeadlineAtWordBoundary(first, 115);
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
      const eKey = norm(extra);
      if (!eKey || eKey === hKey || seen.has(eKey)) continue;
      if (paragraphs.some((p) => norm(p).includes(eKey))) continue;
      paragraphs.push(extra);
      seen.add(eKey);
    }
  }
  if (paragraphs.length > 1 && hKey && norm(paragraphs[0]) === hKey) {
    paragraphs = paragraphs.slice(1);
  }

  const finalBody = paragraphs.length > 0 ? paragraphs.join("\n\n") : headline;
  const seoTags = buildServerSeoTags(headline, finalBody, [...inlineHashtags, ...metaKeywords]);

  return {
    title: headline,
    body: finalBody,
    tags: seoTags.join(" "),
  };
}

interface ExtractedHtmlNews {
  rawTitle: string;
  rawBody: string;
  rawTags?: string[];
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
    const { response, lastNonLoginUrl } = await safeFetchWithRedirectMeta(urlStr, {
      method: "GET",
      signal: controller.signal,
      headers,
    });

    const finalUrl = response.url || urlStr;
    const isLoginRedirect =
      finalUrl.includes("facebook.com/login") ||
      finalUrl.includes("facebook.com/checkpoint");
    const unwrappedNextUrl = isFb ? unwrapFacebookLoginNext(finalUrl) : null;
    const hopCanonical =
      isFb && lastNonLoginUrl && !/\/share\/|fb\.watch/i.test(lastNonLoginUrl)
        ? cleanFacebookCanonicalUrl(lastNonLoginUrl)
        : null;

    if (!response.ok && response.status >= 400) {
      return null;
    }

    const rawHtml = (await response.text()).slice(0, 4_500_000);
    if (!isFb && isBotChallengeHtml(rawHtml)) {
      return null;
    }

    const metaCanonical = isFb ? extractCanonicalUrlFromHtml(rawHtml, finalUrl) : null;
    const resolvedCanonical = unwrappedNextUrl || metaCanonical || hopCanonical;
    const metaTags = extractMetaTagsList(rawHtml);
    const jsonLd = extractJsonLdNews(rawHtml);
    const nextData = isFb ? {} : extractNextDataNews(rawHtml);
    const ogTitle = extractMetaContent(rawHtml, ["og:title", "twitter:title"]);
    const htmlTitleMatch = rawHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const fallbackTitle = htmlTitleMatch ? stripHtmlTags(htmlTitleMatch[1]) : "";
    const ogDescCandidates = [
      extractMetaContent(rawHtml, ["og:description"]),
      extractMetaContent(rawHtml, ["description"]),
      extractMetaContent(rawHtml, ["twitter:description"]),
    ].filter((d) => d && (!isFb || !isFacebookBoilerplateText(d)));
    const ogDesc = ogDescCandidates.sort((a, b) => b.length - a.length)[0] || "";

    const embedded = isFb ? extractFacebookEmbeddedPost(rawHtml) : { text: "", image: "" };
    const extractedParagraphs = isFb ? "" : extractArticleParagraphs(rawHtml);

    const pickClean = (val: string) =>
      isFb && isFacebookBoilerplateText(val) ? "" : val.trim();

    let candidateTitle = pickClean(jsonLd.title || nextData.title || ogTitle || "");
    if (!candidateTitle || !stripNoiseServer(candidateTitle)) {
      candidateTitle = pickClean(fallbackTitle);
    }
    if (candidateTitle && !stripNoiseServer(candidateTitle)) {
      candidateTitle = "";
    }

    // Rank all body candidates by completeness and length so a short JSON-LD teaser never hides full DOM paragraphs
    const bodyCandidates = [
      pickClean(embedded.text || ""),
      pickClean(extractedParagraphs || ""),
      pickClean(jsonLd.body || ""),
      pickClean(nextData.body || ""),
      pickClean(jsonLd.description || ""),
      pickClean(ogDesc || ""),
    ].filter(Boolean);

    let candidateBody = "";
    for (const cand of bodyCandidates) {
      if (!candidateBody) {
        candidateBody = cand;
        continue;
      }
      const curTruncated = /(?:\.\.\.|…)\s*$/.test(candidateBody);
      const nextTruncated = /(?:\.\.\.|…)\s*$/.test(cand);
      if (
        (curTruncated && !nextTruncated && cand.length >= 60) ||
        cand.length > candidateBody.length + 40
      ) {
        candidateBody = cand;
      }
    }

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
        : resolveUrlMaybe(
            jsonLd.image || ogImage || embedded.image || nextData.image || linkImg,
            finalUrl
          );

    return {
      rawTitle: candidateTitle || candidateBody,
      rawBody: candidateBody || candidateTitle,
      rawTags: [...(jsonLd.keywords || []), ...metaTags],
      imageUrl,
      finalUrl: metaCanonical || finalUrl,
      isLoginGate: isLoginRedirect && !hasValidText,
      unwrappedNextUrl: resolvedCanonical,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFacebookPluginEndpoint(
  urlStr: string,
  endpoint: "post.php" | "video.php"
): Promise<ExtractedHtmlNews | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const cleanHref = cleanFacebookCanonicalUrl(urlStr);
    const pluginUrl = `https://www.facebook.com/plugins/${endpoint}?href=${encodeURIComponent(cleanHref)}&show_text=true&width=500`;
    const resp = await safeFetchWithRedirectCheck(pluginUrl, {
      method: "GET",
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "bn-BD,bn;q=0.9,en;q=0.8",
      },
    });
    if (!resp.ok) return null;
    const html = (await resp.text()).slice(0, 1_500_000);

    // Check explicit unavailable post notices in plugin body before parsing
    if (
      /this facebook post is no longer available|post isn['’]?t available|may have been removed/i.test(
        html
      )
    ) {
      return null;
    }

    // Extract balanced userContent/_5pbx/post_message container and strip hidden ellipsis / "See more" toggles
    const userContentInner = extractPostMessageContainerHtml(html);
    const sanitizedScope = stripFacebookHiddenEllipsis(userContentInner || html);

    const pMatches = sanitizedScope.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi);
    const parts: string[] = [];
    for (const m of pMatches) {
      const clean = stripHtmlTagsPreserveBreaks(m[1]);
      if (clean && !isFacebookBoilerplateText(clean)) {
        parts.push(clean);
      }
      if (parts.length >= 30) break;
    }

    const fullScopeText = userContentInner ? stripHtmlTagsPreserveBreaks(sanitizedScope) : "";
    const joinedParts = parts.join("\n\n").trim();
    const embedded = extractFacebookEmbeddedPost(html);

    let text = joinedParts;
    if (fullScopeText.length > text.length + 25 && !isFacebookBoilerplateText(fullScopeText)) {
      text = fullScopeText;
    }
    if (embedded.text && (!text || embedded.text.length > text.length + 25)) {
      text = embedded.text;
    }
    text = text.trim();
    if (!text || isFacebookBoilerplateText(text)) return null;

    let imageUrl: string | null = embedded.image || null;
    if (!imageUrl) {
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
    }

    return {
      rawTitle: text,
      rawBody: text,
      imageUrl,
      finalUrl: cleanHref,
      isLoginGate: false,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFacebookPluginFallback(urlStr: string): Promise<ExtractedHtmlNews | null> {
  const cleanUrl = cleanFacebookCanonicalUrl(urlStr);
  const reelMatch = cleanUrl.match(/\/reel\/(\d+)/i);
  const isVideoLike = Boolean(reelMatch) || /\/(?:watch|videos?)\//i.test(cleanUrl);
  const endpoints: Array<"post.php" | "video.php"> = isVideoLike
    ? ["video.php", "post.php"]
    : ["post.php", "video.php"];
  const tasks: Array<Promise<ExtractedHtmlNews | null>> = endpoints.map((ep) =>
    fetchFacebookPluginEndpoint(cleanUrl, ep)
  );
  if (reelMatch?.[1]) {
    tasks.push(
      fetchFacebookPluginEndpoint(`https://www.facebook.com/watch/?v=${reelMatch[1]}`, "video.php")
    );
  }
  const results = await Promise.all(tasks);
  let best: ExtractedHtmlNews | null = null;
  for (const r of results) {
    if (!r) continue;
    if (!best || r.rawBody.length > best.rawBody.length) {
      best = r;
    }
  }
  return best;
}

function isTruncatedSnippet(text: string): boolean {
  const t = String(text || "").trim();
  if (!t) return true;
  if (/(?:\.\.\.|…)\s*$/.test(t)) return true;
  if (t.length < 180) return true;
  return false;
}

async function fetchMicrolinkFallback(urlStr: string, isFb: boolean): Promise<ExtractedHtmlNews | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const resp = await safeFetchWithRedirectCheck(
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
    if (isFb && isFacebookBoilerplateText(title)) title = "";
    if (isFb && isFacebookBoilerplateText(desc)) desc = "";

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
      const resp = await safeFetchWithRedirectCheck(imageUrl, {
        method: "GET",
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
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Method not allowed" });
    return;
  }

  const clientIp = getClientIp(req);
  if (!checkRateLimit(clientIp)) {
    res.setHeader("Retry-After", "60");
    res.status(429).json({
      ok: false,
      error: "অতিরিক্ত অনুরোধ পাঠানো হয়েছে। অনুগ্রহ করে ১ মিনিট পর আবার চেষ্টা করুন।",
    });
    return;
  }

  const authCheck = await verifyAdminRequestAuth(req);
  if (!authCheck.ok) {
    res.status(authCheck.status).json({
      ok: false,
      error: authCheck.error || "অননুমোদিত অনুরোধ।",
    });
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

  if (bodyObj.action === "proxy_image") {
    const rawImgUrl = String(bodyObj.url || "")
      .replace(/[\u200B-\u200F\uFEFF]/g, "")
      .trim();
    if (!rawImgUrl) {
      res.status(400).json({ ok: false, error: "ছবির বৈধ লিংক দিন।" });
      return;
    }
    try {
      const safeImgUrl = normalizeTargetUrl(rawImgUrl);
      if (
        (safeImgUrl.protocol !== "http:" && safeImgUrl.protocol !== "https:") ||
        isBlockedPrivateHost(safeImgUrl.hostname)
      ) {
        res.status(400).json({ ok: false, error: "এই ছবির লিংকটি অনুমোদিত নয়।" });
        return;
      }
      const isFbImg = isFacebookHostname(safeImgUrl.hostname);
      const imageDataUrl = await fetchImageAsDataUrl(safeImgUrl.toString(), isFbImg);
      if (!imageDataUrl) {
        res.status(200).json({ ok: false, error: "ছবিটি লোড করা যায়নি।" });
        return;
      }
      res.status(200).json({ ok: true, image_data_url: imageDataUrl });
      return;
    } catch {
      res.status(400).json({ ok: false, error: "ছবির লিংকটি সঠিক নয়।" });
      return;
    }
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
      rawTags: [],
      imageUrl: null,
      finalUrl: targetUrl.toString(),
      isLoginGate: false,
    };

    const mergeExtracted = (next: ExtractedHtmlNews | null) => {
      if (!next) return;
      const cleanTitle = isFb && isFacebookBoilerplateText(next.rawTitle) ? "" : next.rawTitle;
      const cleanBody = isFb && isFacebookBoilerplateText(next.rawBody) ? "" : next.rawBody;
      if (!cleanTitle && !cleanBody) return;

      if (cleanTitle) {
        const curCleanTitle = stripNoiseServer(extracted.rawTitle);
        const nextCleanTitle = stripNoiseServer(cleanTitle);
        const curTitleLooksWeak =
          !curCleanTitle ||
          /(?:\.\.\.|…)\s*$/.test(curCleanTitle) ||
          curCleanTitle.length > 160;
        if (!extracted.rawTitle || (curTitleLooksWeak && nextCleanTitle && nextCleanTitle.length <= 160)) {
          extracted.rawTitle = cleanTitle;
        }
      }
      if (!extracted.rawBody && cleanBody) {
        extracted.rawBody = cleanBody;
      } else if (cleanBody) {
        const curCleanLen = stripNoiseServer(extracted.rawBody).length;
        const nextCleanLen = stripNoiseServer(cleanBody).length;
        const curTruncated = /(?:\.\.\.|…)\s*$/.test(extracted.rawBody.trim());
        const nextTruncated = /(?:\.\.\.|…)\s*$/.test(cleanBody.trim());
        if (
          (curTruncated && !nextTruncated && nextCleanLen >= 50) ||
          nextCleanLen > curCleanLen + 20
        ) {
          extracted.rawBody = cleanBody;
        }
      }
      if (Array.isArray(next.rawTags) && next.rawTags.length > 0) {
        extracted.rawTags = Array.from(new Set([...(extracted.rawTags || []), ...next.rawTags]));
      }
      if (!extracted.imageUrl && next.imageUrl) extracted.imageUrl = next.imageUrl;
      if (next.finalUrl && !next.finalUrl.includes("/login")) extracted.finalUrl = next.finalUrl;
    };

    const hasFullContent = () =>
      Boolean(
        (extracted.rawTitle || extracted.rawBody) &&
          extracted.imageUrl &&
          !isTruncatedSnippet(extracted.rawBody)
      );

    if (isFb) {
      const fbCrawlerHdrs = {
        "User-Agent": "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "bn-BD,bn;q=0.9,en;q=0.8",
      };
      const chromeDesktopHdrs = {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "bn-BD,bn;q=0.9,en;q=0.8",
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "none",
        "Upgrade-Insecure-Requests": "1",
      };
      const androidMobileHdrs = {
        "User-Agent":
          "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "bn-BD,bn;q=0.9,en;q=0.8",
      };

      const isShareOrShortLink = /\/share\/|fb\.watch/i.test(targetUrl.toString());

      // Stage 1 (parallel): resolve canonical URL + OG metadata + direct Chrome/plugin if already canonical
      const stage1Tasks: Array<Promise<ExtractedHtmlNews | null>> = [
        fetchAndParseUrl(targetUrl.toString(), fbCrawlerHdrs, true, 3400),
      ];
      if (!isShareOrShortLink) {
        const cleanDirect = cleanFacebookCanonicalUrl(targetUrl.toString());
        stage1Tasks.push(
          fetchAndParseUrl(cleanDirect, chromeDesktopHdrs, true, 3400),
          fetchFacebookPluginFallback(cleanDirect)
        );
      }

      const stage1Results = await Promise.allSettled(stage1Tasks);
      let resolvedCanonicalUrl: string | null = null;
      for (const r of stage1Results) {
        if (r.status !== "fulfilled" || !r.value) continue;
        if (!resolvedCanonicalUrl) {
          resolvedCanonicalUrl =
            r.value.unwrappedNextUrl ||
            (!r.value.finalUrl.includes("/share/") && !r.value.finalUrl.includes("/login")
              ? cleanFacebookCanonicalUrl(r.value.finalUrl)
              : null);
        }
        mergeExtracted(r.value);
      }

      // Stage 2 (parallel, if content missing or truncated): query canonical URL across Chrome, mbasic, m, and embed plugins
      if (!hasFullContent()) {
        const canonicalClean = cleanFacebookCanonicalUrl(
          resolvedCanonicalUrl || extracted.finalUrl || targetUrl.toString()
        );
        const mbasicUrl = (() => {
          try {
            const u = new URL(canonicalClean);
            u.hostname = "mbasic.facebook.com";
            return u.toString();
          } catch {
            return canonicalClean;
          }
        })();
        const mobileUrl = (() => {
          try {
            const u = new URL(canonicalClean);
            u.hostname = "m.facebook.com";
            return u.toString();
          } catch {
            return canonicalClean;
          }
        })();

        const stage2Tasks: Array<Promise<ExtractedHtmlNews | null>> = [
          fetchAndParseUrl(canonicalClean, chromeDesktopHdrs, true, 3600),
          fetchAndParseUrl(mbasicUrl, androidMobileHdrs, true, 3600),
          fetchAndParseUrl(mobileUrl, androidMobileHdrs, true, 3600),
          fetchFacebookPluginFallback(canonicalClean),
        ];
        const stage2Results = await Promise.allSettled(stage2Tasks);
        for (const r of stage2Results) {
          if (r.status === "fulfilled" && r.value) {
            mergeExtracted(r.value);
          }
        }
      }

      // Stage 3 (parallel, only if STILL truncated/missing image): Microlink + TelegramBot + WhatsApp bots
      if (!extracted.rawTitle || !extracted.imageUrl || isTruncatedSnippet(extracted.rawBody)) {
        const bestTarget = cleanFacebookCanonicalUrl(
          resolvedCanonicalUrl || extracted.finalUrl || targetUrl.toString()
        );
        const stage3Results = await Promise.allSettled([
          fetchMicrolinkFallback(bestTarget, true),
          fetchAndParseUrl(
            bestTarget,
            {
              "User-Agent": "TelegramBot (like TwitterBot)",
              Accept: "text/html,application/xhtml+xml",
              "Accept-Language": "bn-BD,bn;q=0.9,en;q=0.8",
            },
            true,
            2500
          ),
          fetchAndParseUrl(
            bestTarget,
            {
              "User-Agent": "WhatsApp/2.24.21.79 A",
              Accept: "text/html,application/xhtml+xml",
              "Accept-Language": "bn-BD,bn;q=0.9,en;q=0.8",
            },
            true,
            2500
          ),
        ]);
        for (const r of stage3Results) {
          if (r.status === "fulfilled" && r.value) {
            mergeExtracted(r.value);
          }
        }
      }
    } else {
      const chromeNonFbHeaders = {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "bn-BD,bn;q=0.9,en;q=0.8",
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "cross-site",
        Referer: "https://www.google.com/",
      };
      const resNonFb = await fetchAndParseUrl(
        targetUrl.toString(),
        chromeNonFbHeaders,
        false,
        4500
      );
      mergeExtracted(resNonFb);

      const cleanExtractedBody = stripNoiseServer(extracted.rawBody);
      const needsMoreDescription =
        !resNonFb ||
        !cleanExtractedBody ||
        cleanExtractedBody.length < 220 ||
        isTruncatedSnippet(cleanExtractedBody) ||
        cleanExtractedBody === stripNoiseServer(extracted.rawTitle);

      if (needsMoreDescription) {
        const fallbackResults = await Promise.allSettled([
          fetchAndParseUrl(
            targetUrl.toString(),
            {
              "User-Agent": "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
              Accept: "text/html,application/xhtml+xml",
              "Accept-Language": "bn-BD,bn;q=0.9,en;q=0.8",
            },
            false,
            3500
          ),
          fetchAndParseUrl(
            targetUrl.toString(),
            {
              "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
              Accept: "text/html,application/xhtml+xml",
              "Accept-Language": "bn-BD,bn;q=0.9,en;q=0.8",
            },
            false,
            3500
          ),
          fetchMicrolinkFallback(targetUrl.toString(), false),
        ]);
        for (const r of fallbackResults) {
          if (r.status === "fulfilled" && r.value) {
            mergeExtracted(r.value);
          }
        }
      }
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

    const cleaned = cleanImportedServerPayload(
      extracted.rawTitle,
      extracted.rawBody,
      extracted.rawTags || []
    );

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

    const bodyTruncated = /(?:\.\.\.|…)\s*$/.test(cleaned.body.trim()) ||
      /(?:\.\.\.|…)\s*$/.test(extracted.rawBody.trim());

    res.setHeader("Cache-Control", "no-store");
    res.status(200).json({
      ok: true,
      title: cleaned.title,
      body: cleaned.body,
      tags: cleaned.tags,
      body_truncated: bodyTruncated,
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
