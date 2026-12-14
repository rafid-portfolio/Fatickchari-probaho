import React, { useCallback, useEffect, useState } from "react";
import { getArticleCanonicalUrl } from "../../lib/publicPortalData";

interface ArticleShareBarProps {
  title: string;
  articleId: string;
  category?: string;
  siteUrl?: string | null;
}

export const ArticleShareBar: React.FC<ArticleShareBarProps> = ({
  title,
  articleId,
  category,
  siteUrl,
}) => {
  const canonicalUrl = getArticleCanonicalUrl(
    { id: articleId, title, category },
    siteUrl
  );
  const [copied, setCopied] = useState<"none" | "link" | "messenger">("none");
  const [canNativeShare, setCanNativeShare] = useState(false);

  useEffect(() => {
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function"
    ) {
      setCanNativeShare(true);
    }
  }, []);

  const encodedUrl = encodeURIComponent(canonicalUrl);
  const encodedTitle = encodeURIComponent(title);

  const copyTextToClipboard = useCallback(async (text: string): Promise<boolean> => {
    let didCopy = false;

    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {
      try {
        await navigator.clipboard.writeText(text);
        didCopy = true;
      } catch {
        didCopy = false;
      }
    }

    if (!didCopy && typeof document !== "undefined") {
      const temp = document.createElement("textarea");
      temp.value = text;
      temp.setAttribute("readonly", "");
      temp.setAttribute("data-allow-copy", "true");
      temp.style.position = "fixed";
      temp.style.top = "-9999px";
      temp.style.left = "-9999px";
      temp.style.opacity = "0";
      document.body.appendChild(temp);
      temp.focus();
      temp.select();
      temp.setSelectionRange(0, text.length);
      try {
        didCopy = document.execCommand("copy");
      } catch {
        didCopy = false;
      }
      document.body.removeChild(temp);
    }

    return didCopy;
  }, []);

  const handleCopyLink = useCallback(async () => {
    const didCopy = await copyTextToClipboard(encodeURI(canonicalUrl));
    if (didCopy) {
      setCopied("link");
      window.setTimeout(() => setCopied("none"), 2400);
    }
  }, [canonicalUrl, copyTextToClipboard]);

  const handleMessengerShare = useCallback(async () => {
    const shareSafeUrl = encodeURI(canonicalUrl);
    await copyTextToClipboard(shareSafeUrl);

    const isMobile =
      typeof navigator !== "undefined" &&
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "");

    if (isMobile) {
      // Opens installed Messenger app on Android/iOS directly with link
      window.location.href = `fb-messenger://share/?link=${encodedUrl}`;
      return;
    }

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title,
          text: title,
          url: encodeURI(canonicalUrl),
        });
        return;
      } catch {
        // Fall through to copied feedback toast
      }
    }

    setCopied("messenger");
    window.setTimeout(() => setCopied("none"), 2800);
  }, [canonicalUrl, copyTextToClipboard, encodedUrl, title]);

  const handleNativeShare = useCallback(async () => {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title,
          text: title,
          url: encodeURI(canonicalUrl),
        });
      } catch {
        // User dismissed share sheet
      }
    }
  }, [canonicalUrl, title]);

  return (
    <div className="fp-share-row" data-allow-copy="true">
      <span className="fp-article-topics-label">শেয়ার:</span>

      <a
        href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`}
        target="_blank"
        rel="noopener noreferrer"
        className="fp-share-btn fp-share-btn--fb"
        aria-label="Facebook-এ শেয়ার করুন"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
        </svg>
        <span>Facebook</span>
      </a>

      <button
        type="button"
        onClick={handleMessengerShare}
        data-allow-copy="true"
        className="fp-share-btn fp-share-btn--msg"
        aria-label="Messenger-এ শেয়ার করুন"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 2C6.477 2 2 6.145 2 11.243c0 2.907 1.448 5.502 3.713 7.207V22l3.401-1.868c.894.248 1.842.382 2.886.382 5.523 0 10-4.145 10-9.271C22 6.145 17.523 2 12 2Zm1.005 12.482-2.548-2.716-4.97 2.716 5.468-5.802 2.61 2.716 4.908-2.716-5.468 5.802Z" />
        </svg>
        <span>{copied === "messenger" ? "লিংক কপি হয়েছে" : "Messenger"}</span>
      </button>

      <a
        href={`https://wa.me/?text=${encodedTitle}%20${encodedUrl}`}
        target="_blank"
        rel="noopener noreferrer"
        className="fp-share-btn fp-share-btn--wa"
        aria-label="WhatsApp-এ শেয়ার করুন"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12.04 2a9.93 9.93 0 0 0-8.46 15.16L2 22l4.98-1.53A9.93 9.93 0 1 0 12.04 2Zm5.8 14.07c-.24.68-1.41 1.3-1.95 1.37-.52.07-1.18.1-1.9-.12-.44-.14-1-.33-1.72-.64-3.03-1.31-5-4.38-5.15-4.58-.15-.2-1.23-1.64-1.23-3.13 0-1.49.78-2.22 1.06-2.52.27-.3.6-.38.8-.38h.58c.18 0 .43-.07.67.51.25.6.84 2.07.92 2.22.07.15.12.33.02.53-.1.2-.15.33-.3.5-.15.18-.32.4-.45.54-.15.15-.31.32-.13.62.17.3.78 1.29 1.68 2.09 1.15 1.03 2.12 1.35 2.43 1.5.3.15.48.13.66-.07.18-.2.75-.88.95-1.18.2-.3.4-.25.67-.15.27.1 1.75.83 2.05.98.3.15.5.22.58.35.07.12.07.72-.17 1.4Z" />
        </svg>
        <span>WhatsApp</span>
      </a>

      <a
        href={`https://t.me/share/url?url=${encodedUrl}&text=${encodedTitle}`}
        target="_blank"
        rel="noopener noreferrer"
        className="fp-share-btn fp-share-btn--tg"
        aria-label="Telegram-এ শেয়ার করুন"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M21.93 3.28a1.1 1.1 0 0 0-1.14-.14L2.63 10.4a1.05 1.05 0 0 0 .06 1.97l4.53 1.5 1.75 5.45c.14.43.67.59 1.02.3l2.63-2.2 4.94 3.6c.42.31 1.03.08 1.14-.43l3.43-16.17a1.08 1.08 0 0 0-.2-1.14ZM9.74 14.37l-.38 3.24-1.2-3.75 9.97-6.38-8.39 6.89Z" />
        </svg>
        <span>Telegram</span>
      </a>

      <button
        type="button"
        onClick={handleCopyLink}
        data-allow-copy="true"
        className={`fp-share-btn ${
          copied === "link" ? "fp-share-btn--copied" : "fp-share-btn--copy"
        }`}
        aria-live="polite"
      >
        {copied === "link" ? (
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
        ) : (
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
          </svg>
        )}
        <span>{copied === "link" ? "লিংক কপি হয়েছে" : "লিংক কপি করুন"}</span>
      </button>

      {canNativeShare && (
        <button
          type="button"
          onClick={handleNativeShare}
          data-allow-copy="true"
          className="fp-share-btn fp-share-btn--native"
          aria-label="অন্যান্য অ্যাপে শেয়ার করুন"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="18" cy="5" r="3" />
            <circle cx="6" cy="12" r="3" />
            <circle cx="18" cy="19" r="3" />
            <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
            <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
          </svg>
          <span>শেয়ার</span>
        </button>
      )}
    </div>
  );
};
