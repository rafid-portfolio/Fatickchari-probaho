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
import { buildArticlePermalinkPath, extractArticleIdFromInput } from "./src/lib/articlePermalink";
import { buildVideoObjectJsonLd } from "./src/lib/videoUtils";
import { AdPlacement, Advertisement, NewsArticle, OpinionItem, PhotoGalleryItem } from "./src/types/portal";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveServerPort(): number {
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--port" && argv[i + 1]) {
      const parsed = Number(argv[i + 1]);
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    } else if (arg.startsWith("--port=")) {
      const parsed = Number(arg.slice("--port=".length));
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    }
  }
  const envPort = Number(process.env.PORT || 0);
  const nginxPort = Number(process.env.NGINX_PORT || 0);
  if (
    process.env.NODE_ENV !== "production" &&
    envPort > 0 &&
    nginxPort > 0 &&
    envPort === nginxPort
  ) {
    return Number(process.env.DEFAULT_APP_PORT || 3000);
  }
  return envPort > 0 ? envPort : Number(process.env.DEFAULT_APP_PORT || 3000);
}

const PORT = resolveServerPort();

const VALID_PLACEMENTS: AdPlacement[] = [
  "top_banner",
  "mid_leaderboard_728",
  "mid_rect_336",
  "article_inline",
];

const AUTH_FAIL_WINDOW_MS = 5 * 60 * 1000;
const AUTH_MAX_FAILS = 5;
const authFailureMap = new Map<string, number[]>();

function getReqIp(req: express.Request): string {
  const xff = req.headers["x-forwarded-for"];
  if (typeof xff === "string" && xff.trim()) {
    return xff.split(",")[0].trim();
  }
  return req.ip || req.socket.remoteAddress || "unknown";
}

function isAuthRateLimited(ip: string): boolean {
  const now = Date.now();
  const list = (authFailureMap.get(ip) || []).filter((ts) => now - ts < AUTH_FAIL_WINDOW_MS);
  authFailureMap.set(ip, list);
  return list.length >= AUTH_MAX_FAILS;
}

function recordAuthFailure(ip: string): void {
  const now = Date.now();
  const list = (authFailureMap.get(ip) || []).filter((ts) => now - ts < AUTH_FAIL_WINDOW_MS);
  list.push(now);
  authFailureMap.set(ip, list);
  if (authFailureMap.size > 500) {
    for (const [k, items] of authFailureMap.entries()) {
      if (items.every((ts) => now - ts >= AUTH_FAIL_WINDOW_MS)) {
        authFailureMap.delete(k);
      }
    }
  }
}

function clearAuthFailures(ip: string): void {
  authFailureMap.delete(ip);
}

