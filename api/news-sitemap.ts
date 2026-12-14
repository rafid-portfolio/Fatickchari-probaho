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
    category?: string;
    published_at?: string | null;
    created_at: string;
  }> = [];

  if (sbUrl && sbKey) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      const headers = { apikey: sbKey, Authorization: `Bearer ${sbKey}` };
      const cutoffIso = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
      const [recentRes, setRes] = await Promise.all([
        fetch(
          `${sbUrl}/rest/v1/articles?select=id,title,category,published_at,created_at&status=eq.published&created_at=gte.${encodeURIComponent(cutoffIso)}&order=created_at.desc&limit=500`,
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

      let loadedRows: Array<{
        id: string | number;
        title: string;
        category?: string;
        published_at?: string | null;
        created_at: string;
      }> = [];

      if (recentRes.ok) {
        const rows = (await recentRes.json()) as typeof loadedRows;
        if (Array.isArray(rows) && rows.length > 0) {
          loadedRows = rows;
        }
      }

      if (loadedRows.length === 0) {
        const fallbackRes = await fetch(
          `${sbUrl}/rest/v1/articles?select=id,title,category,published_at,created_at&status=eq.published&order=created_at.desc&limit=50`,
          { headers, signal: controller.signal }
        );
        if (fallbackRes.ok) {
          const rows = (await fallbackRes.json()) as typeof loadedRows;
          if (Array.isArray(rows)) loadedRows = rows;
        }
      }

      articles = loadedRows
        .filter((r) => r.id !== null && r.id !== undefined && r.title)
        .map((r) => ({
          id: String(r.id),
          title: String(r.title),
          category: r.category,
          published_at: r.published_at,
          created_at: r.created_at,
        }));
    } catch {
      articles = [];
    } finally {
      clearTimeout(timer);
    }
  }

  const entries = articles.map((a) => {
    const loc = encodeURI(`${siteOrigin}${buildArticlePermalinkPath(a)}`);
    const pubIso = new Date(a.published_at || a.created_at || Date.now()).toISOString();
    return [
      "  <url>",
      `    <loc>${escapeXml(loc)}</loc>`,
      "    <news:news>",
      "      <news:publication>",
      "        <news:name>দৈনিক ফটিকছড়ি প্রবাহ</news:name>",
      "        <news:language>bn</news:language>",
      "      </news:publication>",
      `      <news:publication_date>${escapeXml(pubIso)}</news:publication_date>`,
      `      <news:title>${escapeXml(a.title.trim())}</news:title>`,
      "    </news:news>",
      "  </url>",
    ].join("\n");
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n${entries.join("\n")}\n</urlset>`;
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
  res.status(200).send(xml);
}
