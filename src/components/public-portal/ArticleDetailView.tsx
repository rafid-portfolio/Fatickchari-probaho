import React, { useEffect, useMemo } from "react";
import {
  formatDhakaDisplayDate,
  formatRelativeBanglaTime,
  getArticleCanonicalUrl,
  getArticlePermalinkPath,
  getCanonicalSiteUrl,
  getDhakaDateKey,
  parseArticleTagsList,
  PublicAd,
  PublicArticle,
  serializeJsonLd,
  toAbsolutePublicUrl,
  trackArticleReadAnalytics,
} from "../../lib/publicPortalData";
import { buildVideoObjectJsonLd, parseVideoEmbedInfo } from "../../lib/videoUtils";
import { AdNetworkSlot } from "./AdNetworkSlot";
import { ArticleShareBar } from "./ArticleShareBar";
import { LazyVideoPlayer } from "./LazyVideoPlayer";
import { PortalAdSlot } from "./PortalAdSlot";
import { PortalPhoto } from "./PortalPhoto";

interface ArticleDetailViewProps {
  article: PublicArticle;
  relatedArticles: PublicArticle[];
  allArticles?: PublicArticle[];
  articleAd?: PublicAd;
  adNetworkConfig?: string | null;
  siteUrl?: string | null;
  onNavigate: (href: string) => void;
}

