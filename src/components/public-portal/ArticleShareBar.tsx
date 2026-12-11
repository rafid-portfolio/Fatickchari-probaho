import React, { useCallback, useEffect, useState } from "react";

interface ArticleShareBarProps {
  title: string;
  articleId: string;
}

export const ArticleShareBar: React.FC<ArticleShareBarProps> = ({
  title,
  articleId,
}) => {
  const fallbackPath = `/news/${encodeURIComponent(articleId)}`;
  const [currentUrl, setCurrentUrl] = useState<string>(fallbackPath);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setCurrentUrl(window.location.href);
    }
  }, [articleId]);

  const resolvedUrl =
    typeof window !== "undefined" ? window.location.href : currentUrl;
  const encodedUrl = encodeURIComponent(resolvedUrl);
  const encodedTitle = encodeURIComponent(title);

  const handleCopyLink = useCallback(async () => {
    const linkToCopy =
      typeof window !== "undefined" ? window.location.href : currentUrl;

    let didCopy = false;

    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {
      try {
        await navigator.clipboard.writeText(linkToCopy);
        didCopy = true;
      } catch {
        didCopy = false;
      }
    }

    if (!didCopy && typeof document !== "undefined") {
      const temp = document.createElement("textarea");
      temp.value = linkToCopy;
      temp.setAttribute("readonly", "");
      temp.setAttribute("data-allow-copy", "true");
      temp.style.position = "fixed";
      temp.style.top = "-9999px";
      temp.style.left = "-9999px";
      temp.style.opacity = "0";
      document.body.appendChild(temp);
      temp.focus();
      temp.select();
      temp.setSelectionRange(0, linkToCopy.length);
      try {
        didCopy = document.execCommand("copy");
      } catch {
        didCopy = false;
      }
      document.body.removeChild(temp);
    }

    if (didCopy) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }
  }, [currentUrl]);

  return (
    <div className="fp-share-row" data-allow-copy="true">
      <span className="fp-article-topics-label">শেয়ার:</span>

      <a
        href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`}
        target="_blank"
        rel="noopener noreferrer"
        className="fp-share-btn fp-share-btn--fb"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
        </svg>
        <span>Facebook</span>
      </a>

      <a
        href={`https://wa.me/?text=${encodedTitle}%20${encodedUrl}`}
        target="_blank"
        rel="noopener noreferrer"
        className="fp-share-btn fp-share-btn--wa"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M12.04 2a9.93 9.93 0 0 0-8.46 15.16L2 22l4.98-1.53A9.93 9.93 0 1 0 12.04 2Zm5.8 14.07c-.24.68-1.41 1.3-1.95 1.37-.52.07-1.18.1-1.9-.12-.44-.14-1-.33-1.72-.64-3.03-1.31-5-4.38-5.15-4.58-.15-.2-1.23-1.64-1.23-3.13 0-1.49.78-2.22 1.06-2.52.27-.3.6-.38.8-.38h.58c.18 0 .43-.07.67.51.25.6.84 2.07.92 2.22.07.15.12.33.02.53-.1.2-.15.33-.3.5-.15.18-.32.4-.45.54-.15.15-.31.32-.13.62.17.3.78 1.29 1.68 2.09 1.15 1.03 2.12 1.35 2.43 1.5.3.15.48.13.66-.07.18-.2.75-.88.95-1.18.2-.3.4-.25.67-.15.27.1 1.75.83 2.05.98.3.15.5.22.58.35.07.12.07.72-.17 1.4Z" />
        </svg>
        <span>WhatsApp</span>
      </a>

      <button
        type="button"
        onClick={handleCopyLink}
        data-allow-copy="true"
        className={`fp-share-btn ${
          copied ? "fp-share-btn--copied" : "fp-share-btn--copy"
        }`}
        aria-live="polite"
      >
        {copied ? (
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
        <span>{copied ? "লিংক কপি হয়েছে" : "লিংক কপি করুন"}</span>
      </button>
    </div>
  );
};
