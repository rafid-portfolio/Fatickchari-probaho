import React, { useEffect } from "react";
import {
  formatDhakaDisplayDate,
  formatRelativeBanglaTime,
  getDhakaDateKey,
  getExcerpt,
  PublicAd,
  PublicArticle,
} from "../../lib/publicPortalData";
import { supabase } from "../../lib/supabaseClient";
import { PortalAdSlot } from "./PortalAdSlot";
import { PortalPhoto } from "./PortalPhoto";

interface ArticleDetailViewProps {
  article: PublicArticle;
  relatedArticles: PublicArticle[];
  articleAd?: PublicAd;
  onNavigate: (href: string) => void;
}

export const ArticleDetailView: React.FC<ArticleDetailViewProps> = ({
  article,
  relatedArticles,
  articleAd,
  onNavigate,
}) => {
  useEffect(() => {
    if (!supabase) return;
    Promise.resolve(supabase.rpc("inc_views", { aid: article.id })).catch(() => undefined);
  }, [article.id]);

  useEffect(() => {
    document.title = `${article.title} — দৈনিক ফটিকছড়ি প্রবাহ`;

    const setMeta = (selector: string, content: string) => {
      const el = document.querySelector<HTMLMetaElement>(selector);
      if (el) el.content = content;
    };

    const excerpt = article.body.replace(/\s+/g, " ").trim().slice(0, 155);
    setMeta('meta[name="description"]', excerpt);
    setMeta('meta[property="og:title"]', article.title);
    setMeta('meta[property="og:description"]', excerpt);

    if (article.image_url) {
      let ogImg = document.querySelector<HTMLMetaElement>('meta[property="og:image"]');
      if (!ogImg) {
        ogImg = document.createElement("meta");
        ogImg.setAttribute("property", "og:image");
        document.head.appendChild(ogImg);
      }
      ogImg.content = article.image_url;
    }
  }, [article]);

  const currentUrl =
    typeof window !== "undefined" ? window.location.href : "";
  const encodedUrl = encodeURIComponent(currentUrl);
  const encodedTitle = encodeURIComponent(article.title);

  const paragraphs = article.body
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const handleLink = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    e.preventDefault();
    onNavigate(href);
  };

  const prevArticle = relatedArticles[0] || null;
  const nextArticle = relatedArticles[1] || null;

  return (
    <main className="fp-article-wrap">
      <h1 className="fp-article-title">{article.title}</h1>

      <div className="fp-article-byline">
        <p className="fp-article-reporter">
          নিজস্ব প্রতিবেদক ·{" "}
          <a
            href={`/?c=${encodeURIComponent(article.category)}`}
            onClick={(e) =>
              handleLink(e, `/?c=${encodeURIComponent(article.category)}`)
            }
            className="fp-article-cat"
          >
            {article.category}
          </a>
        </p>
        <p className="fp-article-meta">
          {formatDhakaDisplayDate(getDhakaDateKey(article.created_at))} ·{" "}
          {formatRelativeBanglaTime(article.created_at)}
        </p>
      </div>

      {article.image_url ? (
        <div className="fp-article-photo">
          <PortalPhoto src={article.image_url} alt={article.title} eager />
        </div>
      ) : (
        <div className="fp-article-photo fp-article-photo--fallback" aria-hidden="true">
          <img src="/logo.png" alt="" draggable={false} className="fp-article-fallback-logo" />
          <span className="fp-article-fallback-caption">
            {article.category} · দৈনিক ফটিকছড়ি প্রবাহ
          </span>
        </div>
      )}

      <article className="fp-article-body">
        {paragraphs.map((para, idx) => (
          <p key={idx}>{para}</p>
        ))}
      </article>

      {/* Topic chips + understated share bar below article prose (matching reference) */}
      <div className="fp-article-footer-row">
        <div className="fp-article-topics">
          <span className="fp-article-topics-label">বিষয়:</span>
          <a
            href={`/?c=${encodeURIComponent(article.category)}`}
            onClick={(e) =>
              handleLink(e, `/?c=${encodeURIComponent(article.category)}`)
            }
            className="fp-topic-chip"
          >
            {article.category}
          </a>
          <a
            href={`/?q=${encodeURIComponent("ফটিকছড়ি")}`}
            onClick={(e) =>
              handleLink(e, `/?q=${encodeURIComponent("ফটিকছড়ি")}`)
            }
            className="fp-topic-chip"
          >
            ফটিকছড়ি
          </a>
        </div>

        <div className="fp-share-row">
          <span className="fp-article-topics-label">শেয়ার:</span>
          <a
            href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`}
            target="_blank"
            rel="noopener noreferrer"
            className="fp-share-btn fp-share-btn--fb"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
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
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12.04 2a9.93 9.93 0 0 0-8.46 15.16L2 22l4.98-1.53A9.93 9.93 0 1 0 12.04 2Zm5.8 14.07c-.24.68-1.41 1.3-1.95 1.37-.52.07-1.18.1-1.9-.12-.44-.14-1-.33-1.72-.64-3.03-1.31-5-4.38-5.15-4.58-.15-.2-1.23-1.64-1.23-3.13 0-1.49.78-2.22 1.06-2.52.27-.3.6-.38.8-.38h.58c.18 0 .43-.07.67.51.25.6.84 2.07.92 2.22.07.15.12.33.02.53-.1.2-.15.33-.3.5-.15.18-.32.4-.45.54-.15.15-.31.32-.13.62.17.3.78 1.29 1.68 2.09 1.15 1.03 2.12 1.35 2.43 1.5.3.15.48.13.66-.07.18-.2.75-.88.95-1.18.2-.3.4-.25.67-.15.27.1 1.75.83 2.05.98.3.15.5.22.58.35.07.12.07.72-.17 1.4Z" />
            </svg>
            <span>WhatsApp</span>
          </a>
          <a
            href={`https://www.facebook.com/dialog/send?link=${encodedUrl}&app_id=966242223397117&redirect_uri=${encodedUrl}`}
            target="_blank"
            rel="noopener noreferrer"
            className="fp-share-btn fp-share-btn--msg"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 2C6.48 2 2 6.14 2 11.25c0 2.91 1.45 5.5 3.72 7.2V22l3.4-1.87c.91.25 1.88.39 2.88.39 5.52 0 10-4.14 10-9.25S17.52 2 12 2Zm1 12.46-2.54-2.71-4.96 2.71 5.45-5.79 2.6 2.71 4.9-2.71L13 14.46Z" />
            </svg>
            <span>Messenger</span>
          </a>
        </div>
      </div>

      {/* Middle-of-article Ad slot (supports image, text+link, or off) */}
      <PortalAdSlot ad={articleAd} wrapped />

      {/* Previous / Next 2-Column Article Navigation */}
      {(prevArticle || nextArticle) && (
        <nav className="fp-prev-next" aria-label="পূর্ববর্তী ও পরবর্তী সংবাদ">
          {prevArticle ? (
            <a
              href={`/news/${encodeURIComponent(prevArticle.id)}`}
              onClick={(e) =>
                handleLink(e, `/news/${encodeURIComponent(prevArticle.id)}`)
              }
              className="fp-prev-next-item"
            >
              <span className="fp-prev-next-label">‹ পূর্ববর্তী</span>
              <span className="fp-prev-next-title">{prevArticle.title}</span>
            </a>
          ) : (
            <div />
          )}

          {nextArticle ? (
            <a
              href={`/news/${encodeURIComponent(nextArticle.id)}`}
              onClick={(e) =>
                handleLink(e, `/news/${encodeURIComponent(nextArticle.id)}`)
              }
              className="fp-prev-next-item fp-prev-next-item--right"
            >
              <span className="fp-prev-next-label">পরবর্তী ›</span>
              <span className="fp-prev-next-title">{nextArticle.title}</span>
            </a>
          ) : (
            <div />
          )}
        </nav>
      )}

      {relatedArticles.length > 0 && (
        <section className="fp-sec">
          <h2 className="fp-sec-heading">
            <span>আরও পড়ুন</span>
            <span className="fp-sec-arrow" aria-hidden="true">»</span>
          </h2>
          <div className="fp-grid-4">
            {relatedArticles.slice(0, 4).map((item) => {
              const href = `/news/${encodeURIComponent(item.id)}`;
              return (
                <article key={item.id} className="fp-card">
                  {item.image_url ? (
                    <a
                      href={href}
                      onClick={(e) => handleLink(e, href)}
                      className="fp-photo-box fp-ratio-16-10"
                    >
                      <PortalPhoto src={item.image_url} alt={item.title} />
                    </a>
                  ) : (
                    <a
                      href={href}
                      onClick={(e) => handleLink(e, href)}
                      className="fp-related-text-card"
                    >
                      <span className="fp-cat-lead-kicker">{item.category}</span>
                      <p className="fp-related-excerpt">{getExcerpt(item.body, 95)}</p>
                    </a>
                  )}
                  <h3 className="fp-card-title">
                    <a href={href} onClick={(e) => handleLink(e, href)}>
                      {item.title}
                    </a>
                  </h3>
                  <p className="fp-meta-time">{formatRelativeBanglaTime(item.created_at)}</p>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
};
