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

export interface ImportedPagePost {
  externalId: string;
  title: string;
  body: string;
  tags: string;
  categoryHint: string | null;
  imageUrl: string | null;
  sourceUrl: string | null;
  publishedAt: string | null;
}

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQ = 20;
const pageImportRateMap = new Map<string, number[]>();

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
  const prev = pageImportRateMap.get(key) || [];
  const recent = prev.filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_REQ) {
    pageImportRateMap.set(key, recent);
    return false;
  }
  recent.push(now);
  pageImportRateMap.set(key, recent);
  if (pageImportRateMap.size > 400) {
    for (const [k, list] of pageImportRateMap.entries()) {
      if (list.every((ts) => now - ts >= RATE_WINDOW_MS)) {
        pageImportRateMap.delete(k);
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
  }
  return parsed;
}

async function safeFetchOutbound(urlStr: string, init: RequestInit, maxRedirects = 5): Promise<Response> {
  let current = urlStr;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    await assertSafeOutboundUrl(current);
    const resp = await fetch(current, { ...init, redirect: "manual" });
    if (resp.status >= 300 && resp.status < 400) {
      const loc = resp.headers.get("location");
      if (!loc) return resp;
      const nextUrl = new URL(loc, current).toString();
      await assertSafeOutboundUrl(nextUrl);
      current = nextUrl;
      continue;
    }
    return resp;
  }
  throw new Error("Too many redirects");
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
        // Fall through
      }
    }
  }

  const sbUrl = (getEnvVar("VITE_SUPABASE_URL") || getEnvVar("NEXT_PUBLIC_SUPABASE_URL")).replace(/\/+$/, "");
  const sbKey = getEnvVar("VITE_SUPABASE_ANON_KEY") || getEnvVar("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  if (!sbUrl || !sbKey) {
    return { ok: false, status: 401, error: "অ্যাডমিন যাচাইকরণ কনফিগার করা নেই।" };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const resp = await fetch(`${sbUrl}/auth/v1/user`, {
        method: "GET",
        headers: { apikey: sbKey, Authorization: `Bearer ${token}` },
        signal: controller.signal,
      });
      if (!resp.ok) {
        return { ok: false, status: 401, error: "সেশনের মেয়াদ শেষ হয়েছে। আবার লগইন করুন।" };
      }
      const userData = (await resp.json()) as { email?: string };
      const userEmail = String(userData?.email || "").trim().toLowerCase();
      if (!userEmail) {
        return { ok: false, status: 403, error: "অবৈধ অ্যাডমিন অ্যাকাউন্ট।" };
      }

      const allowRaw =
        getEnvVar("ADMIN_EMAIL") || getEnvVar("ALLOWED_ADMIN_EMAILS") || getEnvVar("VITE_ADMIN_EMAIL");
      if (allowRaw) {
        const allowed = allowRaw.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
        if (allowed.length > 0 && !allowed.includes(userEmail)) {
          return { ok: false, status: 403, error: "এই ইমেইলটি অ্যাডমিন হিসেবে অনুমোদিত নয়।" };
        }
      }

      const allowRes = await fetch(`${sbUrl}/rest/v1/admin_users?select=email&limit=10`, {
        method: "GET",
        headers: { apikey: sbKey, Authorization: `Bearer ${token}` },
        signal: controller.signal,
      }).catch(() => null);
      if (allowRes && allowRes.ok) {
        const rows = (await allowRes.json()) as Array<{ email?: string }>;
        if (Array.isArray(rows) && rows.length > 0) {
          const matched = rows.some((r) => String(r.email || "").trim().toLowerCase() === userEmail);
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

function decodeHtmlEntities(input: string): string {
  return String(input || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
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
      const c = Number(dec);
      if (Number.isInteger(c) && c > 0 && c <= 0x10ffff) {
        try {
          return String.fromCodePoint(c);
        } catch {
          return "";
        }
      }
      return "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const c = parseInt(hex, 16);
      if (Number.isInteger(c) && c > 0 && c <= 0x10ffff) {
        try {
          return String.fromCodePoint(c);
        } catch {
          return "";
        }
      }
      return "";
    });
}

function stripHtmlTagsPreserveBreaks(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(?:p|div|li|h[1-6]|blockquote)>/gi, "\n\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/[ \t\f\v]+/g, " ")
      .replace(/ *\n */g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  );
}

const FB_METRIC_PREFIX_RE =
  /^(?:[\d.,০-৯]+\s*[KkMmBb]?\s*(?:টি\s*)?(?:ভিউ|দেখেছেন|প্রতিক্রিয়া|প্রতিক্রিয়া|রিঅ্যাক্ট|লাইক|মন্তব্য|কমেন্ট|শেয়ার|শেয়ার|ফলোয়ার|views?|reactions?|likes?|comments?|shares?|plays?)(?:\s*[·•,|/&-]\s*[\d.,০-৯]+\s*[KkMmBb]?\s*(?:টি\s*)?(?:ভিউ|দেখেছেন|প্রতিক্রিয়া|প্রতিক্রিয়া|রিঅ্যাক্ট|লাইক|মন্তব্য|কমেন্ট|শেয়ার|শেয়ার|ফলোয়ার|views?|reactions?|likes?|comments?|shares?|plays?))*)\s*[|•·\-–—:]\s*/iu;

const TRAILING_BRAND_SUFFIX_RE =
  /\s*[|\-–—]\s*(?:Facebook|ফেসবুক|Facebook Watch|Reels?|দৈনিক ফটিকছড়ি প্রবাহ|দৈনিক ফটিকছড়ি প্রবাহ|Dainik Fatickchari Probaho|Fatickchari Probaho)\s*$/iu;

const NOISE_ONLY_LINE_RE =
  /^(?:দৈনিক ফটিকছড়ি প্রবাহ|দৈনিক ফটিকছড়ি প্রবাহ|Dainik Fatickchari Probaho|Fatickchari Probaho|Facebook|ফেসবুক|See more\.?|See less\.?|আরও দেখুন\.?|আরও পড়ুন\.?|আরও পড়ুন\.?|বিস্তারিত দেখুন\.?|বিস্তারিত পড়ুন\.?|Follow|ফলো করুন|Like|Comment|Share|Send|Copy link|Log in|Sign up|Watch more)$/iu;

const NOISE_SEO_HASHTAG_RE =
  /^(?:reels?|reelsfb|reelsvideo|fbb?|viral(?:post)?|trending|trend|fyp|foryou(?:page)?|explore(?:page)?|video|videos|watch|shorts?|follow|like|share|subscribe|newsfeed)$/i;

const CATEGORY_RULES: Array<{ category: string; pattern: RegExp }> = [
  { category: "ফটিকছড়ি", pattern: /ফটিকছড়ি|ফটিকছড়ি|নাজিরহাট|ভুজপুর|নানুপুর|কাঞ্চননগর|মাইজভান্ডার|fatickchari/i },
  { category: "চট্টগ্রাম", pattern: /চট্টগ্রাম|চট্টলা|chattogram|chittagong|কক্সবাজার|রাউজান|হাটহাজারী/i },
  { category: "খেলা", pattern: /ক্রিকেট|ফুটবল|বিশ্বকাপ|খেলা|টাইগার|ম্যাচ|গোল|উইকেট|বিপিএল/i },
  { category: "রাজনীতি", pattern: /নির্বাচন|বিএনপি|আওয়ামী|জামায়াত|সংসদ|রাজনীতি|প্রার্থী|সমাবেশ/i },
  { category: "শিক্ষা", pattern: /পরীক্ষা|স্কুল|কলেজ|বিশ্ববিদ্যালয়|ভর্তি|শিক্ষার্থী|ফলাফল|এসএসসি|এইচএসসি/i },
  { category: "অর্থনীতি", pattern: /ব্যাংক|টাকা|ডলার|বাজার|দাম|বাণিজ্য|রপ্তানি|বাজেট/i },
  { category: "আন্তর্জাতিক", pattern: /যুক্তরাষ্ট্র|ভারত|পাকিস্তান|চীন|রাশিয়া|ইউক্রেন|ফিলিস্তিন|গাজা|জাতিসংঘ/i },
  { category: "মতামত", pattern: /মতামত|কলাম|সম্পাদকীয়|বিশ্লেষণ/i },
];

const SERVER_SEO_TOPIC_RULES: Array<{ tag: string; pattern: RegExp }> = [
  { tag: "#ফটিকছড়ি", pattern: /ফটিকছড়ি|ফটিকছড়ি|fatickchari/i },
  { tag: "#চট্টগ্রাম", pattern: /চট্টগ্রাম|চট্টলা|chattogram|chittagong/i },
  { tag: "#নাজিরহাট", pattern: /নাজিরহাট|nazirhat/i },
  { tag: "#ভুজপুর", pattern: /ভুজপুর|bhujpur/i },
  { tag: "#কাঞ্চননগর", pattern: /কাঞ্চননগর|kanchannagar/i },
  { tag: "#মাইজভান্ডার", pattern: /মাইজভান্ডার|maizbhandar/i },
  { tag: "#হাটহাজারী", pattern: /হাটহাজারী|hathazari/i },
  { tag: "#বাংলাদেশ", pattern: /বাংলাদেশ|ঢাকা|জাতীয়|সরকার|bangladesh/i },
  { tag: "#দুর্ঘটনা", pattern: /দুর্ঘটনা|বিদ্যুৎস্পৃষ্ট|মৃত্যু|আহত|নিহত|অগ্নিকাণ্ড|আগুন/i },
  { tag: "#আইন_শৃঙ্খলা", pattern: /পুলিশ|থানা|ওসি|মামলা|গ্রেপ্তার|র‍্যাব|আদালত|অভিযান/i },
  { tag: "#শিক্ষা", pattern: /স্কুল|কলেজ|মাদ্রাসা|বিশ্ববিদ্যালয়|শিক্ষা|পরীক্ষা|শিক্ষার্থী/i },
  { tag: "#খেলা", pattern: /ক্রিকেট|ফুটবল|খেলা|ম্যাচ|টুর্নামেন্ট|বিশ্বকাপ|বিপিএল/i },
  { tag: "#রাজনীতি", pattern: /নির্বাচন|রাজনীতি|বিএনপি|জামায়াত|আওয়ামী|সমাবেশ|সংসদ/i },
  { tag: "#স্বাস্থ্য", pattern: /হাসপাতাল|চিকিৎসা|স্বাস্থ্য|ডাক্তার|ডেঙ্গু/i },
  { tag: "#অর্থনীতি", pattern: /ব্যাংক|টাকা|বাজার|দাম|বাণিজ্য|রপ্তানি|বাজেট/i },
];

function extractHashtagsServer(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of String(text || "").matchAll(/#([\p{L}\p{M}\p{N}_]{1,60})/gu)) {
    const clean = m[1]?.trim();
    if (!clean || clean.length < 2 || clean.length > 45) continue;
    if (/^(?:[0-9]{1,5}|[0-9a-f]{6})$/i.test(clean) || NOISE_SEO_HASHTAG_RE.test(clean)) continue;
    const tag = `#${clean}`;
    const key = tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(tag);
    }
  }
  return out;
}

function sliceHeadlineAtWordBoundary(text: string, maxLen = 115): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  const sub = clean.slice(0, maxLen);
  const lastSpace = sub.lastIndexOf(" ");
  return (lastSpace > 24 ? sub.slice(0, lastSpace) : sub).replace(/[|,:\-–—]+$/, "").trim();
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
    line = line
      .trim()
      .replace(TRAILING_BRAND_SUFFIX_RE, "")
      .replace(/#[\p{L}\p{M}\p{N}_]{1,60}/gu, " ")
      .replace(/\s*(?:See more|See less|আরও দেখুন|আরও পড়ুন|আরও পড়ুন)\s*$/iu, "")
      .replace(/^\s*(?:বিস্তারিত|খবর|সংবাদ)\s*[:：\-–—]\s*/iu, "")
      .replace(/\s*[|•·]+\s*$/g, "")
      .replace(/^\s*[|•·]+\s*/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();
    if (!line || NOISE_ONLY_LINE_RE.test(line) || /^[|\-–—·•.,:;!?*#\s]+$/u.test(line)) continue;
    cleanLines.push(line);
  }
  return cleanLines.join("\n").trim();
}

function buildPostFields(
  rawTitle: string,
  rawBody: string,
  externalId: string,
  imageUrl: string | null,
  sourceUrl: string | null,
  publishedAt: string | null
): ImportedPagePost | null {
  const inlineTags = extractHashtagsServer(`${rawTitle}\n${rawBody}`);
  const titleLines = stripNoiseServer(rawTitle).split("\n").map((l) => l.trim()).filter(Boolean);
  const bodyLines = stripNoiseServer(rawBody).split("\n").map((l) => l.trim()).filter(Boolean);

  let headline = "";
  const extraBodyLines: string[] = [];
  if (titleLines.length > 0) {
    const first = titleLines[0].replace(/^(?:🔴|⚡|🚨|📢|📰|📌|✅|▶️|👉|▪️|•|\*|-)+\s*/u, "").trim();
    if (first.length <= 145) {
      headline = first;
      extraBodyLines.push(...titleLines.slice(1));
    } else {
      const sm = first.match(/^(.{18,140}?[।?!.])\s+([\s\S]+)$/);
      if (sm) {
        headline = sm[1].trim();
        extraBodyLines.push(sm[2].trim(), ...titleLines.slice(1));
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
      const sm = first.match(/^(.{18,140}?[।?!.])\s+([\s\S]+)$/);
      headline = sm ? sm[1].trim() : sliceHeadlineAtWordBoundary(first, 115);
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
  if (!headline || headline.length < 8) return null;

  const hay = `${headline}\n${finalBody}`;
  let categoryHint: string | null = null;
  for (const rule of CATEGORY_RULES) {
    if (rule.pattern.test(hay)) {
      categoryHint = rule.category;
      break;
    }
  }

  const seenTags = new Set<string>();
  const tagsList: string[] = [];
  for (const t of inlineTags) {
    if (!seenTags.has(t.toLowerCase())) {
      seenTags.add(t.toLowerCase());
      tagsList.push(t);
    }
  }
  if (categoryHint) {
    const cTag = `#${categoryHint.replace(/\s+/g, "_")}`;
    if (!seenTags.has(cTag.toLowerCase())) {
      seenTags.add(cTag.toLowerCase());
      tagsList.push(cTag);
    }
  }
  for (const rule of SERVER_SEO_TOPIC_RULES) {
    if (tagsList.length >= 6) break;
    if (rule.pattern.test(hay) && !seenTags.has(rule.tag.toLowerCase())) {
      seenTags.add(rule.tag.toLowerCase());
      tagsList.push(rule.tag);
    }
  }
  for (const fb of ["#ফটিকছড়ি", "#চট্টগ্রাম", "#বাংলাদেশ", "#সর্বশেষ_সংবাদ"]) {
    if (tagsList.length >= 5) break;
    if (!seenTags.has(fb.toLowerCase())) {
      seenTags.add(fb.toLowerCase());
      tagsList.push(fb);
    }
  }

  return {
    externalId,
    title: headline,
    body: finalBody,
    tags: tagsList.slice(0, 7).join(" "),
    categoryHint,
    imageUrl,
    sourceUrl,
    publishedAt,
  };
}

function extractFacebookPageId(rawInput: string): string {
  const trimmed = String(rawInput || "").trim();
  if (!trimmed) return "";
  if (/^[0-9]{6,22}$/.test(trimmed)) return trimmed;
  if (/^[A-Za-z0-9.]{3,80}$/.test(trimmed)) return trimmed;

  try {
    const u = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    const idParam = u.searchParams.get("id");
    if (idParam && /^[0-9]{6,22}$/.test(idParam)) return idParam;

    const decodedPath = decodeURIComponent(u.pathname).replace(/\/+$/, "");
    // Matches /p/দৈনিক-ফটিকছড়ি-প্রবাহ-100053302069608 or /pages/Name/100053302069608
    const trailingDigits = decodedPath.match(/[-/](\d{8,22})$/);
    if (trailingDigits?.[1]) return trailingDigits[1];

    const segs = decodedPath.split("/").filter(Boolean);
    if (segs.length >= 1 && segs[0] !== "p" && segs[0] !== "pages" && segs[0] !== "profile.php") {
      return segs[0];
    }
    if (segs.length >= 2) {
      return segs[segs.length - 1];
    }
  } catch {
    const fallbackDigits = trimmed.match(/(\d{8,22})/);
    if (fallbackDigits?.[1]) return fallbackDigits[1];
  }
  return "";
}

async function fetchGraphPagePosts(
  pageId: string,
  token: string,
  limit = 20
): Promise<{ ok: boolean; posts?: ImportedPagePost[]; pageName?: string; error?: string }> {
  const cleanLimit = Math.min(35, Math.max(5, limit));
  const fields = "id,message,story,created_time,full_picture,permalink_url,attachments{media,subattachments}";

  const callGraphPosts = async (targetPageId: string, accessToken: string) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const apiUrl = `https://graph.facebook.com/v21.0/${encodeURIComponent(targetPageId)}/posts?fields=${encodeURIComponent(fields)}&limit=${cleanLimit}`;
      const resp = await fetch(apiUrl, {
        method: "GET",
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: controller.signal,
      });
      const data = (await resp.json()) as {
        data?: Array<{
          id?: string;
          message?: string;
          story?: string;
          created_time?: string;
          full_picture?: string;
          permalink_url?: string;
          attachments?: {
            data?: Array<{
              media?: { image?: { src?: string } };
              subattachments?: { data?: Array<{ media?: { image?: { src?: string } } }> };
            }>;
          };
        }>;
        error?: { message?: string; code?: number };
      };
      return { ok: resp.ok, status: resp.status, data };
    } finally {
      clearTimeout(timer);
    }
  };

  let activeToken = token.trim();
  let result = await callGraphPosts(pageId, activeToken);

  // If caller pasted a User Access Token instead of a Page Access Token, automatically resolve matching Page Token via /me/accounts
  if (!result.ok || !Array.isArray(result.data?.data) || result.data.data.length === 0) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const acctResp = await fetch(
        "https://graph.facebook.com/v21.0/me/accounts?fields=id,name,access_token&limit=50",
        {
          method: "GET",
          headers: { Authorization: `Bearer ${activeToken}` },
          signal: controller.signal,
        }
      ).catch(() => null);
      if (acctResp && acctResp.ok) {
        const acctJson = (await acctResp.json()) as {
          data?: Array<{ id?: string; name?: string; access_token?: string }>;
        };
        const pages = acctJson?.data || [];
        const matched =
          pages.find((p) => String(p.id || "") === pageId) ||
          (pages.length === 1 ? pages[0] : undefined);
        if (matched?.access_token && matched.id) {
          activeToken = matched.access_token;
          const retry = await callGraphPosts(matched.id, activeToken);
          if (retry.ok && Array.isArray(retry.data?.data)) {
            result = retry;
          }
        }
      }
    } finally {
      clearTimeout(timer);
    }
  }

  if (!result.ok || result.data?.error) {
    const errMsg = result.data?.error?.message || "Graph API ত্রুটি";
    if (/expired|invalid|token|session/i.test(errMsg)) {
      return {
        ok: false,
        error: "আপনার Facebook Access Token-এর মেয়াদ শেষ বা সঠিক নয়। Meta Graph Explorer থেকে নতুন Page Access Token দিন।",
      };
    }
    if (/permission|pages_read_engagement|requires/i.test(errMsg)) {
      return {
        ok: false,
        error: "এই টোকেনে 'pages_read_engagement' অনুমতি নেই। Meta Graph Explorer-এ এই অনুমতিটি যুক্ত করে Page Token নিন।",
      };
    }
    return {
      ok: false,
      error: `Facebook পেজ থেকে পোস্ট আনা যায়নি (${errMsg})।`,
    };
  }

  const rawList = Array.isArray(result.data?.data) ? result.data.data : [];
  const parsedPosts: ImportedPagePost[] = [];

  for (const item of rawList) {
    const rawMessage = String(item.message || item.story || "").trim();
    if (!rawMessage || rawMessage.length < 15) continue;

    let imageUrl: string | null =
      typeof item.full_picture === "string" && /^https?:\/\//i.test(item.full_picture)
        ? item.full_picture
        : null;
    if (!imageUrl) {
      const att = item.attachments?.data?.[0];
      const attSrc =
        att?.media?.image?.src || att?.subattachments?.data?.[0]?.media?.image?.src || "";
      if (attSrc && /^https?:\/\//i.test(attSrc)) {
        imageUrl = attSrc;
      }
    }

    const post = buildPostFields(
      rawMessage,
      rawMessage,
      String(item.id || crypto.randomUUID()),
      imageUrl,
      typeof item.permalink_url === "string" ? item.permalink_url : null,
      typeof item.created_time === "string" ? item.created_time : null
    );
    if (post) parsedPosts.push(post);
  }

  return { ok: true, posts: parsedPosts };
}

function extractXmlTag(block: string, tagNames: string[]): string {
  for (const tag of tagNames) {
    const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const m = block.match(new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, "i"));
    if (m?.[1]) return m[1].trim();
  }
  return "";
}

function extractRssItemImage(block: string, htmlDesc: string): string | null {
  const mediaMatch =
    block.match(/<media:(?:content|thumbnail)[^>]+url=["']([^"']+)["'][^>]*>/i) ||
    block.match(/<enclosure[^>]+url=["']([^"']+)["'][^>]+type=["']image\/[^"']*["'][^>]*>/i) ||
    block.match(/<enclosure[^>]+type=["']image\/[^"']*["'][^>]+url=["']([^"']+)["'][^>]*>/i);
  if (mediaMatch?.[1] && /^https?:\/\//i.test(mediaMatch[1])) {
    return decodeHtmlEntities(mediaMatch[1]);
  }
  const imgMatch = htmlDesc.match(/<img[^>]+src=["']([^"']+)["'][^>]*>/i);
  if (imgMatch?.[1] && /^https?:\/\//i.test(imgMatch[1])) {
    return decodeHtmlEntities(imgMatch[1]);
  }
  return null;
}

async function fetchRssOrJsonFeedPosts(
  feedUrl: string,
  limit = 25
): Promise<{ ok: boolean; posts?: ImportedPagePost[]; error?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7500);
  try {
    const resp = await safeFetchOutbound(feedUrl, {
      method: "GET",
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "application/rss+xml, application/atom+xml, application/json, application/xml, text/xml, */*",
      },
    });
    if (!resp.ok) {
      return { ok: false, error: `RSS ফিড লোড করা যায়নি (HTTP ${resp.status})।` };
    }
    const text = (await resp.text()).slice(0, 3_500_000);
    const trimmed = text.trim();
    const posts: ImportedPagePost[] = [];

    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      const json = JSON.parse(trimmed) as { items?: Array<Record<string, unknown>> };
      const items = Array.isArray(json) ? json : Array.isArray(json.items) ? json.items : [];
      for (const item of items.slice(0, limit)) {
        const rawTitle = decodeHtmlEntities(String(item.title || "").trim());
        const rawHtml = String(item.content_html || item.content_text || item.description || item.summary || "");
        const body = stripHtmlTagsPreserveBreaks(rawHtml);
        let imageUrl: string | null = null;
        if (typeof item.image === "string" && /^https?:\/\//i.test(item.image)) imageUrl = item.image;
        else if (typeof item.enclosure === "object" && item.enclosure && typeof (item.enclosure as { url?: string }).url === "string") {
          imageUrl = String((item.enclosure as { url: string }).url);
        } else {
          const img = rawHtml.match(/<img[^>]+src=["']([^"']+)["'][^>]*>/i);
          if (img?.[1] && /^https?:\/\//i.test(img[1])) imageUrl = decodeHtmlEntities(img[1]);
        }
        const post = buildPostFields(
          rawTitle || body,
          body || rawTitle,
          String(item.id || item.url || crypto.randomUUID()),
          imageUrl,
          typeof item.url === "string" ? item.url : null,
          typeof item.date_published === "string" ? item.date_published : null
        );
        if (post) posts.push(post);
      }
      return { ok: true, posts };
    }

    const itemMatches = Array.from(trimmed.matchAll(/<(?:item|entry)\b[^>]*>([\s\S]*?)<\/(?:item|entry)>/gi));
    for (const m of itemMatches.slice(0, limit)) {
      const block = m[1];
      const rawTitle = decodeHtmlEntities(stripHtmlTagsPreserveBreaks(extractXmlTag(block, ["title"])));
      const rawContent = extractXmlTag(block, ["content:encoded", "content", "description", "summary"]);
      const body = stripHtmlTagsPreserveBreaks(rawContent);
      const imageUrl = extractRssItemImage(block, decodeHtmlEntities(rawContent));
      let link = decodeHtmlEntities(extractXmlTag(block, ["link", "guid"]));
      if (!link) {
        const atomLink = block.match(/<link[^>]+href=["']([^"']+)["'][^>]*>/i);
        if (atomLink?.[1]) link = decodeHtmlEntities(atomLink[1]);
      }
      const pubDate = decodeHtmlEntities(extractXmlTag(block, ["pubDate", "published", "updated"]));
      const guid = decodeHtmlEntities(extractXmlTag(block, ["guid", "id"])) || link || crypto.randomUUID();

      const post = buildPostFields(
        rawTitle || body,
        body || rawTitle,
        guid,
        imageUrl,
        /^https?:\/\//i.test(link) ? link : null,
        pubDate || null
      );
      if (post) posts.push(post);
    }

    if (posts.length === 0) {
      return { ok: false, error: "এই RSS লিংকে কোনো খবরের পোস্ট পাওয়া যায়নি।" };
    }
    return { ok: true, posts };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `RSS ফিড লোড ব্যর্থ হয়েছে: ${err.message}` : "RSS ফিড লোড করা যায়নি।",
    };
  } finally {
    clearTimeout(timer);
  }
}

