export type VideoProvider = "youtube" | "facebook" | "unknown";

export interface ParsedVideoInfo {
  valid: boolean;
  provider: VideoProvider;
  originalUrl: string;
  embedUrl: string | null;
  seoEmbedUrl: string | null;
  isEmbeddable: boolean;
  isVertical: boolean;
  videoId?: string;
}

const INVALID_VIDEO_RESULT: ParsedVideoInfo = {
  valid: false,
  provider: "unknown",
  originalUrl: "",
  embedUrl: null,
  seoEmbedUrl: null,
  isEmbeddable: false,
  isVertical: false,
};

function sanitizeHttpUrl(raw?: string | null): URL | null {
  const trimmed = String(raw || "").trim();
  if (!trimmed || trimmed.startsWith("//")) return null;
  const withProto = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
    ? trimmed
    : /^(?:www\.|m\.|mbasic\.|web\.)?(?:youtube\.com|youtu\.be|facebook\.com|fb\.watch)\//i.test(trimmed)
    ? `https://${trimmed}`
    : trimmed;
  try {
    const parsed = new URL(withProto);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed;
  } catch {
    return null;
  }
}

function extractYouTubeId(url: URL): { id: string; isVertical: boolean } | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const path = url.pathname.replace(/\/+$/, "");

  if (host === "youtu.be") {
    const seg = path.split("/").filter(Boolean)[0] || "";
    return /^[a-zA-Z0-9_-]{6,20}$/.test(seg) ? { id: seg, isVertical: false } : null;
  }

  const isYoutubeHost =
    host === "youtube.com" ||
    host === "m.youtube.com" ||
    host === "music.youtube.com" ||
    host === "youtube-nocookie.com";
  if (!isYoutubeHost) return null;

  if (path === "/watch" || path === "/watch/") {
    const v = (url.searchParams.get("v") || "").trim();
    return /^[a-zA-Z0-9_-]{6,20}$/.test(v) ? { id: v, isVertical: false } : null;
  }

  const shortsMatch = path.match(/^\/shorts\/([a-zA-Z0-9_-]{6,20})$/);
  if (shortsMatch) {
    return { id: shortsMatch[1], isVertical: true };
  }

  const embedOrLiveMatch = path.match(/^\/(?:embed|live|v)\/([a-zA-Z0-9_-]{6,20})$/);
  if (embedOrLiveMatch) {
    return { id: embedOrLiveMatch[1], isVertical: false };
  }

  return null;
}

function unwrapFacebookRedirect(url: URL): URL {
  const host = url.hostname.toLowerCase();
  if (host === "l.facebook.com" || host === "lm.facebook.com") {
    const inner = url.searchParams.get("u");
    if (inner) {
      const innerUrl = sanitizeHttpUrl(inner);
      if (innerUrl) return innerUrl;
    }
  }
  if (
    (host === "facebook.com" || host.endsWith(".facebook.com")) &&
    url.pathname === "/plugins/video.php"
  ) {
    const href = url.searchParams.get("href");
    if (href) {
      const innerUrl = sanitizeHttpUrl(href);
      if (innerUrl) return innerUrl;
    }
  }
  return url;
}

