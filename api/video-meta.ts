import { parseVideoEmbedInfo } from "../src/lib/videoUtils";

interface VercelReq {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  url?: string;
}

interface VercelRes {
  status: (code: number) => VercelRes;
  setHeader: (name: string, value: string) => void;
  json: (data: unknown) => void;
}

interface VideoMetaResult {
  ok: boolean;
  provider?: "youtube" | "facebook";
  width?: number;
  height?: number;
  aspectRatio?: number;
  isVertical?: boolean;
}

const CACHE_TTL_MS = 1000 * 60 * 60 * 6;
const videoMetaCache = new Map<string, { expiresAt: number; data: VideoMetaResult }>();

function clampAspectRatio(ratio: number): number | null {
  if (!Number.isFinite(ratio) || ratio < 0.35 || ratio > 2.6) return null;
  return Number(ratio.toFixed(4));
}

function parseFacebookHtmlDimensions(html: string): {
  width?: number;
  height?: number;
  aspectRatio: number;
} | null {
  if (!html) return null;

  // 1. original_width + original_height (either key order)
  const whMatch =
    html.match(/"original_width"\s*:\s*(\d{2,5})[^}]{0,200}?"original_height"\s*:\s*(\d{2,5})/i) ||
    html.match(/"original_height"\s*:\s*(\d{2,5})[^}]{0,200}?"original_width"\s*:\s*(\d{2,5})/i);

  if (whMatch) {
    const isHeightFirst = /^"original_height"/i.test(whMatch[0]);
    const w = Number(isHeightFirst ? whMatch[2] : whMatch[1]);
    const h = Number(isHeightFirst ? whMatch[1] : whMatch[2]);
    if (w >= 64 && h >= 64) {
      const ratio = clampAspectRatio(w / h);
      if (ratio) return { width: w, height: h, aspectRatio: ratio };
    }
  }

  // 2. OpenGraph video:width / video:height meta tags
  const ogWMatch =
    html.match(/<meta[^>]+property=["']og:video:width["'][^>]+content=["'](\d{2,5})["']/i) ||
    html.match(/<meta[^>]+content=["'](\d{2,5})["'][^>]+property=["']og:video:width["']/i);
  const ogHMatch =
    html.match(/<meta[^>]+property=["']og:video:height["'][^>]+content=["'](\d{2,5})["']/i) ||
    html.match(/<meta[^>]+content=["'](\d{2,5})["'][^>]+property=["']og:video:height["']/i);

  if (ogWMatch && ogHMatch) {
    const w = Number(ogWMatch[1]);
    const h = Number(ogHMatch[1]);
    if (w >= 64 && h >= 64) {
      const ratio = clampAspectRatio(w / h);
      if (ratio) return { width: w, height: h, aspectRatio: ratio };
    }
  }

  // 3. Explicit numeric "aspect_ratio": 1.777...
  const arMatch = html.match(/"aspect_ratio"\s*:\s*([0-9]+(?:\.[0-9]+)?)/i);
  if (arMatch) {
    const ratio = clampAspectRatio(Number(arMatch[1]));
    if (ratio) return { aspectRatio: ratio };
  }

  // 4. Responsive wrapper padding-bottom/top percentage from Facebook plugin HTML
  const padMatch = html.match(/padding-(?:bottom|top)\s*:\s*([0-9]+(?:\.[0-9]+)?)%/i);
  if (padMatch) {
    const pct = Number(padMatch[1]);
    if (pct >= 30 && pct <= 250) {
      const ratio = clampAspectRatio(100 / pct);
      if (ratio) return { aspectRatio: ratio };
    }
  }

  return null;
}

async function fetchTextSafe(url: string, timeoutMs = 2800): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "text/html,application/json;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9,bn;q=0.8",
      },
    });
    if (!resp.ok) return null;
    return await resp.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method && req.method !== "GET") {
    res.status(405).json({ ok: false });
    return;
  }

  const queryParam = req.query?.url;
  let rawUrl = Array.isArray(queryParam) ? queryParam[0] || "" : queryParam || "";
  if (!rawUrl && req.url) {
    try {
      const parsedReqUrl = new URL(req.url, "https://localhost");
      rawUrl = parsedReqUrl.searchParams.get("url") || "";
    } catch {
      rawUrl = "";
    }
  }

  const info = parseVideoEmbedInfo(rawUrl);
  if (!info.valid) {
    res.setHeader("Cache-Control", "public, s-maxage=300");
    res.status(400).json({ ok: false });
    return;
  }

  const cacheKey = info.originalUrl;
  const cached = videoMetaCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    res.setHeader(
      "Cache-Control",
      cached.data.ok
        ? "public, s-maxage=86400, stale-while-revalidate=604800"
        : "public, s-maxage=300"
    );
    res.status(200).json(cached.data);
    return;
  }

  let result: VideoMetaResult = { ok: false };

  if (info.provider === "youtube") {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(info.originalUrl)}&format=json`;
    const body = await fetchTextSafe(oembedUrl, 2500);
    if (body) {
      try {
        const parsed = JSON.parse(body) as { width?: number; height?: number };
        const w = Number(parsed.width || 0);
        const h = Number(parsed.height || 0);
        const ratio = w > 0 && h > 0 ? clampAspectRatio(w / h) : null;
        if (ratio) {
          result = {
            ok: true,
            provider: "youtube",
            width: w,
            height: h,
            aspectRatio: ratio,
            isVertical: ratio < 0.92,
          };
        }
      } catch {
        // Ignore invalid oEmbed JSON
      }
    }
  } else if (info.provider === "facebook") {
    const pluginUrl = `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(
      info.originalUrl
    )}&show_text=false`;

    const pluginHtml = await fetchTextSafe(pluginUrl, 3000);
    let dims = pluginHtml ? parseFacebookHtmlDimensions(pluginHtml) : null;

    if (!dims) {
      const pageHtml = await fetchTextSafe(info.originalUrl, 3000);
      dims = pageHtml ? parseFacebookHtmlDimensions(pageHtml) : null;
    }

    if (dims) {
      result = {
        ok: true,
        provider: "facebook",
        width: dims.width,
        height: dims.height,
        aspectRatio: dims.aspectRatio,
        isVertical: dims.aspectRatio < 0.92,
      };
    }
  }

  if (videoMetaCache.size > 300) {
    const now = Date.now();
    for (const [k, v] of videoMetaCache.entries()) {
      if (v.expiresAt <= now) videoMetaCache.delete(k);
    }
  }
  videoMetaCache.set(cacheKey, {
    expiresAt: Date.now() + (result.ok ? CACHE_TTL_MS : 1000 * 60 * 5),
    data: result,
  });

  res.setHeader(
    "Cache-Control",
    result.ok
      ? "public, s-maxage=86400, stale-while-revalidate=604800"
      : "public, s-maxage=300"
  );
  res.status(200).json(result);
}
