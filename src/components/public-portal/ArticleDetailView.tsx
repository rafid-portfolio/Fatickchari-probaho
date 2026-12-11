import React, { useEffect, useMemo } from "react";
import {
  formatDhakaDisplayDate,
  formatRelativeBanglaTime,
  getDhakaDateKey,
  isValidUuid,
  PublicAd,
  PublicArticle,
} from "../../lib/publicPortalData";
import { supabase } from "../../lib/supabaseClient";
import { ArticleShareBar } from "./ArticleShareBar";
import { PortalAdSlot } from "./PortalAdSlot";
import { PortalPhoto } from "./PortalPhoto";

interface ArticleDetailViewProps {
  article: PublicArticle;
  relatedArticles: PublicArticle[];
  allArticles?: PublicArticle[];
  articleAd?: PublicAd;
  onNavigate: (href: string) => void;
}

export const ArticleDetailView: React.FC<ArticleDetailViewProps> = ({
  article,
  relatedArticles,
  allArticles,
  articleAd,
  onNavigate,
}) => {
  useEffect(() => {
    if (!supabase || !isValidUuid(article.id)) return;
    Promise.resolve(supabase.rpc("inc_views", { aid: article.id })).catch(
      () => undefined
    );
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

  const paragraphs = article.body
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const handleLink = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    e.preventDefault();
    onNavigate(href);
  };

  const { prevArticle, nextArticle, readMoreArticles } = useMemo(() => {
    const sourceList =
      allArticles && allArticles.length > 0 ? allArticles : relatedArticles;
    const currentIdx = sourceList.findIndex((a) => a.id === article.id);

    let prev: PublicArticle | null = null;
    let next: PublicArticle | null = null;
    if (currentIdx >= 0) {
      prev = currentIdx + 1 < sourceList.length ? sourceList[currentIdx + 1] : null;
      next = currentIdx - 1 >= 0 ? sourceList[currentIdx - 1] : null;
    } else {
      prev = relatedArticles[0] || null;
      next = relatedArticles[1] || null;
    }

    const others = sourceList.filter((a) => a.id !== article.id);
    const sameCategory = others.filter((a) => a.category === article.category);
    const differentCategory = others.filter((a) => a.category !== article.category);
    const readMore = [...sameCategory, ...differentCategory].slice(0, 4);

    return {
      prevArticle: prev,
      nextArticle: next,
      readMoreArticles: readMore,
    };
  }, [allArticles, relatedArticles, article.id, article.category]);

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
          <img
            src="/logo.png"
            alt=""
            draggable={false}
            className="fp-article-fallback-logo"
          />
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

      {/* Topic chips + functional share & copy-link bar */}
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
            href="/"
            onClick={(e) => handleLink(e, "/")}
            className="fp-topic-chip"
          >
            সর্বশেষ সংবাদ
          </a>
        </div>

        <ArticleShareBar title={article.title} articleId={article.id} />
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
              <span className="fp-prev-next-label">‹ পূর্ববর্তী সংবাদ</span>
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
              <span className="fp-prev-next-label">পরবর্তী সংবাদ ›</span>
              <span className="fp-prev-next-title">{nextArticle.title}</span>
            </a>
          ) : (
            <div />
          )}
        </nav>
      )}

      {readMoreArticles.length > 0 && (
        <section className="fp-sec">
          <h2 className="fp-sec-heading">
            <span>আরও পড়ুন</span>
            <span className="fp-sec-arrow" aria-hidden="true">
              »
            </span>
          </h2>
          <div className="fp-grid-4">
            {readMoreArticles.map((item) => {
              const href = `/news/${encodeURIComponent(item.id)}`;
              return (
                <article key={item.id} className="fp-card">
                  <a
                    href={href}
                    onClick={(e) => handleLink(e, href)}
                    className="fp-photo-box fp-ratio-16-10"
                  >
                    <PortalPhoto src={item.image_url} alt={item.title} />
                  </a>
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