async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "25mb" }));

  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    if (process.env.NODE_ENV === "production") {
      res.setHeader("X-Frame-Options", "SAMEORIGIN");
      res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
    }
    return next();
  });

  // Explicit CORS allowlist for decoupled standalone Admin Panel
  const allowedOrigins = (
    process.env.CORS_ORIGINS ||
    "http://localhost:5173,http://localhost:3001,https://probaho-news.vercel.app,https://dainikfatickchariprobaho.vercel.app,https://probaho-admin-panel.vercel.app"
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
    const ip = getReqIp(req);
    if (isAuthRateLimited(ip)) {
      res.setHeader("Retry-After", "300");
      return res.status(429).json({
        error: "অতিরিক্ত ভুল চেষ্টার কারণে সাময়িকভাবে ব্লক করা হয়েছে। ৫ মিনিট পর চেষ্টা করুন।",
      });
    }
    const envPass = (process.env.ADMIN_PASSCODE || "").trim();
    const db = loadDatabase();
    if (envPass.length > 0 || db.adminAuth.passwordHash) {
      recordAuthFailure(ip);
      return res.status(403).json({ error: "Admin password is already initialized." });
    }
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: "পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে (সর্বোচ্চ ১২৮ অক্ষর)।" });
    }
    db.adminAuth = {
      passwordHash: hashPassword(password),
      updatedAt: new Date().toISOString(),
    };
    saveDatabase(db);
    clearAuthFailures(ip);
    const { token, expiresAt } = issueAdminToken();
    return res.json({ token, expiresAt });
  });

  app.post("/api/admin/login", (req, res) => {
    const ip = getReqIp(req);
    if (isAuthRateLimited(ip)) {
      res.setHeader("Retry-After", "300");
      return res.status(429).json({
        error: "অতিরিক্ত ভুল পাসওয়ার্ডের কারণে সাময়িকভাবে লক করা হয়েছে। ৫ মিনিট পর আবার চেষ্টা করুন।",
      });
    }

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
      recordAuthFailure(ip);
      return res.status(401).json({ error: "ভুল অ্যাডমিন পাসওয়ার্ড।" });
    }

    clearAuthFailures(ip);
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
      const { buildWebsiteZipBuffer } = await import("./server/zipExport");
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
      const { buildAdminZipBuffer } = await import("./server/zipExport");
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

  // Direct template package downloads for deploying standalone Next.js Website & Admin PWA (admin-only)
  app.get("/api/download/admin-panel.zip", requireAdmin, async (_req, res) => {
    try {
      const { buildAdminZipBuffer } = await import("./server/zipExport");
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

  app.get("/api/download/website.zip", requireAdmin, async (_req, res) => {
    try {
      const { buildWebsiteZipBuffer } = await import("./server/zipExport");
      const buffer = await buildWebsiteZipBuffer();
      res.setHeader("Content-Type", "application/zip");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="dainik-fatickchari-probaho-website.zip"'
      );
      res.setHeader("Cache-Control", "no-store");
      return res.send(buffer);
    } catch (err) {
      console.error("Direct Website ZIP download failed:", err);
      return res.status(500).json({ error: "Failed to build Website ZIP package." });
    }
  });
  // ZIP_EXPORT_BLOCK_END

  app.post("/api/import-news", async (req, res) => {
    const { default: importNewsHandler } = await import("./api/import-news");
    await importNewsHandler(req, res as unknown as Parameters<typeof importNewsHandler>[1]);
  });

  app.get("/api/video-meta", async (req, res) => {
    const { default: videoMetaHandler } = await import("./api/video-meta");
    await videoMetaHandler(
      req as unknown as Parameters<typeof videoMetaHandler>[0],
      res as unknown as Parameters<typeof videoMetaHandler>[1]
    );
  });

  const escapeXml = (val: string) =>
    String(val || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");

  const getSiteOriginForFeed = () => {
    const raw = (process.env.VITE_SITE_URL || "https://probaho-news.vercel.app")
      .trim()
      .replace(/\/+$/, "");
    return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  };

  const fetchPublishedArticlesForSeo = async (limitCount = 500) => {
    const sbUrl = (process.env.VITE_SUPABASE_URL || "").trim().replace(/\/+$/, "");
    const sbKey = (process.env.VITE_SUPABASE_ANON_KEY || "").trim();
    if (sbUrl && sbKey) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2200);
      try {
        const resp = await fetch(
          `${sbUrl}/rest/v1/articles?select=id,title,body,category,image_url,published_at,created_at,updated_at&status=eq.published&order=created_at.desc&limit=${limitCount}`,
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
            id: string | number;
            title: string;
            body?: string;
            category?: string;
            image_url?: string | null;
            published_at?: string | null;
            created_at: string;
            updated_at?: string | null;
          }>;
          if (Array.isArray(rows)) {
            return rows.map((r) => ({
              id: String(r.id),
              title: String(r.title || ""),
              body: String(r.body || ""),
              category: String(r.category || "সংবাদ"),
              image_url: r.image_url || null,
              published_at: r.published_at || r.created_at,
              created_at: r.created_at,
              updated_at: r.updated_at || r.published_at || r.created_at,
            }));
          }
        }
      } catch {
        // Fall back to local database
      } finally {
        clearTimeout(timer);
      }
    }

    const db = loadDatabase();
    return db.articles
      .filter((a) => a.status === "published")
      .slice(0, limitCount)
      .map((a) => ({
        id: String(a.id),
        title: a.title,
        body: a.content || a.summary || "",
        category: a.categorySlug || "সংবাদ",
        image_url: a.imageUrl || null,
        published_at: a.publishedAt,
        created_at: a.publishedAt,
        updated_at: a.publishedAt,
      }));
  };

  app.get("/sitemap.xml", async (_req, res) => {
    const siteOrigin = getSiteOriginForFeed();
    const articles = await fetchPublishedArticlesForSeo(1000);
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
    res.setHeader("Cache-Control", "public, max-age=300");
    return res.send(xml);
  });

  app.get("/news-sitemap.xml", async (_req, res) => {
    const siteOrigin = getSiteOriginForFeed();
    const cutoffMs = Date.now() - 48 * 60 * 60 * 1000;
    const all = await fetchPublishedArticlesForSeo(500);
    const recent = all.filter((a) => {
      const ts = new Date(a.published_at || a.created_at).getTime();
      return !Number.isNaN(ts) && ts >= cutoffMs;
    });
    const list = recent.length > 0 ? recent : all.slice(0, 50);
    const entries = list.map((a) => {
      const loc = encodeURI(`${siteOrigin}${buildArticlePermalinkPath(a)}`);
      const pubIso = new Date(a.published_at || a.created_at).toISOString();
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
    res.setHeader("Cache-Control", "public, max-age=300");
    return res.send(xml);
  });

  app.get("/rss.xml", async (_req, res) => {
    const siteOrigin = getSiteOriginForFeed();
    const articles = await fetchPublishedArticlesForSeo(100);
    const items = articles.map((a) => {
      const link = encodeURI(`${siteOrigin}${buildArticlePermalinkPath(a)}`);
      const pubDate = new Date(a.published_at || a.created_at).toUTCString();
      const desc = a.body.replace(/\s+/g, " ").trim().slice(0, 220);
      return [
        "    <item>",
        `      <title>${escapeXml(a.title.trim())}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
        `      <category>${escapeXml(a.category)}</category>`,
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
    res.setHeader("Cache-Control", "public, max-age=300");
    return res.send(xml);
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(process.env.DISABLE_HMR === "true" ? { hmr: false, ws: false } : {}),
      },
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
        const articleId = extractArticleIdFromInput(req.path);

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
            const [resp, settingsResp] = await Promise.all([
              fetch(
                `${sbUrl}/rest/v1/articles?select=*&id=eq.${encodeURIComponent(articleId)}&status=eq.published&limit=1`,
                {
                  headers: {
                    apikey: sbKey,
                    Authorization: `Bearer ${sbKey}`,
                  },
                  signal: controller.signal,
                }
              ),
              fetch(`${sbUrl}/rest/v1/settings?select=*&limit=200`, {
                headers: {
                  apikey: sbKey,
                  Authorization: `Bearer ${sbKey}`,
                },
                signal: controller.signal,
              }).catch(() => null),
            ]);
            if (resp.ok) {
              const rows = (await resp.json()) as Array<{
                id?: string | number;
                title?: string;
                body?: string;
                category?: string;
                tags?: string | null;
                video_url?: string | null;
                image_url?: string | null;
                published_at?: string | null;
                created_at?: string;
              }>;
              const article = rows?.[0];
              if (article?.title) {
                let rawTags = String(article.tags || "").trim();
                let resolvedVideoUrl = String(article.video_url || "").trim();
                if ((!rawTags || !resolvedVideoUrl) && settingsResp && settingsResp.ok) {
                  try {
                    const sRows = (await settingsResp.json()) as Array<Record<string, unknown>>;
                    if (Array.isArray(sRows)) {
                      if (!rawTags) {
                        const tagKey = `article_tags_${articleId}`;
                        const kv = sRows.find((r) => String(r.key || "").trim() === tagKey);
                        if (kv && kv.value) rawTags = String(kv.value).trim();
                      }
                      if (!resolvedVideoUrl) {
                        const videoKey = `article_video_${articleId}`;
                        const vkv = sRows.find((r) => String(r.key || "").trim() === videoKey);
                        if (vkv && vkv.value) resolvedVideoUrl = String(vkv.value).trim();
                      }
                    }
                  } catch {
                    // Ignore fallback settings lookup error
                  }
                }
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

                const canonicalUrl = encodeURI(
                  `${siteOrigin}${buildArticlePermalinkPath({
                    id: String(article.id ?? articleId),
                    title: article.title,
                    category: article.category,
                  })}`
                );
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

                const pubDate = article.published_at || article.created_at;
                const imgRaw = String(article.image_url || "").trim();
                const absImg = imgRaw
                  ? imgRaw.startsWith("http://") || imgRaw.startsWith("https://")
                    ? imgRaw
                    : `${sbUrl}/storage/v1/object/public/media/${imgRaw.replace(/^\/+/, "").replace(/^media\//, "")}`
                  : `${siteOrigin}/logo.png`;
                const imgEsc = escapeHtmlAttr(absImg);
                const videoJsonLd = buildVideoObjectJsonLd({
                  title: article.title,
                  description: String(article.body || "").replace(/\s+/g, " ").trim().slice(0, 155),
                  thumbnailUrl: absImg,
                  uploadDate: pubDate || new Date().toISOString(),
                  videoUrl: resolvedVideoUrl,
                });
                const newsJsonLd = JSON.stringify(
                  videoJsonLd
                    ? {
                        "@context": "https://schema.org",
                        "@graph": [
                          {
                            "@type": "NewsArticle",
                            mainEntityOfPage: { "@type": "WebPage", "@id": canonicalUrl },
                            headline: article.title,
                            alternativeHeadline: `${article.title} — ${article.category || "সংবাদ"}`,
                            description: String(article.body || "").replace(/\s+/g, " ").trim().slice(0, 155),
                            keywords: seoKeywords.join(", "),
                            image: [absImg],
                            datePublished: pubDate || new Date().toISOString(),
                            dateModified: pubDate || new Date().toISOString(),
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
                          videoJsonLd,
                        ],
                      }
                    : {
                        "@context": "https://schema.org",
                        "@type": "NewsArticle",
                        mainEntityOfPage: { "@type": "WebPage", "@id": canonicalUrl },
                        headline: article.title,
                        alternativeHeadline: `${article.title} — ${article.category || "সংবাদ"}`,
                        description: String(article.body || "").replace(/\s+/g, " ").trim().slice(0, 155),
                        keywords: seoKeywords.join(", "),
                        image: [absImg],
                        datePublished: pubDate || new Date().toISOString(),
                        dateModified: pubDate || new Date().toISOString(),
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
                      }
                ).replace(/</g, "\\u003c");

                html = html
                  .replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/, `<link rel="canonical" href="${canonicalEsc}" />`)
                  .replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/, `<meta property="og:url" content="${canonicalEsc}" />`)
                  .replace(/<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/, `<meta property="og:image" content="${imgEsc}" />`)
                  .replace(/<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/, `<meta name="twitter:title" content="${ogTitleEsc}" />`)
                  .replace(/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/, `<meta name="twitter:description" content="${descEsc}" />`)
                  .replace(/<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/, `<meta name="twitter:image" content="${imgEsc}" />`);

                const extraMeta: string[] = [];
                extraMeta.push(
                  `<link rel="alternate" hreflang="bn-BD" href="${canonicalEsc}" />`,
                  `<link rel="alternate" hreflang="bn" href="${canonicalEsc}" />`,
                  `<meta name="keywords" content="${escapeHtmlAttr(seoKeywords.join(", "))}" />`
                );
                if (pubDate) {
                  extraMeta.push(
                    `<meta property="article:published_time" content="${escapeHtmlAttr(pubDate)}" />`
                  );
                }
                if (article.category) {
                  extraMeta.push(
                    `<meta property="article:section" content="${escapeHtmlAttr(article.category)}" />`
                  );
                }
                for (const t of seoKeywords.slice(0, 10)) {
                  extraMeta.push(`<meta property="article:tag" content="${escapeHtmlAttr(t)}" />`);
                }
                extraMeta.push(`<script type="application/ld+json">${newsJsonLd}</script>`);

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