async function mirrorImageToDataUrl(imageUrl: string): Promise<string | null> {
  let parsed: URL;
  try {
    parsed = new URL(imageUrl);
  } catch {
    return null;
  }
  if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || isBlockedPrivateHost(parsed.hostname)) {
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const resp = await safeFetchOutbound(imageUrl, {
      method: "GET",
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
      },
    });
    if (!resp.ok) return null;
    const contentType = (resp.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!contentType.startsWith("image/") || contentType.includes("svg")) return null;
    const contentLength = Number(resp.headers.get("content-length") || 0);
    if (contentLength > 2_500_000) return null;
    const buf = Buffer.from(await resp.arrayBuffer());
    if (buf.byteLength === 0 || buf.byteLength > 2_500_000) return null;
    return `data:${contentType};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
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
    res.status(authCheck.status).json({ ok: false, error: authCheck.error || "অননুমোদিত অনুরোধ।" });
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

  if (bodyObj.action === "mirror_image" && typeof bodyObj.imageUrl === "string") {
    const dataUrl = await mirrorImageToDataUrl(bodyObj.imageUrl.trim());
    res.status(200).json({ ok: Boolean(dataUrl), image_data_url: dataUrl });
    return;
  }

  const rawPageInput = String(bodyObj.pageUrl || bodyObj.pageId || "").trim();
  const rawToken = String(bodyObj.pageToken || "").trim() || getEnvVar("FB_PAGE_ACCESS_TOKEN");
  const rawFeedUrl = String(bodyObj.feedUrl || "").trim();
  const limit = Number(bodyObj.limit || 20);

  if (rawFeedUrl) {
    try {
      const parsedFeed = new URL(rawFeedUrl);
      if (isBlockedPrivateHost(parsedFeed.hostname)) {
        res.status(400).json({ ok: false, error: "এই RSS লিংকটি অনুমোদিত নয়।" });
        return;
      }
      const rssResult = await fetchRssOrJsonFeedPosts(parsedFeed.toString(), limit);
      res.status(200).json(rssResult);
      return;
    } catch {
      res.status(400).json({ ok: false, error: "সঠিক RSS বা JSON Feed লিংক দিন।" });
      return;
    }
  }

  // If caller pasted an RSS.app / FetchRSS URL directly into pageUrl
  if (rawPageInput && /^https?:\/\//i.test(rawPageInput) && !/facebook\.com|fb\.com|fb\.watch/i.test(rawPageInput)) {
    const rssResult = await fetchRssOrJsonFeedPosts(rawPageInput, limit);
    res.status(200).json(rssResult);
    return;
  }

  const pageId = extractFacebookPageId(rawPageInput);
  if (!pageId) {
    res.status(400).json({ ok: false, error: "সঠিক Facebook পেজ লিংক বা Page ID দিন।" });
    return;
  }

  if (rawToken) {
    const graphRes = await fetchGraphPagePosts(pageId, rawToken, limit);
    res.status(200).json({ ...graphRes, pageId });
    return;
  }

  res.status(200).json({
    ok: false,
    requiresSetup: true,
    pageId,
    error:
      "Facebook নিরাপত্তার কারণে লগ-ইন ছাড়া সরাসরি পেজের পোস্ট তালিকা দেয় না। এক ক্লিকে সব খবর আনতে নিচের Page Access Token / RSS ফিড দিন অথবা 'টোকেন ছাড়া বাল্ক পেস্ট' ট্যাব থেকে আপনার পেজের পোস্টগুলো কপি করে পেস্ট করুন!",
  });
}
