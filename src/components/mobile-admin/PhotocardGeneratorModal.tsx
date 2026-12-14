import React, { useCallback, useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { CloseIcon } from "./AdminIcons";

interface PhotocardGeneratorModalProps {
  headline: string;
  imageUrl?: string | null;
  category?: string;
  dateIso?: string | null;
  onClose: () => void;
  onToast: (message: string) => void;
}

const CARD_WIDTH = 1080;
const CARD_HEIGHT = 1350;

function formatBanglaPhotocardDate(dateIso?: string | null): string {
  const target = dateIso ? new Date(dateIso) : new Date();
  const validDate = Number.isNaN(target.getTime()) ? new Date() : target;
  try {
    return new Intl.DateTimeFormat("bn-BD", {
      timeZone: "Asia/Dhaka",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(validDate);
  } catch {
    return validDate.toLocaleDateString("bn-BD");
  }
}

function loadImageElement(src: string, crossOrigin?: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) {
      img.crossOrigin = crossOrigin;
    }
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load image"));
    img.src = src;
  });
}

async function fetchSafeCanvasImage(rawUrl: string): Promise<{ img: HTMLImageElement; cleanup?: () => void } | null> {
  const url = String(rawUrl || "").trim();
  if (!url) return null;

  if (url.startsWith("data:image/")) {
    try {
      const img = await loadImageElement(url);
      return { img };
    } catch {
      return null;
    }
  }

  // 1. Direct fetch -> Blob URL (same-origin or CORS-enabled CDN)
  try {
    const resp = await fetch(url, { mode: "cors" });
    if (resp.ok) {
      const blob = await resp.blob();
      if (blob && blob.size > 0 && blob.type.startsWith("image/")) {
        const objectUrl = URL.createObjectURL(blob);
        try {
          const img = await loadImageElement(objectUrl);
          return { img, cleanup: () => URL.revokeObjectURL(objectUrl) };
        } catch {
          URL.revokeObjectURL(objectUrl);
        }
      }
    }
  } catch {
    // Try crossOrigin img tag or proxy
  }

  // 2. Try crossOrigin="anonymous" element directly
  try {
    const img = await loadImageElement(url, "anonymous");
    return { img };
  } catch {
    // Fallback to authenticated server proxy
  }

  // 3. Authenticated /api/import-news proxy_image (avoids tainted canvas on third-party news photos)
  if (/^https?:\/\//i.test(url)) {
    try {
      const sess = supabase ? (await supabase.auth.getSession()).data.session : null;
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (sess?.access_token) {
        headers.Authorization = `Bearer ${sess.access_token}`;
      }
      const proxyResp = await fetch("/api/import-news", {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "proxy_image", url }),
      });
      if (proxyResp.ok) {
        const data = (await proxyResp.json()) as {
          ok?: boolean;
          image_data_url?: string;
        };
        if (data.ok && data.image_data_url) {
          const img = await loadImageElement(data.image_data_url);
          return { img };
        }
      }
    } catch {
      // Ignore proxy errors
    }
  }

  return null;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;

  const targetRatio = dw / dh;
  const imgRatio = iw / ih;

  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;

  if (imgRatio > targetRatio) {
    sw = ih * targetRatio;
    sx = (iw - sw) / 2;
  } else {
    sh = iw / targetRatio;
    sy = (ih - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function wrapBanglaLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else if (!current) {
      // Split single oversized word cleanly by grapheme/char
      let chunk = "";
      for (const ch of Array.from(word)) {
        if (ctx.measureText(chunk + ch).width <= maxWidth) {
          chunk += ch;
        } else {
          if (chunk) lines.push(chunk);
          chunk = ch;
        }
      }
      current = chunk;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export const PhotocardGeneratorModal: React.FC<PhotocardGeneratorModalProps> = ({
  headline,
  imageUrl,
  category,
  dateIso,
  onClose,
  onToast,
}) => {
  const [rendering, setRendering] = useState(true);
  const [pngUrl, setPngUrl] = useState<string | null>(null);
  const [pngBlob, setPngBlob] = useState<Blob | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);

  const renderPhotocard = useCallback(async () => {
    setRendering(true);
    setRenderError(null);

    let cleanupPhoto: (() => void) | undefined;

    try {
      if (typeof document !== "undefined" && "fonts" in document) {
        try {
          await document.fonts.ready;
        } catch {
          // Proceed with fallback system Bengali font if document.fonts fails
        }
      }

      const canvas = document.createElement("canvas");
      canvas.width = CARD_WIDTH;
      canvas.height = CARD_HEIGHT;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("ক্যানভাস প্রস্তুত করা যায়নি");

      // Load photo and logo assets in parallel
      const [photoAsset, logoImg] = await Promise.all([
        imageUrl ? fetchSafeCanvasImage(imageUrl) : Promise.resolve(null),
        loadImageElement("/logo.png")
          .catch(() => loadImageElement("/assets/aistudio/probaho_2effb39a.png"))
          .catch(() => null),
      ]);

      cleanupPhoto = photoAsset?.cleanup;

      // 1. Clean crisp white editorial background
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

      // Subtle newspaper top accent bar
      ctx.fillStyle = "#b80000";
      ctx.fillRect(0, 0, CARD_WIDTH, 14);

      // 2. Hero News Photo Block (44..1036 x 46..616)
      const photoX = 44;
      const photoY = 46;
      const photoW = CARD_WIDTH - 88;
      const photoH = 570;

      ctx.save();
      drawRoundedRectPath(ctx, photoX, photoY, photoW, photoH, 12);
      ctx.clip();

      if (photoAsset?.img) {
        drawCoverImage(ctx, photoAsset.img, photoX, photoY, photoW, photoH);
      } else {
        ctx.fillStyle = "#f4f4f6";
        ctx.fillRect(photoX, photoY, photoW, photoH);
        if (logoImg) {
          const nw = logoImg.naturalWidth || logoImg.width;
          const nh = logoImg.naturalHeight || logoImg.height;
          if (nw && nh) {
            const drawW = Math.min(440, photoW * 0.55);
            const drawH = (drawW / nw) * nh;
            ctx.save();
            ctx.globalAlpha = 0.25;
            ctx.drawImage(
              logoImg,
              photoX + (photoW - drawW) / 2,
              photoY + (photoH - drawH) / 2,
              drawW,
              drawH
            );
            ctx.restore();
          }
        }
      }
      ctx.restore();

      // Subtle hairline border around photo
      ctx.strokeStyle = "#e4e4e7";
      ctx.lineWidth = 2;
      drawRoundedRectPath(ctx, photoX, photoY, photoW, photoH, 12);
      ctx.stroke();

      // 3. Category & Date Row (y = 652..710)
      const metaY = 652;
      const cleanCategory = String(category || "").trim();
      const displayDate = formatBanglaPhotocardDate(dateIso);
      const fontFamily = '"Hind Siliguri", "Noto Sans Bengali", system-ui, sans-serif';

      if (cleanCategory) {
        ctx.font = `700 28px ${fontFamily}`;
        const catMetrics = ctx.measureText(cleanCategory);
        const pillW = Math.min(420, Math.ceil(catMetrics.width) + 44);
        const pillH = 52;

        ctx.fillStyle = "#e60000";
        drawRoundedRectPath(ctx, photoX, metaY, pillW, pillH, 6);
        ctx.fill();

        ctx.fillStyle = "#ffffff";
        ctx.textBaseline = "middle";
        ctx.textAlign = "center";
        ctx.fillText(cleanCategory, photoX + pillW / 2, metaY + pillH / 2 + 1);
      }

      // Date on right (or left if no category)
      ctx.font = `600 27px ${fontFamily}`;
      ctx.fillStyle = "#52525b";
      ctx.textBaseline = "middle";
      ctx.textAlign = "right";
      ctx.fillText(displayDate, CARD_WIDTH - 44, metaY + 27);

      // Divider line
      ctx.fillStyle = "#e4e4e7";
      ctx.fillRect(44, 728, photoW, 2);

      // 4. Bangla Headline Block (y = 758..1130)
      const cleanHeadline =
        String(headline || "").replace(/\s+/g, " ").trim() || "দৈনিক ফটিকছড়ি প্রবাহ";
      const headlineTopY = 762;
      const headlineMaxBottomY = 1138;
      const availableHeadlineHeight = headlineMaxBottomY - headlineTopY;

      let chosenSize = 54;
      let chosenLines: string[] = [];
      let chosenLineHeight = 76;

      for (const size of [56, 52, 48, 44, 40, 36]) {
        ctx.font = `700 ${size}px ${fontFamily}`;
        const lh = Math.round(size * 1.38);
        const lines = wrapBanglaLines(ctx, cleanHeadline, photoW);
        if (lines.length * lh <= availableHeadlineHeight) {
          chosenSize = size;
          chosenLines = lines;
          chosenLineHeight = lh;
          break;
        }
        chosenSize = size;
        chosenLines = lines;
        chosenLineHeight = lh;
      }

      const maxLinesAllowed = Math.max(1, Math.floor(availableHeadlineHeight / chosenLineHeight));
      if (chosenLines.length > maxLinesAllowed) {
        chosenLines = chosenLines.slice(0, maxLinesAllowed);
        const last = chosenLines[maxLinesAllowed - 1];
        chosenLines[maxLinesAllowed - 1] = `${last.replace(/[।.…\s]+$/u, "")}…`;
      }

      ctx.font = `700 ${chosenSize}px ${fontFamily}`;
      ctx.fillStyle = "#111114";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";

      const blockHeight = chosenLines.length * chosenLineHeight;
      const startY = headlineTopY + Math.max(0, Math.floor((availableHeadlineHeight - blockHeight) / 2));

      chosenLines.forEach((line, idx) => {
        ctx.fillText(line, CARD_WIDTH / 2, startY + idx * chosenLineHeight);
      });

      // 5. Footer Branding Strip with Newspaper Logo (y = 1165..1350)
      const footerY = 1165;
      ctx.fillStyle = "#fafafa";
      ctx.fillRect(0, footerY, CARD_WIDTH, CARD_HEIGHT - footerY);

      ctx.fillStyle = "#e4e4e7";
      ctx.fillRect(0, footerY, CARD_WIDTH, 2);

      if (logoImg) {
        const nw = logoImg.naturalWidth || logoImg.width;
        const nh = logoImg.naturalHeight || logoImg.height;
        if (nw && nh) {
          const maxLogoW = 460;
          const maxLogoH = 92;
          const scale = Math.min(maxLogoW / nw, maxLogoH / nh);
          const drawW = Math.round(nw * scale);
          const drawH = Math.round(nh * scale);
          ctx.drawImage(
            logoImg,
            Math.round((CARD_WIDTH - drawW) / 2),
            footerY + Math.round((171 - drawH) / 2),
            drawW,
            drawH
          );
        }
      } else {
        ctx.font = `700 42px ${fontFamily}`;
        ctx.fillStyle = "#b80000";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("দৈনিক ফটিকছড়ি প্রবাহ", CARD_WIDTH / 2, footerY + 85);
      }

      // Bottom solid red editorial bar
      ctx.fillStyle = "#b80000";
      ctx.fillRect(0, CARD_HEIGHT - 14, CARD_WIDTH, 14);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/png")
      );
      if (!blob) throw new Error("PNG তৈরি করা যায়নি");

      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result || ""));
        reader.readAsDataURL(blob);
      });

      setPngBlob(blob);
      setPngUrl(dataUrl);
    } catch (err) {
      setRenderError(err instanceof Error ? err.message : "ফটোকার্ড তৈরি করা যায়নি");
    } finally {
      cleanupPhoto?.();
      setRendering(false);
    }
  }, [headline, imageUrl, category, dateIso]);

  useEffect(() => {
    void renderPhotocard();
  }, [renderPhotocard]);

  const handleDownloadPng = () => {
    if (!pngUrl) return;
    const a = document.createElement("a");
    a.href = pngUrl;
    a.download = `fatickchari-probaho-photocard-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    onToast("ফটোকার্ড PNG ডাউনলোড হয়েছে");
  };

  const handleSharePng = async () => {
    if (!pngBlob || typeof navigator === "undefined" || typeof navigator.share !== "function") {
      handleDownloadPng();
      return;
    }
    const file = new File([pngBlob], `photocard-${Date.now()}.png`, { type: "image/png" });
    if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: headline,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
      }
    }
    handleDownloadPng();
  };

  return (
    <div
      className="mobile-admin-sheet ma-photocard-modal"
      role="dialog"
      aria-modal="true"
      aria-label="ফটোকার্ড প্রিভিউ"
    >
      <header className="ma-sheet-header">
        <div className="ma-sheet-header-inner">
          <button
            type="button"
            className="ma-icon-btn-light"
            onClick={onClose}
            aria-label="বন্ধ করুন"
          >
            <CloseIcon />
          </button>
          <h2 className="ma-sheet-title">ফটোকার্ড (১০৮০×১৩৫০ PNG)</h2>
          <div className="ma-icon-btn-light" aria-hidden="true" />
        </div>
      </header>

      <div className="ma-sheet-body">
        <div className="ma-sheet-container">
          <div className="ma-card ma-photocard-preview-card">
            {rendering ? (
              <div className="ma-photocard-loading">১০৮০×১৩৫০ ফটোকার্ড তৈরি হচ্ছে...</div>
            ) : renderError ? (
              <div className="ma-import-feedback">{renderError}</div>
            ) : pngUrl ? (
              <img
                src={pngUrl}
                alt="ফটোকার্ড প্রিভিউ"
                className="ma-photocard-preview-img"
              />
            ) : null}

            <p className="ma-muted-note">
              মাপ: ১০৮০×১৩৫০ পিক্সেল (PNG) · ছবি, বাংলা শিরোনাম, তারিখ ও লোগোসহ।
            </p>
          </div>
        </div>
      </div>

      <footer className="ma-sheet-footer">
        <div className="ma-sheet-footer-inner">
          <button
            type="button"
            className="ma-btn-secondary"
            onClick={handleSharePng}
            disabled={rendering || !pngBlob}
          >
            শেয়ার করুন
          </button>
          <button
            type="button"
            className="ma-btn-primary"
            onClick={handleDownloadPng}
            disabled={rendering || !pngUrl}
          >
            PNG ডাউনলোড করুন
          </button>
        </div>
      </footer>
    </div>
  );
};
