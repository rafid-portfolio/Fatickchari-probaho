import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  hashPassword,
  issueAdminToken,
  requireAdmin,
  verifyEnvPasscode,
  verifyPasswordHash,
} from "./server/auth";
import { loadDatabase, saveDatabase } from "./server/db";
import { clampString, extractYoutubeEmbedUrl, sanitizeExternalUrl } from "./server/sanitize";
// ZIP_EXPORT_BLOCK_START
import { buildAdminZipBuffer, buildWebsiteZipBuffer } from "./server/zipExport";
// ZIP_EXPORT_BLOCK_END
import { AdPlacement, Advertisement, NewsArticle, OpinionItem, PhotoGalleryItem } from "./src/types/portal";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);

const VALID_PLACEMENTS: AdPlacement[] = [
  "top_banner",
  "mid_leaderboard_728",
  "mid_rect_336",
  "article_inline",
];

async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "25mb" }));

  app.use((_req, res, next) => {
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
    return next();
  });

  // Explicit CORS allowlist for decoupled standalone Admin Panel
  const allowedOrigins = (
    process.env.CORS_ORIGINS ||
    "http://localhost:5173,http://localhost:3001,https://probaho-news.vercel.app,https://probaho-admin-panel.vercel.app"
  )
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.includes(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
    }
    if (req.method === "OPTIONS") {
      return res.sendStatus(204);
    }
    return next();
  });

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // Public Portal Endpoints
  app.get("/api/public/portal", (_req, res) => {
    const db = loadDatabase();
    res.json({
      settings: db.settings,
      categories: [...db.categories].sort((a, b) => a.order - b.order),
      articles: db.articles.filter((a) => a.status === "published"),
      ads: db.ads.filter((ad) => ad.active),
      opinions: db.opinions,
      photos: db.photos,
    });
  });

  app.post("/api/public/articles/:id/view", (req, res) => {
    const db = loadDatabase();
    const article = db.articles.find((a) => a.id === req.params.id);
    if (!article) {
      return res.status(404).json({ error: "Article not found." });
    }
    article.views += 1;
    saveDatabase(db);
    return res.json({ views: article.views });
  });

  app.post("/api/public/ads/:id/click", (req, res) => {
    const db = loadDatabase();
    const ad = db.ads.find((item) => item.id === req.params.id);
    if (!ad) {
      return res.status(404).json({ error: "Advertisement not found." });
    }
    ad.clicks += 1;
    saveDatabase(db);
    return res.json({ clicks: ad.clicks });
  });

  // Admin Auth Endpoints
  app.get("/api/admin/auth-status", (_req, res) => {
    const db = loadDatabase();
    const envPass = (process.env.ADMIN_PASSCODE || "").trim();
    res.json({
      configuredViaEnv: envPass.length > 0,
      initialized: Boolean(db.adminAuth.passwordHash),
    });
  });

  app.post("/api/admin/bootstrap", (req, res) => {
    const envPass = (process.env.ADMIN_PASSCODE || "").trim();
    const db = loadDatabase();
    if (envPass.length > 0 || db.adminAuth.passwordHash) {
      return res.status(403).json({ error: "Admin password is already initialized." });
    }
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: "Password must be between 6 and 128 characters." });
    }
    db.adminAuth = {
      passwordHash: hashPassword(password),
      updatedAt: new Date().toISOString(),
    };
    saveDatabase(db);
    const { token, expiresAt } = issueAdminToken();
    return res.json({ token, expiresAt });
  });

  app.post("/api/admin/login", (req, res) => {
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!password) {
      return res.status(400).json({ error: "Password is required." });
    }
    const db = loadDatabase();
    const envPass = (process.env.ADMIN_PASSCODE || "").trim();

    let valid = false;
    if (envPass.length > 0) {
      valid = verifyEnvPasscode(password, envPass);
    } else if (db.adminAuth.passwordHash) {
      valid = verifyPasswordHash(password, db.adminAuth.passwordHash);
    } else {
      return res.status(400).json({ error: "Admin password has not been set up yet." });
    }

    if (!valid) {
      return res.status(401).json({ error: "ভুল অ্যাডমিন পাসওয়ার্ড।" });
    }

    const { token, expiresAt } = issueAdminToken();
    return res.json({ token, expiresAt });
  });

  // Protected Admin CMS Endpoints
  app.get("/api/admin/portal", requireAdmin, (_req, res) => {
    const db = loadDatabase();
    res.json({
      settings: db.settings,
      categories: [...db.categories].sort((a, b) => a.order - b.order),
      articles: db.articles,
      ads: db.ads,
      opinions: db.opinions,
      photos: db.photos,
    });
  });

  // Articles CRUD
  app.post("/api/admin/articles", requireAdmin, (req, res) => {
    const body = req.body ?? {};
    const title = clampString(body.title, 260);
    const content = clampString(body.content, 20000);
    if (!title || !content) {
      return res.status(400).json({ error: "Title and content are required." });
    }
    const db = loadDatabase();
    const article: NewsArticle = {
      id: `art-${Date.now()}`,
      title,
      summary: clampString(body.summary, 600, content.slice(0, 180)),
      content,
      categorySlug: clampString(body.categorySlug, 60, "fatickchari"),
      district: clampString(body.district, 60, "চট্টগ্রাম"),
      author: clampString(body.author, 100, "নিজস্ব প্রতিবেদক"),
      imageUrl: sanitizeExternalUrl(body.imageUrl, true),
      videoUrl: extractYoutubeEmbedUrl(body.videoUrl),
      publishedAt: new Date().toISOString(),
      views: 0,
      status: body.status === "draft" ? "draft" : "published",
      isBreaking: Boolean(body.isBreaking),
      isFeatured: Boolean(body.isFeatured),
    };
    db.articles.unshift(article);
    saveDatabase(db);
    return res.status(201).json(article);
  });

  app.put("/api/admin/articles/:id", requireAdmin, (req, res) => {
    const db = loadDatabase();
    const idx = db.articles.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ error: "Article not found." });
    }
    const existing = db.articles[idx];
    const body = req.body ?? {};
    const updated: NewsArticle = {
      ...existing,
      title: clampString(body.title, 260, existing.title),
      summary: clampString(body.summary, 600, existing.summary),
      content: clampString(body.content, 20000, existing.content),
      categorySlug: clampString(body.categorySlug, 60, existing.categorySlug),
      district: clampString(body.district, 60, existing.district),
      author: clampString(body.author, 100, existing.author),
      imageUrl:
        body.imageUrl !== undefined
          ? sanitizeExternalUrl(body.imageUrl, true)
          : existing.imageUrl,
      videoUrl:
        body.videoUrl !== undefined ? extractYoutubeEmbedUrl(body.videoUrl) : existing.videoUrl,
      status: body.status === "draft" ? "draft" : "published",
      isBreaking:
        body.isBreaking !== undefined ? Boolean(body.isBreaking) : existing.isBreaking,
      isFeatured:
        body.isFeatured !== undefined ? Boolean(body.isFeatured) : existing.isFeatured,
    };
    db.articles[idx] = updated;
    saveDatabase(db);
    return res.json(updated);
  });

  app.delete("/api/admin/articles/:id", requireAdmin, (req, res) => {
    const db = loadDatabase();
    const before = db.articles.length;
    db.articles = db.articles.filter((a) => a.id !== req.params.id);
    if (db.articles.length === before) {
      return res.status(404).json({ error: "Article not found." });
    }
    saveDatabase(db);
    return res.json({ deleted: true });
  });

  // Categories CRUD
  app.post("/api/admin/categories", requireAdmin, (req, res) => {
    const nameBn = clampString(req.body?.nameBn, 60);
    const slug = clampString(req.body?.slug, 40)
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "");
    if (!nameBn || !slug) {
      return res.status(400).json({ error: "Valid Bengali name and slug are required." });
    }
    const db = loadDatabase();
    if (db.categories.some((c) => c.slug === slug)) {
      return res.status(409).json({ error: "Category slug already exists." });
    }
    const cat = {
      id: `cat-${Date.now()}`,
      nameBn,
      slug,
      order: db.categories.length + 1,
      visible: true,
    };
    db.categories.push(cat);
    saveDatabase(db);
    return res.status(201).json(cat);
  });

  app.put("/api/admin/categories/:id", requireAdmin, (req, res) => {
    const db = loadDatabase();
    const cat = db.categories.find((c) => c.id === req.params.id);
    if (!cat) return res.status(404).json({ error: "Category not found." });
    if (typeof req.body?.visible === "boolean") cat.visible = req.body.visible;
    if (typeof req.body?.nameBn === "string" && req.body.nameBn.trim()) {
      cat.nameBn = clampString(req.body.nameBn, 60, cat.nameBn);
    }
    saveDatabase(db);
    return res.json(cat);
  });

  app.delete("/api/admin/categories/:id", requireAdmin, (req, res) => {
    const db = loadDatabase();
    db.categories = db.categories.filter((c) => c.id !== req.params.id);
    saveDatabase(db);
    return res.json({ deleted: true });
  });

  // Ads CRUD
  app.post("/api/admin/ads", requireAdmin, (req, res) => {
    const body = req.body ?? {};
    const title = clampString(body.title, 180);
    const sponsorName = clampString(body.sponsorName, 120);
    if (!title || !sponsorName) {
      return res.status(400).json({ error: "Ad title and sponsor name are required." });
    }
    const placement: AdPlacement = VALID_PLACEMENTS.includes(body.placement)
      ? body.placement
      : "mid_banner_1";

    const db = loadDatabase();
    const ad: Advertisement = {
      id: `ad-${Date.now()}`,
      title,
      sponsorName,
      placement,
      imageUrl: sanitizeExternalUrl(body.imageUrl, true),
      targetUrl: sanitizeExternalUrl(body.targetUrl, false),
      tagline: clampString(body.tagline, 300),
      active: body.active !== false,
      clicks: 0,
      updatedAt: new Date().toISOString(),
    };
    db.ads.unshift(ad);
    saveDatabase(db);
    return res.status(201).json(ad);
  });

  app.put("/api/admin/ads/:id", requireAdmin, (req, res) => {
    const db = loadDatabase();
    const idx = db.ads.findIndex((a) => a.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: "Ad not found." });
    const existing = db.ads[idx];
    const body = req.body ?? {};
    const placement: AdPlacement = VALID_PLACEMENTS.includes(body.placement)
      ? body.placement
      : existing.placement;

    db.ads[idx] = {
      ...existing,
      title: clampString(body.title, 180, existing.title),
      sponsorName: clampString(body.sponsorName, 120, existing.sponsorName),
      placement,
      imageUrl:
        body.imageUrl !== undefined ? sanitizeExternalUrl(body.imageUrl, true) : existing.imageUrl,
      targetUrl:
        body.targetUrl !== undefined
          ? sanitizeExternalUrl(body.targetUrl, false)
          : existing.targetUrl,
      tagline: body.tagline !== undefined ? clampString(body.tagline, 300) : existing.tagline,
      active: typeof body.active === "boolean" ? body.active : existing.active,
      updatedAt: new Date().toISOString(),
    };
    saveDatabase(db);
    return res.json(db.ads[idx]);
  });

  app.delete("/api/admin/ads/:id", requireAdmin, (req, res) => {
    const db = loadDatabase();
    db.ads = db.ads.filter((a) => a.id !== req.params.id);
    saveDatabase(db);
    return res.json({ deleted: true });
  });

  // Opinions CRUD
  app.post("/api/admin/opinions", requireAdmin, (req, res) => {
    const body = req.body ?? {};
    const title = clampString(body.title, 200);
    const content = clampString(body.content, 10000);
    if (!title || !content) {
      return res.status(400).json({ error: "Title and content are required." });
    }
    const db = loadDatabase();
    const item: OpinionItem = {
      id: `op-${Date.now()}`,
      type: body.type === "interview" ? "interview" : "opinion",
      title,
      authorName: clampString(body.authorName, 100, "অতিথি লেখক"),
      authorRole: clampString(body.authorRole, 100, "কলামিস্ট"),
      excerpt: clampString(body.excerpt, 300, content.slice(0, 140)),
      content,
      imageUrl: sanitizeExternalUrl(body.imageUrl, true),
      publishedAt: new Date().toISOString().slice(0, 10),
    };
    db.opinions.unshift(item);
    saveDatabase(db);
    return res.status(201).json(item);
  });

  app.delete("/api/admin/opinions/:id", requireAdmin, (req, res) => {
    const db = loadDatabase();
    db.opinions = db.opinions.filter((o) => o.id !== req.params.id);
    saveDatabase(db);
    return res.json({ deleted: true });
  });

  // Photo Gallery CRUD
  app.post("/api/admin/photos", requireAdmin, (req, res) => {
    const body = req.body ?? {};
    const title = clampString(body.title, 180);
    const imageUrl = sanitizeExternalUrl(body.imageUrl, true);
    if (!title || !imageUrl) {
      return res.status(400).json({ error: "Title and valid image are required." });
    }
    const db = loadDatabase();
    const photo: PhotoGalleryItem = {
      id: `ph-${Date.now()}`,
      title,
      caption: clampString(body.caption, 300),
      imageUrl,
      publishedAt: new Date().toISOString().slice(0, 10),
    };
    db.photos.unshift(photo);
    saveDatabase(db);
    return res.status(201).json(photo);
  });

  app.delete("/api/admin/photos/:id", requireAdmin, (req, res) => {
    const db = loadDatabase();
    db.photos = db.photos.filter((p) => p.id !== req.params.id);
    saveDatabase(db);
    return res.json({ deleted: true });
  });

  // Site Settings Update
  app.put("/api/admin/settings", requireAdmin, (req, res) => {
    const db = loadDatabase();
    const body = req.body ?? {};
    const s = db.settings;

    db.settings = {
      ...s,
      channelNameBn: clampString(body.channelNameBn, 120, s.channelNameBn),
      channelNameEn: clampString(body.channelNameEn, 120, s.channelNameEn),
      taglineBn: clampString(body.taglineBn, 240, s.taglineBn),
      bengaliDateText: clampString(body.bengaliDateText, 120, s.bengaliDateText),
      editorName: clampString(body.editorName, 120, s.editorName),
      publisherName: clampString(body.publisherName, 160, s.publisherName),
      officeAddress: clampString(body.officeAddress, 300, s.officeAddress),
      phone: clampString(body.phone, 60, s.phone),
      email: clampString(body.email, 120, s.email),
      copyrightText: clampString(body.copyrightText, 200, s.copyrightText),
      liveTvTitle: clampString(body.liveTvTitle, 140, s.liveTvTitle),
      liveTvYoutubeUrl:
        body.liveTvYoutubeUrl !== undefined
          ? extractYoutubeEmbedUrl(body.liveTvYoutubeUrl) || clampString(body.liveTvYoutubeUrl, 300)
          : s.liveTvYoutubeUrl,
      liveTvActive: typeof body.liveTvActive === "boolean" ? body.liveTvActive : s.liveTvActive,
      showTicker: typeof body.showTicker === "boolean" ? body.showTicker : s.showTicker,
      facebookUrl:
        body.facebookUrl !== undefined
          ? sanitizeExternalUrl(body.facebookUrl, false) || s.facebookUrl
          : s.facebookUrl,
      youtubeUrl:
        body.youtubeUrl !== undefined
          ? sanitizeExternalUrl(body.youtubeUrl, false) || s.youtubeUrl
          : s.youtubeUrl,
      xUrl:
        body.xUrl !== undefined ? sanitizeExternalUrl(body.xUrl, false) || s.xUrl : s.xUrl,
      linkedinUrl:
        body.linkedinUrl !== undefined
          ? sanitizeExternalUrl(body.linkedinUrl, false) || s.linkedinUrl
          : s.linkedinUrl,
      trendingTopics: Array.isArray(body.trendingTopics)
        ? body.trendingTopics.map((t: unknown) => clampString(t, 40)).filter(Boolean).slice(0, 12)
        : s.trendingTopics,
    };

    saveDatabase(db);
    return res.json(db.settings);
  });

  // ZIP_EXPORT_BLOCK_START
  app.get("/api/admin/export/website-zip", requireAdmin, async (_req, res) => {
    try {
      const db = loadDatabase();
      const buffer = await buildWebsiteZipBuffer(db);
      res.setHeader("Content-Type", "application/zip");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="dainik-fatickchari-probaho-website.zip"'
      );
      return res.send(buffer);
    } catch (err) {
      console.error("Website ZIP export failed:", err);
      return res.status(500).json({ error: "Failed to build Website ZIP package." });
    }
  });

  app.get("/api/admin/export/admin-zip", requireAdmin, async (_req, res) => {
    try {
      const buffer = await buildAdminZipBuffer();
      res.setHeader("Content-Type", "application/zip");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="dainik-fatickchari-probaho-admin-panel.zip"'
      );
      return res.send(buffer);
    } catch (err) {
      console.error("Admin ZIP export failed:", err);
      return res.status(500).json({ error: "Failed to build Admin Panel ZIP package." });
    }
  });

  // Direct template package download for deploying the standalone Admin Panel PWA
  app.get("/api/download/admin-panel.zip", async (_req, res) => {
    try {
      const buffer = await buildAdminZipBuffer();
      res.setHeader("Content-Type", "application/zip");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="dainik-fatickchari-probaho-admin-panel.zip"'
      );
      res.setHeader("Cache-Control", "no-store");
      return res.send(buffer);
    } catch (err) {
      console.error("Direct Admin ZIP download failed:", err);
      return res.status(500).json({ error: "Failed to build Admin Panel ZIP package." });
    }
  });
  // ZIP_EXPORT_BLOCK_END

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    const indexHtmlPath = path.join(distDir, "index.html");
    app.use(express.static(distDir));

    const escapeHtmlAttr = (val: string) =>
      val
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

    app.get(["/news/*", "/article/*"], async (req, res) => {
      try {
        let html = fs.readFileSync(indexHtmlPath, "utf8");
        const pathWithoutExt = decodeURIComponent(req.path)
          .replace(/\.html?$/i, "")
          .replace(/\/+$/, "");
        const uuidMatch = pathWithoutExt.match(
          /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i
        );
        const pathSegments = pathWithoutExt.split("/").filter(Boolean);
        const routeIdx = pathSegments.findIndex(
          (seg) => seg.toLowerCase() === "news" || seg.toLowerCase() === "article"
        );
        const rawSegmentId =
          routeIdx >= 0 && routeIdx + 1 < pathSegments.length
            ? pathSegments[routeIdx + 1]
            : null;
        const articleId = uuidMatch
          ? uuidMatch[0].toLowerCase()
          : rawSegmentId && (/^\d{1,20}$/.test(rawSegmentId) || /^[a-zA-Z0-9_-]{1,128}$/.test(rawSegmentId))
          ? rawSegmentId
          : null;

        const sbUrl = (process.env.VITE_SUPABASE_URL || "").trim().replace(/\/+$/, "");
        const sbKey = (process.env.VITE_SUPABASE_ANON_KEY || "").trim();
        const siteOriginRaw = (process.env.VITE_SITE_URL || "https://probaho-news.vercel.app")
          .trim()
          .replace(/\/+$/, "");
        const siteOrigin = /^https?:\/\//i.test(siteOriginRaw)
          ? siteOriginRaw
          : `https://${siteOriginRaw}`;

        if (articleId && sbUrl && sbKey) {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 1600);
          try {
            const resp = await fetch(
              `${sbUrl}/rest/v1/articles?select=id,title,body,category,image_url,published_at,created_at&id=eq.${encodeURIComponent(articleId)}&status=eq.published&limit=1`,
              {
                headers: {
                  apikey: sbKey,
                  Authorization: `Bearer ${sbKey}`,
                },
                signal: controller.signal,
              }
            );
            if (resp.ok) {
              const rows = (await resp.json()) as Array<{
                id?: string | number;
                title?: string;
                body?: string;
                category?: string;
                image_url?: string | null;
                published_at?: string | null;
                created_at?: string;
              }>;
              const article = rows?.[0];
              if (article?.title) {
                const canonicalUrl = `${siteOrigin}/news/${encodeURIComponent(articleId)}`;
                const titleEsc = escapeHtmlAttr(`${article.title} — দৈনিক ফটিকছড়ি প্রবাহ`);
                const ogTitleEsc = escapeHtmlAttr(article.title);
                const descEsc = escapeHtmlAttr(
                  String(article.body || "").replace(/\s+/g, " ").trim().slice(0, 155)
                );
                const canonicalEsc = escapeHtmlAttr(canonicalUrl);
                html = html
                  .replace(/<title>[^<]*<\/title>/, `<title>${titleEsc}</title>`)
                  .replace(
                    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
                    `<meta name="description" content="${descEsc}" />`
                  )
                  .replace(
                    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/,
                    `<meta property="og:title" content="${ogTitleEsc}" />`
                  )
                  .replace(
                    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/,
                    `<meta property="og:description" content="${descEsc}" />`
                  )
                  .replace(
                    /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/,
                    `<meta property="og:type" content="article" />`
                  );

                const extraMeta: string[] = [
                  `<link rel="canonical" href="${canonicalEsc}" />`,
                  `<meta property="og:url" content="${canonicalEsc}" />`,
                  `<meta name="twitter:title" content="${ogTitleEsc}" />`,
                  `<meta name="twitter:description" content="${descEsc}" />`,
                ];
                const pubDate = article.published_at || article.created_at;
                if (pubDate) {
                  extraMeta.push(
                    `<meta property="article:published_time" content="${escapeHtmlAttr(pubDate)}" />`
                  );
                }
                const imgRaw = String(article.image_url || "").trim();
                const absImg = imgRaw
                  ? imgRaw.startsWith("http://") || imgRaw.startsWith("https://")
                    ? imgRaw
                    : `${sbUrl}/storage/v1/object/public/media/${imgRaw.replace(/^\/+/, "").replace(/^media\//, "")}`
                  : `${siteOrigin}/logo.png`;
                const imgEsc = escapeHtmlAttr(absImg);
                extraMeta.push(`<meta property="og:image" content="${imgEsc}" />`);
                extraMeta.push(`<meta name="twitter:image" content="${imgEsc}" />`);

                html = html.replace(
                  "</head>",
                  `  ${extraMeta.join("\n  ")}\n  </head>`
                );
              }
            }
          } catch {
            // Fall back to base index.html
          } finally {
            clearTimeout(timer);
          }
        }
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        return res.send(html);
      } catch {
        return res.sendFile(indexHtmlPath);
      }
    });

    app.get("*", (_req, res) => {
      res.sendFile(indexHtmlPath);
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Dainik Fatickchari Probaho server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
