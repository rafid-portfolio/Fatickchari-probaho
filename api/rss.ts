import { buildArticlePermalinkPath } from "../src/lib/articlePermalink";

interface VercelReq {
  url?: string;
  headers?: Record<string, string | string[] | undefined>;
}

interface VercelRes {
  status: (code: number) => VercelRes;
  setHeader: (name: string, value: string) => void;
  send: (body: string) => void;
}

const DEFAULT_SITE_URL = "https://probaho-news.vercel.app";

function getEnv(key: string): string {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  return (proc?.env?.[key] || "").trim();
}

function escapeXml(value: string): string {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function normalizeOrigin(raw?: string | null): string | null {
  const val = String(raw || "").trim();
  if (!val) return null;
  const withProto = /^https?:\/\//i.test(val) ? val : `https://${val}`;
  try {
    const u = new URL(withProto);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return u.origin.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

function getRequestOrigin(req: VercelReq): string | null {
  const rawHost = req.headers?.["x-forwarded-host"] || req.headers?.host;
  const host = (Array.isArray(rawHost) ? rawHost[0] : rawHost || "").split(",")[0].trim();
  if (!host || /^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(host) || host.endsWith(".run.app")) {
    return null;
  }
  const rawProto = req.headers?.["x-forwarded-proto"];
  const proto = (Array.isArray(rawProto) ? rawProto[0] : rawProto || "https").split(",")[0].trim() || "https";
  return normalizeOrigin(`${proto}://${host}`);
}

export default async function handler(req: VercelReq, res: VercelRes) {
  const sbUrl = (getEnv("VITE_SUPABASE_URL") || getEnv("NEXT_PUBLIC_SUPABASE_URL")).replace(/\/+$/, "");
  const sbKey = getEnv("VITE_SUPABASE_ANON_KEY") || getEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  let siteOrigin =
    normalizeOrigin(getEnv("VITE_SITE_URL") || getEnv("NEXT_PUBLIC_SITE_URL")) ||
    getRequestOrigin(req) ||
    DEFAULT_SITE_URL;

  let articles: Array<{
    id: string;
    title: string;
    body: string;
    category: string;
    tags: string[];
    published_at?: string | null;
    created_at: string;
  }> = [];

  if (sbUrl && sbKey) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      const headers = { apikey: sbKey, Authorization: `Bearer ${sbKey}` };
      const [artRes, setRes] = await Promise.all([
        fetch(
          `${sbUrl}/rest/v1/articles?select=*&status=eq.published&order=created_at.desc&limit=100`,
          { headers, signal: controller.signal }
        ),
        fetch(`${sbUrl}/rest/v1/settings?select=*&limit=200`, {
          headers,
          signal: controller.signal,
        }),
      ]);

      const tagsById: Record<string, string> = {};
      if (setRes.ok) {
        const sRows = (await setRes.json()) as Array<Record<string, unknown>>;
        if (Array.isArray(sRows)) {
          const kvRow = sRows.find((r) => String(r.key || "") === "site_url");
          const defRow = sRows.find((r) => String(r.id || "") === "default") || sRows[0];
          const fromDb = normalizeOrigin(
            String(kvRow?.value || defRow?.site_url || "")
          );
          if (fromDb) siteOrigin = fromDb;
          for (const r of sRows) {
            const k = String(r.key || "").trim();
            if (k.startsWith("article_tags_")) {
              tagsById[k.slice("article_tags_".length).trim()] = String(r.value || "").trim();
            }
          }
        }
      }

      if (artRes.ok) {
        const rows = (await artRes.json()) as Array<{
          id: string | number;
          title: string;
          body?: string;
          category?: string;
          tags?: string | null;
          published_at?: string | null;
          created_at: string;
        }>;
        if (Array.isArray(rows)) {
          articles = rows
            .filter((r) => r.id !== null && r.id !== undefined && r.title)
            .map((r) => {
              const sid = String(r.id);
              const rawTags = String(r.tags || tagsById[sid] || "").trim();
              const parsedTags = rawTags
                .split(/[\n,\s]+/)
                .map((t) => t.trim().replace(/^#+/, ""))
                .filter(Boolean);
              return {
                id: sid,
                title: String(r.title),
                body: String(r.body || ""),
                category: String(r.category || "সংবাদ"),
                tags: Array.from(new Set(parsedTags)).slice(0, 6),
                published_at: r.published_at,
                created_at: r.created_at,
              };
            });
        }
      }
    } catch {
      articles = [];
    } finally {
      clearTimeout(timer);
    }
  }

  const items = articles.map((a) => {
    const link = encodeURI(`${siteOrigin}${buildArticlePermalinkPath(a)}`);
    const pubDate = new Date(a.published_at || a.created_at || Date.now()).toUTCString();
    const cleanBody = a.body.replace(/\s+/g, " ").trim();
    const desc = cleanBody.length > 220 ? `${cleanBody.slice(0, 220).trim()}...` : cleanBody;
    const tagCategories = a.tags
      .filter((t) => t !== a.category)
      .map((t) => `      <category>${escapeXml(t)}</category>`)
      .join("\n");
    return [
      "    <item>",
      `      <title>${escapeXml(a.title.trim())}</title>`,
      `      <link>${escapeXml(link)}</link>`,
      `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
      `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
      `      <category>${escapeXml(a.category)}</category>`,
      ...(tagCategories ? [tagCategories] : []),
      `      <description>${escapeXml(desc)}</description>`,
      "    </item>",
    ].join("\n");
  });

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    "    <title>দৈনিক ফটিকছড়ি প্রবাহ — Dainik Fatickchari Probaho</title>",
    `    <link>${escapeXml(siteOrigin)}</link>`,
    "    <description>ফটিকছড়ি, চট্টগ্রাম ও বাংলাদেশের সর্বশেষ বাংলা সংবাদ</description>",
    "    <language>bn</language>",
    `    <atom:link href="${escapeXml(siteOrigin)}/rss.xml" rel="self" type="application/rss+xml" />`,
    items.join("\n"),
    "  </channel>",
    "</rss>",
  ].join("\n");

  res.setHeader("Content-Type", "application/rss+xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
  res.status(200).send(xml);
}
