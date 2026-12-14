import { buildArticlePermalinkPath, extractArticleIdFromInput } from "../src/lib/articlePermalink";
import { buildVideoObjectJsonLd } from "../src/lib/videoUtils";

interface VercelReq {
  url?: string;
  query?: Record<string, string | string[] | undefined>;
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

function escapeHtml(val: string): string {
  return String(val || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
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

  const queryPath = req.query?.path;
  const rawPath = Array.isArray(queryPath) ? queryPath[0] : queryPath || req.url || "";
  const articleId = extractArticleIdFromInput(rawPath);

  if (!articleId || !sbUrl || !sbKey) {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.status(articleId ? 200 : 404).send(`<!doctype html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <title>দৈনিক ফটিকছড়ি প্রবাহ — Dainik Fatickchari Probaho</title>
  <meta name="description" content="দৈনিক ফটিকছড়ি প্রবাহ — ফটিকছড়ি, চট্টগ্রাম ও বাংলাদেশের সর্বশেষ বাংলা সংবাদ।" />
  <link rel="canonical" href="${escapeHtml(siteOrigin)}/" />
  <meta property="og:title" content="দৈনিক ফটিকছড়ি প্রবাহ" />
  <meta property="og:image" content="${escapeHtml(siteOrigin)}/logo.png" />
</head>
<body><h1>দৈনিক ফটিকছড়ি প্রবাহ</h1></body>
</html>`);
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2800);
  try {
    const headers = { apikey: sbKey, Authorization: `Bearer ${sbKey}` };
    const [artResp, setResp] = await Promise.all([
      fetch(
        `${sbUrl}/rest/v1/articles?select=*&id=eq.${encodeURIComponent(articleId)}&status=eq.published&limit=1`,
        { headers, signal: controller.signal }
      ),
      fetch(`${sbUrl}/rest/v1/settings?select=*&limit=200`, {
        headers,
        signal: controller.signal,
      }).catch(() => null),
    ]);

    let tagsById = "";
    let videoById = "";
    if (setResp && setResp.ok) {
      const sRows = (await setResp.json()) as Array<Record<string, unknown>>;
      if (Array.isArray(sRows)) {
        const kvUrl = sRows.find((r) => String(r.key || "") === "site_url");
        const defRow = sRows.find((r) => String(r.id || "") === "default") || sRows[0];
        const fromDb = normalizeOrigin(String(kvUrl?.value || defRow?.site_url || ""));
        if (fromDb) siteOrigin = fromDb;
        const tagKv = sRows.find(
          (r) => String(r.key || "").trim() === `article_tags_${articleId}`
        );
        if (tagKv?.value) tagsById = String(tagKv.value).trim();
        const videoKv = sRows.find(
          (r) => String(r.key || "").trim() === `article_video_${articleId}`
        );
        if (videoKv?.value) videoById = String(videoKv.value).trim();
      }
    }

    const rows = artResp.ok
      ? ((await artResp.json()) as Array<{
          id?: string | number;
          title?: string;
          body?: string;
          category?: string;
          tags?: string | null;
          video_url?: string | null;
          image_url?: string | null;
          published_at?: string | null;
          created_at?: string;
          updated_at?: string | null;
        }>)
      : [];

    const article = rows?.[0];
    if (!article?.title) {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("X-Robots-Tag", "noindex, nofollow");
      res.status(404).send(`<!doctype html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <title>সংবাদ পাওয়া যায়নি — দৈনিক ফটিকছড়ি প্রবাহ</title>
  <meta name="robots" content="noindex, nofollow" />
</head>
<body><h1>সংবাদটি খুঁজে পাওয়া যায়নি।</h1></body>
</html>`);
      return;
    }

    const canonicalUrl = encodeURI(
      `${siteOrigin}${buildArticlePermalinkPath({
        id: String(article.id ?? articleId),
        title: article.title,
        category: article.category,
      })}`
    );

    const rawBody = String(article.body || "");
    const cleanDesc = rawBody.replace(/\s+/g, " ").trim().slice(0, 155);
    const imgRaw = String(article.image_url || "").trim();
    const absImg = imgRaw
      ? /^https?:\/\//i.test(imgRaw)
        ? imgRaw
        : `${sbUrl}/storage/v1/object/public/media/${imgRaw.replace(/^\/+/, "").replace(/^media\//, "")}`
      : `${siteOrigin}/logo.png`;

    const rawTags = String(article.tags || tagsById || "").trim();
    const parsedTags = rawTags
      .split(/[\n,\s]+/)
      .map((t) => t.trim().replace(/^#+/, ""))
      .filter(Boolean);
    const seoKeywords = Array.from(
      new Set([
        ...parsedTags,
        article.category || "সংবাদ",
        `${article.category || "সংবাদ"} সংবাদ`,
        "ফটিকছড়ি সংবাদ",
        "ফটিকছড়ি খবর",
        "চট্টগ্রাম সংবাদ",
        "বাংলা সংবাদ",
        "দৈনিক ফটিকছড়ি প্রবাহ",
      ])
    );

    const pubDate = article.published_at || article.created_at || new Date().toISOString();
    const modDate = article.updated_at || pubDate;

    const resolvedVideoUrl = String(article.video_url || videoById || "").trim();
    const graphItems: Array<Record<string, unknown>> = [
      {
        "@type": "NewsArticle",
        mainEntityOfPage: { "@type": "WebPage", "@id": canonicalUrl },
        headline: article.title,
        alternativeHeadline: `${article.title} — ${article.category || "সংবাদ"}`,
        description: cleanDesc,
        keywords: seoKeywords.join(", "),
        image: [absImg],
        datePublished: pubDate,
        dateModified: modDate,
        articleSection: article.category || "সংবাদ",
        inLanguage: "bn-BD",
        isAccessibleForFree: true,
        author: { "@type": "Person", name: "নিজস্ব প্রতিবেদক" },
        publisher: {
          "@type": "NewsMediaOrganization",
          name: "দৈনিক ফটিকছড়ি প্রবাহ",
          url: siteOrigin,
          logo: { "@type": "ImageObject", url: `${siteOrigin}/logo.png` },
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "প্রচ্ছদ", item: siteOrigin },
          {
            "@type": "ListItem",
            position: 2,
            name: article.category || "সংবাদ",
            item: `${siteOrigin}/?c=${encodeURIComponent(article.category || "সংবাদ")}`,
          },
          { "@type": "ListItem", position: 3, name: article.title, item: canonicalUrl },
        ],
      },
    ];
    const videoJsonLd = buildVideoObjectJsonLd({
      title: article.title,
      description: cleanDesc,
      thumbnailUrl: absImg,
      uploadDate: pubDate,
      videoUrl: resolvedVideoUrl,
    });
    if (videoJsonLd) {
      graphItems.push(videoJsonLd);
    }

    const jsonLd = JSON.stringify({
      "@context": "https://schema.org",
      "@graph": graphItems,
    }).replace(/</g, "\\u003c");

    const paragraphs = rawBody
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => `<p>${escapeHtml(p)}</p>`)
      .join("\n      ");

    const tagMetaHtml = seoKeywords
      .slice(0, 10)
      .map((t) => `<meta property="article:tag" content="${escapeHtml(t)}" />`)
      .join("\n  ");

    const html = `<!doctype html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(article.title)} — দৈনিক ফটিকছড়ি প্রবাহ</title>
  <meta name="description" content="${escapeHtml(cleanDesc)}" />
  <meta name="keywords" content="${escapeHtml(seoKeywords.join(", "))}" />
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  <link rel="alternate" hreflang="bn-BD" href="${escapeHtml(canonicalUrl)}" />
  <link rel="alternate" hreflang="bn" href="${escapeHtml(canonicalUrl)}" />
  <link rel="alternate" hreflang="x-default" href="${escapeHtml(canonicalUrl)}" />
  <meta property="og:type" content="article" />
  <meta property="og:locale" content="bn_BD" />
  <meta property="og:site_name" content="দৈনিক ফটিকছড়ি প্রবাহ" />
  <meta property="og:title" content="${escapeHtml(article.title)}" />
  <meta property="og:description" content="${escapeHtml(cleanDesc)}" />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta property="og:image" content="${escapeHtml(absImg)}" />
  <meta property="article:published_time" content="${escapeHtml(pubDate)}" />
  <meta property="article:modified_time" content="${escapeHtml(modDate)}" />
  <meta property="article:section" content="${escapeHtml(article.category || "সংবাদ")}" />
  ${tagMetaHtml}
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(article.title)}" />
  <meta name="twitter:description" content="${escapeHtml(cleanDesc)}" />
  <meta name="twitter:image" content="${escapeHtml(absImg)}" />
  <script type="application/ld+json">${jsonLd}</script>
</head>
<body>
  <main>
    <article>
      <h1>${escapeHtml(article.title)}</h1>
      <p>${escapeHtml(article.category || "সংবাদ")} · দৈনিক ফটিকছড়ি প্রবাহ</p>
      <img src="${escapeHtml(absImg)}" alt="${escapeHtml(article.title)}" />
      ${paragraphs}
    </article>
  </main>
</body>
</html>`;

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=120, stale-while-revalidate=300");
    res.status(200).send(html);
  } catch {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.status(500).send(`<!doctype html><html lang="bn"><head><meta charset="UTF-8" /><title>দৈনিক ফটিকছড়ি প্রবাহ</title></head><body></body></html>`);
  } finally {
    clearTimeout(timer);
  }
}