export const ArticleDetailView: React.FC<ArticleDetailViewProps> = ({
  article,
  relatedArticles,
  allArticles,
  articleAd,
  adNetworkConfig,
  siteUrl,
  onNavigate,
}) => {
  useEffect(() => {
    trackArticleReadAnalytics(article.id);
  }, [article.id]);

  const articleTags = useMemo(() => parseArticleTagsList(article.tags), [article.tags]);
  const videoInfo = useMemo(() => parseVideoEmbedInfo(article.video_url), [article.video_url]);

  useEffect(() => {
    document.title = `${article.title} — দৈনিক ফটিকছড়ি প্রবাহ`;

    const setMeta = (attr: "name" | "property", key: string, content: string) => {
      let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
      if (!el) {
        el = document.createElement("meta");
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.content = content;
    };

    const resolvedSiteUrl = getCanonicalSiteUrl(siteUrl);
    const excerpt = article.body.replace(/\s+/g, " ").trim().slice(0, 155);
    const canonicalUrl = encodeURI(getArticleCanonicalUrl(article, siteUrl));
    const absImage =
      toAbsolutePublicUrl(article.image_url, siteUrl) || `${resolvedSiteUrl}/logo.png`;
    const publishedIso = article.published_at || article.created_at;
    const modifiedIso = article.updated_at || publishedIso;

    const seoKeywords: string[] = [];
    const seenKw = new Set<string>();
    for (const kw of [
      ...articleTags,
      article.category,
      `${article.category} সংবাদ`,
      "ফটিকছড়ি সংবাদ",
      "ফটিকছড়ি খবর",
      "চট্টগ্রাম সংবাদ",
      "বাংলা সংবাদ",
      "দৈনিক ফটিকছড়ি প্রবাহ",
    ]) {
      const clean = String(kw || "").trim();
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (!seenKw.has(lower)) {
        seenKw.add(lower);
        seoKeywords.push(clean);
      }
    }

    setMeta("name", "description", excerpt);
    setMeta(
      "name",
      "robots",
      "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"
    );
    setMeta("name", "keywords", seoKeywords.join(", "));
    setMeta("property", "og:type", "article");
    setMeta("property", "og:locale", "bn_BD");
    setMeta("property", "og:site_name", "দৈনিক ফটিকছড়ি প্রবাহ");
    setMeta("property", "og:title", article.title);
    setMeta("property", "og:description", excerpt);
    setMeta("property", "og:url", canonicalUrl);
    setMeta("property", "og:image", absImage);
    setMeta("property", "article:published_time", publishedIso);
    setMeta("property", "article:modified_time", modifiedIso);
    setMeta("property", "article:section", article.category);
    setMeta("name", "twitter:card", "summary_large_image");
    setMeta("name", "twitter:title", article.title);
    setMeta("name", "twitter:description", excerpt);
    setMeta("name", "twitter:image", absImage);

    document.querySelectorAll('meta[data-fp-article-tag="1"]').forEach((el) => el.remove());
    for (const tagItem of seoKeywords.slice(0, 10)) {
      const tagMeta = document.createElement("meta");
      tagMeta.setAttribute("property", "article:tag");
      tagMeta.setAttribute("data-fp-article-tag", "1");
      tagMeta.content = tagItem;
      document.head.appendChild(tagMeta);
    }

    let canonicalLink = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement("link");
      canonicalLink.setAttribute("rel", "canonical");
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute("href", canonicalUrl);

    const setHreflang = (lang: string, href: string) => {
      let link = document.querySelector<HTMLLinkElement>(`link[rel="alternate"][hreflang="${lang}"]`);
      if (!link) {
        link = document.createElement("link");
        link.setAttribute("rel", "alternate");
        link.setAttribute("hreflang", lang);
        document.head.appendChild(link);
      }
      link.setAttribute("href", href);
    };
    setHreflang("bn-BD", canonicalUrl);
    setHreflang("bn", canonicalUrl);
    setHreflang("x-default", canonicalUrl);

    const graphItems: Array<Record<string, unknown>> = [
      {
        "@type": "NewsArticle",
        mainEntityOfPage: {
          "@type": "WebPage",
          "@id": canonicalUrl,
        },
        headline: article.title,
        alternativeHeadline: `${article.title} — ${article.category}`,
        description: excerpt,
        keywords: seoKeywords.join(", "),
        image: [absImage],
        datePublished: publishedIso,
        dateModified: modifiedIso,
        articleSection: article.category,
        inLanguage: "bn-BD",
        isAccessibleForFree: true,
        author: {
          "@type": "Person",
          name: "নিজস্ব প্রতিবেদক",
        },
        publisher: {
          "@type": "NewsMediaOrganization",
          name: "দৈনিক ফটিকছড়ি প্রবাহ",
          url: resolvedSiteUrl,
          logo: {
            "@type": "ImageObject",
            url: `${resolvedSiteUrl}/logo.png`,
          },
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "প্রচ্ছদ",
            item: resolvedSiteUrl,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: article.category,
            item: `${resolvedSiteUrl}/?c=${encodeURIComponent(article.category)}`,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: article.title,
            item: canonicalUrl,
          },
        ],
      },
    ];

    const videoJsonLd = buildVideoObjectJsonLd({
      title: article.title,
      description: excerpt,
      thumbnailUrl: absImage,
      uploadDate: publishedIso,
      videoUrl: article.video_url,
    });
    if (videoJsonLd) {
      graphItems.push(videoJsonLd);
    }

    const newsArticleJsonLd = {
      "@context": "https://schema.org",
      "@graph": graphItems,
    };

    let ldScript = document.getElementById("fp-article-jsonld") as HTMLScriptElement | null;
    if (!ldScript) {
      ldScript = document.createElement("script");
      ldScript.id = "fp-article-jsonld";
      ldScript.type = "application/ld+json";
      document.head.appendChild(ldScript);
    }
    ldScript.textContent = serializeJsonLd(newsArticleJsonLd);

    return () => {
      document.getElementById("fp-article-jsonld")?.remove();
      document.querySelectorAll('meta[data-fp-article-tag="1"]').forEach((el) => el.remove());
    };
  }, [article, articleTags, siteUrl]);

  const paragraphs = article.body
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const handleLink = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(href);
  };

  const { prevArticle, nextArticle, readMoreArticles } = useMemo(() => {
    const sourceList =
      allArticles && allArticles.length > 0 ? allArticles : relatedArticles;
    const currentIdx = sourceList.findIndex((a) => String(a.id) === String(article.id));

    let prev: PublicArticle | null = null;
    let next: PublicArticle | null = null;
    if (currentIdx >= 0) {
      prev = currentIdx + 1 < sourceList.length ? sourceList[currentIdx + 1] : null;
      next = currentIdx - 1 >= 0 ? sourceList[currentIdx - 1] : null;
    } else {
      prev = relatedArticles[0] || null;
      next = relatedArticles[1] || null;
    }

    const others = sourceList.filter((a) => String(a.id) !== String(article.id));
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
          {formatDhakaDisplayDate(
            getDhakaDateKey(article.published_at || article.created_at)
          )}{" "}
          · {formatRelativeBanglaTime(article.published_at || article.created_at)}
        </p>
      </div>

      {videoInfo.valid && article.video_url ? (
        <LazyVideoPlayer
          videoUrl={article.video_url}
          thumbnailUrl={article.image_url}
          title={article.title}
        />
      ) : article.image_url ? (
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
          {articleTags.map((tag) => {
            const href = `/?q=${encodeURIComponent(tag)}`;
            return (
              <a
                key={tag}
                href={href}
                onClick={(e) => handleLink(e, href)}
                className="fp-topic-chip"
              >
                #{tag}
              </a>
            );
          })}
        </div>

        <ArticleShareBar
          title={article.title}
          articleId={article.id}
          category={article.category}
          siteUrl={siteUrl}
        />
      </div>

      {/* Middle-of-article Ad slot (supports image, text+link, or off) */}
      <PortalAdSlot ad={articleAd} wrapped />
      <AdNetworkSlot rawConfig={adNetworkConfig} slot="banner320x50" wrapped />
      <AdNetworkSlot rawConfig={adNetworkConfig} slot="banner300x250" wrapped />
      <AdNetworkSlot rawConfig={adNetworkConfig} slot="nativeBanner" wrapped />
      <AdNetworkSlot rawConfig={adNetworkConfig} slot="smartlink" wrapped />

      {/* Previous / Next 2-Column Article Navigation */}
      {(prevArticle || nextArticle) && (
        <nav className="fp-prev-next" aria-label="পূর্ববর্তী ও পরবর্তী সংবাদ">
          {prevArticle ? (
            <a
              href={getArticlePermalinkPath(prevArticle)}
              onClick={(e) => handleLink(e, getArticlePermalinkPath(prevArticle))}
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
              href={getArticlePermalinkPath(nextArticle)}
              onClick={(e) => handleLink(e, getArticlePermalinkPath(nextArticle))}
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
              const href = getArticlePermalinkPath(item);
              return (
                <article key={item.id} className="fp-card">
                  <a
                    href={href}
                    onClick={(e) => handleLink(e, href)}
                    className="fp-photo-box fp-ratio-16-10"
                  >
                    <PortalPhoto
                      src={item.image_url}
                      alt={item.title}
                      isVideo={parseVideoEmbedInfo(item.video_url).valid}
                    />
                  </a>
                  <h3 className="fp-card-title">
                    <a href={href} onClick={(e) => handleLink(e, href)}>
                      {item.title}
                    </a>
                  </h3>
                  <p className="fp-meta-time">
                    {formatRelativeBanglaTime(item.published_at || item.created_at)}
                  </p>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
};