function normalizeFacebookCanonicalVideoUrl(url: URL): {
  canonicalUrl: string;
  isEmbeddable: boolean;
  isVertical: boolean;
  videoId?: string;
} {
  const host = url.hostname.toLowerCase();
  const path = url.pathname.replace(/\/+$/, "");

  if (host === "fb.watch" || host === "www.fb.watch") {
    return {
      canonicalUrl: url.toString(),
      isEmbeddable: false,
      isVertical: false,
    };
  }

  // Share shortlinks (/share/r/..., /share/v/..., /share/...) cannot be reliably embedded via plugins/video.php
  if (/^\/share(?:\/|$)/i.test(path)) {
    const isReelShare = /^\/share\/r(?:\/|$)/i.test(path);
    return {
      canonicalUrl: `https://www.facebook.com${path}`,
      isEmbeddable: false,
      isVertical: isReelShare,
    };
  }

  // Reel: /reel/<id> or /reels/<id>
  const reelMatch = path.match(/^\/reels?\/([0-9A-Za-z_-]{5,})/);
  if (reelMatch) {
    const videoId = reelMatch[1];
    const canonicalUrl = `https://www.facebook.com/reel/${videoId}/`;
    return {
      canonicalUrl,
      isEmbeddable: true,
      isVertical: true,
      videoId,
    };
  }

  // Watch URL: /watch/?v=<id> or /watch?v=<id>
  if (/^\/watch$/i.test(path)) {
    const vid = (url.searchParams.get("v") || "").trim();
    if (/^\d{5,}$/.test(vid)) {
      return {
        canonicalUrl: `https://www.facebook.com/watch/?v=${vid}`,
        isEmbeddable: true,
        isVertical: false,
        videoId: vid,
      };
    }
    return {
      canonicalUrl: url.toString(),
      isEmbeddable: false,
      isVertical: false,
    };
  }

  // Canonical video URL: /<page>/videos/<id> or /videos/<id> or /<user>/videos/<title>/<id>
  const videosMatch = path.match(/^(?:\/[^/]+)?\/videos(?:\/[^/]+)?\/(\d{5,})$/);
  if (videosMatch) {
    const videoId = videosMatch[1];
    const canonicalUrl = `https://www.facebook.com${path}`;
    return {
      canonicalUrl,
      isEmbeddable: true,
      isVertical: false,
      videoId,
    };
  }

  // Other Facebook links (e.g., permalink.php, story.php, group video, etc.): fall back safely to thumbnail + link
  return {
    canonicalUrl: url.toString(),
    isEmbeddable: false,
    isVertical: false,
  };
}

export function parseVideoEmbedInfo(rawUrl?: string | null): ParsedVideoInfo {
  const initial = sanitizeHttpUrl(rawUrl);
  if (!initial) return INVALID_VIDEO_RESULT;

  const unwrapped = unwrapFacebookRedirect(initial);
  const host = unwrapped.hostname.toLowerCase();

  // 1. Check YouTube
  const yt = extractYouTubeId(unwrapped);
  if (yt) {
    const originalUrl = yt.isVertical
      ? `https://www.youtube.com/shorts/${yt.id}`
      : `https://www.youtube.com/watch?v=${yt.id}`;
    return {
      valid: true,
      provider: "youtube",
      originalUrl,
      embedUrl: `https://www.youtube-nocookie.com/embed/${yt.id}?autoplay=1&rel=0`,
      seoEmbedUrl: `https://www.youtube.com/embed/${yt.id}`,
      isEmbeddable: true,
      isVertical: yt.isVertical,
      videoId: yt.id,
    };
  }

  // 2. Check Facebook
  const isFacebookHost =
    host === "facebook.com" ||
    host.endsWith(".facebook.com") ||
    host === "fb.watch" ||
    host === "www.fb.watch";
  if (isFacebookHost) {
    const fb = normalizeFacebookCanonicalVideoUrl(unwrapped);
    const pluginBase = fb.isEmbeddable
      ? `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(
          fb.canonicalUrl
        )}&show_text=false`
      : null;

    return {
      valid: true,
      provider: "facebook",
      originalUrl: fb.canonicalUrl,
      embedUrl: pluginBase ? `${pluginBase}&autoplay=1` : null,
      seoEmbedUrl: pluginBase,
      isEmbeddable: fb.isEmbeddable,
      isVertical: fb.isVertical,
      videoId: fb.videoId,
    };
  }

  return INVALID_VIDEO_RESULT;
}

export interface VideoObjectJsonLdInput {
  title: string;
  description: string;
  thumbnailUrl: string;
  uploadDate: string;
  videoUrl?: string | null;
}

export function buildVideoObjectJsonLd(
  input: VideoObjectJsonLdInput
): Record<string, unknown> | null {
  const info = parseVideoEmbedInfo(input.videoUrl);
  if (!info.valid) return null;

  const cleanName = String(input.title || "").trim();
  const cleanThumb = String(input.thumbnailUrl || "").trim();
  const cleanDate = String(input.uploadDate || "").trim();
  if (!cleanName || !cleanThumb || !cleanDate) return null;

  const cleanDesc = String(input.description || "").trim() || cleanName;
  const obj: Record<string, unknown> = {
    "@type": "VideoObject",
    name: cleanName,
    description: cleanDesc,
    thumbnailUrl: [cleanThumb],
    uploadDate: cleanDate,
    contentUrl: info.originalUrl,
  };

  if (info.isEmbeddable && info.seoEmbedUrl) {
    obj.embedUrl = info.seoEmbedUrl;
  }

  return obj;
}
