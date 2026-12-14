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
    title?: string;
    category?: string;
    updated_at?: string | null;
    created_at?: string;
  }> = [];

  if (sbUrl && sbKey) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      const headers = { apikey: sbKey, Authorization: `Bearer ${sbKey}` };
      const [artRes, setRes] = await Promise.all([
        fetch(
          `${sbUrl}/rest/v1/articles?select=id,title,category,updated_at,created_at&status=eq.published&order=created_at.desc&limit=1000`,
          { headers, signal: controller.signal }
        ),
        fetch(`${sbUrl}/rest/v1/settings?select=*&limit=20`, {
          headers,
          signal: controller.signal,
        }),
      ]);

      if (setRes.ok) {
        const sRows = (await setRes.json()) as Array<Record<string, unknown>>;
        if (Array.isArray(sRows)) {
          const kvRow = sRows.find((r) => String(r.key || "") === "site_url");
          const defRow = sRows.find((r) => String(r.id || "") === "default") || sRows[0];
          const fromDb = normalizeOrigin(
            String(kvRow?.value || defRow?.site_url || "")
          );
          if (fromDb) siteOrigin = fromDb;
        }
      }

      if (artRes.ok) {
        const rows = (await artRes.json()) as Array<{
          id: string | number;
          title?: string;
          category?: string;
          updated_at?: string | null;
          created_at?: string;
        }>;
        if (Array.isArray(rows)) {
          articles = rows
            .filter((r) => r.id !== null && r.id !== undefined)
            .map((r) => ({
              id: String(r.id),
              title: r.title,
              category: r.category,
              updated_at: r.updated_at,
              created_at: r.created_at,
            }));
        }
      }
    } catch {
      // Fallback to base entries
    } finally {
      clearTimeout(timer);
    }
  }

  const nowIso = new Date().toISOString();
  const urls = [
    `  <url>\n    <loc>${escapeXml(siteOrigin)}/</loc>\n    <lastmod>${nowIso}</lastmod>\n    <changefreq>always</changefreq>\n    <priority>1.0</priority>\n  </url>`,
    `  <url>\n    <loc>${escapeXml(siteOrigin)}/epaper</loc>\n    <lastmod>${nowIso}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>0.8</priority>\n  </url>`,
    `  <url>\n    <loc>${escapeXml(siteOrigin)}/emergency</loc>\n    <lastmod>${nowIso}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.7</priority>\n  </url>`,
    ...articles.map((a) => {
      const loc = encodeURI(`${siteOrigin}${buildArticlePermalinkPath(a)}`);
      const lastMod = new Date(a.updated_at || a.created_at || Date.now()).toISOString();
      return `  <url>\n    <loc>${escapeXml(loc)}</loc>\n    <lastmod>${lastMod}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.9</priority>\n  </url>`;
    }),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>`;
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
  res.status(200).send(xml);
}
